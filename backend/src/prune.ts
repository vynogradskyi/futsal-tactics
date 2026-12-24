import type { InvitationRecord } from '@/core/teams';
import type { Ctx } from './ctx';
import { deleteInBatches } from './handlers/drain';
import { paths } from './paths';
import type { QueryDoc, Store } from './store/Store';

/**
 * Lazy pruning (STORY-140, decision 7 of the PM rulings). No scheduler: old data is deleted by the request that happens to look
 * at it. BEST EFFORT: every function here catches its own failure and returns, so a failed prune never fails or delays the answer
 * to the user beyond the attempt itself. Idempotent: deleting a document that is already gone is harmless.
 */

/** When an invitation stopped being usable: used, revoked, or (never used) expired. */
const endedAt = (i: InvitationRecord): number => i.usedAt ?? i.revokedAt ?? i.expiresAt;

export const isStaleInvite = (i: InvitationRecord, now: number, retentionMs: number): boolean => now - endedAt(i) > retentionMs;

/** Deletes the invitations (and their token index entries) that ended more than the retention ago, among documents the caller already read. At most one batch per call. */
export async function pruneInvites(ctx: Pick<Ctx, 'store' | 'clock' | 'config'>, teamId: string, read: readonly QueryDoc[]): Promise<number> {
  try {
    const now = ctx.clock.now();
    const stale = read.filter((d) => isStaleInvite(d.data as unknown as InvitationRecord, now, ctx.config.retention.invitationsMs)).slice(0, Math.floor(ctx.config.batchSize / 2));
    if (stale.length === 0) return 0;
    const doomed: string[] = [];
    for (const d of stale) {
      const hash = (d.data as unknown as InvitationRecord).tokenHash;
      if (typeof hash === 'string') doomed.push(paths.inviteIndex(hash));
      doomed.push(paths.invite(teamId, d.id));
    }
    await deleteInBatches(ctx.store, doomed, ctx.config.batchSize);
    return stale.length;
  } catch {
    return 0;
  }
}

/** When the next audit pass may start, per store (one store per server instance): the throttle needs no shared state. */
const nextAuditPass = new WeakMap<Store, number>();

/**
 * Deletes audit records older than the retention: ONE batch per call (the latency added to the triggering request stays one query
 * and one transaction). The throttle is set after the attempt: a full hour after a pass that finished, a short retry delay
 * (`auditRetryMs`) after a pass that failed or that filled a whole batch (more old records may be left). Best effort: never throws.
 */
export async function pruneAudit(ctx: Pick<Ctx, 'store' | 'clock' | 'config'>): Promise<number> {
  const now = ctx.clock.now();
  const next = nextAuditPass.get(ctx.store);
  if (next !== undefined && now < next) return 0;
  const { auditEveryMs, auditRetryMs, auditMs } = ctx.config.retention;
  try {
    const old = await ctx.store.query(paths.auditAll, { where: [{ field: 'at', op: '<', value: now - auditMs }], limit: ctx.config.batchSize });
    if (old.length > 0) await deleteInBatches(ctx.store, old.map((d) => d.path), ctx.config.batchSize);
    nextAuditPass.set(ctx.store, now + (old.length < ctx.config.batchSize ? auditEveryMs : auditRetryMs));
    return old.length;
  } catch {
    nextAuditPass.set(ctx.store, now + auditRetryMs); // best effort: the next pass tries again soon
    return 0;
  }
}
