import { errWith, err, ok } from '@/core/ports';
import type { Result, UserId } from '@/core/ports';
import type { InvitationRecord } from '@/core/teams';
import { writeAccountDeleteAudit } from '../audit';
import type { Ctx, Req, UserCtx } from '../ctx';
import { toDoc } from '../model';
import type { MemberDoc, ProfileDoc, TeamDoc, TelegramIndexDoc, UserDoc } from '../model';
import { pageAll } from '../paging';
import { paths } from '../paths';
import { liveFacts } from './access';
import { RetryLater, deadlineOf, drain } from './drain';
import { anonymiseFormerMember, revokeMembership } from './members';

/**
 * DELETE /account: the person deletes his own account (STORY-043, 080, 081; PM rulings 2 and 24.12.2026). One call does it all; it is RESUMABLE.
 *
 *  1. One transaction: refuse (`invalid`, naming the teams only he administers) when he is the only team admin who is not leaving himself of a team, or
 *     the last platform Admin who is not leaving; otherwise mark the account `deleting` (with the choice about content, and the teams still to leave).
 *     The check reads the user document of every other admin, so two admins who delete themselves at the same moment conflict and one of them sees the
 *     other's marker (the second is refused). The ACCESS RECORD STAYS ENABLED: the platform's token gate must let a retry through; the `deleting`
 *     mark does the refusing (`loadActor`, login): every other route answers `account_deleting` (HTTP 409, which the live client reads as `invalid`).
 *  2. Per team, in one small transaction each: revoke the membership (re-checking that a team admin does not leave the team without an admin who stays;
 *     if it would, the deletion is called off and the mark removed). Then per team: the anonymising pass (shared tactics and comments stay as
 *     "Former member", drafts are deleted) or, with `deleteContent`, deletion of his shared tactics and comments (also under other people's tactics);
 *     then his invitations and his member tombstone are removed. A team that is itself being deleted is left to its own cascade.
 *  3. The idempotency records (`users/{uid}/idem`) are deleted recursively (new ones are refused while the mark stands).
 *  4. One last transaction verifies that no team is attached any more (a join that raced the mark sends the call back to step 2), then deletes the
 *     Telegram index entry, the profile, the access record (the platform's gate refuses every token from here) and the user document, and writes the
 *     one `accountDelete` audit record. The user document goes LAST, so a call that stopped earlier can be repeated and continues.
 *  5. The platform hook `eraseAuthUser` removes the sign-in (absent in fake mode).
 *
 * A call that runs out of time or hits a store error stops with the usual retryable 503; the repeat continues. A login of a deleting account issues no
 * session, resumes the same work within its deadline and answers `account_deleting` (`resumeDeletion`). A repeat after step 4 meets a missing account
 * (`revoked`); the client treats that as done.
 *
 * What may remain afterwards (PM ruling 24.12.2026): only the opaque id, in tombstones of teams he left earlier, in `createdBy` and `usedBy` of
 * invitations, and in audit records. Never a name, an avatar, a Telegram id or content.
 */

/** What stands in the `usedBy` of an invitation this person accepted in a team he is leaving now: the field marks the invitation as used, so it cannot simply be removed. */
const DELETED_USER = 'u_deleted' as UserId;
/** A join that races the deletion sends the call back to step 2; this many times, then the call stops with a retryable 503. */
const MAX_ROUNDS = 5;

export const accountDelete = (ctx: UserCtx, req: Req): Promise<Result<unknown>> => deleteAccount(ctx, ctx.uid, (req.body as { deleteContent?: boolean }).deleteContent === true);

/**
 * A login that resolved to an account being deleted: carries the same deletion on within the deadline of this call (the person proves who he is with
 * Telegram, so no token is needed). The choice about content is the one stored. A call that runs out of time is not an error here: the deletion goes
 * on with the next login or call. Whatever happens, the login itself answers `account_deleting` and issues no session.
 */
export async function resumeDeletion(ctx: Ctx, uid: UserId): Promise<void> {
  try {
    await deleteAccount(ctx, uid, false);
  } catch (e) {
    if (!(e instanceof RetryLater)) throw e;
  }
}

