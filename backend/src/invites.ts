import { err, ok } from '@/core/ports';
import type { InvitationCreated, Result, TeamId, TeamRole, UserId } from '@/core/ports';
import { evaluatePeek, evaluateRedeem, expiryOf, generateToken, hashToken, invitationStatus, isWellFormedToken, newEntityId, validateInvitationLabel, withinQuota } from '@/core/teams';
import type { InvitationRecord } from '@/core/teams';
import { writeAudit } from './audit';
import { toInvitation } from './dto';
import type { Env } from './env';
import { toDoc } from './model';
import type { InviteIndexDoc, MemberDoc, ProfileDoc, TeamDoc, UserDoc } from './model';
import { pageAll } from './paging';
import { paths } from './paths';
import { pruneInvites } from './prune';
import type { ServerConfig } from './config';
import type { QueryDoc, Transaction } from './store/Store';

/**
 * Invitation operations over the Store (docs/04 6.6). Only the SHA-256 hash of a token is stored and looked up
 * (`inviteIndex/{hash}`); the token itself exists in the answer of `createInvitation` and nowhere else (N20).
 *
 * AUTHORISATION IS NOT HERE: the endpoint handler (slice 3) calls `can()` first (who may create, list or revoke which role),
 * these functions then do the state work inside one transaction.
 */

const asRecord = (d: unknown): InvitationRecord => d as InvitationRecord;

/** Creates a single-use invitation valid 7 days; returns the token once. */
export async function createInvitation(env: Env, input: { teamId: TeamId; role: TeamRole; label?: string | undefined; createdBy: UserId }, config?: ServerConfig): Promise<Result<InvitationCreated>> {
  const label = validateInvitationLabel(input.label);
  if (!label.ok) return err('invalid');
  const token = generateToken(env.rand);
  const tokenHash = await hashToken(env.hasher, token);
  const now = env.clock.now();
  let read: readonly QueryDoc[] = [];
  const created = await env.store.runTransaction(async (tx) => {
    const team = (await tx.get(paths.team(input.teamId))) as TeamDoc | null;
    if (!team || team.status !== 'active') return err('not_found');
    read = await pageAll(tx, paths.invites(input.teamId));
    const existing = read.map((d) => asRecord(d.data));
    const pending = existing.filter((i) => invitationStatus(i, now) === 'pending').length;
    if (!withinQuota('pendingInvitationsPerTeam', pending)) return err('quota');

    const rec: InvitationRecord = {
      id: newEntityId('inv', env.rand),
      teamId: input.teamId,
      role: input.role,
      tokenHash,
      createdBy: input.createdBy,
      createdAt: now,
      expiresAt: expiryOf(now),
      ...(label.value !== undefined ? { label: label.value } : {}),
    };
    await tx.set(paths.invite(input.teamId, rec.id), toDoc(rec));
    await tx.set(paths.inviteIndex(tokenHash), toDoc({ teamId: input.teamId, inviteId: rec.id } satisfies InviteIndexDoc));
    await writeAudit(tx, env, { op: 'invite', teamId: input.teamId, byUid: input.createdBy });
    return ok({ invitation: toInvitation(rec, now), token });
  });
  // Lazy pruning of what the transaction read (best effort; only when the caller can say how long to keep things).
  if (created.ok && config !== undefined) await pruneInvites({ store: env.store, clock: env.clock, config }, input.teamId, read);
  return created;
}

interface Found {
  readonly invitation: InvitationRecord | null;
  readonly team: TeamDoc | null;
}

/** Hash lookup only: token -> inviteIndex -> invite -> team. A malformed token takes the same path and finds nothing. */
async function find(tx: Transaction, hasher: Env['hasher'], token: unknown): Promise<Found> {
  const wellFormed = isWellFormedToken(token);
  const hash = await hashToken(hasher, wellFormed ? token : '');
  const index = (await tx.get(paths.inviteIndex(hash))) as InviteIndexDoc | null;
  if (!wellFormed || !index) return { invitation: null, team: null };
  const inv = (await tx.get(paths.invite(index.teamId, index.inviteId))) as InvitationRecord | null;
  const team = (await tx.get(paths.team(index.teamId))) as TeamDoc | null;
  return { invitation: inv, team };
}

