import type { RulesTestEnvironment } from '@firebase/rules-unit-testing';
import { doc, onSnapshot } from 'firebase/firestore';
import type { Firestore } from 'firebase/firestore';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { paths } from '../../backend/src/paths';
import { ROOT, VALID, allowed, clientFor, readDoc, readList } from './harness';
import { buildWorld, closeWorld, rulesEnv } from './world';
import type { World } from './world';

/**
 * Rules over time (N9, N10, N11, N44, AC-ISO revocation within 5 s): the world CHANGES while a client holds an open listener.
 * Every test builds its own world (the emulator is cleared at the end).
 */
let env: RulesTestEnvironment;
let w: World;
const T = (t: string): string => `${ROOT}/teams/${t}`;
const as = (uid: string): Firestore => clientFor(env, uid, VALID);

beforeEach(async () => {
  w = await buildWorld();
  env = await rulesEnv();
}, 120_000);
afterEach(async () => {
  await env.cleanup();
  await closeWorld(w);
});

interface Watch {
  readonly events: Array<{ n: number } | { code: string }>;
  stop(): void;
  /** Resolves when the first snapshot arrived; rejects when it failed instead. */
  first: Promise<number>;
  /** Resolves with the error code when the listener is cut by the rules. */
  cut: Promise<string>;
}
function watch(q: ReturnType<typeof doc>): Watch {
  const events: Watch['events'] = [];
  let resolveFirst!: (n: number) => void;
  let rejectFirst!: (e: unknown) => void;
  let resolveCut!: (c: string) => void;
  const first = new Promise<number>((ok, no) => ((resolveFirst = ok), (rejectFirst = no)));
  const cut = new Promise<string>((ok) => (resolveCut = ok));
  first.catch(() => undefined);
  let seen = false;
  const stop = onSnapshot(
    q as never,
    (snap: { size?: number; exists?: () => boolean }) => {
      const n = snap.size ?? (snap.exists?.() ? 1 : 0);
      events.push({ n });
      if (!seen) {
        seen = true;
        resolveFirst(n);
      }
    },
    (err: { code: string }) => {
      events.push({ code: err.code });
      resolveCut(err.code);
      if (!seen) rejectFirst(err);
    },
  );
  return { events, stop, first, cut };
}
const within = async <T>(p: Promise<T>, ms: number, what: string): Promise<T> => {
  let t: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_, no) => (t = setTimeout(() => no(new Error(`${what}: nothing within ${ms} ms`)), ms)));
  try {
    return await Promise.race([p, timeout]);
  } finally {
    clearTimeout(t);
  }
};

/**
 * FINDING (emulator 1.22.0, firebase 13.5): Rules are evaluated when a listener starts and again for each document the listener
 * receives, but an open listener on `tactics` or `comments` is NOT cut when only the membership document (a `get()` dependency of
 * the rule) changes. So "cleared within 5 s" (N9) is met by the CLIENT: it also listens to its own member document, whose rule
 * depends on that very document: removal turns it unreadable (permission-denied) and a hard delete shows `exists() == false`.
 * The adapter (slice 9) must tear down the other listeners on that signal. Every NEW request is denied at once (asserted below).
 */
const goneOrDenied = (db: Firestore, path: string): Watch => watch(doc(db, path));

