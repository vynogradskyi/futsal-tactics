import { err, ok } from '@/core/ports';
import type { Result, TeamId, UserId } from '@/core/ports';
import { writeAudit } from '../audit';
import type { Ctx } from '../ctx';
import { teamNameKey } from './names';
import type { InviteDoc, MemberDoc, TeamDoc, UserDoc } from '../model';
import { paths } from '../paths';
import type { QueryDoc } from '../store/Store';

/**
 * Team delete cascade (docs/04 6.6, N10). Idempotent and resumable: the team stays `deleting` (closed to every member at once)
 * until everything below it is gone, and the team document is deleted LAST together with the final audit record. Repeating the
 * call after a failure at any step finishes the job; a crash leaves a closed, half-empty team, never an open one.
 *
 * Order: (1) mark `deleting`; (2) invitations and their index entries; (3) tactics with their comments; (4) members, with the
 * `users.teamIds` mirror of each; (5) earlier audit records of the team; (6) team document, the unique-name entry and the
 * `teamDelete` audit record in one transaction. Every loop handles at most `config.batchSize` documents per round.
 */

const more = (docs: readonly QueryDoc[]): boolean => docs.length > 0;

export async function deleteTeamCascade(ctx: Ctx, teamId: TeamId, byUid: UserId): Promise<Result<void>> {
  const { store } = ctx;
  const size = ctx.config.batchSize;

  // 1. close the team at once
  const marked = await store.runTransaction(async (tx) => {
    const team = (await tx.get(paths.team(teamId))) as TeamDoc | null;
    if (!team) return false;
    if (team.status !== 'deleting') await tx.update(paths.team(teamId), { status: 'deleting' });
    return true;
  });
  if (!marked) return err('not_found');

  // 2. invitations and the token index (the index entry of an unused invitation would otherwise outlive the team)
  for (;;) {
    const batch = await store.query(paths.invites(teamId), { limit: size });
    if (!more(batch)) break;
    for (const d of batch) {
      const hash = (d.data as unknown as InviteDoc).tokenHash;
      if (typeof hash === 'string') await store.delete(paths.inviteIndex(hash));
      await store.recursiveDelete(d.path);
    }
  }

  // 3. tactics, each with its comments
  for (;;) {
    const batch = await store.query(paths.tactics(teamId), { limit: size });
    if (!more(batch)) break;
    for (const d of batch) await store.recursiveDelete(d.path);
  }

  // 4. members: the mirror of each member and his member document go in one transaction, so a half-done batch resumes cleanly
  for (;;) {
    const batch = await store.query(paths.members(teamId), { limit: size });
    if (!more(batch)) break;
    await store.runTransaction(async (tx) => {
      const users = await Promise.all(batch.map((m) => tx.get(paths.user((m.data as unknown as MemberDoc).uid))));
      for (const u of users as unknown as Array<UserDoc | null>) {
        if (u) await tx.update(paths.user(u.uid), { teamIds: u.teamIds.filter((t) => t !== teamId) });
      }
      for (const m of batch) await tx.delete(m.path);
    });
  }

  // 5. earlier audit records of this team (opaque ids only, but they are team data)
  for (;;) {
    const batch = await store.query(paths.auditAll, { where: [{ field: 'teamId', op: '==', value: teamId }], limit: size });
    if (!more(batch)) break;
    for (const d of batch) await store.delete(d.path);
  }

  // 6. the team document last, with the name entry and the final audit record (who, which team, when; no names, no counts of content)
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
