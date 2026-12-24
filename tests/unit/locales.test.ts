import { IntlMessageFormat } from 'intl-messageformat';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { DEFAULT_LAYOUTS, PIECES } from '@/core/pieces';
import { apply, foldSteps, newRecording, type Op, type Recording } from '@/core/recording';
import { serialize } from '@/core/persist';
import { initialSession } from '@/core/session';
import type { PieceId } from '@/core/types';
import { autoTitle, effectiveTitle, stepName } from '@/features/board/stepTitle';
import { parseSettings } from '@/adapters/settingsStore';
import { appLocale, decimal1, setLocale, t } from '@/i18n';
import { en } from '@/i18n/en';
import { enPhase2 } from '@/i18n/en.phase2';
import { ru } from '@/i18n/ru';
import { ruPhase2 } from '@/i18n/ru.phase2';
import { uk } from '@/i18n/uk';
import { ukPhase2 } from '@/i18n/uk.phase2';

/**
 * STORY-142: the Russian and Ukrainian catalogues hold exactly the keys of English, every message is valid ICU with the same arguments,
 * and the plural messages have the CLDR forms of the language. The types already refuse a missing or extra key at compile time; this
 * test says so at run time too (and for plural forms, which the types cannot see).
 */
type Cat = Readonly<Record<string, string>>;
type Node = { type: number; value?: string; options?: Record<string, { value: Node[] }>; children?: Node[] };

const CATALOGUES: readonly { name: string; en: Cat; locales: Record<'ru' | 'uk', Cat> }[] = [
  { name: 'guest', en, locales: { ru, uk } },
  { name: 'account (phase 2)', en: enPhase2, locales: { ru: ruPhase2, uk: ukPhase2 } },
];

const ast = (m: string, locale: string): Node[] => new IntlMessageFormat(m, locale).getAst() as unknown as Node[];

/** Argument names (0 literal, 1 argument, 2 number, 3 date, 4 time, 5 select, 6 plural, 7 pound, 8 tag). */
function args(nodes: Node[], out = new Set<string>()): Set<string> {
  for (const n of nodes) {
    if (n.type === 0 || n.type === 7) continue;
    out.add(n.value!);
    if (n.options) for (const o of Object.values(n.options)) args(o.value, out);
    if (n.children) args(n.children, out);
  }
  return out;
}

/** Plural and select nodes by argument, with their option names. */
function branches(nodes: Node[], out: { kind: 'plural' | 'select'; arg: string; options: string[] }[] = []) {
  for (const n of nodes) {
    if ((n.type === 5 || n.type === 6) && n.options) {
      out.push({ kind: n.type === 6 ? 'plural' : 'select', arg: n.value!, options: Object.keys(n.options) });
      for (const o of Object.values(n.options)) branches(o.value, out);
    }
  }
  return out;
}

/** Messages that are the same in every language on purpose (the product name, a file name, the languages' own names). */
const SAME = new Set(['app.title', 'gif.fileName', 'language.en', 'language.ru', 'language.uk', 'profile.language.en', 'profile.language.ru', 'profile.language.uk', 'label.counter', 'piece.named', 'admin.create.counter', 'profile.name.counter', 'save.name.counter', 'comments.counter', 'presets.card']);
/** The text of a message without its ICU syntax (the words of plural and select are not text). */
function literals(nodes: Node[]): string {
  return nodes.map((n) => (n.type === 0 ? n.value! : n.options ? Object.values(n.options).map((o) => literals(o.value)).join(' ') : n.children ? literals(n.children) : '')).join(' ');
}

/** Every kind of problem a catalogue can have against English; each list is empty for a good catalogue. */
export function audit(base: Cat, cat: Cat, loc: string) {
  const out = { missing: [] as string[], extra: [] as string[], empty: [] as string[], icu: [] as string[], args: [] as string[], plural: [] as string[], format: [] as string[], untranslated: [] as string[] };
  out.missing = Object.keys(base).filter((k) => !(k in cat));
  out.extra = Object.keys(cat).filter((k) => !(k in base));
  out.empty = Object.entries(cat).filter(([, v]) => v.trim() === '').map(([k]) => k);
  for (const [k, v] of Object.entries(cat)) {
    let mine: Node[];
    try {
      mine = ast(v, loc);
    } catch (e) {
      out.icu.push(`${k}: ${(e as Error).message}`);
      continue;
    }
    if (!(k in base)) continue;
    const theirs = ast(base[k]!, 'en');
    const a = [...args(mine)].sort().join(',');
    const b = [...args(theirs)].sort().join(',');
    if (a !== b) out.args.push(`${k}: ${a} instead of ${b}`);
    const have = branches(mine);
    for (const e of branches(theirs)) {
      const same = have.filter((m) => m.kind === e.kind && m.arg === e.arg);
      if (same.length === 0) out.plural.push(`${k}: no ${e.kind} on ${e.arg}`);
      for (const m of same) {
        if (e.kind === 'plural') {
          for (const f of ['one', 'few', 'many', 'other']) if (!m.options.includes(f)) out.plural.push(`${k}: plural on ${e.arg} lacks ${f}`);
          if (e.options.includes('=0') && !m.options.includes('=0')) out.plural.push(`${k}: plural on ${e.arg} lacks =0`);
        } else if ([...e.options].sort().join() !== [...m.options].sort().join()) out.plural.push(`${k}: select on ${e.arg} has other options`);
      }
    }
    for (const n of [0, 1, 2, 5, 21, 22, 25]) {
      const values = Object.fromEntries([...args(mine)].map((x) => [x, x === 'view' ? 'full' : x === 'kind' ? 'admin' : n]));
      const o = new IntlMessageFormat(v, loc).format(values);
      const text = Array.isArray(o) ? o.join('') : String(o);
      if (/[{}]/.test(text)) out.format.push(`${k} (${n}): ${text}`);
    }
    // Words that stay Latin on purpose: the product and service names, the typed word, the key name, the file name.
    if (!SAME.has(k) && (v === base[k] || /[A-Za-z]{3,}/.test(literals(mine))) && !/(GIF|Telegram|Enter|Futsal|Safari|ID|DELETE|\{word\}|tactic\.gif)/.test(v)) out.untranslated.push(`${k}: ${v}`);
  }
  return out;
}

