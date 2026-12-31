import { config } from '@/core/config';
import type { LabelMode, PieceStyle, ThemeKey } from '@/core/types';
import { isLocale, type Locale } from '@/i18n';

/** Per-viewer settings; never part of a tactic (DS 2.6). */
export interface Settings {
  readonly theme: ThemeKey;
  /** What the pieces show (STORY-009): a viewer choice, not part of a tactic. */
  readonly labels: LabelMode;
  /** How the pieces are drawn (STORY-019): a viewer preference, never part of a tactic. Discs is the only style in phase 1. */
  readonly pieceStyle: PieceStyle;
  /** The interface language (STORY-142): a viewer choice, never part of a tactic or the board. No browser-language detection: English until the person picks another. */
  readonly language: Locale;
}

export const DEFAULT_SETTINGS: Settings = { theme: 'wood', labels: 'numbers', pieceStyle: 'discs', language: 'en' };

export interface SettingsStore {
  load(): Settings;
  save(s: Settings): void;
}

const isLabels = (v: unknown): v is LabelMode => v === 'numbers' || v === 'numbersNames' || v === 'none';
const isTheme = (v: unknown): v is ThemeKey => v === 'wood' || v === 'white' || v === 'blue';

/** Parse defensively: anything unknown falls back to the defaults. */
export function parseSettings(raw: string | null): Settings {
  if (!raw) return DEFAULT_SETTINGS;
  try {
    const o = JSON.parse(raw) as { theme?: unknown; labels?: unknown; language?: unknown };
    // Piece style has one value in phase 1, so a stored value is never trusted: anything else is Discs.
    return { theme: isTheme(o.theme) ? o.theme : DEFAULT_SETTINGS.theme, labels: isLabels(o.labels) ? o.labels : DEFAULT_SETTINGS.labels, pieceStyle: 'discs', language: isLocale(o.language) ? o.language : DEFAULT_SETTINGS.language };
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

/**
 * The ONE live copy of the viewer's settings (STORY-151, AC 10). Every reader (the board, the Settings panel, the library pages, the language switch)
 * reads this and every writer changes it through `patch`, which merges into what is stored NOW (another tab may have changed another field), so no
 * screen holds a second copy that it saves back and overwrites a field it did not touch (the stale-overwrite bug the language once had). Nothing is
 * written until somebody changes something. When storage is blocked or full the change lasts for the session in memory.
 */
export interface SharedSettings {
  get(): Settings;
  patch(p: Partial<Settings>): Settings;
  subscribe(l: () => void): () => void;
}

export function createSharedSettings(storage?: Pick<Storage, 'getItem' | 'setItem'>, target?: Pick<Window, 'addEventListener'>): SharedSettings {
  const area = (): Pick<Storage, 'getItem' | 'setItem'> => storage ?? window.localStorage;
  /** The stored text, null when nothing is stored, undefined when storage cannot be read. */
  const read = (): string | null | undefined => {
    try {
      return area().getItem(config.storage.settingsKey);
    } catch {
      return undefined;
    }
  };
  let raw: string | null | undefined;
  let current: Settings | null = null;
  const listeners = new Set<() => void>();
  /** Takes what is stored when it differs from what this copy last saw (another tab, a test); keeps the memory copy when storage is unreadable or unchanged. */
  const sync = (): Settings => {
    const now = read();
    if (current === null || (now !== undefined && now !== raw)) {
      raw = now;
      current = parseSettings(now ?? null);
    }
    return current;
  };
  const notify = (): void => listeners.forEach((l) => l());
  let storageListening = false;
  const onStorage = (e: StorageEvent): void => {
    if (e.key !== null && e.key !== config.storage.settingsKey) return;
    const before = current;
    if (sync() !== before) notify();
  };
  return {
    get: sync,
    patch(p) {
      const next: Settings = { ...sync(), ...p, pieceStyle: 'discs' };
      current = next;
      const text = JSON.stringify(next);
      try {
        area().setItem(config.storage.settingsKey, text);
        raw = text;
      } catch {
        /* storage blocked or full: the setting just lasts for this session */
      }
      notify();
      return next;
    },
    subscribe(l) {
      listeners.add(l);
      const events = target ?? (typeof window !== 'undefined' ? window : undefined);
      if (!storageListening && events) {
        storageListening = true;
        events.addEventListener('storage', onStorage as EventListener);
      }
      return () => void listeners.delete(l);
    },
  };
}

/** The app's settings: one instance for the whole page. */
export const sharedSettings: SharedSettings = createSharedSettings();
