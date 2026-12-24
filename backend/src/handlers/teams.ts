import { err, ok } from '@/core/ports';
import type { Result } from '@/core/ports';
import { can, newEntityId, validateTeamName } from '@/core/teams';
import { writeAudit } from '../audit';
import { idemKeyOf, lookupIdem, pruneIdem, writeIdem } from '../idempotency';
import type { Req, UserCtx } from '../ctx';
import { toMember, toTeam } from '../dto';
import { toDoc } from '../model';
import type { MemberDoc, TeamDoc, TeamNameDoc, UserDoc } from '../model';
import { pageAll } from '../paging';
import { paths } from '../paths';
import { sanitizeLine } from '../sanitize';
import type { Json } from '../store/Store';
import { coreActor, denyStructure, isDeleting, readTeamFacts, teamContext } from './access';
import { deleteTeamCascade } from './cascade';
import { teamNameKey } from './names';

/** A valid team name: plain text, 3 to 40 characters after trimming and collapsing spaces (OQ-12). Null when refused. */
function cleanTeamName(raw: unknown): string | null {
  const line = sanitizeLine(raw);
  if (line === null) return null;
  const v = validateTeamName(line);
  return v.ok ? v.value : null;
}

/**
 * Admin only. The name is unique, compared case-insensitively. A team starts with no members: the Admin then invites a team admin.
 * Optional `requestId` (STORY-141, `idempotency.ts`): the same key with the same (cleaned) name returns the team the first call made
 * instead of the duplicate-name refusal; a different name under the same key is `invalid`; the record is written with the team.
 */
export async function teamsCreate(ctx: UserCtx, req: Req): Promise<Result<unknown>> {
  if (!can(coreActor(ctx.actor), 'team.create')) return err('forbidden');
  const body = req.body as { name: string; requestId?: string };
  const name = cleanTeamName(body.name);
  if (name === null) return err('invalid');
  const key = await teamNameKey(ctx.hasher, name);
  const id = newEntityId('team', ctx.rand);
  const idem = body.requestId === undefined ? null : await idemKeyOf(ctx, 'teams.create', '', body.requestId, { name } as Json);
  let created = false;
  const result = await ctx.store.runTransaction(async (tx) => {
    created = false;
    if (await isDeleting(tx, ctx.uid)) return err('account_deleting'); // the keyed record must not appear after the deletion has swept them
    if (idem !== null) {
      const seen = await lookupIdem(tx, idem, ctx.clock.now());
      if (seen.kind === 'conflict') return err('invalid');
      if (seen.kind === 'replay') {
        const first = (await tx.get(paths.team(seen.resultId))) as TeamDoc | null;
        return first === null ? err('not_found') : ok(toTeam(first));
      }
    }
    if ((await tx.get(paths.teamName(key))) !== null) return err('invalid');
    const team: TeamDoc = { id, name, status: 'active', memberCount: 0, teamAdmins: [], createdAt: ctx.clock.now() };
    await tx.set(paths.team(id), toDoc(team));
    await tx.set(paths.teamName(key), toDoc({ teamId: id } satisfies TeamNameDoc));
    await writeAudit(tx, ctx, { op: 'teamCreate', teamId: id, byUid: ctx.uid });
    if (idem !== null) await writeIdem(tx, ctx, idem, id);
    created = true;
    return ok(toTeam(team));
  });
  if (created && idem !== null) await pruneIdem(ctx, ctx.uid);
  return result;
}

export async function teamsRename(ctx: UserCtx, req: Req): Promise<Result<unknown>> {
  const teamId = req.params['teamId']!;
  const name = cleanTeamName((req.body as { name: string }).name);
  const newKey = name === null ? '' : await teamNameKey(ctx.hasher, name);
  return ctx.store.runTransaction(async (tx) => {
    const f = await readTeamFacts(tx, teamId, ctx.uid);
    if (f.team === null) return err('not_found');
    if (!can(coreActor(ctx.actor), 'team.rename', teamContext(f))) return denyStructure(ctx.actor, f);
    if (name === null) return err('invalid');
    const oldKey = await teamNameKey(ctx.hasher, f.team.name);
    const holder = (await tx.get(paths.teamName(newKey))) as TeamNameDoc | null;
    if (holder !== null && holder.teamId !== teamId) return err('invalid');
    await tx.update(paths.team(teamId), { name });
    if (oldKey !== newKey) await tx.delete(paths.teamName(oldKey));
    await tx.set(paths.teamName(newKey), toDoc({ teamId } satisfies TeamNameDoc));
    return ok(toTeam({ ...f.team, name }));
  });
}

/**
 * Admin only, hard and irreversible: the exact team name must be typed (the Admin cannot see the content, so the UI shows
 * the member count and asks for the name). A team already in `deleting` is finished by a repeated call (docs/04 6.6).
 */
export async function teamsDelete(ctx: UserCtx, req: Req): Promise<Result<unknown>> {
  const teamId = req.params['teamId']!;
  const f = await readTeamFacts(ctx.store, teamId, ctx.uid);
  if (f.team === null) return err('not_found');
  if (!can(coreActor(ctx.actor), 'team.delete', teamContext(f))) return denyStructure(ctx.actor, f);
  if ((req.body as { confirmName: string }).confirmName !== f.team.name) return err('invalid');
  const r = await deleteTeamCascade(ctx, teamId, ctx.uid);
  return r.ok ? ok({}) : r;
}

/** My teams: the open teams I am an active member of; the Admin sees every team (name and member lists only, N10), including one being deleted. */
export async function teamsList(ctx: UserCtx): Promise<Result<unknown>> {
  if (ctx.actor.isAdmin) {
    const all = (await pageAll(ctx.store, paths.teams)).map((d) => d.data as unknown as TeamDoc).sort((a, b) => a.createdAt - b.createdAt || (a.id < b.id ? -1 : 1));
    return ok(all.map(toTeam));
  }
  const user = (await ctx.store.get(paths.user(ctx.uid))) as UserDoc | null;
  const out: TeamDoc[] = [];
  for (const id of user?.teamIds ?? []) {
    const f = await readTeamFacts(ctx.store, id, ctx.uid);
    if (f.team !== null && f.team.status === 'active' && f.member !== null && f.member.revokedAt === null) out.push(f.team);
  }
  return ok(out.map(toTeam));
}

/** Names, roles and opaque ids only (a Telegram id is never in a member record). Admin: any team; member: his open teams. */
export async function membersList(ctx: UserCtx, req: Req): Promise<Result<unknown>> {
  const teamId = req.params['teamId']!;
  const f = await readTeamFacts(ctx.store, teamId, ctx.uid);
  if (f.team === null) return err('not_found');
  if (!can(coreActor(ctx.actor), 'team.read-members', teamContext(f))) return err('not_found');
  // Active members only, read in pages; oldest member first, ties by id (the order the stores give for `orderBy joinedAt`).
  const docs = await pageAll(ctx.store, paths.members(teamId), { where: [{ field: 'revokedAt', op: '==', value: null }] });
  return ok(docs.map((d) => d.data as unknown as MemberDoc).sort((a, b) => a.joinedAt - b.joinedAt || (a.uid < b.uid ? -1 : 1)).map(toMember));
}
