import { config } from '@/core/config';
import { parseStored, serialize } from '@/core/persist';
import type { SessionState } from '@/core/session';

/** Port: where the guest board lives between visits. */
export interface BoardStore {
  load(): SessionState | null;
  /** Returns false when the board could not be kept (blocked or full storage). */
  save(s: SessionState): boolean;
  clear(): void;
}

/** Versioned localStorage snapshot (`futsal.board`). Storage is resolved lazily: touching it can throw. */
export function localBoardStore(storage?: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>): BoardStore {
  const get = (): Pick<Storage, 'getItem' | 'setItem' | 'removeItem'> => storage ?? window.localStorage;
  return {
    load: () => {
      try {
        return parseStored(get().getItem(config.storage.boardKey));
      } catch {
        return null;
      }
    },
    save: (s) => {
      try {
        get().setItem(config.storage.boardKey, JSON.stringify(serialize(s)));
        return true;
      } catch {
        return false;
      }
    },
    clear: () => {
      try {
        get().removeItem(config.storage.boardKey);
      } catch {
        /* nothing to clear */
      }
    },
  };
}
