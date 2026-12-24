import { err, ok } from '@/core/ports';
import type { Result, TeamRole, UserId } from '@/core/ports';
import { can, isSelfPromotion, wouldLeaveNoTeamAdmin } from '@/core/teams';
import type { InvitationRecord } from '@/core/teams';
import { adjust, loadCounters, withOwn, writeCounters } from '../counters';
import { writeAudit } from '../audit';
import type { Ctx, Req, UserCtx } from '../ctx';
import { toAudit, toMember } from '../dto';
import { toDoc } from '../model';
import type { MemberDoc, TacticDoc, TeamDoc, UserDoc } from '../model';
import { pageAll, pages } from '../paging';
import { paths } from '../paths';
import { RetryLater, deadlineOf, drain } from './drain';
import type { Reader, Store, Transaction } from '../store/Store';
import { coreActor, denyContent, denyStructure, liveFacts, membershipOf, readTeamFacts, teamContext } from './access';

async function readMembers(r: Reader, teamId: string): Promise<MemberDoc[]> {
  return (await pageAll(r, paths.members(teamId))).map((d) => d.data as unknown as MemberDoc);
}

const teamAdminsOf = (members: readonly MemberDoc[], override?: { uid: UserId; role: TeamRole | null }): TeamDoc['teamAdmins'] =>
  members
    .filter((m) => m.revokedAt === null)
    .map((m) => (override && m.uid === override.uid ? { ...m, role: override.role } : m))
    .filter((m) => m.role === 'teamAdmin')
    .map((m) => ({ uid: m.uid, displayName: m.displayName }));

/** Revokes a membership inside a transaction: tombstone (no name), mirror, team summary, audit. Shared by remove and leave. */
export async function revokeMembership(ctx: Ctx, tx: Transaction, team: TeamDoc, members: readonly MemberDoc[], target: MemberDoc, op: 'remove' | 'leave' | null, byUid: UserId): Promise<void> {
  const user = (await tx.get(paths.user(target.uid))) as UserDoc | null;
  // Links the person made are his (QA-D7, decision 14): pending ones are revoked in the same transaction, so the link is unavailable and not listed.
  const own = (await pageAll(tx, paths.invites(team.id), { where: [{ field: 'createdBy', op: '==', value: target.uid }] })).map((d) => d.data as unknown as InvitationRecord).filter((i) => i.createdBy === target.uid && i.usedBy === undefined && i.revokedAt === undefined);
  for (const inv of own) {
    await tx.update(paths.invite(team.id, inv.id), { revokedAt: ctx.clock.now() });
    await tx.delete(paths.inviteIndex(inv.tokenHash));
  }
  await tx.update(paths.member(team.id, target.uid), { revokedAt: ctx.clock.now(), displayName: '', cleanupPending: true });
  if (user) await tx.update(paths.user(target.uid), { teamIds: user.teamIds.filter((t) => t !== team.id) });
  const remaining = members.filter((m) => m.revokedAt === null && m.uid !== target.uid);
  await tx.update(paths.team(team.id), { memberCount: remaining.length, teamAdmins: remaining.filter((m) => m.role === 'teamAdmin').map((m) => ({ uid: m.uid, displayName: m.displayName })) });
  // `op` null (account deletion): no per-team record; the one `accountDelete` record is written at the end.
  if (op !== null) await writeAudit(tx, ctx, { op, teamId: team.id, targetUid: target.uid, byUid });
}

const MAX_TACTIC_ROUNDS = 5;

