import { IntlMessageFormat } from 'intl-messageformat';
import { en, type MessageKey } from './en';

export type { MessageKey } from './en';
export type Values = Record<string, string | number>;

const LOCALE = 'en';

/** The locale of the interface; dates and numbers follow it (never a hard-coded language at the place of use). */
export const appLocale = (): string => LOCALE;
const cache = new Map<MessageKey, IntlMessageFormat>();

/** Typed translation function: unknown keys do not compile. */
export function t(key: MessageKey, values?: Values): string {
  let f = cache.get(key);
  if (!f) {
    f = new IntlMessageFormat(en[key], LOCALE);
    cache.set(key, f);
  }
  const out = f.format(values);
  return Array.isArray(out) ? out.join('') : String(out);
}
