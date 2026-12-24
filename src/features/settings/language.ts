import { localSettingsStore } from '@/adapters/settingsStore';
import { setLocale, type Locale } from '@/i18n';

const store = localSettingsStore();

/** The stored language, or null while it is English (nothing to load). */
export const storedLanguage = (): Locale => store.load().language;

/**
 * Applies a language and keeps it in the viewer's own settings (`futsal.settings`, never in a tactic or the board). The locale chunk is
 * fetched here, after the choice, and never before. False when it could not be loaded: nothing changes then.
 */
export async function chooseLanguage(l: Locale): Promise<boolean> {
  const ok = await setLocale(l);
  if (ok) store.save({ ...store.load(), language: l });
  return ok;
}

/** At start: the stored language is loaded before the first render so there is no flash of English. A failure leaves English on screen and keeps the stored choice. */
export async function restoreLanguage(): Promise<void> {
  const l = storedLanguage();
  if (l !== 'en') await setLocale(l);
}