/** Deletes one tactic with its comments and keeps the team counters right (the loop of `tacticsDelete`: a comment that arrives meanwhile is removed in the next round). */
export async function deleteTacticOf(store: Store, teamId: string, id: string): Promise<void> {
  for (let round = 0; round < MAX_TACTIC_ROUNDS; round++) {
    await store.recursiveDelete(paths.comments(teamId, id));
    const gone = await store.runTransaction(async (tx) => {
      if ((await tx.query(paths.comments(teamId, id), { limit: 1 })).length > 0) return false;
      const cur = (await tx.get(paths.tactic(teamId, id))) as TacticDoc | null;
      const counters = cur === null ? null : await loadCounters(tx, teamId);
      await tx.delete(paths.tactic(teamId, id));
      if (cur !== null && counters !== null) await writeCounters(tx, teamId, adjust(counters, { shared: cur.visibility === 'team' ? -1 : 0, ...(cur.authorUid !== null ? { own: { uid: cur.authorUid, by: -1 } } : {}) }));
      return true;
    });
    if (gone) return;
  }
  throw new Error('tactic delete did not settle');
}

/**
 * The anonymising pass after a removal or leave (N44): private drafts of the person are deleted, his shared tactics and
 * comments get `authorUid: null` ("Former member"). Access was already cut in the revoking transaction. Idempotent and
 * resumable in batches: each round touches at most `batchSize` documents and the touched ones leave the query.
 *
 * `mode: 'delete'` (account deletion with "also delete my shared tactics and comments", PM ruling 2): the person's shared tactics are deleted
 * (with every comment under them, others' included, and the team counters kept right) and so are his comments under other tactics (the
 * `commentCount` of each tactic goes down); nothing is left to anonymise.
 */
export async function anonymiseFormerMember(ctx: Ctx, teamId: string, uid: UserId, mode: 'anonymise' | 'delete' = 'anonymise'): Promise<void> {
  const { store } = ctx;
  const size = Math.max(1, ctx.config.batchSize);
  const deadline = deadlineOf(ctx);
  await drain(store, paths.tactics(teamId), { where: [{ field: 'authorUid', op: '==', value: uid }, { field: 'visibility', op: '==', value: 'private' }], size, deadline, what: 'drafts' }, async (drafts) => {
    for (const d of drafts) await store.recursiveDelete(d.path);
  });
  await drain(store, paths.tactics(teamId), { where: [{ field: 'authorUid', op: '==', value: uid }], size, deadline, what: 'tactics' }, async (shared) => {
    if (mode === 'delete') {
      for (const d of shared) {
        deadline.check('tactics');
        await deleteTacticOf(store, teamId, d.id);
      }
      return;
    }
    await store.runTransaction(async (tx) => {
      for (const d of shared) await tx.update(d.path, { authorUid: null });
    });
  });
  // Comments sit under any tactic of the team (there is no collection-group query): walk the tactics in id order and drain the person's
  // comments under each. The walk is resumable: the last finished tactic is kept on the member document (`cleanupCursor`), so a repeat
  // after a deadline or a failure continues after it and never restarts from the first tactic.
  const memberPath = paths.member(teamId, uid);
  const start = ((await store.get(memberPath)) as MemberDoc | null)?.cleanupCursor;
  let done = start;
  let saved = start;
  const saveCursor = async (): Promise<void> => {
    if (done === undefined || done === saved) return;
    const cursor = done;
    await store.runTransaction(async (tx) => {
      const m = (await tx.get(memberPath)) as MemberDoc | null;
      if (m !== null && m.revokedAt !== null) await tx.update(memberPath, { cleanupCursor: cursor }); // not for a person who was invited again meanwhile
    });
    saved = cursor;
  };
  try {
    for await (const page of pages(store, paths.tactics(teamId), start !== undefined ? { startAfterId: start } : {})) {
      for (const t of page) {
        await drain(store, paths.comments(teamId, t.id), { where: [{ field: 'authorUid', op: '==', value: uid }], size, deadline, what: 'comments' }, async (mine) => {
          await store.runTransaction(async (tx) => {
            if (mode === 'delete') {
              // Read again INSIDE the transaction: a comment that went meanwhile (deleted by its author, or with the tactic) was already counted down, so only
              // those still there are removed and subtracted (a repeat after a failure must not take the count down twice).
              const tactic = (await tx.get(paths.tactic(teamId, t.id))) as TacticDoc | null;
              const still: string[] = [];
              for (const c of mine) if ((await tx.get(c.path)) !== null) still.push(c.path);
              for (const p of still) await tx.delete(p);
              // An absent count (a tactic from before counters) stays absent: the next comment recounts it.
              if (tactic !== null && still.length > 0 && typeof tactic.commentCount === 'number') await tx.update(paths.tactic(teamId, t.id), { commentCount: Math.max(0, tactic.commentCount - still.length) });
              return;
            }
            for (const c of mine) await tx.update(c.path, { authorUid: null });
          });
        });
        done = t.id;
      }
      await saveCursor();
    }
  } catch (e) {
    await saveCursor().catch(() => undefined); // keep the progress made so far; the original failure is what the caller sees
    throw e;
  }
  // Finish in ONE transaction: his own count is set to what the data says now (a person who was invited again before this pass ended
  // may already own tactics again, so the key is never just dropped; counters that do not exist yet need nothing), and the member
  // document loses its pending flag and cursor.
  await store.runTransaction(async (tx) => {
    const m = (await tx.get(memberPath)) as MemberDoc | null;
    const counters = await loadCounters(tx, teamId);
    const mine = counters === null ? 0 : (await pageAll(tx, paths.tactics(teamId), { where: [{ field: 'authorUid', op: '==', value: uid }] })).length;
    const fixed = counters === null ? null : withOwn(counters, uid, mine);
    if (fixed !== null) await writeCounters(tx, teamId, fixed);
    if (m !== null && m.revokedAt !== null) await tx.set(memberPath, toDoc({ ...m, cleanupPending: false, cleanupCursor: undefined }));
  });
}

