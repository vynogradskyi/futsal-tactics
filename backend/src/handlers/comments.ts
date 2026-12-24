import { err, ok } from '@/core/ports';
import type { Result } from '@/core/ports';
import { can, newEntityId, validateComment, withinQuota } from '@/core/teams';
import type { Req, UserCtx } from '../ctx';
import { toComment } from '../dto';
import type { CommentDoc, TacticDoc } from '../model';
import { toDoc } from '../model';
import { pageAll } from '../paging';
import { paths } from '../paths';
import { sanitizeMultiline } from '../sanitize';
import type { Reader } from '../store/Store';
import { coreActor, isDeleting, readTeamFacts, teamContext } from './access';
import type { TeamFacts } from './access';

const tacticCtx = (f: TeamFacts, t: TacticDoc | null) => ({ ...teamContext(f), tactic: t ? { authorUid: t.authorUid, visibility: t.visibility } : undefined });

const readTacticDoc = async (r: Reader, teamId: string, id: string): Promise<TacticDoc | null> => (await r.get(paths.tactic(teamId, id))) as TacticDoc | null;

/** Refusal when the thread cannot be used: an unreadable tactic is `not_found`; my own draft (readable, not shared) is `forbidden`. */
function noThread(actor: UserCtx['actor'], f: TeamFacts, t: TacticDoc | null): Result<never> {
  return can(coreActor(actor), 'tactic.read', tacticCtx(f, t)) ? err('forbidden') : err('not_found');
}

/** POST: shared tactics only, plain text up to 500 characters; rate limited per user. */
export async function commentsAdd(ctx: UserCtx, req: Req): Promise<Result<unknown>> {
  const teamId = req.params['teamId']!;
  const tacticId = req.params['tacticId']!;
  const clean = sanitizeMultiline((req.body as { body: string }).body);
  const v = clean === null ? null : validateComment(clean);
  if (v === null || !v.ok) return err('invalid');
  const id = newEntityId('com', ctx.rand);
  return ctx.store.runTransaction(async (tx) => {
    const f = await readTeamFacts(tx, teamId, ctx.uid);
    const t = await readTacticDoc(tx, teamId, tacticId);
    if (await isDeleting(tx, ctx.uid)) return err('account_deleting'); // a comment that races the deletion creates nothing
    if (!can(coreActor(ctx.actor), 'comment.create', tacticCtx(f, t))) return noThread(ctx.actor, f, t);
    // The count lives on the tactic (STORY-140). A tactic saved before counters existed is recounted once, here (paged, keys only matter).
    // Self-heal: a stored count that would refuse (a delete of the tactic that stopped half way leaves the count above the real number)
    // or fill the last place is checked against the comments themselves; a correction is written even when the add is then refused.
    let count = typeof t!.commentCount === 'number' ? t!.commentCount : (await pageAll(tx, paths.comments(teamId, tacticId))).length;
    let corrected = typeof t!.commentCount !== 'number';
    if (!corrected && !withinQuota('commentsPerTactic', count + 1)) {
      const real = (await pageAll(tx, paths.comments(teamId, tacticId))).length;
      if (real !== count) {
        count = real;
        corrected = true;
      }
    }
    if (!withinQuota('commentsPerTactic', count)) {
      if (corrected) await tx.update(paths.tactic(teamId, tacticId), { commentCount: count });
      return err('quota');
    }
    const doc: CommentDoc = { id, tacticId, authorUid: ctx.uid, body: v.value, createdAt: ctx.clock.now(), version: 1 };
    await tx.set(paths.comment(teamId, tacticId, id), toDoc(doc));
    await tx.update(paths.tactic(teamId, tacticId), { commentCount: count + 1 });
    return ok(toComment(doc));
  });
}

