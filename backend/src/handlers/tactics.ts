import { err, ok } from '@/core/ports';
import type { Result, TacticVisibility } from '@/core/ports';
import { can, newEntityId, normalizeTags, validateTactic, validateTags, withinQuota } from '@/core/teams';
import { adjust, countersFor, loadCounters, ownOf, settle, sharedOf, writeCounters } from '../counters';
import type { Req, UserCtx } from '../ctx';
import { toSummary, toTactic } from '../dto';
import type { TacticDoc } from '../model';
import { toDoc } from '../model';
import { pageAll } from '../paging';
import { paths } from '../paths';
import { idemKeyOf, lookupIdem, pruneIdem, writeIdem } from '../idempotency';
import { isPlainText } from '../sanitize';
import type { Json, Reader } from '../store/Store';
import { coreActor, denyContent, isDeleting, isFormerMember, readTeamFacts, teamContext } from './access';
import type { TeamFacts } from './access';

const readCtx = (f: TeamFacts, t: TacticDoc | null) => ({ ...teamContext(f), tactic: t ? { authorUid: t.authorUid, visibility: t.visibility } : undefined });

/** Plain-text check of everything the contract lets through as free text: title, tags, step titles and descriptions. */
function plainContent(input: { title: string; tags: readonly string[]; content: { steps: readonly { title: string; description: string }[] } }): boolean {
  return isPlainText(input.title) && input.tags.every((t) => isPlainText(t)) && input.content.steps.every((s) => isPlainText(s.title) && isPlainText(s.description, true));
}

const MAX_DELETE_ROUNDS = 5;

async function readTactic(r: Reader, teamId: string, id: string): Promise<TacticDoc | null> {
  return (await r.get(paths.tactic(teamId, id))) as TacticDoc | null;
}

/**
 * POST /teams/:teamId/tactics. Members of an open team only; the Admin has no right here (admin blindness: `not_found`).
 * The content is validated by the contract (router) and again by `validateTactic` (strict: no `from`, `after`, names or images, N42).
 *
 * Optional `requestId` (STORY-141, `idempotency.ts`): the same key with the same input returns the tactic the first call made (decided
 * after the access checks and BEFORE the quota; nothing is created or counted twice); a different input under the same key is `invalid`.
 * The record is written in this transaction. Without a key the call behaves as before.
 */
export async function tacticsSave(ctx: UserCtx, req: Req): Promise<Result<unknown>> {
  const teamId = req.params['teamId']!;
  const { requestId, ...body } = req.body as { requestId?: string };
  const v = validateTactic(body);
  if (!v.ok || !plainContent(v.value)) return err('invalid');
  const input = v.value;
  const id = newEntityId('tac', ctx.rand);
  const key = requestId === undefined ? null : await idemKeyOf(ctx, 'tactics.save', teamId, requestId, input as unknown as Json);
  let created = false;
  const result = await ctx.store.runTransaction(async (tx) => {
    created = false;
    const f = await readTeamFacts(tx, teamId, ctx.uid);
    if (await isDeleting(tx, ctx.uid)) return err('account_deleting'); // a save that races the deletion creates nothing
    if (isFormerMember(f) && f.team!.status === 'active') return err('revoked');
    if (!can(coreActor(ctx.actor), 'tactic.create', teamContext(f))) return err('not_found');
    if (key !== null) {
      const seen = await lookupIdem(tx, key, ctx.clock.now());
      if (seen.kind === 'conflict') return err('invalid');
      if (seen.kind === 'replay') {
        const first = await readTactic(tx, teamId, seen.resultId);
        return first === null ? err('not_found') : ok(toTactic(first));
      }
    }
    // The quota checks read ONE counters document (STORY-140), not a range of the tactics collection: no range lock inside the save,
    // and other people's drafts are never read. A team that predates counters is recounted once, here, and the document is written
    // with the tactic. The team cap counts SHARED tactics only (other people's drafts must not show through a quota error); drafts
    // count against their author's own cap. A shared save meets the team cap; a draft does not.
    // Self-heal: stored numbers that would refuse (or fill the last place) are checked against the data first (a server rollback or a
    // deploy overlap can leave them wrong); a correction is written back even when the save is then refused.
    const shared = input.visibility === 'team';
    const { counters: c, dirty } = await settle(tx, teamId, await countersFor(tx, teamId), (n) => (shared && !withinQuota('tacticsPerTeam', sharedOf(n) + 1)) || !withinQuota('tacticsPerAuthor', ownOf(n, ctx.uid) + 1));
    if ((shared && !withinQuota('tacticsPerTeam', sharedOf(c))) || !withinQuota('tacticsPerAuthor', ownOf(c, ctx.uid))) {
      if (dirty) await writeCounters(tx, teamId, c);
      return err('quota');
    }
    const now = ctx.clock.now();
    const doc: TacticDoc = { id, teamId, title: input.title, tags: input.tags, visibility: input.visibility, authorUid: ctx.uid, stepCount: input.content.steps.length, version: 1, createdAt: now, updatedAt: now, content: input.content, commentCount: 0 };
    await tx.set(paths.tactic(teamId, id), toDoc(doc));
    await writeCounters(tx, teamId, adjust(c, { shared: input.visibility === 'team' ? 1 : 0, own: { uid: ctx.uid, by: 1 } }));
    if (key !== null) await writeIdem(tx, ctx, key, id);
    created = true;
    return ok(toTactic(doc));
  });
  if (created && key !== null) await pruneIdem(ctx, ctx.uid);
  return result;
}

