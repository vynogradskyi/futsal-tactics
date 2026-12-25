import type { UserId } from '@/core/ports';

type Storage2 = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

/**
 * localStorage key of one account's last view on this device (STORY-143, AC 9). The key holds the opaque user id; the value is `admin` or
 * `team:<opaque team id>`. No name, no Telegram id; never in a tactic, a draft or the profile on the server, and not synced to another device.
 */
export const viewKey = (uid: UserId): string => `futsal.view.${uid}`;

const listeners = new Set<() => void>();
/** Used only when storage is blocked. */
const memory = new Map<UserId, string>();

/** The view token remembered per account, next to the active team (`activeTeamStore`). Storage that throws behaves as "nothing remembered". */
export const viewStore = {
  read(uid: UserId, storage?: Storage2): string | null {
    try {
      return (storage ?? window.localStorage).getItem(viewKey(uid)) ?? memory.get(uid) ?? null;
    } catch {
      return memory.get(uid) ?? null;
    }
  },
  write(uid: UserId, token: string, storage?: Storage2): void {
    if (viewStore.read(uid, storage) === token) return;
    try {
      (storage ?? window.localStorage).setItem(viewKey(uid), token);
    } catch {
      memory.set(uid, token);
    }
    listeners.forEach((l) => l());
  },
  clear(uid: UserId, storage?: Storage2): void {
    memory.delete(uid);
    try {
      (storage ?? window.localStorage).removeItem(viewKey(uid));
    } catch {
      /* nothing to remove */
    }
    listeners.forEach((l) => l());
  },
  subscribe(l: () => void): () => void {
    listeners.add(l);
    return () => void listeners.delete(l);
  },
};