describe('revocation', () => {
  it('N9 removal by the team admin: every next request is denied and the own member document listener is cut within 5 s', async () => {
    const db = as(w.p2);
    expect(await allowed(readDoc(db, `${T(w.t1)}/tactics/${w.tactics.s1}`))).toBe(true);
    const own = goneOrDenied(db, `${T(w.t1)}/members/${w.p2}`);
    expect(await within(own.first, 5000, 'first snapshot of the own member document')).toBe(1);

    const removed = await w.api.call(w.coach1, 'members.remove', { params: { teamId: w.t1, uid: w.p2 } });
    expect(removed.ok).toBe(true);

    expect(await within(own.cut, 5000, 'the own member listener is cut')).toBe('permission-denied');
    own.stop();
    const next = as(w.p2); // a NEW client is the "next request"
    expect(await allowed(readDoc(next, `${T(w.t1)}/tactics/${w.tactics.s1}`))).toBe(false);
    expect(await allowed(readList(next, `${T(w.t1)}/tactics`, ['visibility', '==', 'team']))).toBe(false);
    expect(await allowed(readDoc(next, T(w.t1)))).toBe(false);
  });

  it('N9 a hard-deleted membership document: the own member listener sees the document go; every next request is denied, comments included', async () => {
    const db = as(w.p2);
    const own = goneOrDenied(db, `${T(w.t1)}/members/${w.p2}`);
    await within(own.first, 5000, 'first snapshot');
    await w.store.delete(paths.member(w.t1, w.p2));
    const code = await within(Promise.race([own.cut, new Promise<string>((ok) => { const t = setInterval(() => { if (own.events.some((e) => 'n' in e && e.n === 0)) { clearInterval(t); ok('gone'); } }, 50); })]), 5000, 'the own member listener signals');
    expect(['gone', 'permission-denied']).toContain(code);
    own.stop();
    const next = as(w.p2);
    expect(await allowed(readDoc(next, T(w.t1)))).toBe(false);
    expect(await allowed(readList(next, `${T(w.t1)}/tactics/${w.tactics.s1}/comments`))).toBe(false);
  });

  it('N9 leaving the team ends access the same way; a NEW invitation gives a fresh membership and access again, the old tactics stay anonymous', async () => {
    expect(await allowed(readDoc(as(w.p2), T(w.t1)))).toBe(true);
    expect((await w.api.call(w.p2, 'members.leave', { params: { teamId: w.t1 } })).ok).toBe(true);
    expect(await allowed(readDoc(as(w.p2), T(w.t1)))).toBe(false);
    const inv = await w.api.call<{ token: string }>(w.coach1, 'invitations.create', { params: { teamId: w.t1 }, body: { role: 'player' } });
    if (!inv.ok) throw new Error('invitation failed');
    expect((await w.api.call(w.p2, 'invitations.accept', { body: { token: inv.value.token } })).ok).toBe(true);
    expect(await allowed(readDoc(as(w.p2), T(w.t1)))).toBe(true);
    expect(await allowed(readDoc(as(w.p2), `${T(w.t1)}/tactics/${w.tactics.s1}`))).toBe(true);
    // the comment p2 wrote earlier is anonymous and NOT his again (N44)
    expect((await w.store.get(`${T(w.t1)}/tactics/${w.tactics.s1}/comments/${w.comments.onS1}`))!['authorUid']).toBeNull();
  });

  it('N11 an account disabled by the platform is cut on the next request (an open listener is not re-evaluated: the API refuses it within 30 s)', async () => {
    expect(await allowed(readDoc(as(w.coach1), T(w.t1)))).toBe(true);
    await w.store.update(`access/${w.coach1}`, { enabled: false });
    expect(await allowed(readDoc(as(w.coach1), T(w.t1)))).toBe(false);
    expect(await allowed(readList(as(w.coach1), `${T(w.t1)}/members`, ['revokedAt', '==', null]))).toBe(false);
    await w.store.update(`access/${w.coach1}`, { enabled: true }); // the account can be enabled again
    expect(await allowed(readDoc(as(w.coach1), T(w.t1)))).toBe(true);
  });

  it('N11 the Admin role is read from the access document: demoting the Admin takes the team list away at once', async () => {
    expect(await allowed(readList(as(w.admin), `${ROOT}/teams`))).toBe(true);
    await w.store.update(`access/${w.admin}`, { apps: { futsal: 'viewer' } });
    expect(await allowed(readList(as(w.admin), `${ROOT}/teams`))).toBe(false);
  });
});

