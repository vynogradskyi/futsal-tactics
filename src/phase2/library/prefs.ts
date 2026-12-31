import { sharedSettings, type Settings } from '@/adapters/settingsStore';
import { useSettings } from '@/features/settings/useSettings';
import type { ThemeKey } from '@/core/types';

/** The viewer's own board settings (theme, labels): the one live copy the board and the Settings panel use, never part of a tactic. */
export function usePrefs(): { readonly settings: Settings; setTheme(t: ThemeKey): void } {
  const settings = useSettings();
  return { settings, setTheme: (theme) => void sharedSettings.patch({ theme }) };
}