describe('STORY-142 catalogues have the keys of English', () => {
  for (const c of CATALOGUES) {
    for (const [loc, cat] of Object.entries(c.locales)) {
      it(`${loc} ${c.name}: no missing or extra key, no empty or invalid message, same arguments, plural forms, translated`, () => {
        const a = audit(c.en, cat, loc);
        expect(a.missing, 'missing keys').toEqual([]);
        expect(a.extra, 'extra keys').toEqual([]);
        expect(a.empty, 'empty messages').toEqual([]);
        expect(a.icu, 'invalid ICU').toEqual([]);
        expect(a.args, 'arguments differ from English').toEqual([]);
        expect(a.plural, 'plural or select forms').toEqual([]);
        expect(a.format, 'stray braces when formatted').toEqual([]);
        expect(a.untranslated, 'left in English').toEqual([]);
      });
    }
  }

  it('the audit itself catches each fault (so a green result means something)', () => {
    const base = { a: 'Hello {name}', b: '{count, plural, one {# step} other {# steps}}', c: 'Plain', d: 'Three' };
    const good = { a: 'Привет, {name}', b: '{count, plural, one {# шаг} few {# шага} many {# шагов} other {# шага}}', c: 'Просто', d: 'Три' };
    const clean = audit(base, good, 'ru');
    expect(Object.values(clean).flat()).toEqual([]);
    expect(audit(base, { a: good.a, b: good.b, c: good.c }, 'ru').missing).toEqual(['d']);
    expect(audit(base, { ...good, z: 'Лишнее' }, 'ru').extra).toEqual(['z']);
    expect(audit(base, { ...good, c: ' ' }, 'ru').empty).toEqual(['c']);
    expect(audit(base, { ...good, a: 'Привет, {name' }, 'ru').icu).toHaveLength(1);
    expect(audit(base, { ...good, a: 'Привет, {who}' }, 'ru').args).toHaveLength(1);
    expect(audit(base, { ...good, b: '{count, plural, one {# шаг} other {# шагов}}' }, 'ru').plural).toEqual(['b: plural on count lacks few', 'b: plural on count lacks many']);
    expect(audit(base, { ...good, d: 'Three' }, 'ru').untranslated).toHaveLength(1);
  });

  it('Russian has no Ukrainian-only letters and Ukrainian has no Russian-only letters (the two are not mixed up)', () => {
    const letters = (cat: Cat, re: RegExp) => Object.entries(cat).filter(([k, v]) => !k.startsWith('language.') && !k.startsWith('profile.language.') && re.test(v)).map(([k]) => k);
    expect(letters({ ...ru, ...ruPhase2 }, /[іїєґІЇЄҐ]/)).toEqual([]);
    expect(letters({ ...uk, ...ukPhase2 }, /[ыэъёЫЭЪЁ]/)).toEqual([]);
  });

  it('the settings note and the unreviewed note are the wording the owner asked for', () => {
    expect(ru['settings.language.unreviewed']).toBe('Перевод ещё не проверен');
    expect(uk['settings.language.unreviewed']).toBe('Переклад ще не перевірено');
    expect(en['settings.language.unreviewed']).toBe('Translation not yet reviewed');
  });

  it('the glossary terms of the PM ruling are used (a spot check of one term per concept)', () => {
    expect(ruPhase2['lib.author.former']).toBe('Бывший участник');
    expect(ukPhase2['lib.author.former']).toBe('Колишній учасник');
    expect(ruPhase2['role.teamAdmin']).toBe('Администратор команды');
    expect(ukPhase2['role.admin']).toBe('Адміністратор платформи');
    expect(uk['piece.ball']).toBe("М'яч");
    expect(uk['presets.out.name']).toBe('Вкидання');
    expect(ru['presets.out.name']).toBe('Вбрасывание');
    expect(uk['presets.corner.name']).toBe('Кутовий');
  });
});

