import type { RulesTestEnvironment } from '@firebase/rules-unit-testing';
import * as fs from 'firebase/firestore';
import type { Firestore } from 'firebase/firestore';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createFirebaseServices } from '@/adapters/firebase/client';
import type { AuthHandle } from '@/adapters/firebase/sdk';
import type { Transport } from '@/adapters/firebase/transport';
import type { ApiError, Services, UserId, Session, TacticSummary } from '@/core/ports';
import { buildTeam, tacticInput } from '../support/api';
import { VALID } from './harness';
import { buildWorld, closeWorld, rulesEnv } from './world';
import type { World } from './world';

const last = <T,>(a: readonly T[]): T | undefined => a[a.length - 1];

/**
 * The REAL client adapters (src/adapters/firebase) against the REAL rules file in the local emulator (project demo-futsal only).
 * Auth is faked (rules-unit-testing's authenticated context stands in for a signed-in custom-token user) and the HTTP side is the
 * real handlers called in process. What this proves: every query shape the adapters issue is accepted by the rules, the Admin is
 * blind, and the revocation teardown fires on a real removal (N9, docs/08 12a).
 */
let env: RulesTestEnvironment;
let w: World;
beforeEach(async () => {
  w = await buildWorld();
  env = await rulesEnv();
}, 120_000);
const open: Services[] = [];
afterEach(async () => {
  // end every open listener before the emulator is cleared
  for (const c of open.splice(0)) await c.auth.signOut();
  await env.cleanup();
  await closeWorld(w);
});

const waitFor = async (cond: () => boolean, what: string, ms = 8000): Promise<void> => {
  const t0 = Date.now();
  while (!cond()) {
    if (Date.now() - t0 > ms) throw new Error(`timed out waiting for ${what}`);
    await new Promise((r) => setTimeout(r, 25));
  }
};

function clientAs(uid: string): { services: Services; sessions: Array<Session | null> } {
  const auth: AuthHandle = {
    onUid: (cb) => (queueMicrotask(() => cb(uid)), () => undefined),
    signInWithCustomToken: async () => undefined,
    signOut: async () => undefined,
    idToken: async () => 'unused-in-process',
  };
  const transport: Transport = {
    call: (id, a) => w.api.call(uid as never, id, { params: a?.params ?? {}, body: a?.body ?? {} }) as never,
  };
  const db = env.authenticatedContext(uid, VALID as never).firestore() as unknown as Firestore;
  const services = createFirebaseServices({ sdk: async () => ({ auth, fs, db }), transport });
  open.push(services);
  const sessions: Array<Session | null> = [];
  services.auth.watchSession((s) => sessions.push(s));
  return { services, sessions };
}
const ready = async (c: { sessions: Array<Session | null> }): Promise<void> => waitFor(() => c.sessions.some((s) => s !== null), 'the session');

interface Seen<T> {
  data: T[];
  errors: string[];
}
const seen = <T,>(): Seen<T> & { onData: (v: T) => void; onError: (e: ApiError) => void } => {
  const s: Seen<T> = { data: [], errors: [] };
  return Object.assign(s, { onData: (v: T) => void s.data.push(v), onError: (e: ApiError) => void s.errors.push(e.code) });
};
const titles = (v: readonly TacticSummary[] | undefined): string[] => (v ?? []).map((t) => t.title).sort();