async function deleteAccount(ctx: Ctx, uid: UserId, asked: boolean): Promise<Result<unknown>> {
  const { store } = ctx;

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
      if (mine && mine.revokedAt === null && mine.role === 'teamAdmin' && !(await staysAfter(tx, members, uid))) blocking.push({ id: team.id, name: team.name });
    }
    if (blocking.length > 0) return errWith('invalid', { blockingTeams: blocking });
    if (user.isAdmin) {
      // Count only Admins who are not deleting themselves; every one of them is READ here, so two Admins who delete at once conflict and one retries.
      const admins = await tx.query(paths.users, { where: [{ field: 'isAdmin', op: '==', value: true }], limit: 50 });
      if (admins.filter((a) => a.id !== uid && a.data['deleting'] !== true).length === 0) return errWith('invalid', { lastAdmin: true });
    }
    await tx.update(paths.user(uid), toDoc({ deleting: true, deleteContent: asked, deletingTeams: [...user.teamIds], affectedTeams: [...user.teamIds] }));
    return ok({ deleteContent: asked });
  });
  if (!started.ok) return started;
  const deleteContent = started.value.deleteContent;

  for (let round = 0; round < MAX_ROUNDS; round++) {
    // 2a. leave every team: one small transaction per team, so access to all of them is cut before any slow work
    const user = (await store.get(paths.user(uid))) as UserDoc | null;
    const teamIds = user?.deletingTeams ?? [];
    for (const teamId of teamIds) {
      const blocked = await revokeOne(ctx, uid, teamId);
      if (blocked !== null) return calledOff(ctx, uid, blocked);
    }
    // 2b. what is left of him in each team
    for (const teamId of teamIds) {
      await cleanTeam(ctx, uid, teamId, deleteContent);
      await store.runTransaction(async (tx) => {
        const u = (await tx.get(paths.user(uid))) as UserDoc | null;
        if (u) await tx.update(paths.user(uid), { deletingTeams: (u.deletingTeams ?? []).filter((t) => t !== teamId) });
      });
    }

    // 3. the idempotency records
    deadlineOf(ctx).check('idem');
    await store.recursiveDelete(paths.idemAll(uid));

    // 4. the last transaction (or back to step 2 when a team is attached again)
    const finished = await store.runTransaction(async (tx) => {
      const u = (await tx.get(paths.user(uid))) as UserDoc | null;
      // A team that is gone or being deleted does not count: its own cascade clears the entry (and skips an account that no longer exists).
      const teams = u ? await Promise.all(u.teamIds.map((id) => tx.get(paths.team(id)))) : [];
      const attached = u ? u.teamIds.filter((_, i) => (teams[i] as unknown as TeamDoc | null)?.status === 'active') : [];
      if (u && attached.length > 0) {
        await tx.update(paths.user(uid), toDoc({ deletingTeams: attached, affectedTeams: [...new Set([...(u.affectedTeams ?? []), ...attached])] }));
        return false;
      }
      const profile = (await tx.get(paths.profile(uid))) as ProfileDoc | null;
      const index = profile ? ((await tx.get(paths.telegramIndex(profile.telegramId))) as TelegramIndexDoc | null) : null;
      if (profile && index && index.uid === uid) await tx.delete(paths.telegramIndex(profile.telegramId));
      if (profile) await tx.delete(paths.profile(uid));
      await tx.delete(paths.access(uid));
      if (u) {
        await tx.delete(paths.user(uid));
        await writeAccountDeleteAudit(tx, ctx, { uid, teamIds: [...(u.affectedTeams ?? [])], contentDeleted: deleteContent });
      }
      return true;
    });
    if (finished) {
      // 5. the platform sign-in (after the data); a failure leaves an orphan sign-in with no futsal data: reported without any id, swept by the platform (docs/09)
      try {
        await ctx.eraseAuthUser?.(uid);
      } catch {
        ctx.logEvent?.('erase_auth_user_failed');
      }
      return ok({});
    }
  }
  throw new RetryLater('account');
}

