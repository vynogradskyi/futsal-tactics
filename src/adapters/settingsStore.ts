import { config } from '@/core/config';
import type { ThemeKey } from '@/core/types';

/** Per-viewer settings; never part of a tactic (DS 2.6). */
export interface Settings {
  readonly theme: ThemeKey;
}

export const DEFAULT_SETTINGS: Settings = { theme: 'wood' };

export interface SettingsStore {
  load(): Settings;
  save(s: Settings): void;
}

const isTheme = (v: unknown): v is ThemeKey => v === 'wood' || v === 'white' || v === 'blue';

/** Parse defensively: anything unknown falls back to the defaults. */
export function parseSettings(raw: string | null): Settings {
  if (!raw) return DEFAULT_SETTINGS;
  try {
    const o = JSON.parse(raw) as { theme?: unknown };
    return { theme: isTheme(o.theme) ? o.theme : DEFAULT_SETTINGS.theme };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

/** Storage is resolved lazily inside try blocks: reading window.localStorage itself can throw (blocked cookies, sandboxed frames). */
export function localSettingsStore(storage?: Pick<Storage, 'getItem' | 'setItem'>): SettingsStore {
  const get = (): Pick<Storage, 'getItem' | 'setItem'> => storage ?? window.localStorage;
  return {
    load: () => {
      try {
        return parseSettings(get().getItem(config.storage.settingsKey));
      } catch {
        return DEFAULT_SETTINGS; // storage blocked (private mode)
      }
    },
    save: (s) => {
      try {
        get().setItem(config.storage.settingsKey, JSON.stringify(s));
      } catch {
        /* storage blocked or full: the setting just lasts for this session */
      }
    },
  };
}