describe('STORY-142 the language is a viewer setting', () => {
  it('is stored with the other settings, defaults to English and never follows the browser', () => {
    expect(parseSettings(null).language).toBe('en');
    expect(parseSettings(JSON.stringify({ language: 'ru' })).language).toBe('ru');
    expect(parseSettings(JSON.stringify({ language: 'uk' })).language).toBe('uk');
    expect(parseSettings(JSON.stringify({ language: 'de' })).language).toBe('en');
    expect(parseSettings(JSON.stringify({ language: 7 })).language).toBe('en');
  });
});

describe('STORY-142 the switch, plural forms, generated titles', () => {
  const doc = { documentElement: { lang: 'en' } };
  beforeAll(() => void ((globalThis as { document?: unknown }).document = doc));
  afterAll(() => void delete (globalThis as { document?: unknown }).document);
  afterEach(async () => {
    await setLocale('en');
  });

  const fresh = () => newRecording('full', DEFAULT_LAYOUTS.full);
  const mv = (piece: PieceId, x: number, mode: 'newStep' | 'addToStep' = 'newStep'): Op => ({ type: 'move', piece, to: { x, y: 800 }, mode });
  const run = (rec: Recording, ...ops: Op[]) => ops.reduce((r, o) => apply(r, o).rec, rec);
  const one = () => run(fresh(), mv('s1-1', 900));
  const two = () => run(one(), mv('s1-2', 900, 'addToStep'));
  const many = (n: number) => run(two(), ...(['ball', 's1-3', 's1-4', 's2-1', 's2-2', 's2-3', 's2-4', 's1-0', 's2-0', 's1-5'] as PieceId[]).slice(0, n - 2).map((p) => mv(p, 900, 'addToStep')));
  const titleOf = (rec: Recording) => effectiveTitle(foldSteps(rec)[0]!, PIECES);

  it('English is the default and the document language follows the locale', async () => {
    expect(appLocale()).toBe('en');
    expect(await setLocale('ru')).toBe(true);
    expect(appLocale()).toBe('ru');
    expect(doc.documentElement.lang).toBe('ru');
    await setLocale('uk');
    expect(doc.documentElement.lang).toBe('uk');
    await setLocale('en');
    expect(doc.documentElement.lang).toBe('en');
  });

  it.each([
    ['ru', 'Движется: Игрок 2, сторона 1', 'Движутся: Игрок 2, сторона 1 и Игрок 3, сторона 1', 'Движутся: 3 фишки'],
    ['uk', 'Рухається: Гравець 2, сторона 1', 'Рухаються: Гравець 2, сторона 1 і Гравець 3, сторона 1', 'Рухаються: 3 фішки'],
  ] as const)('%s: a generated title reads naturally for one, two and three pieces', async (loc, a, b, c) => {
    await setLocale(loc);
    expect(titleOf(one())).toBe(a);
    expect(titleOf(two())).toBe(b);
    expect(titleOf(many(3))).toBe(c);
  });

  it('plural forms of the counted nouns follow the language (one, few, many, other)', async () => {
    await setLocale('ru');
    const forms = (n: number) => t('step.auto.many', { count: n }).replace('Движутся: ', '');
    expect([1, 2, 5, 11, 21, 22, 25, 0].map(forms)).toEqual(['1 фишка', '2 фишки', '5 фишек', '11 фишек', '21 фишка', '22 фишки', '25 фишек', '0 фишек']);
    await setLocale('uk');
    const f2 = (n: number) => t('rec.steps', { count: n });
    expect([0, 1, 2, 5, 11, 21, 22, 25].map(f2)).toEqual(['Кроків поки немає', '1 крок', '2 кроки', '5 кроків', '11 кроків', '21 крок', '22 кроки', '25 кроків']);
  });

  it('numbers use the active locale (decimal comma in Russian and Ukrainian)', async () => {
    expect(decimal1(12.5)).toBe('12.5');
    await setLocale('ru');
    expect(decimal1(12.5)).toBe('12,5');
    expect(t('gif.size.mb', { value: decimal1(6.5) })).toBe('6,5 МБ');
  });

  it('a generated title is never stored translated: the stored step has no text, in any language', async () => {
    await setLocale('ru');
    const rec = two();
    const step = foldSteps(rec)[0]!;
    expect(step.autoTitle).toBe(true);
    expect(step.title).toBe('');
    const text = JSON.stringify(serialize({ ...initialSession(), mode: 'review' as const, rec, activeStep: 0 }));
    expect(text).not.toMatch(/[А-Яа-яЁё]/);
    expect(autoTitle(step, PIECES)).toMatch(/Движутся/);
    await setLocale('uk');
    expect(stepName(step, 0, PIECES)).toMatch(/Рухаються/);
    await setLocale('en');
    expect(stepName(step, 0, PIECES)).toMatch(/move$/);
  });
});
