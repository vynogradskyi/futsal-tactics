import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { IntlMessageFormat } from 'intl-messageformat';
import ts from 'typescript';
import { describe, expect, it } from 'vitest';
import { en, type MessageKey } from '@/i18n/en';
import { t } from '@/i18n';

/**
 * STORY-085, AC-S085-1: no UI string outside the catalogue. The sources are parsed with the TypeScript compiler (no regex guessing):
 * text between JSX tags and the string value of an attribute that people read or hear are UI text and must come from t().
 */
const SRC = join(__dirname, '..', '..', 'src');
const files = (dir: string): string[] =>
  readdirSync(dir).flatMap((n) => {
    const p = join(dir, n);
    return statSync(p).isDirectory() ? files(p) : /\.(ts|tsx)$/.test(n) ? [p] : [];
  });
const sources = files(SRC).map((p) => ({ path: relative(SRC, p), text: readFileSync(p, 'utf8') }));

/** Attributes whose value is read or heard by a person. */
const READ_ATTRS = new Set(['aria-label', 'aria-description', 'aria-valuetext', 'aria-roledescription', 'aria-placeholder', 'title', 'placeholder', 'alt', 'label']);
const hasLetters = (s: string): boolean => /\p{L}/u.test(s);

export function uiLiterals(path: string, text: string): string[] {
  const sf = ts.createSourceFile(path, text, ts.ScriptTarget.ES2020, true, path.endsWith('x') ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
  const found: string[] = [];
  const at = (n: ts.Node) => `${path}:${sf.getLineAndCharacterOfPosition(n.getStart(sf)).line + 1}`;
  const visit = (n: ts.Node) => {
    if (ts.isJsxText(n) && hasLetters(n.text)) found.push(`${at(n)} text "${n.text.trim()}"`);
    if (ts.isJsxExpression(n) && n.expression && (ts.isStringLiteral(n.expression) || ts.isNoSubstitutionTemplateLiteral(n.expression)) && ts.isJsxElement(n.parent) && hasLetters(n.expression.text)) {
      found.push(`${at(n)} text {"${n.expression.text}"}`);
    }
    if (ts.isJsxAttribute(n) && READ_ATTRS.has(n.name.getText(sf)) && n.initializer) {
      const v = n.initializer;
      const lit = ts.isStringLiteral(v) ? v : ts.isJsxExpression(v) && v.expression && (ts.isStringLiteral(v.expression) || ts.isNoSubstitutionTemplateLiteral(v.expression)) ? v.expression : null;
      if (lit && hasLetters(lit.text)) found.push(`${at(n)} ${n.name.getText(sf)}="${lit.text}"`);
    }
    ts.forEachChild(n, visit);
  };
  visit(sf);
  return found;
}

describe('AC-S085-1 no hard-coded UI string in the sources', () => {
  it('finds nothing in src', () => {
    const all = sources.flatMap((s) => uiLiterals(s.path, s.text));
    expect(all).toEqual([]);
  });

  it('the scanner itself catches text, attributes and expressions (so a green result means something)', () => {
    const code = `export const A = () => (<div title="Hello" aria-label={'World'}><b>Plain words</b>{'More words'}<i>⚙</i><span aria-hidden="true">×</span></div>);`;
    const hits = uiLiterals('x.tsx', code);
    expect(hits).toHaveLength(4);
    expect(hits.join('|')).toMatch(/title="Hello"/);
    expect(hits.join('|')).toMatch(/aria-label="World"/);
    expect(hits.join('|')).toMatch(/text "Plain words"/);
    expect(hits.join('|')).toMatch(/text \{"More words"\}/);
  });
});

/** Variable names an ICU message needs. */
function icuArgs(message: string): string[] {
  const out = new Set<string>();
  const walk = (els: ReturnType<IntlMessageFormat['getAst']>): void => {
    for (const e of els) {
      // 0 literal, 1 argument, 2 number, 3 date, 4 time, 5 select, 6 plural, 7 pound, 8 tag
      if (e.type === 7) continue;
      if (e.type !== 0) out.add((e as { value: string }).value);
      if (e.type === 5 || e.type === 6) for (const o of Object.values((e as { options: Record<string, { value: typeof els }> }).options)) walk(o.value);
      if (e.type === 8) walk((e as unknown as { children: typeof els }).children);
    }
  };
  walk(new IntlMessageFormat(message, 'en').getAst());
  return [...out].sort();
}

describe('AC-S085-1 the catalogue is complete and consistent', () => {
  const keys = Object.keys(en) as MessageKey[];

  it('every message is valid ICU and formats with its own arguments', () => {
    for (const k of keys) {
      const values = Object.fromEntries(icuArgs(en[k]).map((a) => [a, 2]));
      expect(() => t(k, values), k).not.toThrow();
      expect(t(k, values), k).not.toMatch(/\{|\}/);
    }
  });

  it('every t() call with a literal key passes exactly the arguments the message uses', () => {
    const problems: string[] = [];
    for (const s of sources) {
      const sf = ts.createSourceFile(s.path, s.text, ts.ScriptTarget.ES2020, true, s.path.endsWith('x') ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
      const visit = (n: ts.Node) => {
        if (ts.isCallExpression(n) && ts.isIdentifier(n.expression) && n.expression.text === 't' && n.arguments[0] && ts.isStringLiteral(n.arguments[0])) {
          const key = n.arguments[0].text as MessageKey;
          const where = `${s.path}:${sf.getLineAndCharacterOfPosition(n.getStart(sf)).line + 1} t('${key}')`;
          if (!(key in en)) problems.push(`${where} unknown key`);
          else {
            const second = n.arguments[1];
            const needed = icuArgs(en[key]);
            if (!second && needed.length > 0) problems.push(`${where} needs ${needed.join(', ')}`);
            if (second && ts.isObjectLiteralExpression(second) && second.properties.every((p) => ts.isPropertyAssignment(p) || ts.isShorthandPropertyAssignment(p))) {
              const given = second.properties.map((p) => (p as ts.PropertyAssignment).name.getText(sf)).sort();
              if (JSON.stringify(given) !== JSON.stringify(needed)) problems.push(`${where} passes ${given.join(', ')} but needs ${needed.join(', ')}`);
            }
          }
        }
        ts.forEachChild(n, visit);
      };
      visit(sf);
    }
    expect(problems).toEqual([]);
  });

  it('no key is unused: each is used as a literal, or by a template or union that builds it', () => {
    const body = sources.filter((s) => s.path !== 'i18n/en.ts').map((s) => s.text).join('\n');
    const templates = [...body.matchAll(/`([a-zA-Z0-9.]*)\$\{[^`]*?\}([a-zA-Z0-9.]*)`/g)].map((m) => ({ pre: m[1]!, post: m[2]! }));
    const unused = keys.filter((k) => {
      if (body.includes(`'${k}'`) || body.includes(`"${k}"`)) return false;
      return !templates.some((tpl) => tpl.pre !== '' && k.startsWith(tpl.pre) && k.endsWith(tpl.post));
    });
    expect(unused).toEqual([]);
  });

  it('default step titles are kept as text, not templates (AC-S085-2): the step name is produced from the catalogue once', () => {
    expect(t('step.auto', { n: 3 })).toBe('Step 3');
  });

  it('plural forms exist for every counted noun the product shows', () => {
    for (const k of keys.filter((x) => /\bplural\b/.test(en[x]))) {
      const f = new IntlMessageFormat(en[k], 'en');
      expect(() => f.format({ count: 0 })).not.toThrow();
      expect(f.format({ count: 1 })).not.toEqual(f.format({ count: 2 }));
    }
  });
});
