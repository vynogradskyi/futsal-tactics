import { errWith, err, ok } from '@/core/ports';
import type { Result, UserId } from '@/core/ports';
import { wouldLeaveNoTeamAdmin } from '@/core/teams';
import type { InvitationRecord, MemberFact } from '@/core/teams';
import { writeAccountDeleteAudit } from '../audit';
import type { Req, UserCtx } from '../ctx';
import { toDoc } from '../model';
import type { AccessDoc, MemberDoc, ProfileDoc, TeamDoc, TelegramIndexDoc, UserDoc } from '../model';
import { pageAll } from '../paging';
import { paths } from '../paths';
import { deadlineOf, drain } from './drain';
import { anonymiseFormerMember, revokeMembership } from './members';

/**
 * DELETE /account: the person deletes his own account (STORY-043, 080, 081; PM ruling 2). One call does it all; it is RESUMABLE.
 *
 *  1. One transaction: refuse (`invalid`, naming the teams only he administers) when he is the only team admin of a team or the last platform
 *     Admin; otherwise mark the account `deleting` (with the choice about content, and the teams still to leave) and disable its access record.
 *     From here every other route answers `revoked` (`loadActor`); the platform stops the token within its cache time.
 *  2. Per team: revoke the membership (no per-team audit record), then either the anonymising pass (shared tactics and comments stay as "Former
 *     member", drafts are deleted) or, with `deleteContent`, deletion of his shared tactics and comments (also under other people's tactics);
 *     then his invitations and his member tombstone are removed. A team that is itself being deleted is left to its own cascade.
 *  3. The idempotency records (`users/{uid}/idem`) are deleted recursively.
 *  4. One last transaction deletes the Telegram index entry, the profile, the access record and the user document, and writes the one
 *     `accountDelete` audit record (opaque id, time, team ids, content flag). The user document goes LAST, so a call that stopped earlier can
 *     be repeated by the same (still marked) account and continues; after step 4 nothing of the person is left except that record.
 *  5. The platform hook `eraseAuthUser` removes the sign-in (absent in fake mode).
 *
 * A call that runs out of time or hits a store error stops with the usual retryable 503; the repeat continues. A repeat after step 4 meets a
 * missing account (`revoked`); the client treats that as done.
 */
const factsOf = (members: readonly MemberDoc[]): MemberFact[] => members.map((m) => ({ uid: m.uid, role: m.role, active: m.revokedAt === null }));

/** What stands in the `usedBy` of an invitation this person accepted: the field marks the invitation as used, so it cannot simply be removed. */
const DELETED_USER = 'u_deleted' as UserId;