type Outcome = { readonly kind: 'revoked' } | { readonly kind: 'resume' } | { readonly kind: 'refused'; readonly result: Result<never> };

async function removeOrLeave(ctx: UserCtx, teamId: string, targetUid: UserId, op: 'remove' | 'leave'): Promise<Result<unknown>> {
  const outcome = await ctx.store.runTransaction(async (tx): Promise<Outcome> => {
    const f = await readTeamFacts(tx, teamId, ctx.uid);
    if (f.team === null) return { kind: 'refused', result: err('not_found') };
    const target = (await tx.get(paths.member(teamId, targetUid))) as MemberDoc | null;
    const members = await readMembers(tx, teamId);
    // A person whose revocation is done but whose anonymising pass failed may call again to finish it (N44).
    if (op === 'leave' && f.member !== null && f.member.revokedAt !== null && f.member.cleanupPending === true && f.team.status === 'active') return { kind: 'resume' };
    if (op === 'remove' && target !== null && target.revokedAt !== null && target.cleanupPending === true && can(coreActor(ctx.actor), 'member.remove', { ...teamContext(f), target: { uid: targetUid, membership: { role: target.role, active: true } } })) return { kind: 'resume' };
    const action = op === 'leave' ? 'member.leave' : 'member.remove';
    const allowed = can(coreActor(ctx.actor), action, { ...teamContext(f), target: { uid: targetUid, membership: membershipOf(target) } });
    if (!allowed) {
      // A team admin who names someone who is not an active member of the team learns nothing more than `not_found`.
      const refusal = op === 'remove' && f.member !== null && f.member.revokedAt === null && f.member.role === 'teamAdmin' && f.team.status === 'active' ? err('not_found') : denyStructure(ctx.actor, f);
      return { kind: 'refused', result: refusal };
    }
    // A team admin whose account is being deleted does not count as one who stays (see `liveFacts`).
    if (wouldLeaveNoTeamAdmin(await liveFacts(tx, members), targetUid)) return { kind: 'refused', result: err('invalid') };
    await revokeMembership(ctx, tx, f.team, members, target!, op, ctx.uid);
    return { kind: 'revoked' };
  });
  if (outcome.kind === 'refused') return outcome.result;
  // The revocation is committed: a pass that runs out of time is not a failure of the leave or the removal. The answer is ok and
  // `cleanupPending` stays true; a repeat of the call (the resume path above) continues after the saved cursor.
  try {
    await anonymiseFormerMember(ctx, teamId, targetUid);
  } catch (e) {
    if (!(e instanceof RetryLater)) throw e;
  }
  return ok({});
}

