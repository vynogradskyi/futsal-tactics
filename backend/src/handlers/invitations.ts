import { err, ok } from '@/core/ports';
import type { Result, TeamRole } from '@/core/ports';
import { can } from '@/core/teams';
import type { InvitationRecord } from '@/core/teams';
import type { Req, UserCtx } from '../ctx';
import { toInvitation } from '../dto';
import { createInvitation, revokeInvitation } from '../invites';
import { pageAll } from '../paging';
import { paths } from '../paths';
import { pruneInvites } from '../prune';
import { sanitizeLine } from '../sanitize';
import { coreActor, denyStructure, readTeamFacts, teamContext } from './access';

const ROLES: readonly TeamRole[] = ['player', 'teamAdmin'];

/** Player links: a team admin of THAT team. Team-admin links: the Admin only (N39). The label is a private note. */
export async function invitationsCreate(ctx: UserCtx, req: Req): Promise<Result<unknown>> {
  const teamId = req.params['teamId']!;
  const body = req.body as { role: TeamRole; label?: string };
  const f = await readTeamFacts(ctx.store, teamId, ctx.uid);
  if (f.team === null) return err('not_found');
  if (!can(coreActor(ctx.actor), 'invitation.create', { ...teamContext(f), invitation: { role: body.role } })) return denyStructure(ctx.actor, f);
  let label: string | undefined;
  if (body.label !== undefined) {
    const clean = sanitizeLine(body.label);
    if (clean === null) return err('invalid');
    label = clean;
  }
  return createInvitation(ctx, { teamId, role: body.role, createdBy: ctx.uid, label }, ctx.config);
}

/** Pending invitations only, and only those this caller may manage: a team admin sees the player links, the Admin the team-admin links (N39). */
export async function invitationsList(ctx: UserCtx, req: Req): Promise<Result<unknown>> {
  const teamId = req.params['teamId']!;
  const f = await readTeamFacts(ctx.store, teamId, ctx.uid);
  if (f.team === null) return err('not_found');
  const allowed = ROLES.filter((role) => can(coreActor(ctx.actor), 'invitation.list', { ...teamContext(f), invitation: { role } }));
  if (allowed.length === 0) return denyStructure(ctx.actor, f);
  const now = ctx.clock.now();
  const docs = await pageAll(ctx.store, paths.invites(teamId));
  const list = docs
    .map((d) => d.data as unknown as InvitationRecord)
    .sort((a, b) => a.createdAt - b.createdAt || (a.id < b.id ? -1 : 1))
    .filter((i) => allowed.includes(i.role))
    .map((i) => toInvitation(i, now))
    .filter((i) => i.status === 'pending');
  await pruneInvites(ctx, teamId, docs); // lazy, best effort: invitations that ended more than 30 days ago go (STORY-140)
  return ok(list);
}

export async function invitationsRevoke(ctx: UserCtx, req: Req): Promise<Result<unknown>> {
  const teamId = req.params['teamId']!;
  const f = await readTeamFacts(ctx.store, teamId, ctx.uid);
  if (f.team === null) return err('not_found');
  const inv = (await ctx.store.get(paths.invite(teamId, req.params['invitationId']!))) as InvitationRecord | null;
  if (inv === null) return can(coreActor(ctx.actor), 'invitation.revoke', { ...teamContext(f), invitation: { role: 'player' } }) || can(coreActor(ctx.actor), 'invitation.revoke', { ...teamContext(f), invitation: { role: 'teamAdmin' } }) ? err('not_found') : denyStructure(ctx.actor, f);
  if (!can(coreActor(ctx.actor), 'invitation.revoke', { ...teamContext(f), invitation: { role: inv.role } })) return denyStructure(ctx.actor, f);
  const r = await revokeInvitation(ctx, teamId, inv.id, ctx.uid);
  return r.ok ? ok({}) : r;
}