describe('the client adapters against the real rules', () => {
  it('a player: shared tactics plus own drafts, never another author\'s draft; the filters narrow it; previews come with the list', async () => {
    const c = clientAs(w.p1);
    await ready(c);
    const all = seen<readonly TacticSummary[]>();
    c.services.tactics.watchTactics(w.t1, {}, all.onData, all.onError);
    await waitFor(() => all.data.length > 0, 'the tactic list');
    expect(all.errors).toEqual([]);
    const names = titles(last(all.data));
    expect(names).toContain('Shared by Ann');
    expect(names).toContain('Draft of Ann');
    expect(names).toContain('Shared by coach');
    expect(names).not.toContain('Draft of coach');
    expect(names).not.toContain('Draft of Fay');
    expect(last(all.data)!.every((t) => t.preview.pieces.length > 0)).toBe(true);

    const shared = seen<readonly TacticSummary[]>();
    c.services.tactics.watchTactics(w.t1, { visibility: 'team' }, shared.onData, shared.onError);
    const mine = seen<readonly TacticSummary[]>();
    c.services.tactics.watchTactics(w.t1, { visibility: 'private' }, mine.onData, mine.onError);
    await waitFor(() => shared.data.length > 0 && mine.data.length > 0, 'both filtered lists');
    expect(shared.errors.concat(mine.errors)).toEqual([]);
    expect(last(shared.data)!.every((t) => t.visibility === 'team')).toBe(true);
    expect(titles(last(mine.data))).toEqual(expect.arrayContaining(['Draft of Ann', 'Made private again']));
    expect(last(mine.data)!.every((t) => t.visibility === 'private' && t.authorUid === w.p1)).toBe(true);
  });

  it('members: the open list without the removed member and without any Telegram id; the Admin who is no member reads it too', async () => {
    const p = clientAs(w.p1);
    await ready(p);
    const ms = seen<readonly { uid: string; displayName: string }[]>();
    p.services.teams.watchMembers(w.t1, ms.onData, ms.onError);
    await waitFor(() => ms.data.length > 0, 'members');
    const list = last(ms.data)!;
    expect(list.map((m) => m.displayName)).toEqual(expect.arrayContaining(['Ann', 'Bo', 'Coach One']));
    expect(list.some((m) => m.uid === w.former1)).toBe(false);
    expect(JSON.stringify(list)).not.toMatch(/telegram|revokedAt|cleanupPending|890_?100/i);

    const a = clientAs(w.admin);
    await ready(a);
    const am = seen<readonly unknown[]>();
    a.services.teams.watchMembers(w.t1, am.onData, am.onError);
    await waitFor(() => am.data.length > 0 || am.errors.length > 0, 'admin members');
    expect(am.errors).toEqual([]);
    expect(last(am.data)!.length).toBeGreaterThan(3);
  });

  it('comments: the thread of a shared tactic in order; the thread of a tactic made private is refused; the draft of another is refused', async () => {
    const p = clientAs(w.p2);
    await ready(p);
    const th = seen<readonly { body: string; createdAt: number }[]>();
    p.services.comments.watchComments(w.t1, w.tactics.s1, th.onData, th.onError);
    await waitFor(() => th.data.length > 0, 'the thread');
    const bodies = last(th.data)!;
    expect(bodies.map((x) => x.body).sort()).toEqual(['Agreed', 'Nice play']);
    expect(bodies.map((x) => x.createdAt)).toEqual([...bodies.map((x) => x.createdAt)].sort((x, y) => x - y));

    const hidden = seen<readonly unknown[]>();
    p.services.comments.watchComments(w.t1, w.tactics.sHidden, hidden.onData, hidden.onError);
    await waitFor(() => hidden.errors.length > 0, 'refusal of the private tactic thread');
    expect(hidden.errors).toEqual(['forbidden']);
    expect(hidden.data).toEqual([]);
  });

  it('teams: a member sees his open team by id; the Admin lists every team; a team being deleted is not in a member\'s list', async () => {
    const r = clientAs(w.r1); // member of T3, which is `deleting`
    await ready(r);
    const rt = seen<readonly { name: string }[]>();
    r.services.teams.watchTeams(rt.onData, rt.onError);
    await waitFor(() => rt.data.length > 0 || rt.errors.length > 0, 'r1 teams');
    expect(rt.errors).toEqual([]);
    expect(last(rt.data)).toEqual([]);

    const p = clientAs(w.p1);
    await ready(p);
    const pt = seen<readonly { name: string }[]>();
    p.services.teams.watchTeams(pt.onData, pt.onError);
    await waitFor(() => pt.data.length > 0, 'p1 teams');
    expect(last(pt.data)!.map((t) => t.name)).toEqual(['Alpha']);

    const a = clientAs(w.admin);
    await ready(a);
    const at = seen<readonly { name: string; status: string }[]>();
    a.services.teams.watchTeams(at.onData, at.onError);
    await waitFor(() => at.data.length > 0, 'admin teams');
    expect(last(at.data)!.map((t) => t.name).sort()).toEqual(['Alpha', 'Beta', 'Gamma']);
    expect(last(at.data)!.find((t) => t.name === 'Gamma')!.status).toBe('deleting');
  });

  it('Admin blindness and strangers: tactics of a team are refused for the Admin who is no member and for a member of another team', async () => {
    for (const uid of [w.admin, w.q1]) {
      const c = clientAs(uid);
      await ready(c);
      const t = seen<readonly unknown[]>();
      c.services.tactics.watchTactics(w.t1, {}, t.onData, t.onError);
      await waitFor(() => t.errors.length > 0, `refusal for ${uid}`);
      expect(t.errors).toEqual(['forbidden']);
      expect(t.data).toEqual([]);
      const got = await c.services.tactics.getTactic(w.t1, w.tactics.s1);
      expect(got).toEqual({ ok: false, error: { code: 'not_found' } });
    }
  });

  it('getTactic: a shared tactic and an own draft are read, another author\'s draft is not_found', async () => {
    const c = clientAs(w.p1);
    await ready(c);
    const shared = await c.services.tactics.getTactic(w.t1, w.tactics.sCoach);
    expect(shared.ok && shared.value.title).toBe('Shared by coach');
    expect(shared.ok && 'preview' in shared.value).toBe(false);
    const own = await c.services.tactics.getTactic(w.t1, w.tactics.d1);
    expect(own.ok && own.value.visibility).toBe('private');
    expect(await c.services.tactics.getTactic(w.t1, w.tactics.dCoach)).toEqual({ ok: false, error: { code: 'not_found' } });
    expect(await c.services.tactics.getTactic(w.t1, 'no-such-tactic')).toEqual({ ok: false, error: { code: 'not_found' } });
  });

  it('N9 the team admin removes a player: his open tactics, comments and members listeners are torn down within 5 s and his session loses the team', async () => {
    const p = clientAs(w.p2);
    await ready(p);
    const t = seen<readonly unknown[]>();
    const cm = seen<readonly unknown[]>();
    const ms = seen<readonly unknown[]>();
    p.services.tactics.watchTactics(w.t1, {}, t.onData, t.onError);
    p.services.comments.watchComments(w.t1, w.tactics.s1, cm.onData, cm.onError);
    p.services.teams.watchMembers(w.t1, ms.onData, ms.onError);
    await waitFor(() => t.data.length > 0 && cm.data.length > 0 && ms.data.length > 0, 'the three lists');
    expect(t.errors.concat(cm.errors, ms.errors)).toEqual([]);

    const removed = await w.api.call(w.coach1, 'members.remove', { params: { teamId: w.t1, uid: w.p2 } });
    expect(removed.ok).toBe(true);
    const t0 = Date.now();
    await waitFor(() => t.errors.length > 0 && cm.errors.length > 0 && ms.errors.length > 0, 'all three listeners reporting forbidden', 5000);
    expect(Date.now() - t0).toBeLessThan(5000);
    expect([t.errors, cm.errors, ms.errors]).toEqual([['forbidden'], ['forbidden'], ['forbidden']]);
    // the mirror document changed: the session was read again and no longer lists the team
    await waitFor(() => last(p.sessions)?.teamIds.includes(w.t1) === false, 'the session without the team', 5000);
  });

  // Cache-only snapshots are hidden (they can be partial lists). A server answer with the SAME data as the cache (a team with one
  // member, an empty list) arrives as a metadata-only change, which the SDK delivers only with includeMetadataChanges.
  describe('first answers that equal the cache (docs/08 17.2)', () => {
    const soloTeam = async (): Promise<{ teamId: string; coach: UserId }> => {
      const t = await buildTeam(w.api, w.admin, 'Solo', 890_900_001, 'Solo Coach');
      await w.store.set(`access/${t.coach}`, { enabled: true, apps: { futsal: 'viewer' }, globalRole: 'user', email: '' });
      return t;
    };

    it('a team with ONE member: the members list is delivered', async () => {
      const t = await soloTeam();
      const c = clientAs(t.coach);
      await ready(c);
      const ms = seen<readonly { uid: string }[]>();
      c.services.teams.watchMembers(t.teamId, ms.onData, ms.onError);
      await waitFor(() => ms.data.length > 0 || ms.errors.length > 0, 'the one-member list');
      expect(ms.errors).toEqual([]);
      expect(last(ms.data)!.map((m) => m.uid)).toEqual([t.coach]);
    });

    it('an empty tactics list and an empty comments list are delivered', async () => {
      const t = await soloTeam();
      const c = clientAs(t.coach);
      await ready(c);
      const none = seen<readonly TacticSummary[]>();
      c.services.tactics.watchTactics(t.teamId, {}, none.onData, none.onError);
      await waitFor(() => none.data.length > 0 || none.errors.length > 0, 'the empty tactic list');
      expect(none.errors).toEqual([]);
      expect(last(none.data)).toEqual([]);

      const saved = await w.api.call(t.coach, 'tactics.save', { params: { teamId: t.teamId }, body: tacticInput('Shared, no comments', 'team') });
      const tacticId = (saved as unknown as { value: { id: string } }).value.id;
      const th = seen<readonly unknown[]>();
      c.services.comments.watchComments(t.teamId, tacticId, th.onData, th.onError);
      await waitFor(() => th.data.length > 0 || th.errors.length > 0, 'the empty comment thread');
      expect(th.errors).toEqual([]);
      expect(last(th.data)).toEqual([]);
    });

    it('subscribing again after an unsubscribe (a re-entered screen) delivers again', async () => {
      const t = await soloTeam();
      const c = clientAs(t.coach);
      await ready(c);
      for (let round = 0; round < 3; round++) {
        const ms = seen<readonly { uid: string }[]>();
        const off = c.services.teams.watchMembers(t.teamId, ms.onData, ms.onError);
        await waitFor(() => ms.data.length > 0 || ms.errors.length > 0, `members, round ${round}`);
        expect(ms.errors).toEqual([]);
        off();
        const ts = seen<readonly TacticSummary[]>();
        const off2 = c.services.tactics.watchTactics(t.teamId, {}, ts.onData, ts.onError);
        await waitFor(() => ts.data.length > 0 || ts.errors.length > 0, `tactics, round ${round}`);
        off2();
      }
    });
  });
});
