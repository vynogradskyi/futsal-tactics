import { err, ok } from '@/core/ports';
import type { Result, TeamId, UserId } from '@/core/ports';
import { writeAudit } from '../audit';
import type { Ctx } from '../ctx';
import { teamNameKey } from './names';
import type { InviteDoc, MemberDoc, TeamDoc, UserDoc } from '../model';
import { paths } from '../paths';
import { deadlineOf, deleteInBatches, drain } from './drain';

/**
 * Team delete cascade (docs/04 6.6, N10). Idempotent and resumable: the team stays `deleting` (closed to every member at once)
 * until everything below it is gone, and the team document is deleted LAST together with the final audit record. Repeating the
 * call after a failure at any step finishes the job; a crash leaves a closed, half-empty team, never an open one.
 *
 * Order: (1) mark `deleting`; (2) invitations and their index entries; (3) tactics with their comments; (4) members, with the
 * `users.teamIds` mirror of each; (5) earlier audit records of the team; (6) team document, the unique-name entry and the
 * `teamDelete` audit record in one transaction. Every loop handles at most `config.batchSize` documents per round (plain deletes
 * of one round go in one transaction of at most that many writes; a round that writes two documents per item takes half as many
 * items), and the whole call stops with a retryable `RetryLater` (503 at the router) after `config.deadlineMs`; the team stays
 * `deleting` and a repeated `DELETE /teams/:id` continues where this one stopped. A big team is therefore deleted by a few calls,
 * never by one call that outlives the request timeout (STORY-140).
 */

/** Tactics whose comments are removed at the same time (each is a few round trips). */
const PARALLEL = 20;


export async function deleteTeamCascade(ctx: Ctx, teamId: TeamId, byUid: UserId): Promise<Result<void>> {
  const { store } = ctx;
  const size = Math.max(1, ctx.config.batchSize);
  const half = Math.max(1, Math.floor(size / 2));
  const deadline = deadlineOf(ctx);

  // 1. close the team at once
  const marked = await store.runTransaction(async (tx) => {
    const team = (await tx.get(paths.team(teamId))) as TeamDoc | null;
    if (!team) return false;
    if (team.status !== 'deleting') await tx.update(paths.team(teamId), { status: 'deleting' });
    return true;
  });
  if (!marked) return err('not_found');

  // 2. invitations and the token index (the index entry of an unused invitation would otherwise outlive the team)
  await drain(store, paths.invites(teamId), { size: half, deadline, what: 'invitations' }, async (batch) => {
    const index = batch.map((d) => (d.data as unknown as InviteDoc).tokenHash).filter((h): h is string => typeof h === 'string').map((h) => paths.inviteIndex(h));
    await deleteInBatches(store, index, size, deadline, 'invitations');
    await deleteInBatches(store, batch.map((d) => d.path), size, deadline, 'invitations');
  });

  // 3. tactics, each with its comments (comments first, so a tactic is never removed while its comments could still be found through it)
  await drain(store, paths.tactics(teamId), { size, deadline, what: 'tactics' }, async (batch) => {
    for (let i = 0; i < batch.length; i += PARALLEL) {
      deadline.check('tactics');
      await Promise.all(batch.slice(i, i + PARALLEL).map((d) => store.recursiveDelete(paths.comments(teamId, d.id))));
    }
    await deleteInBatches(store, batch.map((d) => d.path), size, deadline, 'tactics');
  });

  // 4. members: the mirror of each member and his member document go in one transaction (two writes each), so a half-done batch resumes cleanly
  await drain(store, paths.members(teamId), { size: half, deadline, what: 'members' }, async (batch) => {
    await store.runTransaction(async (tx) => {
      const users = await Promise.all(batch.map((m) => tx.get(paths.user((m.data as unknown as MemberDoc).uid))));
      for (const u of users as unknown as Array<UserDoc | null>) {
        if (u) await tx.update(paths.user(u.uid), { teamIds: u.teamIds.filter((t) => t !== teamId) });
      }
      for (const m of batch) await tx.delete(m.path);
    });
  });

  // 5. earlier audit records of this team (opaque ids only, but they are team data)
  await drain(store, paths.auditAll, { where: [{ field: 'teamId', op: '==', value: teamId }], size, deadline, what: 'audit' }, async (batch) => {
    await deleteInBatches(store, batch.map((d) => d.path), size, deadline, 'audit');
  });

  // 5b. the team's bookkeeping (counters, `meta`)
  deadline.check('meta');
  await store.recursiveDelete(paths.teamMeta(teamId));

  // 6. the team document last, with the name entry and the final audit record (who, which team, when; no names, no counts of content)
  deadline.check('team');
  await store.runTransaction(async (tx) => {
    const team = (await tx.get(paths.team(teamId))) as TeamDoc | null;
    if (!team) return;
    const key = await teamNameKey(ctx.hasher, team.name);
    await tx.delete(paths.team(teamId));
    await tx.delete(paths.teamName(key));
    await writeAudit(tx, ctx, { op: 'teamDelete', teamId, byUid });
  });
  return ok(undefined);
}
