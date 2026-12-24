import { useSyncExternalStore } from 'react';
import { IntlMessageFormat } from 'intl-messageformat';
import { en, type MessageKey } from './en';

export type { MessageKey } from './en';
export type Values = Record<string, string | number>;

/** The interface languages. English is in the main bundle and is the default; the others are separate lazy chunks (STORY-142). */
export type Locale = 'en' | 'ru' | 'uk';
export const LOCALES: readonly Locale[] = ['en', 'ru', 'uk'];
export const isLocale = (v: unknown): v is Locale => v === 'en' || v === 'ru' || v === 'uk';
/** Locales whose wording the owner has not reviewed yet; Settings shows a note while one of them is on (PM ruling 24.12.2026). */
export const UNREVIEWED: readonly Locale[] = ['ru', 'uk'];

type Catalogue = Readonly<Record<MessageKey, string>>;
const loaders: Record<Exclude<Locale, 'en'>, () => Promise<Catalogue>> = {
  ru: () => import('./ru').then((m) => m.ru),
  uk: () => import('./uk').then((m) => m.uk),
};

let locale: Locale = 'en';
let catalogue: Catalogue = en;
let version = 0;
const listeners = new Set<() => void>();
const cache = new Map<MessageKey, IntlMessageFormat>();

/** Extra catalogues that follow the locale (the account screens register theirs). Each loads first and applies only when all have loaded. */
type Extra = (l: Locale) => Promise<() => void>;
const extras: Extra[] = [];
export const addLocaleExtra = (x: Extra): void => void extras.push(x);

/** The locale of the interface; dates and numbers follow it (never a hard-coded language at the place of use). */
export const appLocale = (): Locale => locale;

/** Switches the interface language: loads what is missing first, then swaps everything at once. False (nothing changed) when a chunk could not be loaded. */
export async function setLocale(next: Locale): Promise<boolean> {
  try {
    const [cat, ...applies] = await Promise.all([next === 'en' ? Promise.resolve(en as Catalogue) : loaders[next](), ...extras.map((x) => x(next))]);
    catalogue = cat!;
    for (const apply of applies) (apply as () => void)();
  } catch {
    return false;
  }
  locale = next;
  cache.clear();
  if (typeof document !== 'undefined') document.documentElement.lang = next;
  version += 1;
  for (const l of [...listeners]) l();
  return true;
}

const subscribe = (l: () => void): (() => void) => (listeners.add(l), () => void listeners.delete(l));
/** Re-renders the component that calls it when the language changes (the root does, so the whole tree follows). */
export const useLocale = (): Locale => (useSyncExternalStore(subscribe, () => version), locale);

/** Typed translation function: unknown keys do not compile. */
export function t(key: MessageKey, values?: Values): string {
  let f = cache.get(key);
  if (!f) {
    f = new IntlMessageFormat(catalogue[key], locale);
    cache.set(key, f);
  }
  const out = f.format(values);
  return Array.isArray(out) ? out.join('') : String(out);
}

const decimals = new Map<string, Intl.NumberFormat>();
/** A number with one decimal in the active locale (12.5 or 12,5), no digit grouping. */
export function decimal1(n: number): string {
  let f = decimals.get(locale);
  if (!f) decimals.set(locale, (f = new Intl.NumberFormat(locale, { minimumFractionDigits: 1, maximumFractionDigits: 1, useGrouping: false })));
  return f.format(n);
}
