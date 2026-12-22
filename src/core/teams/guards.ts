import { config } from '@/core/config';
import type { TeamRole, UserId } from '@/core/ports';

/** The part of a member record the guards need. `active` = not revoked. */
export interface MemberFact {
  readonly uid: UserId;
  readonly role: TeamRole;
  readonly active: boolean;
}

const activeAdmins = (members: readonly MemberFact[]): readonly MemberFact[] => members.filter((m) => m.active && m.role === 'teamAdmin');

/**
 * Last team admin guard (docs/04 6.6, N13, N45, AC-S056-1): removing, demoting or leaving is refused when it would leave a
 * team without an active team admin, for everyone including the Admin. Pass the members as read INSIDE the transaction, so
 * two concurrent removals cannot both pass.
 */
export function wouldLeaveNoTeamAdmin(members: readonly MemberFact[], uid: UserId): boolean {
  const admins = activeAdmins(members);
  return admins.some((m) => m.uid === uid) && admins.length <= 1;
}

/** Cap of teams per user (N13b, N40): true when one more membership is allowed. A removal frees a slot. */
export function canJoinAnotherTeam(activeTeamCount: number): boolean {
  return activeTeamCount < config.teams.maxTeamsPerUser;
}