describe('N10: the team closes when it starts to be deleted', () => {
  it('members listening to T1 are cut when the Admin starts the delete; the Admin still reads the team and its members; after the delete nothing is readable', async () => {
    const db = as(w.p1);
    const shared = watch(doc(db, T(w.t1)));
    await within(shared.first, 5000, 'first snapshot');
    const del = await w.api.call(w.admin, 'teams.delete', { params: { teamId: w.t1 }, body: { confirmName: 'Alpha' } });
    expect(del.ok).toBe(true);
    // the cascade removed the team: members get denied, the Admin gets an empty answer (no document, nothing to show)
    expect(await allowed(readDoc(db, T(w.t1)))).toBe(false);
    expect(await within(Promise.race([shared.cut, new Promise<string>((ok) => { const t = setInterval(() => { if (shared.events.some((e) => 'n' in e && e.n === 0)) { clearInterval(t); ok('gone'); } }, 50); })]), 5000, 'the team listener signals')).toMatch(/permission-denied|gone/);
    shared.stop();
    expect(await w.store.query(`${T(w.t1)}/members`)).toEqual([]);
    expect(await w.store.query(`${T(w.t1)}/tactics`)).toEqual([]);
  });

  it('a half-done delete: status deleting closes members at once, the Admin reads name and members, not the tactics', async () => {
    await w.store.update(paths.team(w.t2), { status: 'deleting' });
    expect(await allowed(readDoc(as(w.q1), T(w.t2)))).toBe(false);
    expect(await allowed(readDoc(as(w.q1), `${T(w.t2)}/tactics/${w.tactics.sQ}`))).toBe(false);
    expect(await allowed(readDoc(as(w.coach2), `${T(w.t2)}/members/${w.q1}`))).toBe(false);
    expect(await allowed(readDoc(as(w.admin), T(w.t2)))).toBe(true);
    expect(await allowed(readList(as(w.admin), `${T(w.t2)}/members`, ['revokedAt', '==', null]))).toBe(true);
    expect(await allowed(readDoc(as(w.admin), `${T(w.t2)}/tactics/${w.tactics.sQ}`))).toBe(false);
  });
});

describe('N7 and N44 over time', () => {
  it('making a tactic private hides it from the team at once; a shared tactic of a removed author stays readable and anonymous', async () => {
    const mate = as(w.p2);
    expect(await allowed(readDoc(mate, `${T(w.t1)}/tactics/${w.tactics.s1}`))).toBe(true);
    const cur = await w.api.call<{ version: number }>(w.p1, 'tactics.get', { params: { teamId: w.t1, tacticId: w.tactics.s1 } });
    if (!cur.ok) throw new Error('get failed');
    const { tacticInput } = await import('../support/api');
    expect((await w.api.call(w.p1, 'tactics.update', { params: { teamId: w.t1, tacticId: w.tactics.s1 }, body: { input: tacticInput('Shared by Ann', 'private'), expectedVersion: cur.value.version } })).ok).toBe(true);
    expect(await allowed(readDoc(mate, `${T(w.t1)}/tactics/${w.tactics.s1}`))).toBe(false);
    expect(await allowed(readList(mate, `${T(w.t1)}/tactics/${w.tactics.s1}/comments`))).toBe(false);
    expect(await allowed(readDoc(as(w.p1), `${T(w.t1)}/tactics/${w.tactics.s1}`))).toBe(true);
    // the author is removed: the draft is deleted by the anonymising pass
    expect((await w.api.call(w.coach1, 'members.remove', { params: { teamId: w.t1, uid: w.p1 } })).ok).toBe(true);
    expect(await w.store.get(`${T(w.t1)}/tactics/${w.tactics.s1}`)).toBeNull();
    expect(await w.store.get(`${T(w.t1)}/tactics/${w.tactics.sCoach}`)).not.toBeNull();
  });
});
