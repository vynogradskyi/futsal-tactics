import { err } from '@/core/ports';
import type { ApiErrorCode, Result, UserId } from '@/core/ports';
import { isActiveMember, teamIsOpen } from '@/core/teams';
import type { Actor as CoreActor, MemberFact, Membership, PermissionContext } from '@/core/teams';
import type { Actor } from '../ctx';
import type { MemberDoc, TeamDoc, UserDoc } from '../model';
import { paths } from '../paths';
import type { Reader } from '../store/Store';

/**
 * Shared facts and refusals. The rules that decide WHO may do WHAT are in `can()` (core); this file only reads the facts
 * and picks the refusal code, so that nothing leaks through the choice of code:
 * - a person with no relation to the team (not an active member of an open team, not the Admin) always gets `not_found`;
 * - CONTENT endpoints answer `not_found` to everyone who may not read the thing (the Admin included), so a draft, a tactic
 *   count or the existence of a tactic never shows through a different code (admin blindness, N1, N7);
 * - a member who may see the thing but not do the action gets `forbidden`.
 */

export const coreActor = (a: Actor): CoreActor => ({ uid: a.uid, isAdmin: a.isAdmin });

export const membershipOf = (m: MemberDoc | null): Membership | undefined => (m ? { role: m.role, active: m.revokedAt === null } : undefined);

export interface TeamFacts {
  readonly team: TeamDoc | null;
  readonly member: MemberDoc | null;
}

export async function readTeamFacts(r: Reader, teamId: string, uid: UserId): Promise<TeamFacts> {
  const team = (await r.get(paths.team(teamId))) as TeamDoc | null;
  const member = team ? ((await r.get(paths.member(teamId, uid))) as MemberDoc | null) : null;
  return { team, member };
}

export const isOpenMember = (f: TeamFacts): boolean => f.team !== null && teamIsOpen(f.team) && isActiveMember(membershipOf(f.member));

/** Permission context of the team and the caller's own membership. */
export const teamContext = (f: TeamFacts): PermissionContext => ({
  team: f.team ? { status: f.team.status } : undefined,
  membership: membershipOf(f.member),
});

/** Refusal for a STRUCTURE endpoint: the Admin and open-team members know the team exists, everybody else gets `not_found`. */
export function denyStructure(actor: Actor, f: TeamFacts): Result<never> {
  if (f.team === null) return err('not_found');
  return actor.isAdmin || isOpenMember(f) ? err('forbidden') : err('not_found');
}

/** Refusal for a CONTENT endpoint: only an active member of an open team can ever learn more than `not_found`. */
export function denyContent(f: TeamFacts, allowedToKnow: boolean): Result<never> {
  return allowedToKnow && isOpenMember(f) ? err('forbidden') : err('not_found');
}

/** A removed member of an open team who writes content is told `revoked` (the no-team state), not `not_found`. */
export const isFormerMember = (f: TeamFacts): boolean => f.team !== null && f.member !== null && f.member.revokedAt !== null;

export const refuse = (code: ApiErrorCode): Result<never> => err(code);

/** Path parameters must look like our ids; anything else is a plain `not_found` before it can reach a store path. */
export const SAFE_ID = /^[A-Za-z0-9_-]{1,64}$/;

/** True when the account is marked as being deleted (read INSIDE the transaction that attaches something to it, so a write that races the deletion is refused or retried). */
export async function isDeleting(r: Reader, uid: UserId): Promise<boolean> {
  return ((await r.get(paths.user(uid))) as UserDoc | null)?.deleting === true;
}

/**
 * The facts `wouldLeaveNoTeamAdmin` needs, where a team admin whose account is being deleted does NOT count as active: he is leaving, so he cannot be
 * the admin who stays (two team admins who delete themselves at the same time, or one who leaves while the other deletes, must not empty the team).
 * Reads the user document of every active team admin of the team (inside the caller's transaction, so a parallel marking conflicts and retries).
 */
export async function liveFacts(r: Reader, members: readonly MemberDoc[]): Promise<MemberFact[]> {
  const admins = members.filter((m) => m.revokedAt === null && m.role === 'teamAdmin');
  const leaving = new Set<string>();
  for (const m of admins) if (await isDeleting(r, m.uid)) leaving.add(m.uid);
  return members.map((m) => ({ uid: m.uid, role: m.role, active: m.revokedAt === null && !leaving.has(m.uid) }));
}
