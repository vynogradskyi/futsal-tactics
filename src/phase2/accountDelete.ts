import { useSyncExternalStore } from 'react';
import type { ApiError } from '@/core/ports';

/** The word to type before "Delete account permanently" works (STORY-043, 080, 081; ruling 2). Exact, case-sensitive, no trimming. */
export const DELETE_WORD = 'DELETE';
export const typedOk = (typed: string): boolean => typed === DELETE_WORD;

/** What the dialog shows after a refusal or a failure. A transport failure and every other code are the same "try again": the repeat resumes. */
export type DeleteFailure = { readonly kind: 'blocked'; readonly teams: readonly string[] } | { readonly kind: 'lastAdmin' } | { readonly kind: 'retry' };

export function failureOf(error: ApiError): DeleteFailure {
  if (error.code === 'invalid' && error.blockingTeams && error.blockingTeams.length > 0) return { kind: 'blocked', teams: error.blockingTeams.map((t) => t.name) };
  if (error.code === 'invalid' && error.lastAdmin === true) return { kind: 'lastAdmin' };
  return { kind: 'retry' };
}

/**
 * Memory only (never stored, so nobody else on the device sees it): 'running' while the deletion is under way (the screens that need a session must
 * not send the person to the login screen when it ends), 'done' once it is finished (the board shows one confirmation).
 */
type Phase = 'running' | 'done' | null;
let phase: Phase = null;
const listeners = new Set<() => void>();
export const setDeletePhase = (p: Phase): void => {
  phase = p;
  for (const l of [...listeners]) l();
};
export const deletePhase = (): Phase => phase;
export const useDeletePhase = (): Phase =>
  useSyncExternalStore(
    (l) => (listeners.add(l), () => void listeners.delete(l)),
    () => phase,
  );