/** DELETE /teams/:teamId/members/:uid: a team admin of that team removes an active member; refused for the last team admin (N13, N45). */
export const membersRemove = (ctx: UserCtx, req: Req): Promise<Result<unknown>> => removeOrLeave(ctx, req.params['teamId']!, req.params['uid'] as UserId, 'remove');

/** POST /teams/:teamId/leave: the same operation by the member himself. */
export const membersLeave = (ctx: UserCtx, req: Req): Promise<Result<unknown>> => removeOrLeave(ctx, req.params['teamId']!, ctx.uid, 'leave');

async function setRole(ctx: UserCtx, req: Req, to: TeamRole): Promise<Result<unknown>> {
  const teamId = req.params['teamId']!;
  const targetUid = req.params['uid'] as UserId;
  const op = to === 'teamAdmin' ? 'promote' : 'demote';
  return ctx.store.runTransaction(async (tx) => {
    const f = await readTeamFacts(tx, teamId, ctx.uid);
    if (f.team === null) return err('not_found');
    const target = (await tx.get(paths.member(teamId, targetUid))) as MemberDoc | null;
    const members = await readMembers(tx, teamId);
    const pc = { ...teamContext(f), target: { uid: targetUid, membership: membershipOf(target) } };
    if (!can(coreActor(ctx.actor), `member.${op}`, pc)) {
      // The Admin only. Not Admin: a team admin or player of the team learns `forbidden`, a stranger `not_found`. An Admin naming a non-member: `not_found`.
      return ctx.actor.isAdmin && f.team.status === 'active' ? err('not_found') : denyStructure(ctx.actor, f);
    }
    const current = target!;
    if (current.role === to) return ok(toMember(current)); // already there: no change, no audit record
    if (to === 'player' && wouldLeaveNoTeamAdmin(await liveFacts(tx, members), targetUid)) return err('invalid');
    const updated: MemberDoc = { ...current, role: to };
    await tx.update(paths.member(teamId, targetUid), { role: to });
    await tx.update(paths.team(teamId), { teamAdmins: teamAdminsOf(members, { uid: targetUid, role: to }) });
    await writeAudit(tx, ctx, { op, teamId, targetUid, byUid: ctx.uid, ...(op === 'promote' ? { selfPromotion: isSelfPromotion(coreActor(ctx.actor), pc) } : {}) });
    return ok(toMember(updated));
  });
}

/** Admin only; the target must be an ACTIVE player of the team. An Admin who is a Player of the team may promote himself, audited (owner decision 21.12.2026, N48). */
export const membersPromote = (ctx: UserCtx, req: Req): Promise<Result<unknown>> => setRole(ctx, req, 'teamAdmin');
export const membersDemote = (ctx: UserCtx, req: Req): Promise<Result<unknown>> => setRole(ctx, req, 'player');

/** The team's audit trail, for the team's own team admins only (the Admin of the platform reads it through the owner's tooling, not the app). */
export async function auditList(ctx: UserCtx, req: Req): Promise<Result<unknown>> {
  const teamId = req.params['teamId']!;
  const f = await readTeamFacts(ctx.store, teamId, ctx.uid);
  if (f.team === null) return err('not_found');
  if (!can(coreActor(ctx.actor), 'audit.read', teamContext(f))) return denyContent(f, true); // an open-team member who is no team admin: forbidden; everyone else: not_found
  const docs = await pageAll(ctx.store, paths.auditAll, { where: [{ field: 'teamId', op: '==', value: teamId }] });
  // Sorted here, not by the query: equality plus an order on another field needs a composite index in the live Firestore (the emulator does not enforce it).
  const records = docs.map((d) => toAudit(d.data as never)).sort((a, b) => a.at - b.at);
  return ok(records);
}
