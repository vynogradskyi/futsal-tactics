import { config } from '@/core/config';
import { parseStored, serialize } from '@/core/persist';
import type { SessionState } from '@/core/session';

/** Port: where the guest board lives between visits. */
/** `full`: the browser's quota for this site is used up; `blocked`: storage is unavailable (private mode, sandbox). Both leave the app working (STORY-120). */
export type SaveResult = 'ok' | 'full' | 'blocked';

/** True for the quota error of every engine (Chromium and WebKit: QuotaExceededError / code 22, Firefox: NS_ERROR_DOM_QUOTA_REACHED / code 1014). */
export function isQuotaError(e: unknown): boolean {
  if (typeof e !== 'object' || e === null) return false;
  const { name, code } = e as { name?: unknown; code?: unknown };
  return name === 'QuotaExceededError' || name === 'NS_ERROR_DOM_QUOTA_REACHED' || code === 22 || code === 1014;
}

export interface BoardStore {
  load(): SessionState | null;
  save(s: SessionState): SaveResult;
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
        return 'ok';
      } catch (e) {
        return isQuotaError(e) ? 'full' : 'blocked';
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