/** PATCH: the author only (rename, tags, visibility, step titles and descriptions, layout). `expectedVersion` guards a newer save; a mismatch is `invalid`. */
export async function tacticsUpdate(ctx: UserCtx, req: Req): Promise<Result<unknown>> {
  const teamId = req.params['teamId']!;
  const body = req.body as { input: unknown; expectedVersion: number };
  // The tags are checked against the STORED list (a tactic saved under older rules keeps its tags when they are sent back unchanged), so
  // here every other part is validated with the tags taken as given, and the tags are validated strictly inside the transaction.
  const rawTags = (body.input as { tags?: unknown } | null)?.tags;
  const v = validateTactic(body.input, { keepTags: Array.isArray(rawTags) ? (rawTags as readonly string[]) : [] });
  if (!v.ok || !plainContent(v.value)) return err('invalid');
  return ctx.store.runTransaction(async (tx) => {
    const f = await readTeamFacts(tx, teamId, ctx.uid);
    if (isFormerMember(f) && f.team!.status === 'active') return err('revoked');
    const cur = await readTactic(tx, teamId, req.params['tacticId']!);
    const rc = readCtx(f, cur);
    if (!can(coreActor(ctx.actor), 'tactic.read', rc)) return err('not_found');
    if (!can(coreActor(ctx.actor), 'tactic.update', rc)) return denyContent(f, true);
    if (cur!.version !== body.expectedVersion) return err('invalid');
    const tagged = validateTags(rawTags, cur!.tags);
    if (!tagged.ok) return err('invalid');
    const input = { ...v.value, tags: tagged.value };
    if (!plainContent(input)) return err('invalid');
    // A draft shared with the team now meets the team cap (shared tactics only, as in save); a shared one made private frees a place.
    // Both read the counters before the first write. No counters yet: a flip to shared recounts once, a flip to private leaves it to the next recount.
    const toShared = cur!.visibility !== 'team' && input.visibility === 'team';
    const toPrivate = cur!.visibility === 'team' && input.visibility !== 'team';
    const got = toShared ? await settle(tx, teamId, await countersFor(tx, teamId), (n) => !withinQuota('tacticsPerTeam', sharedOf(n) + 1)) : null;
    const counters = got !== null ? got.counters : toPrivate ? await loadCounters(tx, teamId) : null;
    if (toShared && !withinQuota('tacticsPerTeam', sharedOf(counters!))) {
      if (got!.dirty) await writeCounters(tx, teamId, counters!);
      return err('quota');
    }
    const doc: TacticDoc = { ...cur!, title: input.title, tags: input.tags, visibility: input.visibility, stepCount: input.content.steps.length, version: cur!.version + 1, updatedAt: ctx.clock.now(), content: input.content };
    await tx.set(paths.tactic(teamId, cur!.id), toDoc(doc));
    if (counters !== null) await writeCounters(tx, teamId, adjust(counters, { shared: toShared ? 1 : -1 }));
    return ok(toTactic(doc));
  });
}

/**
 * DELETE: the author; a team admin of THIS team may delete (never edit) a former member's tactic (N8, N50). The comments go
 * with the tactic. An unreadable tactic (someone else's draft, another team's) is `not_found`.
 *
 * Order (review fix): check the right, delete the comments, delete the tactic LAST (in a transaction that also checks no
 * comment arrived meanwhile). A failure at any step leaves the tactic in place, so repeating the call finishes the job and
 * no comment is ever left under a missing tactic (which the team delete cascade could not find on Firestore).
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
    return ok({});
  });
  if (!verdict.ok) return verdict;
  for (let round = 0; round < MAX_DELETE_ROUNDS; round++) {
    await ctx.store.recursiveDelete(paths.comments(teamId, id));
    const gone = await ctx.store.runTransaction(async (tx) => {
      if ((await tx.query(paths.comments(teamId, id), { limit: 1 })).length > 0) return false; // a comment arrived meanwhile
      const cur = await readTactic(tx, teamId, id);
      const counters = cur === null ? null : await loadCounters(tx, teamId);
      await tx.delete(paths.tactic(teamId, id));
      // The decrement happens only when this transaction removes the tactic (a repeat after success finds nothing and changes no count), and only against counters that exist.
      if (cur !== null && counters !== null) await writeCounters(tx, teamId, adjust(counters, { shared: cur.visibility === 'team' ? -1 : 0, ...(cur.authorUid !== null ? { own: { uid: cur.authorUid, by: -1 } } : {}) }));
      return true;
    });
    if (gone) return ok({});
  }
  throw new Error('tactic delete did not settle'); // the router answers 503; the tactic is still there, so a repeat finishes it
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
  // What this person may read is the shared tactics plus his own drafts: two equality queries (the same two the client listeners use), so
  // other people's drafts are never read, and no composite index is needed. `can` below still decides every document.
  const [shared, own] = await Promise.all([
    pageAll(ctx.store, paths.tactics(teamId), { where: [{ field: 'visibility', op: '==', value: 'team' }] }),
    pageAll(ctx.store, paths.tactics(teamId), { where: [{ field: 'authorUid', op: '==', value: ctx.uid }] }),
  ]);
  const byId = new Map<string, TacticDoc>();
  for (const d of [...shared, ...own]) byId.set(d.id, d.data as unknown as TacticDoc);
  const docs = [...byId.values()].sort((a, b) => b.updatedAt - a.updatedAt || (a.id < b.id ? -1 : 1));
  const list = docs
    .filter((t) => can(coreActor(ctx.actor), 'tactic.read', readCtx(f, t)))
    .filter((t) => q.visibility === undefined || t.visibility === q.visibility)
    .filter((t) => tag === undefined || t.tags.includes(tag))
    .filter((t) => needle === undefined || needle === '' || t.title.toLowerCase().includes(needle))
    .map(toSummary);
  return ok(list);
}
