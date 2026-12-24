import { toDoc } from './model';
import type { TacticDoc } from './model';
import { pages } from './paging';
import { paths } from './paths';
import type { DocData, Transaction } from './store/Store';

/**
 * Per-team counters (STORY-140), so a save checks a quota by reading ONE document instead of locking a range of the tactics
 * collection inside its transaction.
 *
 * `apps/futsal/teams/{teamId}/meta/counters`: `{ v: 1, shared: n, own_<uid>: n }`.
 *  - `shared`: tactics of the team with `visibility == 'team'` (the team cap counts these only);
 *  - `own_<uid>`: tactics (drafts and shared) of that author (the per-author cap); a key is absent when the count is 0.
 *
 * Closed to clients: no Rules match rule covers `meta`, so the deny-all applies to everybody, the Admin included (the Admin
 * must not see even a count, N1). The document is server-written only, inside the same transaction as the change it counts.
 *
 * Rollout without a migration job: a team that predates counters has no document. Whoever needs the numbers recounts them ONCE
 * inside the same transaction (`ensureCounters`) and writes the document with the change; whoever only decrements
 * (`loadCounters` returns null) does nothing: the next increment recounts from the data, which is always the truth.
 */
export interface Counters {
  readonly v: 1;
  readonly shared: number;
  readonly [own: `own_${string}`]: number;
}

const OWN = 'own_';
const ownKey = (uid: string): `own_${string}` => `${OWN}${uid}`;

const isCount = (n: unknown): n is number => typeof n === 'number' && Number.isInteger(n) && n >= 0;

/** A stored document is trusted only when it is complete and well formed; anything else is treated as absent (and recounted). */
function parse(d: DocData | null): Counters | null {
  if (d === null || d['v'] !== 1 || !isCount(d['shared'])) return null;
  for (const [k, v] of Object.entries(d)) if (k.startsWith(OWN) && !isCount(v)) return null;
  return d as unknown as Counters;
}

/** The stored counters, or null when the team has none yet. */
export async function loadCounters(tx: Transaction, teamId: string): Promise<Counters | null> {
  return parse(await tx.get(paths.teamCounters(teamId)));
}

/** Counts the tactics of a team by reading them in pages (inside the transaction: reads only; nothing is written here). */
export async function recount(tx: Transaction, teamId: string): Promise<Counters> {
  let shared = 0;
  const own: Record<string, number> = {};
  for await (const page of pages(tx, paths.tactics(teamId))) {
    for (const d of page) {
      const t = d.data as unknown as TacticDoc;
      if (t.visibility === 'team') shared++;
      if (typeof t.authorUid === 'string') own[ownKey(t.authorUid)] = (own[ownKey(t.authorUid)] ?? 0) + 1;
    }
  }
  return { v: 1, shared, ...own };
}

/** The stored counters, or a fresh recount when there are none (the caller writes the result back with its change). */
export async function ensureCounters(tx: Transaction, teamId: string): Promise<Counters> {
  return (await loadCounters(tx, teamId)) ?? (await recount(tx, teamId));
}

export const sharedOf = (c: Counters): number => c.shared;
export const ownOf = (c: Counters, uid: string): number => c[ownKey(uid)] ?? 0;

/** A copy with the changes applied; a count never goes below 0 and a zero own count drops its key. */
export function adjust(c: Counters, change: { readonly shared?: number; readonly own?: { readonly uid: string; readonly by: number } }): Counters {
  const next: Record<string, number> = Object.fromEntries(Object.entries(c).filter(([k]) => k.startsWith(OWN))) as Record<string, number>;
  const shared = c.shared;
  if (change.own !== undefined) {
    const n = Math.max(0, (next[ownKey(change.own.uid)] ?? 0) + change.own.by);
    if (n === 0) delete next[ownKey(change.own.uid)];
    else next[ownKey(change.own.uid)] = n;
  }
  return { v: 1, shared: Math.max(0, shared + (change.shared ?? 0)), ...next };
}

/** A copy whose own count of `uid` is exactly `n` (the key is dropped at 0). Null when that is already the case. */
export function withOwn(c: Counters, uid: string, n: number): Counters | null {
  if ((c[ownKey(uid)] ?? 0) === n) return null;
  const rest = Object.fromEntries(Object.entries(c).filter(([k]) => k !== ownKey(uid)));
  return (n === 0 ? rest : { ...rest, [ownKey(uid)]: n }) as unknown as Counters;
}

/** The same numbers (key order does not matter). */
export function sameCounters(a: Counters, b: Counters): boolean {
  const ea = Object.entries(a).filter(([k]) => k !== 'v');
  const eb = Object.entries(b).filter(([k]) => k !== 'v');
  return ea.length === eb.length && ea.every(([k, v]) => (b as unknown as Record<string, unknown>)[k] === v);
}

/**
 * The stored counters (or a recount when there are none) and whether they are `fresh`, i.e. just counted from the data.
 * A deploy overlap or a rollback of the server (an older revision does not update the document) can leave stored numbers
 * wrong; `settle` is the self-heal: a caller that is about to REFUSE (or to take the last free place) checks the stored
 * numbers against the data once, inside the same transaction, and works with the corrected ones (`dirty`: write them back).
 */
export async function countersFor(tx: Transaction, teamId: string): Promise<{ readonly counters: Counters; readonly fresh: boolean }> {
  const stored = await loadCounters(tx, teamId);
  return stored === null ? { counters: await recount(tx, teamId), fresh: true } : { counters: stored, fresh: false };
}

export async function settle(tx: Transaction, teamId: string, got: { readonly counters: Counters; readonly fresh: boolean }, suspicious: (c: Counters) => boolean): Promise<{ readonly counters: Counters; readonly dirty: boolean }> {
  if (got.fresh || !suspicious(got.counters)) return { counters: got.counters, dirty: false };
  const real = await recount(tx, teamId);
  return sameCounters(real, got.counters) ? { counters: got.counters, dirty: false } : { counters: real, dirty: true };
}

export async function writeCounters(tx: Transaction, teamId: string, c: Counters): Promise<void> {
  await tx.set(paths.teamCounters(teamId), toDoc(c));
}