/** Will a team admin of this team stay once `uid` has gone? Another active team admin who is not deleting his own account counts; nobody else does. */
async function staysAfter(r: Parameters<typeof liveFacts>[0], members: readonly MemberDoc[], uid: UserId): Promise<boolean> {
  return (await liveFacts(r, members)).some((f) => f.active && f.role === 'teamAdmin' && f.uid !== uid);
}

/** Revokes the membership of one team in one transaction. Returns the team (id, name) when he must not leave it, null otherwise (also when there is nothing to do). */
async function revokeOne(ctx: Ctx, uid: UserId, teamId: string): Promise<{ id: string; name: string } | null> {
  return ctx.store.runTransaction(async (tx) => {
    const team = (await tx.get(paths.team(teamId))) as TeamDoc | null;
    if (!team || team.status !== 'active') return null; // gone, or being deleted: its own cascade removes everything
    const member = (await tx.get(paths.member(teamId, uid))) as MemberDoc | null;
    if (!member || member.revokedAt !== null) return null; // nothing to revoke (a call that stopped later did it)
    const members = (await pageAll(tx, paths.members(teamId))).map((d) => d.data as unknown as MemberDoc);
    // Re-checked here, in the transaction that leaves: the admin who was to stay may have gone since the first check.
    if (member.role === 'teamAdmin' && !(await staysAfter(tx, members, uid))) return { id: team.id, name: team.name };
    await revokeMembership(ctx, tx, team, members, member, null, uid);
    return null;
  });
}

/**
 * The deletion cannot go on (a team would be left with no team admin): it is called off, the mark is removed and the person is told which team
 * (`invalid` with `blockingTeams`, as at the start). Teams already left stay left; their pending cleanup is finished here as for a normal leave.
 */
async function calledOff(ctx: Ctx, uid: UserId, team: { id: string; name: string }): Promise<Result<never>> {
  const { store } = ctx;
  const user = (await store.get(paths.user(uid))) as UserDoc | null;
  for (const teamId of user?.affectedTeams ?? []) {
    if (teamId === team.id) continue;
    const member = (await store.get(paths.member(teamId, uid))) as MemberDoc | null;
    if (member !== null && member.revokedAt !== null && member.cleanupPending === true) {
      try {
        await anonymiseFormerMember(ctx, teamId, uid);
      } catch (e) {
        if (!(e instanceof RetryLater)) throw e; // left pending: the person can finish it with the normal leave call
      }
    }
  }
  await store.runTransaction(async (tx) => {
    const u = (await tx.get(paths.user(uid))) as UserDoc | null;
    if (!u) return;
    // The same document without the deletion fields (a `set`, so the fields are really removed).
    await tx.set(paths.user(uid), toDoc({ ...u, deleting: undefined, deleteContent: undefined, deletingTeams: undefined, affectedTeams: undefined }));
  });
  return errWith('invalid', { blockingTeams: [team] });
}

/** After the revocation: his content in the team, his invitations, his mark on the invitations he accepted, his tombstone. */
async function cleanTeam(ctx: Ctx, uid: UserId, teamId: string, deleteContent: boolean): Promise<void> {
  const { store } = ctx;
  const size = Math.max(1, ctx.config.batchSize);
  const deadline = deadlineOf(ctx);
  const team = (await store.get(paths.team(teamId))) as TeamDoc | null;
  if (!team || team.status !== 'active') return;
  const member = (await store.get(paths.member(teamId, uid))) as MemberDoc | null;
  if (!member || member.revokedAt === null) return; // finished by a call that stopped later (or never his)

  await anonymiseFormerMember(ctx, teamId, uid, deleteContent ? 'delete' : 'anonymise');

  // his invitations (all of them: no record of a team he leaves now keeps his id) and his mark on the invitations he accepted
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
      // Read again: an invitation pruned meanwhile is gone (an update of a missing document would fail the whole transaction).
      const live: string[] = [];
      for (const d of batch) if (((await tx.get(d.path)) as { usedBy?: unknown } | null)?.usedBy === uid) live.push(d.path);
      for (const p of live) await tx.update(p, { usedBy: DELETED_USER });
    });
  });
  // the tombstone of the membership holds his id: gone with the rest (the team's member count and admin list were set when it was revoked)
  await store.delete(paths.member(teamId, uid));
}
