import { PENDING_KEY, parsePending, serializePending } from '@/core/pending';
import type { PendingIntent } from '@/core/pending';

type Storage3 = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

/** The pending intent in `sessionStorage` (one tab, gone when it closes). Storage that throws is treated as empty. */
export interface PendingStore {
  read(): PendingIntent | null;
  write(intent: PendingIntent): void;
  clear(): void;
}

export function sessionPendingStore(storage?: Storage3): PendingStore {
  const get = (): Storage3 => storage ?? window.sessionStorage;
  return {
    read: () => {
      try {
        return parsePending(get().getItem(PENDING_KEY));
      } catch {
        return null;
      }
    },
    write: (intent) => {
      try {
        get().setItem(PENDING_KEY, serializePending(intent));
      } catch {
        /* storage blocked: the person simply lands on the board after login */
      }
    },
    clear: () => {
      try {
        get().removeItem(PENDING_KEY);
      } catch {
        /* nothing to clear */
      }
    },
  };
}
