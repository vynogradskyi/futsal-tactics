import { useSyncExternalStore } from 'react';
import type { Team, UserId } from '@/core/ports';

/**
 * The teams last seen on this device for each signed-in person: already-loaded data, kept in memory only. A page that is rebuilt (a view change
 * rebuilds the pages, STORY-143) shows the header chip and says the view's name from it while its own live list is on the way, so nothing
 * flickers and no second listener is opened for it. Cleared when the person logs out or deletes the account.
 */
const known = new Map<UserId, readonly Team[]>();
const knownListeners = new Set<() => void>();
const sameTeams = (a: readonly Team[] | undefined, b: readonly Team[]): boolean => a !== undefined && a.length === b.length && a.every((t, i) => t.id === b[i]!.id && t.name === b[i]!.name);

export function rememberTeams(uid: UserId, mine: readonly Team[]): void {
  if (sameTeams(known.get(uid), mine)) return;
  known.set(uid, mine);
  knownListeners.forEach((l) => l());
}

/** The teams remembered for this person right now (no subscription). */
export const peekKnownTeams = (uid: UserId): readonly Team[] | undefined => known.get(uid);

/** Forgets the remembered teams of one person (logout, account deletion). */
export function forgetKnownTeams(uid: UserId): void {
  if (known.delete(uid)) knownListeners.forEach((l) => l());
}

/** The teams last seen for this person; follows changes, opens no request. */
export function useKnownTeams(uid: UserId): readonly Team[] | undefined {
  return useSyncExternalStore(
    (l) => {
      knownListeners.add(l);
      return () => void knownListeners.delete(l);
    },
    () => known.get(uid),
    () => undefined,
  );
}
