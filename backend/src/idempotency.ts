import type { Ctx } from './ctx';
import { deleteInBatches } from './handlers/drain';
import { toDoc } from './model';
import { paths } from './paths';
import type { Json, Reader, Transaction } from './store/Store';

/**
 * Idempotency of the two create calls (STORY-141, ruling 6): `tactics.save` and `teams.create` take an optional `requestId`.
 *
 * Record: `apps/futsal/users/{uid}/idem/{hash(scope:teamId:requestId)}` = `{ scope, bodyHash, resultId, createdAt, expiresAt }`,
 * written in the SAME transaction as the object it points to (all reads of the call first, then the writes), so there is never a
 * created object without its record, nor a record without its object. Per user: the uid is part of the path, so two people may
 * use one key. Closed to clients (no Rules match): the deny-all applies.
 *
 *  - same key, same body, inside the window: the original result; nothing is created, no quota is spent (the replay is decided
 *    BEFORE the quota check). If the created object is gone since, the answer is `not_found`;
 *  - same key, a different body: `invalid`;
 *  - an expired record (older than `config.idempotency.windowMs`) is treated as absent and overwritten.
 *
 * Account deletion: no handler exists yet. The account-deletion story (STORY-043/080) must recursively delete `users/{uid}/idem` (the subcollection
 * is NOT removed by deleting the user document); AC added to both stories.
 */
export type IdemScope = 'tactics.save' | 'teams.create';

export interface IdemRecord {
  readonly scope: IdemScope;
  readonly bodyHash: string;
  readonly resultId: string;
  readonly createdAt: number;
  readonly expiresAt: number;
}

/** What a keyed call knows before it opens its transaction. Absent when the caller sent no key (the call then behaves exactly as before). */
export interface IdemKey {
  readonly path: string;
  readonly scope: IdemScope;
  readonly bodyHash: string;
}

/** JSON with sorted object keys, so two equal bodies hash alike whatever the key order. */
export function canonicalJson(v: Json | undefined): string {
  if (v === undefined) return 'null';
  if (v === null || typeof v !== 'object') return JSON.stringify(v);
  if (Array.isArray(v)) return `[${v.map((x) => canonicalJson(x as Json)).join(',')}]`;
  const o = v as { readonly [k: string]: Json };
  // a property whose value is undefined is skipped, as JSON.stringify does: {a: 1, b: undefined} and {a: 1} are the same body
  return `{${Object.keys(o).filter((k) => o[k] !== undefined).sort().map((k) => `${JSON.stringify(k)}:${canonicalJson(o[k])}`).join(',')}}`;
}

/** The record path and the body hash of a keyed call. `body` is the normalised input WITHOUT the key. */
export async function idemKeyOf(ctx: Pick<Ctx, 'hasher'> & { readonly uid: string }, scope: IdemScope, teamId: string, requestId: string, body: Json): Promise<IdemKey> {
  const keyHash = await ctx.hasher.sha256Hex(`${scope}:${teamId}:${requestId}`);
  return { path: paths.idem(ctx.uid, keyHash), scope, bodyHash: await ctx.hasher.sha256Hex(canonicalJson(body)) };
}

export type IdemLookup = { readonly kind: 'fresh' } | { readonly kind: 'replay'; readonly resultId: string } | { readonly kind: 'conflict' };

/** Reads the record (a read: call it before the first write of the transaction). An expired or malformed record counts as absent. */
export async function lookupIdem(tx: Reader, key: IdemKey, now: number): Promise<IdemLookup> {
  const d = await tx.get(key.path);
  if (d === null || typeof d['resultId'] !== 'string' || typeof d['expiresAt'] !== 'number' || typeof d['bodyHash'] !== 'string' || d['scope'] !== key.scope) return { kind: 'fresh' };
  if (d['expiresAt'] <= now) return { kind: 'fresh' };
  return d['bodyHash'] === key.bodyHash ? { kind: 'replay', resultId: d['resultId'] } : { kind: 'conflict' };
}

/** Stages the record in the transaction that creates the object. */
export async function writeIdem(tx: Transaction, ctx: Pick<Ctx, 'clock' | 'config'>, key: IdemKey, resultId: string): Promise<void> {
  const now = ctx.clock.now();
  const rec: IdemRecord = { scope: key.scope, bodyHash: key.bodyHash, resultId, createdAt: now, expiresAt: now + ctx.config.idempotency.windowMs };
  await tx.set(key.path, toDoc(rec));
}

/**
 * Lazy pruning: after a keyed write, deletes up to `pruneBatch` of THIS user's expired records (one single-field query, no index
 * needed). Best effort: a failure is swallowed and the next keyed write tries again; never fails or changes the answer.
 */
export async function pruneIdem(ctx: Pick<Ctx, 'store' | 'clock' | 'config'>, uid: string): Promise<number> {
  try {
    const old = await ctx.store.query(paths.idemAll(uid), { where: [{ field: 'expiresAt', op: '<=', value: ctx.clock.now() }], limit: ctx.config.idempotency.pruneBatch });
    if (old.length === 0) return 0;
    await deleteInBatches(ctx.store, old.map((d) => d.path), ctx.config.batchSize);
    return old.length;
  } catch {
    return 0;
  }
}
