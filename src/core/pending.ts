/**
 * Pending intent (STORY-041, docs/02 DS 8.8): what the person was doing when login interrupted him, so that the screen he asked
 * for comes back after login. Pure: the storage lives in `src/adapters/pendingStore.ts`.
 *
 * - `login`: the plain Login button; `save`: Save on the board (the Save dialog of slice 7 consumes it); `join`: an invitation link.
 * - `returnTo` is an in-app path (`/`, `/teams/t_x`); anything else is dropped on read, so a stored value cannot become an open redirect.
 * - The invitation token is NEVER part of the intent: it travels in the URL fragment, lives in memory only, and is gone after a
 *   reload (docs/04 6.6; the join page then asks to open the link again).
 */
export const PENDING_KEY = 'futsal.pending';

export type PendingKind = 'login' | 'save' | 'join';

export interface PendingIntent {
  readonly kind: PendingKind;
  readonly returnTo: string;
}

const KINDS: readonly PendingKind[] = ['login', 'save', 'join'];

/** An in-app path only: starts with one slash, no scheme, no second slash or backslash, bounded length. */
export const isAppPath = (v: unknown): v is string => typeof v === 'string' && /^\/(?![/\\])[\w\-./]{0,120}$/.test(v);

export function serializePending(intent: PendingIntent): string {
  return JSON.stringify({ kind: intent.kind, returnTo: isAppPath(intent.returnTo) ? intent.returnTo : '/' });
}

export function parsePending(raw: string | null): PendingIntent | null {
  if (raw === null) return null;
  try {
    const v = JSON.parse(raw) as unknown;
    if (typeof v !== 'object' || v === null) return null;
    const { kind, returnTo } = v as { kind?: unknown; returnTo?: unknown };
    if (!KINDS.includes(kind as PendingKind)) return null;
    return { kind: kind as PendingKind, returnTo: isAppPath(returnTo) ? returnTo : '/' };
  } catch {
    return null;
  }
}

/**
 * Where to go once login has succeeded. The intent's own `returnTo`, except that a person with no team who is not the Admin lands on the
 * no-team page (STORY-054: the board works as for a guest, he is told to ask a team admin for an invitation, Save to a team is unavailable).
 */
export function resumeTarget(intent: PendingIntent | null, access: { readonly teams: number; readonly admin: boolean }): string {
  const to = intent?.returnTo ?? '/';
  return to === '/' && access.teams === 0 && !access.admin ? '/teams' : to;
}
