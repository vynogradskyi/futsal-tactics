import { IntlMessageFormat } from 'intl-messageformat';
import { enPhase2, type Phase2Key } from './en.phase2';

export type { Phase2Key } from './en.phase2';
type Values = Record<string, string | number>;

const cache = new Map<Phase2Key, IntlMessageFormat>();

/**
 * Typed translation function of the account screens (login, teams, profile). Kept apart from `t()` so the guest bundle of a
 * production build carries none of these strings; same ICU engine, same rules (STORY-085). Russian and Ukrainian come later.
 */
export function tp(key: Phase2Key, values?: Values): string {
  let f = cache.get(key);
  if (!f) {
    f = new IntlMessageFormat(enPhase2[key], 'en');
    cache.set(key, f);
  }
  const out = f.format(values);
  return Array.isArray(out) ? out.join('') : String(out);
}
