import { sharedSettings, type SharedSettings } from '@/adapters/settingsStore';
import { appLocale, setLocale, type Locale } from '@/i18n';

/** The stored language, or English while nothing is stored. */
export const storedLanguage = (): Locale => sharedSettings.get().language;

/**
 * Applies a language and keeps it in the viewer's own settings (`futsal.settings`, never in a tactic or the board). The locale chunk is
 * fetched here, after the choice, and never before. False when it could not be loaded: nothing changes then.
 */
export async function chooseLanguage(l: Locale): Promise<boolean> {
  const ok = await setLocale(l);
  if (ok) sharedSettings.patch({ language: l });
  return ok;
}

/** At start: the stored language is loaded before the first render so there is no flash of English. A failure leaves English on screen and keeps the stored choice. */
export async function restoreLanguage(): Promise<void> {
  const l = storedLanguage();
  if (l !== 'en') await setLocale(l);
}

/**
 * Another tab changed the language: the settings object already has it (the store merges the `storage` event), so the interface follows. Only when the
 * stored language is a valid one that differs from the one on screen (the store parses defensively, so an invalid value is already English); the choice made
 * in this tab sets the locale before it writes, so it never loops. A chunk that cannot be loaded leaves the screen as it is. Returns the unsubscribe.
 */
export function followStoredLanguage(store: SharedSettings = sharedSettings): () => void {
  return store.subscribe(() => {
    const next = store.get().language;
    if (next !== appLocale()) void setLocale(next);
  });
}
