import { useState } from 'react';
import { localSettingsStore, type Settings } from '@/adapters/settingsStore';
import type { ThemeKey } from '@/core/types';

const store = localSettingsStore();

/** The viewer's own board settings (theme, labels): the same store as the board, never part of a tactic. */
export function usePrefs(): { readonly settings: Settings; setTheme(t: ThemeKey): void } {
  const [settings, set] = useState<Settings>(() => store.load());
  return {
    settings,
    setTheme: (theme) => {
      // Re-read what is stored (the board may have changed the labels in another tab), then change the theme only.
      const next = { ...store.load(), theme };
      set(next);
      store.save(next);
    },
  };
}
