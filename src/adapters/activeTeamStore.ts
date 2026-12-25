import type { TeamId, UserId } from '@/core/ports';

type Storage2 = Pick<Storage, 'getItem' | 'setItem'>;

/** localStorage key of one account's last active team. The value is an opaque team id; the key an opaque user id. No names, no tokens. */
export const activeTeamKey = (uid: UserId): string => `futsal.activeTeam.${uid}`;

const listeners = new Set<() => void>();
/** Used only when storage is blocked. */
const memory = new Map<UserId, TeamId>();

/**
 * The remembered active team per account (STORY-053), kept in `localStorage` so it survives a reload and a new login on this device.
 * It is a preference, not team data: an id only. Storage that throws behaves as "nothing remembered". Changes are announced to every
 * component that follows the store (the chip in the top bar, later the library lists).
 */
export const activeTeamStore = {
  read(uid: UserId, storage?: Storage2): TeamId | null {
    try {
      return (storage ?? window.localStorage).getItem(activeTeamKey(uid)) ?? memory.get(uid) ?? null;
    } catch {
      return memory.get(uid) ?? null;
    }
  },
  write(uid: UserId, teamId: TeamId, storage?: Storage2): void {
    try {
      (storage ?? window.localStorage).setItem(activeTeamKey(uid), teamId);
    } catch {
      /* storage blocked: the choice lasts until the page is closed only */
      memory.set(uid, teamId);
    }
    listeners.forEach((l) => l());
  },
  /** Forgets the choice of one account (account deletion). */
  clear(uid: UserId, storage?: Pick<Storage, 'removeItem'>): void {
    memory.delete(uid);
    try {
      (storage ?? window.localStorage).removeItem(activeTeamKey(uid));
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
