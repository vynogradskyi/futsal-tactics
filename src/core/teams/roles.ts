import type { TeamId, TeamRole, TeamStatus, TacticVisibility, UserId } from '@/core/ports';

/**
 * Roles (docs/04 6, docs/03 5.6). Three levels: the platform Admin, a Team admin and a Player of ONE team. A user may hold
 * several at once: `isAdmin` is the platform level; the team roles are per team (a Team admin of A is nothing in B).
 * The Admin level never carries a right over team content (admin blindness); only a team role does.
 */
export interface Actor {
  readonly uid: UserId;
  readonly isAdmin: boolean;
}

/** The actor's membership of the team the action is about. Absent or `active: false` (revoked) = not a member. */
export interface Membership {
  readonly role: TeamRole;
  readonly active: boolean;
}

export interface TeamFacts {
  readonly status: TeamStatus;
}

export const isTeamAdmin = (m: Membership | undefined): boolean => m !== undefined && m.active && m.role === 'teamAdmin';
export const isActiveMember = (m: Membership | undefined): boolean => m !== undefined && m.active;

/** A team in `deleting` is closed to every member at once (docs/04 6.6, delete cascade). */
export const teamIsOpen = (t: TeamFacts | undefined): boolean => t !== undefined && t.status === 'active';

/** Plain re-exports so the callers need one import for the vocabulary. */
export type { TeamId, TeamRole, TeamStatus, TacticVisibility, UserId };
