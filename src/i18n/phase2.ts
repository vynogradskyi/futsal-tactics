import { IntlMessageFormat } from 'intl-messageformat';
import { addLocaleExtra, appLocale, type Locale } from './index';
import { enPhase2, type Phase2Key } from './en.phase2';

export type { Phase2Key } from './en.phase2';
type Values = Record<string, string | number>;
type Catalogue = Readonly<Record<Phase2Key, string>>;

let table: Catalogue = enPhase2;
let cache = new Map<Phase2Key, IntlMessageFormat>();

const load = (l: Locale): Promise<Catalogue> =>
  l === 'ru' ? import('./ru.phase2').then((m) => m.ruPhase2) : l === 'uk' ? import('./uk.phase2').then((m) => m.ukPhase2) : Promise.resolve(enPhase2);

/** Called once by account builds: the account messages follow the locale of `setLocale` and swap in the same step. */
export function registerPhase2Locale(): void {
  addLocaleExtra(async (l) => {
    const next = await load(l);
    return () => {
      table = next;
      cache = new Map();
    };
  });
}

/**
 * Typed translation function of the account screens (login, teams, profile). Kept apart from `t()` so the guest bundle of a
 * production build carries none of these strings; same ICU engine, same rules (STORY-085). The language follows the viewer (STORY-142).
 */
export function tp(key: Phase2Key, values?: Values): string {
  let f = cache.get(key);
  if (!f) {
    f = new IntlMessageFormat(table[key], appLocale());
    cache.set(key, f);
  }
  const out = f.format(values);
  return Array.isArray(out) ? out.join('') : String(out);
}