/** GET: oldest first. */
export async function commentsList(ctx: UserCtx, req: Req): Promise<Result<unknown>> {
  const teamId = req.params['teamId']!;
  const tacticId = req.params['tacticId']!;
  const f = await readTeamFacts(ctx.store, teamId, ctx.uid);
  const t = await readTacticDoc(ctx.store, teamId, tacticId);
  if (!can(coreActor(ctx.actor), 'comment.read', tacticCtx(f, t))) return noThread(ctx.actor, f, t);
  const docs = await ctx.store.query(paths.comments(teamId, tacticId), { orderBy: { field: 'createdAt' } });
  return ok(docs.map((d) => toComment(d.data as unknown as CommentDoc)));
}

/**
 * PATCH (STORY-066, PM ruling 5): edit the body of a comment. The AUTHOR only (`can('comment.update')`): a team admin may delete but never
 * edit, a former member's comment has no author, the Admin has no right. The same sanitising as a new comment (1 to 500 characters, empty is
 * refused: delete it instead). No time window, no history; the version goes up by one and `editedAt` is set. `expectedVersion` must match
 * the stored version (a comment from before editing counts as 1): a mismatch is `invalid` (the text was checked first, so the client reads
 * it as "changed elsewhere", as for tactics). The same text again changes nothing (no version, no mark). The tactic is not touched.
 */
export async function commentsUpdate(ctx: UserCtx, req: Req): Promise<Result<unknown>> {
  const teamId = req.params['teamId']!;
  const tacticId = req.params['tacticId']!;
  const body = req.body as { body: string; expectedVersion: number };
  const clean = sanitizeMultiline(body.body);
  const v = clean === null ? null : validateComment(clean);
  if (v === null || !v.ok) return err('invalid');
  return ctx.store.runTransaction(async (tx) => {
    const f = await readTeamFacts(tx, teamId, ctx.uid);
    const t = await readTacticDoc(tx, teamId, tacticId);
    const c = (await tx.get(paths.comment(teamId, tacticId, req.params['commentId']!))) as CommentDoc | null;
    if (!can(coreActor(ctx.actor), 'comment.read', tacticCtx(f, t))) return noThread(ctx.actor, f, t);
    if (c === null) return err('not_found');
    if (!can(coreActor(ctx.actor), 'comment.update', { ...tacticCtx(f, t), comment: { authorUid: c.authorUid } })) return err('forbidden');
    const version = c.version ?? 1;
    if (version !== body.expectedVersion) return err('invalid');
    if (c.body === v.value) return ok(toComment(c));
    const doc: CommentDoc = { ...c, body: v.value, version: version + 1, editedAt: ctx.clock.now() };
    await tx.set(paths.comment(teamId, tacticId, c.id), toDoc(doc));
    return ok(toComment(doc));
  });
}

/** DELETE: the comment's author or a team admin of that team (N41); the tactic is never touched. */
export async function commentsDelete(ctx: UserCtx, req: Req): Promise<Result<unknown>> {
  const teamId = req.params['teamId']!;
  const tacticId = req.params['tacticId']!;
  return ctx.store.runTransaction(async (tx) => {
    const f = await readTeamFacts(tx, teamId, ctx.uid);
    const t = await readTacticDoc(tx, teamId, tacticId);
    const c = (await tx.get(paths.comment(teamId, tacticId, req.params['commentId']!))) as CommentDoc | null;
    if (!can(coreActor(ctx.actor), 'comment.read', tacticCtx(f, t))) return noThread(ctx.actor, f, t);
    if (c === null) return err('not_found');
    if (!can(coreActor(ctx.actor), 'comment.delete', { ...tacticCtx(f, t), comment: { authorUid: c.authorUid } })) return err('forbidden');
    await tx.delete(paths.comment(teamId, tacticId, c.id));
    // An absent count (a tactic from before counters) stays absent: the next comment recounts from the data.
    if (typeof t!.commentCount === 'number') await tx.update(paths.tactic(teamId, tacticId), { commentCount: Math.max(0, t!.commentCount - 1) });
    return ok({});
  });
}
