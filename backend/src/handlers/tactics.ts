import { err, ok } from '@/core/ports';
import type { Result, TacticVisibility } from '@/core/ports';
import { can, newEntityId, normalizeTags, validateTactic, withinQuota } from '@/core/teams';
import type { Req, UserCtx } from '../ctx';
import { toSummary, toTactic } from '../dto';
import type { TacticDoc } from '../model';
import { toDoc } from '../model';
import { paths } from '../paths';
import { isPlainText } from '../sanitize';
import type { Reader } from '../store/Store';
import { coreActor, denyContent, isFormerMember, readTeamFacts, teamContext } from './access';
import type { TeamFacts } from './access';

const readCtx = (f: TeamFacts, t: TacticDoc | null) => ({ ...teamContext(f), tactic: t ? { authorUid: t.authorUid, visibility: t.visibility } : undefined });

/** Plain-text check of everything the contract lets through as free text: title, tags, step titles and descriptions. */
function plainContent(input: { title: string; tags: readonly string[]; content: { steps: readonly { title: string; description: string }[] } }): boolean {
  return isPlainText(input.title) && input.tags.every((t) => isPlainText(t)) && input.content.steps.every((s) => isPlainText(s.title) && isPlainText(s.description, true));
}

async function readTactic(r: Reader, teamId: string, id: string): Promise<TacticDoc | null> {
  return (await r.get(paths.tactic(teamId, id))) as TacticDoc | null;
}

/**
 * POST /teams/:teamId/tactics. Members of an open team only; the Admin has no right here (admin blindness: `not_found`).
 * The content is validated by the contract (router) and again by `validateTactic` (strict: no `from`, `after`, names or images, N42).
 */
export async function tacticsSave(ctx: UserCtx, req: Req): Promise<Result<unknown>> {
  const teamId = req.params['teamId']!;
  const v = validateTactic(req.body);
  if (!v.ok || !plainContent(v.value)) return err('invalid');
  const input = v.value;
  const id = newEntityId('tac', ctx.rand);
  return ctx.store.runTransaction(async (tx) => {
    const f = await readTeamFacts(tx, teamId, ctx.uid);
    if (isFormerMember(f) && f.team!.status === 'active') return err('revoked');
    if (!can(coreActor(ctx.actor), 'tactic.create', teamContext(f))) return err('not_found');
    const all = await tx.query(paths.tactics(teamId));
    if (!withinQuota('tacticsPerTeam', all.length)) return err('quota');
    if (!withinQuota('tacticsPerAuthor', all.filter((d) => d.data['authorUid'] === ctx.uid).length)) return err('quota');
    const now = ctx.clock.now();
    const doc: TacticDoc = { id, teamId, title: input.title, tags: input.tags, visibility: input.visibility, authorUid: ctx.uid, stepCount: input.content.steps.length, version: 1, createdAt: now, updatedAt: now, content: input.content };
    await tx.set(paths.tactic(teamId, id), toDoc(doc));
    return ok(toTactic(doc));
  });
}

/** PATCH: the author only (rename, tags, visibility, step titles and descriptions, layout). `expectedVersion` guards a newer save; a mismatch is `invalid`. */
export async function tacticsUpdate(ctx: UserCtx, req: Req): Promise<Result<unknown>> {
  const teamId = req.params['teamId']!;
  const body = req.body as { input: unknown; expectedVersion: number };
  const v = validateTactic(body.input);
  if (!v.ok || !plainContent(v.value)) return err('invalid');
  const input = v.value;
  return ctx.store.runTransaction(async (tx) => {
    const f = await readTeamFacts(tx, teamId, ctx.uid);
    if (isFormerMember(f) && f.team!.status === 'active') return err('revoked');
    const cur = await readTactic(tx, teamId, req.params['tacticId']!);
    const rc = readCtx(f, cur);
    if (!can(coreActor(ctx.actor), 'tactic.read', rc)) return err('not_found');
    if (!can(coreActor(ctx.actor), 'tactic.update', rc)) return denyContent(f, true);
    if (cur!.version !== body.expectedVersion) return err('invalid');
    const doc: TacticDoc = { ...cur!, title: input.title, tags: input.tags, visibility: input.visibility, stepCount: input.content.steps.length, version: cur!.version + 1, updatedAt: ctx.clock.now(), content: input.content };
    await tx.set(paths.tactic(teamId, cur!.id), toDoc(doc));
    return ok(toTactic(doc));
  });
}

/**
 * DELETE: the author; a team admin of THIS team may delete (never edit) a former member's tactic (N8, N50). The comments go
 * with the tactic. An unreadable tactic (someone else's draft, another team's) is `not_found`.
 */
export async function tacticsDelete(ctx: UserCtx, req: Req): Promise<Result<unknown>> {
  const teamId = req.params['teamId']!;
  const id = req.params['tacticId']!;
  const verdict = await ctx.store.runTransaction(async (tx) => {
    const f = await readTeamFacts(tx, teamId, ctx.uid);
    const cur = await readTactic(tx, teamId, id);
    const rc = readCtx(f, cur);
    const canDelete = can(coreActor(ctx.actor), 'tactic.delete', rc);
    if (!canDelete) return can(coreActor(ctx.actor), 'tactic.read', rc) ? err('forbidden') : err('not_found');
    await tx.delete(paths.tactic(teamId, id));
    return ok({});
  });
  if (verdict.ok) await ctx.store.recursiveDelete(paths.comments(teamId, id));
  return verdict;
}

export async function tacticsGet(ctx: UserCtx, req: Req): Promise<Result<unknown>> {
  const f = await readTeamFacts(ctx.store, req.params['teamId']!, ctx.uid);
  const cur = await readTactic(ctx.store, req.params['teamId']!, req.params['tacticId']!);
  return can(coreActor(ctx.actor), 'tactic.read', readCtx(f, cur)) ? ok(toTactic(cur!)) : err('not_found');
}

/**
 * Shared tactics of the team plus my own drafts, newest first; filters by visibility, tag and a name fragment run on the server
 * (STORY-061, minimal). Other people's drafts are never in the answer, whoever asks (N7). The Admin who is no member gets `not_found`.
 */
export async function tacticsList(ctx: UserCtx, req: Req): Promise<Result<unknown>> {
  const teamId = req.params['teamId']!;
  const q = req.body as { visibility?: TacticVisibility; tag?: string; q?: string };
  const f = await readTeamFacts(ctx.store, teamId, ctx.uid);
  if (!can(coreActor(ctx.actor), 'content.count', teamContext(f))) return err('not_found');
  const tag = q.tag === undefined ? undefined : normalizeTags([q.tag])[0];
  const needle = q.q?.trim().toLowerCase();
  const docs = (await ctx.store.query(paths.tactics(teamId), { orderBy: { field: 'updatedAt', dir: 'desc' } })).map((d) => d.data as unknown as TacticDoc);
  const list = docs
    .filter((t) => can(coreActor(ctx.actor), 'tactic.read', readCtx(f, t)))
    .filter((t) => q.visibility === undefined || t.visibility === q.visibility)
    .filter((t) => tag === undefined || t.tags.includes(tag))
    .filter((t) => needle === undefined || needle === '' || t.title.toLowerCase().includes(needle))
    .map(toSummary);
  return ok(list);
}