/** Before login: the team name for a valid invitation, one neutral refusal for everything else (N17, N37). */
export async function peekInvitation(env: Env, token: unknown): Promise<Result<{ teamName: string }>> {
  const now = env.clock.now();
  const { invitation, team } = await env.store.runTransaction((tx) => find(tx, env.hasher, token));
  return evaluatePeek(invitation, team, now).kind === 'valid' ? ok({ teamName: team!.name }) : err('invitation_unavailable');
}

/** Used by login INSIDE the transaction that may create the account: is there a currently valid invitation? Same neutral refusal. */
export async function invitationValidIn(tx: Transaction, env: Env, token: unknown): Promise<boolean> {
  const { invitation, team } = await find(tx, env.hasher, token);
  return evaluatePeek(invitation, team, env.clock.now()).kind === 'valid';
}

/**
 * Accepts an invitation as `uid` in ONE transaction (docs/04 6.6 item 3): state machine, then member document, invite
 * `usedBy`, `users.teamIds`, team summary and audit. Two people racing on one link: exactly one wins.
 */
export async function redeemInvitation(env: Env, token: unknown, uid: UserId): Promise<Result<{ teamId: TeamId }>> {
  const now = env.clock.now();
  return env.store.runTransaction(async (tx) => {
    const { invitation, team } = await find(tx, env.hasher, token);
    if (!invitation || !team) return err('invitation_unavailable');
    const teamId = invitation.teamId;
    const member = (await tx.get(paths.member(teamId, uid))) as MemberDoc | null;
    const user = (await tx.get(paths.user(uid))) as UserDoc | null;
    const profile = (await tx.get(paths.profile(uid))) as ProfileDoc | null;
    if (!user || !profile) return err('forbidden'); // no account: login with an invitation creates it first
    if (user.deleting === true) return err('account_deleting'); // a join that races the deletion must not attach him to a team again
    const members = (await pageAll(tx, paths.members(teamId))).map((d) => d.data as unknown as MemberDoc);
    const activeMembers = members.filter((m) => m.revokedAt === null);

    const outcome = evaluateRedeem({
      invitation,
      team,
      now,
      actorUid: uid,
      actorIsActiveMember: member !== null && member.revokedAt === null,
      actorTeamCount: user.teamIds.length,
    });
    switch (outcome.kind) {
      case 'unavailable':
        return err('invitation_unavailable');
      case 'quota':
        return err('quota');
      case 'already-member':
      case 'replay':
        return ok({ teamId });
      case 'join': {
        if (!withinQuota('membersPerTeam', activeMembers.length)) return err('quota');
        const joined: MemberDoc = { uid, role: outcome.role, displayName: profile.displayName, joinedAt: now, revokedAt: null };
        await tx.set(paths.member(teamId, uid), toDoc(joined));
        await tx.update(paths.invite(teamId, invitation.id), { usedBy: uid, usedAt: now });
        await tx.update(paths.user(uid), { teamIds: [...user.teamIds, teamId] });
        await tx.update(paths.team(teamId), {
          memberCount: activeMembers.length + 1,
          teamAdmins: outcome.role === 'teamAdmin' ? [...team.teamAdmins, { uid, displayName: profile.displayName }] : [...team.teamAdmins],
        });
        await writeAudit(tx, env, { op: 'accept', teamId, targetUid: uid, byUid: uid });
        return ok({ teamId });
      }
    }
  });
}

/** Revokes a pending invitation at once (the index entry goes with it). Repeating is harmless. */
export async function revokeInvitation(env: Env, teamId: TeamId, invitationId: string, byUid: UserId): Promise<Result<void>> {
  const now = env.clock.now();
  return env.store.runTransaction(async (tx) => {
    const inv = (await tx.get(paths.invite(teamId, invitationId))) as InvitationRecord | null;
    if (!inv) return err('not_found');
    if (inv.revokedAt !== undefined || inv.usedBy !== undefined) return ok(undefined);
    await tx.update(paths.invite(teamId, invitationId), { revokedAt: now });
    await tx.delete(paths.inviteIndex(inv.tokenHash));
    await writeAudit(tx, env, { op: 'revoke', teamId, byUid });
    return ok(undefined);
  });
}