export async function accountDelete(ctx: UserCtx, req: Req): Promise<Result<unknown>> {
  const uid = ctx.uid;
  const { store } = ctx;
  const asked = (req.body as { deleteContent?: boolean }).deleteContent === true;

  // 1. check and mark
  const started = await store.runTransaction(async (tx) => {
    const user = (await tx.get(paths.user(uid))) as UserDoc | null;
    if (!user) return err('revoked');
    if (user.deleting === true) return ok({ deleteContent: user.deleteContent === true });
    const teams = await Promise.all(user.teamIds.map((id) => tx.get(paths.team(id))));
    const blocking: { id: string; name: string }[] = [];
    for (let i = 0; i < user.teamIds.length; i++) {
      const team = teams[i] as unknown as TeamDoc | null;
      if (!team || team.status !== 'active') continue;
      const members = (await pageAll(tx, paths.members(team.id))).map((d) => d.data as unknown as MemberDoc);
      const mine = members.find((m) => m.uid === uid);
      if (mine && mine.revokedAt === null && mine.role === 'teamAdmin' && wouldLeaveNoTeamAdmin(factsOf(members), uid)) blocking.push({ id: team.id, name: team.name });
    }
    if (blocking.length > 0) return errWith('invalid', { blockingTeams: blocking });
    if (user.isAdmin) {
      const admins = await tx.query(paths.users, { where: [{ field: 'isAdmin', op: '==', value: true }], limit: 2 });
      if (admins.filter((a) => a.id !== uid).length === 0) return errWith('invalid', { lastAdmin: true });
    }
    const access = (await tx.get(paths.access(uid))) as AccessDoc | null;
    await tx.update(paths.user(uid), toDoc({ deleting: true, deleteContent: asked, deletingTeams: [...user.teamIds], affectedTeams: [...user.teamIds] }));
    if (access) await tx.update(paths.access(uid), { enabled: false });
    return ok({ deleteContent: asked });
  });
  if (!started.ok) return started;
  const deleteContent = started.value.deleteContent;

  // 2. every team still to leave
  const user = (await store.get(paths.user(uid))) as UserDoc | null;
  for (const teamId of user?.deletingTeams ?? []) {
    await leaveTeam(ctx, teamId, deleteContent);
    await store.runTransaction(async (tx) => {
      const u = (await tx.get(paths.user(uid))) as UserDoc | null;
      if (u) await tx.update(paths.user(uid), { deletingTeams: (u.deletingTeams ?? []).filter((t) => t !== teamId) });
    });
  }

  // 3. the idempotency records
  deadlineOf(ctx).check('idem');
  await store.recursiveDelete(paths.idemAll(uid));

  // 4. the last transaction: index entry, profile, access, user document, and the audit record
  await store.runTransaction(async (tx) => {
    const u = (await tx.get(paths.user(uid))) as UserDoc | null;
    const profile = (await tx.get(paths.profile(uid))) as ProfileDoc | null;
    const index = profile ? ((await tx.get(paths.telegramIndex(profile.telegramId))) as TelegramIndexDoc | null) : null;
    if (profile && index && index.uid === uid) await tx.delete(paths.telegramIndex(profile.telegramId));
    if (profile) await tx.delete(paths.profile(uid));
    await tx.delete(paths.access(uid));
    if (u) {
      await tx.delete(paths.user(uid));
      await writeAccountDeleteAudit(tx, ctx, { uid, teamIds: [...(u.affectedTeams ?? [])], contentDeleted: deleteContent });
    }
  });

  // 5. the platform sign-in (after the data: the person can no longer resume anyway); a failure leaves an orphan sign-in with no futsal data
  try {
    await ctx.eraseAuthUser?.(uid);
  } catch {
    /* swallowed on purpose: nothing of the person is left on our side; the platform sweeps sign-ins without an access record */
  }
  return ok({});
}

async function leaveTeam(ctx: UserCtx, teamId: string, deleteContent: boolean): Promise<void> {
  const { store, uid } = ctx;
  const size = Math.max(1, ctx.config.batchSize);
  const deadline = deadlineOf(ctx);
  // revoke (a no-op when the membership was already revoked by a call that stopped later, or when the team is gone or being deleted)
  const state = await store.runTransaction(async (tx) => {
    const team = (await tx.get(paths.team(teamId))) as TeamDoc | null;
    if (!team || team.status !== 'active') return 'skip' as const;
    const member = (await tx.get(paths.member(teamId, uid))) as MemberDoc | null;
    if (!member) return 'skip' as const;
    if (member.revokedAt === null) {
      const members = (await pageAll(tx, paths.members(teamId))).map((d) => d.data as unknown as MemberDoc);
      await revokeMembership(ctx, tx, team, members, member, null, uid);
    }
    return 'revoked' as const;
  });
  if (state === 'skip') return;

  await anonymiseFormerMember(ctx, teamId, uid, deleteContent ? 'delete' : 'anonymise');

  // his invitations (all of them: no record of the team keeps his id) and his mark on the invitations he accepted
  await drain(store, paths.invites(teamId), { where: [{ field: 'createdBy', op: '==', value: uid }], size: Math.max(1, Math.floor(size / 2)), deadline, what: 'invitations' }, async (batch) => {
    await store.runTransaction(async (tx) => {
      for (const d of batch) {
        const hash = (d.data as unknown as InvitationRecord).tokenHash;
        if (typeof hash === 'string') await tx.delete(paths.inviteIndex(hash));
        await tx.delete(d.path);
      }
    });
  });
  await drain(store, paths.invites(teamId), { where: [{ field: 'usedBy', op: '==', value: uid }], size, deadline, what: 'invitations' }, async (batch) => {
    await store.runTransaction(async (tx) => {
      for (const d of batch) await tx.update(d.path, { usedBy: DELETED_USER });
    });
  });
  // the tombstone of the membership holds his id: gone with the rest (the team's member count and admin list were set when it was revoked)
  await store.delete(paths.member(teamId, uid));
}
