import { afterEach, describe, expect, it } from 'vitest';
import type { Clock } from '@/core/ports';
import { teamsConfig } from '@/core/teams/config';
import { defaultServerConfig } from '../../../backend/src/config';
import { deleteTeamCascade } from '../../../backend/src/handlers/cascade';
import { RetryLater, deleteInBatches, drain } from '../../../backend/src/handlers/drain';
import { toDoc } from '../../../backend/src/model';
import { pageAll } from '../../../backend/src/paging';
import { paths } from '../../../backend/src/paths';
import type { DocData, QueryDoc, QueryOptions, Store, Transaction } from '../../../backend/src/store/Store';
import { DAY, addPlayer, bootstrapAdmin, buildTeam, forgetCounters, makeApi, relaxedConfig, tacticInput } from '../../support/api';
import type { Api, StoreFactory } from '../../support/api';
import { assertCountersMatchData } from '../../support/counters';
import { FlakyStore } from '../../support/flaky';
import { T0 } from '../../support/world';

type Uid = `u_${string}`;
const BASE = 'https://api.example.test/v1/futsal';

/** A Store whose writes run out: the (k+1)-th write of the run throws. A write in a transaction counts when it is staged, so the whole transaction fails and nothing of it applies. */
class WriteBudgetStore implements Store {
  private used = 0;
  budget = Number.POSITIVE_INFINITY;
  constructor(private readonly inner: Store) {}
  refill(n: number): void {
    this.used = 0;
    this.budget = n;
  }
  private spend(): void {
    if (++this.used > this.budget) throw new Error('injected failure: write budget used up');
  }
  get(p: string): Promise<DocData | null> {
    return this.inner.get(p);
  }
  query(c: string, o?: QueryOptions): Promise<readonly QueryDoc[]> {
    return this.inner.query(c, o);
  }
  async set(p: string, d: DocData): Promise<void> {
    this.spend();
    return this.inner.set(p, d);
  }
  async update(p: string, d: DocData): Promise<void> {
    this.spend();
    return this.inner.update(p, d);
  }
  async delete(p: string): Promise<void> {
    this.spend();
    return this.inner.delete(p);
  }
  async recursiveDelete(p: string): Promise<number> {
    this.spend();
    return this.inner.recursiveDelete(p);
  }
  runTransaction<T>(fn: (tx: Transaction) => Promise<T>): Promise<T> {
    return this.inner.runTransaction((tx) =>
      fn({
        get: (p) => tx.get(p),
        query: (c, o) => tx.query(c, o),
        set: async (p, d) => (this.spend(), tx.set(p, d)),
        update: async (p, d) => (this.spend(), tx.update(p, d)),
        delete: async (p) => (this.spend(), tx.delete(p)),
      }),
    );
  }
}

/** STORY-140: counters, paged reads, pruning, the hardened team delete. Runs over MemoryStore and over the Firestore emulator. */
export function describeScaleApi(name: string, factory: StoreFactory): void {
  describe(`Scale fixes: ${name}`, () => {
    const open: Api[] = [];
    const make = async (f: StoreFactory = factory, opts?: Parameters<typeof makeApi>[1]): Promise<Api> => {
      const a = await makeApi(f, opts);
      open.push(a);
      return a;
    };
    afterEach(async () => {
      for (const a of open.splice(0)) await a.cleanup();
    });
    async function setup(a: Api) {
      const admin = await bootstrapAdmin(a);
      const t = await buildTeam(a, admin, 'Falcons', 870_000_001);
      const pat = await addPlayer(a, t.teamId, t.coach, 870_000_002, 'Pat');
      const sam = await addPlayer(a, t.teamId, t.coach, 870_000_003, 'Sam');
      return { admin, ...t, pat, sam };
    }
    const save = async (a: Api, who: Uid, teamId: string, title: string, visibility: 'private' | 'team' = 'team'): Promise<{ id: string }> => {
      const r = await a.call<{ id: string }>(who, 'tactics.save', { params: { teamId }, body: tacticInput(title, visibility) });
      if (!r.ok) throw new Error(`save failed ${r.error.code}`);
      return r.value;
    };
    const tacticDoc = (teamId: string, id: string, authorUid: string | null, visibility: 'team' | 'private'): [string, DocData] => [
      paths.tactic(teamId, id),
      toDoc({ id, teamId, title: id, tags: [], visibility, authorUid, stepCount: 1, version: 1, createdAt: T0, updatedAt: T0, content: tacticInput().content }),
    ];
    /** Writes many documents by hand, in parallel groups (a team "from before counters": call `forgetCounters` after). */
    async function seed(a: Api, docs: Array<[string, DocData]>): Promise<void> {
      for (let i = 0; i < docs.length; i += 50) await Promise.all(docs.slice(i, i + 50).map(([p, d]) => a.store.set(p, d)));
    }

    // ---------------------------------------------------------------- counters

    describe('counters', () => {
      it('every mutation keeps counters and commentCount equal to the data', async () => {
        const a = await make();
        const { teamId, coach, pat, sam } = await setup(a);
        await assertCountersMatchData(a.store, teamId); // nothing written yet: no document is fine
        const s1 = await save(a, pat, teamId, 'S1');
        await assertCountersMatchData(a.store, teamId, { present: true });
        const d1 = await save(a, pat, teamId, 'D1', 'private');
        const s2 = await save(a, sam, teamId, 'S2');
        await assertCountersMatchData(a.store, teamId, { present: true });
        expect(await a.store.get(paths.teamCounters(teamId))).toEqual({ v: 1, shared: 2, [`own_${pat}`]: 2, [`own_${sam}`]: 1 });
        // visibility flips both ways
        expect((await a.call(pat, 'tactics.update', { params: { teamId, tacticId: d1.id }, body: { input: tacticInput('D1', 'team'), expectedVersion: 1 } })).ok).toBe(true);
        await assertCountersMatchData(a.store, teamId, { present: true });
        expect((await a.call(pat, 'tactics.update', { params: { teamId, tacticId: s1.id }, body: { input: tacticInput('S1', 'private'), expectedVersion: 1 } })).ok).toBe(true);
        await assertCountersMatchData(a.store, teamId, { present: true });
        // an edit that keeps the visibility changes no count
        expect((await a.call(pat, 'tactics.update', { params: { teamId, tacticId: s1.id }, body: { input: tacticInput('S1 renamed', 'private'), expectedVersion: 2 } })).ok).toBe(true);
        await assertCountersMatchData(a.store, teamId, { present: true });
        // comments
        const add = async (who: Uid, tacticId: string) => (await a.call<{ id: string }>(who, 'comments.add', { params: { teamId, tacticId }, body: { body: 'x' } })) as { ok: true; value: { id: string } };
        const c1 = await add(coach, d1.id);
        await add(sam, d1.id);
        await add(sam, s2.id);
        await assertCountersMatchData(a.store, teamId, { present: true });
        expect((await a.store.get(paths.tactic(teamId, d1.id)))!['commentCount']).toBe(2);
        expect((await a.call(coach, 'comments.delete', { params: { teamId, tacticId: d1.id, commentId: c1.value.id } })).ok).toBe(true);
        await assertCountersMatchData(a.store, teamId, { present: true });
        // delete (also twice: the repeat changes nothing)
        expect((await a.call(sam, 'tactics.delete', { params: { teamId, tacticId: s2.id } })).ok).toBe(true);
        await assertCountersMatchData(a.store, teamId, { present: true });
        expect(await a.call(sam, 'tactics.delete', { params: { teamId, tacticId: s2.id } })).toMatchObject({ ok: false });
        await assertCountersMatchData(a.store, teamId, { present: true });
        // leaving: drafts go, shared stay anonymous, his own count goes
        expect((await a.call(pat, 'members.leave', { params: { teamId } })).ok).toBe(true);
        await assertCountersMatchData(a.store, teamId, { present: true });
        expect(await a.store.get(paths.teamCounters(teamId))).toEqual({ v: 1, shared: 1 });
        // a failed save changes nothing
        expect((await a.call(sam, 'tactics.save', { params: { teamId }, body: { ...tacticInput('bad'), title: '' } })).ok).toBe(false);
        await assertCountersMatchData(a.store, teamId, { present: true });
      });

      it('a team from before counters: the first save recounts once inside the transaction; a decrement against an absent document does nothing', async () => {
        const a = await make();
        const { teamId, pat, sam } = await setup(a);
        await seed(a, [tacticDoc(teamId, 'tac_l1', pat, 'team'), tacticDoc(teamId, 'tac_l2', pat, 'private'), tacticDoc(teamId, 'tac_l3', sam, 'team'), tacticDoc(teamId, 'tac_l4', null, 'team')]);
        await a.store.set(paths.comment(teamId, 'tac_l1', 'com_l1'), { id: 'com_l1', authorUid: pat, body: 'x', createdAt: T0 });
        await forgetCounters(a.store, teamId);
        expect(await a.store.get(paths.teamCounters(teamId))).toBeNull();
        // delete against an absent document: no document appears, the tactic is gone
        expect((await a.call(pat, 'tactics.delete', { params: { teamId, tacticId: 'tac_l2' } })).ok).toBe(true);
        expect(await a.store.get(paths.teamCounters(teamId))).toBeNull();
        // leave against an absent document: nothing appears either
        // (checked below with sam staying); the first save recounts
        await save(a, sam, teamId, 'New');
        expect(await a.store.get(paths.teamCounters(teamId))).toEqual({ v: 1, shared: 4, [`own_${pat}`]: 1, [`own_${sam}`]: 2 });
        await assertCountersMatchData(a.store, teamId, { present: true });
        // a comment on a legacy tactic (no commentCount) recounts that tactic once
        expect((await a.store.get(paths.tactic(teamId, 'tac_l1')))!['commentCount']).toBeUndefined();
        expect((await a.call(sam, 'comments.add', { params: { teamId, tacticId: 'tac_l1' }, body: { body: 'two' } })).ok).toBe(true);
        expect((await a.store.get(paths.tactic(teamId, 'tac_l1')))!['commentCount']).toBe(2);
        await assertCountersMatchData(a.store, teamId, { present: true });
      });

      it('a comment delete on a legacy tactic and a leave on a legacy team write no counts', async () => {
        const a = await make();
        const { teamId, pat, sam } = await setup(a);
        await seed(a, [tacticDoc(teamId, 'tac_l1', sam, 'team'), tacticDoc(teamId, 'tac_l2', pat, 'private')]);
        await a.store.set(paths.comment(teamId, 'tac_l1', 'com_l1'), { id: 'com_l1', authorUid: pat, body: 'x', createdAt: T0 });
        await forgetCounters(a.store, teamId);
        expect((await a.call(pat, 'comments.delete', { params: { teamId, tacticId: 'tac_l1', commentId: 'com_l1' } })).ok).toBe(true);
        expect((await a.store.get(paths.tactic(teamId, 'tac_l1')))!['commentCount']).toBeUndefined();
        expect((await a.call(pat, 'members.leave', { params: { teamId } })).ok).toBe(true);
        expect(await a.store.get(paths.teamCounters(teamId))).toBeNull();
        expect(await a.store.get(paths.tactic(teamId, 'tac_l2'))).toBeNull(); // the draft went
        await assertCountersMatchData(a.store, teamId);
      });

      it('a malformed counters document is treated as absent and recounted', async () => {
        const a = await make();
        const { teamId, pat } = await setup(a);
        await save(a, pat, teamId, 'One');
        await a.store.set(paths.teamCounters(teamId), { v: 1, shared: 'many' });
        await save(a, pat, teamId, 'Two');
        await assertCountersMatchData(a.store, teamId, { present: true });
        expect(await a.store.get(paths.teamCounters(teamId))).toEqual({ v: 1, shared: 2, [`own_${pat}`]: 2 });
      });

      it('boundary: 100 tactics per author (the 100th fits, the 101st is refused), also across the recount', async () => {
        const a = await make();
        const { teamId, pat, sam } = await setup(a);
        const cap = teamsConfig.maxTacticsPerAuthor;
        await seed(a, Array.from({ length: cap - 2 }, (_, i) => tacticDoc(teamId, `tac_a${i}`, pat, 'private')));
        await forgetCounters(a.store, teamId);
        expect((await a.call(pat, 'tactics.save', { params: { teamId }, body: tacticInput('n99', 'private') })).ok).toBe(true); // recount: 98 + 1
        expect((await a.call(pat, 'tactics.save', { params: { teamId }, body: tacticInput('n100', 'private') })).ok).toBe(true);
        expect(await a.call(pat, 'tactics.save', { params: { teamId }, body: tacticInput('n101', 'private') })).toEqual({ ok: false, error: { code: 'quota' } });
        expect(await a.call(pat, 'tactics.save', { params: { teamId }, body: tacticInput('n101', 'team') })).toEqual({ ok: false, error: { code: 'quota' } });
        expect((await a.call(sam, 'tactics.save', { params: { teamId }, body: tacticInput('sam') })).ok).toBe(true);
        expect((await a.store.query(paths.tactics(teamId))).length).toBe(cap + 1);
        await assertCountersMatchData(a.store, teamId, { present: true });
        // deleting one frees one place
        expect((await a.call(pat, 'tactics.delete', { params: { teamId, tacticId: 'tac_a0' } })).ok).toBe(true);
        expect((await a.call(pat, 'tactics.save', { params: { teamId }, body: tacticInput('again', 'private') })).ok).toBe(true);
        await assertCountersMatchData(a.store, teamId, { present: true });
      });

      it('boundary: 200 shared tactics per team (the 200th fits, the 201st is refused); drafts do not count; a draft shared later meets the cap', async () => {
        const a = await make();
        const { teamId, pat, sam, coach } = await setup(a);
        const cap = teamsConfig.maxTacticsPerTeam;
        await seed(a, Array.from({ length: cap - 2 }, (_, i) => tacticDoc(teamId, `tac_s${i}`, null, 'team')));
        await seed(a, Array.from({ length: 30 }, (_, i) => tacticDoc(teamId, `tac_d${i}`, coach, 'private')));
        await forgetCounters(a.store, teamId);
        expect((await a.call(pat, 'tactics.save', { params: { teamId }, body: tacticInput('s199') })).ok).toBe(true);
        expect((await a.call(sam, 'tactics.save', { params: { teamId }, body: tacticInput('s200') })).ok).toBe(true);
        expect(await a.call(pat, 'tactics.save', { params: { teamId }, body: tacticInput('s201') })).toEqual({ ok: false, error: { code: 'quota' } });
        const draft = await save(a, pat, teamId, 'my draft', 'private');
        expect(await a.call(pat, 'tactics.update', { params: { teamId, tacticId: draft.id }, body: { input: tacticInput('my draft', 'team'), expectedVersion: 1 } })).toEqual({ ok: false, error: { code: 'quota' } });
        await assertCountersMatchData(a.store, teamId, { present: true });
        // making one shared tactic private frees a place for exactly one more
        const first = (await a.store.query(paths.tactics(teamId), { where: [{ field: 'authorUid', op: '==', value: sam }] }))[0]!;
        expect((await a.call(sam, 'tactics.update', { params: { teamId, tacticId: first.id }, body: { input: tacticInput('s200', 'private'), expectedVersion: 1 } })).ok).toBe(true);
        expect((await a.call(pat, 'tactics.update', { params: { teamId, tacticId: draft.id }, body: { input: tacticInput('my draft', 'team'), expectedVersion: 1 } })).ok).toBe(true);
        await assertCountersMatchData(a.store, teamId, { present: true });
      });

      it('boundary: 200 comments per tactic (the 200th fits, the 201st is refused; a delete frees one)', async () => {
        const a = await make();
        const { teamId, pat, sam } = await setup(a);
        const cap = teamsConfig.maxCommentsPerTactic;
        const t = await save(a, pat, teamId, 'Busy');
        await seed(a, Array.from({ length: cap - 2 }, (_, i) => [paths.comment(teamId, t.id, `com_b${i}`), { id: `com_b${i}`, tacticId: t.id, authorUid: pat, body: 'x', createdAt: T0 + i }] as [string, DocData]));
        await forgetCounters(a.store, teamId);
        const add = (body: string) => a.call<{ id: string }>(sam, 'comments.add', { params: { teamId, tacticId: t.id }, body: { body } });
        expect((await add('c199')).ok).toBe(true);
        const last = (await add('c200')) as { ok: true; value: { id: string } };
        expect(last.ok).toBe(true);
        expect(await add('c201')).toEqual({ ok: false, error: { code: 'quota' } });
        await assertCountersMatchData(a.store, teamId);
        expect((await a.call(sam, 'comments.delete', { params: { teamId, tacticId: t.id, commentId: last.value.id } })).ok).toBe(true);
        expect((await add('again')).ok).toBe(true);
        expect(await add('over')).toEqual({ ok: false, error: { code: 'quota' } });
        await assertCountersMatchData(a.store, teamId);
      });

      it('concurrent saves one below the author cap: exactly one fits, the counters match the data', async () => {
        const a = await make();
        const { teamId, pat } = await setup(a);
        const cap = teamsConfig.maxTacticsPerAuthor;
        await save(a, pat, teamId, 'first'); // creates the counters document
        await seed(a, Array.from({ length: cap - 2 }, (_, i) => tacticDoc(teamId, `tac_c${i}`, pat, 'private')));
        await forgetCounters(a.store, teamId); // 99 tactics, counters absent: every racer recounts inside its transaction
        const results = await Promise.allSettled(Array.from({ length: 5 }, (_, i) => a.call(pat, 'tactics.save', { params: { teamId }, body: tacticInput(`race ${i}`, 'private') })));
        const verdicts = results.map((r) => (r.status === 'fulfilled' ? (r.value.ok ? 'ok' : r.value.error.code) : `threw:${(r.reason as { code?: string }).code ?? 'error'}`));
        expect(verdicts.filter((v) => v === 'ok')).toHaveLength(1);
        expect(verdicts.filter((v) => v !== 'ok' && v !== 'quota')).toEqual([]); // no contention error leaks out of five racers
        expect((await a.store.query(paths.tactics(teamId))).length).toBe(cap);
        await assertCountersMatchData(a.store, teamId, { present: true });
        // and again with the document present
        const again = await Promise.allSettled(Array.from({ length: 4 }, (_, i) => a.call(pat, 'tactics.save', { params: { teamId }, body: tacticInput(`late ${i}`, 'private') })));
        expect(again.every((r) => r.status === 'fulfilled' && !r.value.ok && r.value.error.code === 'quota')).toBe(true);
      });
    });

    // ---------------------------------------------------------------- paging of whole-collection reads

    // ---------------------------------------------------------------- self-heal (review of STORY-140)

    describe('self-heal of counters', () => {
      const teamCap = teamsConfig.maxTacticsPerTeam;
      const half = teamCap / 2;
      /** 200 shared tactics of two filler authors (100 each, the author cap), counters absent. */
      async function fullTeam(a: Api, teamId: string): Promise<void> {
        await seed(a, [
          ...Array.from({ length: half }, (_, i) => tacticDoc(teamId, `tac_f1_${i}`, 'u_fill1', 'team')),
          ...Array.from({ length: half }, (_, i) => tacticDoc(teamId, `tac_f2_${i}`, 'u_fill2', 'team')),
        ]);
        await forgetCounters(a.store, teamId);
      }
      const writeCountersDoc = (a: Api, teamId: string, c: Record<string, number>): Promise<void> => a.store.set(paths.teamCounters(teamId), { v: 1, ...c });

      it('comments: a count left too high by an interrupted tactic delete heals at the cap, and adds work again', async () => {
        const a = await make();
        const { teamId, pat, sam } = await setup(a);
        const cap = teamsConfig.maxCommentsPerTactic;
        const t = await save(a, pat, teamId, 'Busy');
        await seed(a, Array.from({ length: cap }, (_, i) => [paths.comment(teamId, t.id, `com_h${i}`), { id: `com_h${i}`, tacticId: t.id, authorUid: pat, body: 'x', createdAt: T0 + i }] as [string, DocData]));
        await a.store.update(paths.tactic(teamId, t.id), { commentCount: cap });
        // the interrupted delete of the tactic: its comments are gone, the tactic and its count are not
        await a.store.recursiveDelete(paths.comments(teamId, t.id));
        expect((await a.store.get(paths.tactic(teamId, t.id)))!['commentCount']).toBe(cap);
        const add = (body: string) => a.call<{ id: string }>(sam, 'comments.add', { params: { teamId, tacticId: t.id }, body: { body } });
        expect((await add('first after')).ok).toBe(true);
        expect((await a.store.get(paths.tactic(teamId, t.id)))!['commentCount']).toBe(1);
        // too high but only partly (50 left of a stored 200)
        await a.store.recursiveDelete(paths.comments(teamId, t.id));
        await seed(a, Array.from({ length: 50 }, (_, i) => [paths.comment(teamId, t.id, `com_p${i}`), { id: `com_p${i}`, tacticId: t.id, authorUid: pat, body: 'x', createdAt: T0 + i }] as [string, DocData]));
        await a.store.update(paths.tactic(teamId, t.id), { commentCount: cap });
        expect((await add('second after')).ok).toBe(true);
        await assertCountersMatchData(a.store, teamId);
        expect((await a.store.get(paths.tactic(teamId, t.id)))!['commentCount']).toBe(51);
        // a count that is right and at the cap still refuses, and writes nothing
        await seed(a, Array.from({ length: cap - 51 }, (_, i) => [paths.comment(teamId, t.id, `com_q${i}`), { id: `com_q${i}`, tacticId: t.id, authorUid: pat, body: 'x', createdAt: T0 + i }] as [string, DocData]));
        await a.store.update(paths.tactic(teamId, t.id), { commentCount: cap });
        expect(await add('over')).toEqual({ ok: false, error: { code: 'quota' } });
        await assertCountersMatchData(a.store, teamId);
      });

      it('comments: two adds race for the last place (199 of 200): exactly one fits, the count matches', async () => {
        const a = await make();
        const { teamId, pat, sam } = await setup(a);
        const cap = teamsConfig.maxCommentsPerTactic;
        const t = await save(a, pat, teamId, 'Busy');
        await seed(a, Array.from({ length: cap - 1 }, (_, i) => [paths.comment(teamId, t.id, `com_r${i}`), { id: `com_r${i}`, tacticId: t.id, authorUid: pat, body: 'x', createdAt: T0 + i }] as [string, DocData]));
        await a.store.update(paths.tactic(teamId, t.id), { commentCount: cap - 1 });
        const results = await Promise.allSettled([pat, sam].map((who, i) => a.call(who, 'comments.add', { params: { teamId, tacticId: t.id }, body: { body: `race ${i}` } })));
        const verdicts = results.map((r) => (r.status === 'fulfilled' ? (r.value.ok ? 'ok' : r.value.error.code) : 'threw'));
        expect(verdicts.sort()).toEqual(['ok', 'quota']);
        expect((await a.store.query(paths.comments(teamId, t.id))).length).toBe(cap);
        await assertCountersMatchData(a.store, teamId);
      });

      it('save: counters too high (a rollback or an overlap) heal when a save would be refused, and the save goes through', async () => {
        const a = await make();
        const { teamId, pat } = await setup(a);
        await save(a, pat, teamId, 'first');
        // stored: the team is full and pat is full; data: one tactic
        await writeCountersDoc(a, teamId, { shared: teamCap, [`own_${pat}`]: teamsConfig.maxTacticsPerAuthor });
        expect((await a.call(pat, 'tactics.save', { params: { teamId }, body: tacticInput('after', 'team') })).ok).toBe(true);
        await assertCountersMatchData(a.store, teamId, { present: true });
        expect(await a.store.get(paths.teamCounters(teamId))).toEqual({ v: 1, shared: 2, [`own_${pat}`]: 2 });
        // a draft: only the author's own count was too high
        await writeCountersDoc(a, teamId, { shared: 2, [`own_${pat}`]: teamsConfig.maxTacticsPerAuthor });
        expect((await a.call(pat, 'tactics.save', { params: { teamId }, body: tacticInput('draft', 'private') })).ok).toBe(true);
        await assertCountersMatchData(a.store, teamId, { present: true });
      });

      it('save: counters too high while the team really is full: the save is refused AND the corrected numbers are stored', async () => {
        const a = await make();
        const { teamId, pat } = await setup(a);
        await fullTeam(a, teamId);
        await writeCountersDoc(a, teamId, { shared: teamCap + 7, own_u_fill1: half + 7, own_u_fill2: half });
        expect(await a.call(pat, 'tactics.save', { params: { teamId }, body: tacticInput('over', 'team') })).toEqual({ ok: false, error: { code: 'quota' } });
        await assertCountersMatchData(a.store, teamId, { present: true });
        // a draft still fits (drafts do not meet the team cap)
        expect((await a.call(pat, 'tactics.save', { params: { teamId }, body: tacticInput('draft', 'private') })).ok).toBe(true);
        await assertCountersMatchData(a.store, teamId, { present: true });
      });

      it('save: counters too low while the team is full: the last place is checked against the data, refused, and the numbers are corrected', async () => {
        const a = await make();
        const { teamId, pat } = await setup(a);
        await fullTeam(a, teamId);
        await writeCountersDoc(a, teamId, { shared: teamCap - 1, own_u_fill1: half - 1, own_u_fill2: half });
        expect(await a.call(pat, 'tactics.save', { params: { teamId }, body: tacticInput('over', 'team') })).toEqual({ ok: false, error: { code: 'quota' } });
        await assertCountersMatchData(a.store, teamId, { present: true });
        expect((await a.store.get(paths.teamCounters(teamId)))!['shared']).toBe(teamCap);
        expect(await a.call(pat, 'tactics.save', { params: { teamId }, body: tacticInput('over again', 'team') })).toEqual({ ok: false, error: { code: 'quota' } });
        // the author cap heals the same way: pat has 100 drafts, the stored number says 98
        await seed(a, Array.from({ length: teamsConfig.maxTacticsPerAuthor }, (_, i) => tacticDoc(teamId, `tac_pat${i}`, pat, 'private')));
        await writeCountersDoc(a, teamId, { shared: teamCap, own_u_fill1: half, own_u_fill2: half, [`own_${pat}`]: teamsConfig.maxTacticsPerAuthor - 1 });
        expect(await a.call(pat, 'tactics.save', { params: { teamId }, body: tacticInput('draft over', 'private') })).toEqual({ ok: false, error: { code: 'quota' } });
        await assertCountersMatchData(a.store, teamId, { present: true });
      });

      it('update: a draft shared into a full team heals the counters too (too high lets it in, too low refuses it)', async () => {
        const a = await make();
        const { teamId, pat } = await setup(a);
        const draft = await save(a, pat, teamId, 'draft', 'private');
        await writeCountersDoc(a, teamId, { shared: teamCap, [`own_${pat}`]: 1 }); // too high: the team has no shared tactic
        expect((await a.call(pat, 'tactics.update', { params: { teamId, tacticId: draft.id }, body: { input: tacticInput('draft', 'team'), expectedVersion: 1 } })).ok).toBe(true);
        await assertCountersMatchData(a.store, teamId, { present: true });
        // too low: the team is full, the stored number says one below
        const b = await make();
        const t2 = await setup(b);
        const d2 = await save(b, t2.pat, t2.teamId, 'draft', 'private');
        await fullTeam(b, t2.teamId);
        await writeCountersDoc(b, t2.teamId, { shared: teamCap - 1, own_u_fill1: half, own_u_fill2: half, [`own_${t2.pat}`]: 1 });
        expect(await b.call(t2.pat, 'tactics.update', { params: { teamId: t2.teamId, tacticId: d2.id }, body: { input: tacticInput('draft', 'team'), expectedVersion: 1 } })).toEqual({ ok: false, error: { code: 'quota' } });
        await assertCountersMatchData(b.store, t2.teamId, { present: true });
      });

      it('two first saves on a legacy team race: both recount inside their transactions, both fit, the counters match the data', async () => {
        const a = await make();
        const { teamId, pat, sam } = await setup(a);
        await seed(a, [...Array.from({ length: 60 }, (_, i) => tacticDoc(teamId, `tac_l1_${i}`, 'u_fill1', 'team')), ...Array.from({ length: 30 }, (_, i) => tacticDoc(teamId, `tac_l2_${i}`, pat, 'private'))]);
        await forgetCounters(a.store, teamId);
        const results = await Promise.allSettled([pat, sam].map((who, i) => a.call(who, 'tactics.save', { params: { teamId }, body: tacticInput(`first ${i}`, 'team') })));
        const verdicts = results.map((r) => (r.status === 'fulfilled' ? (r.value.ok ? 'ok' : r.value.error.code) : 'threw'));
        expect(verdicts).toEqual(['ok', 'ok']);
        expect((await a.store.query(paths.tactics(teamId))).length).toBe(92);
        await assertCountersMatchData(a.store, teamId, { present: true });
        expect(await a.store.get(paths.teamCounters(teamId))).toMatchObject({ v: 1, shared: 62, [`own_${pat}`]: 31, [`own_${sam}`]: 1 });
      });
    });

    describe('paged reads', () => {
      it('pageAll reads in id order across pages, inside and outside a transaction; drain refuses a handler that makes no progress', async () => {
        const a = await make();
        const col = paths.tactics('team_paging');
        await seed(a, Array.from({ length: 23 }, (_, i) => [`${col}/k${String(i).padStart(2, '0')}`, { n: i }] as [string, DocData]));
        const want = Array.from({ length: 23 }, (_, i) => `k${String(i).padStart(2, '0')}`);
        expect((await pageAll(a.store, col, { pageSize: 7 })).map((d) => d.id)).toEqual(want);
        expect((await a.store.runTransaction((tx) => pageAll(tx, col, { pageSize: 5 }))).map((d) => d.id)).toEqual(want);
        expect((await pageAll(a.store, col, { pageSize: 10, where: [{ field: 'n', op: '>=', value: 20 }] })).map((d) => d.id)).toEqual(['k20', 'k21', 'k22']);
        await expect(drain(a.store, col, { size: 5 }, async () => undefined)).rejects.toThrow(/did not make progress/);
        let seen = 0;
        await drain(a.store, col, { size: 5 }, async (batch) => {
          seen += batch.length;
          for (const d of batch) await a.store.delete(d.path);
        });
        expect(seen).toBe(23);
        expect(await a.store.query(col)).toEqual([]);
      });

      it('members list, invitations list and the audit trail are complete beyond one page and keep their order', async () => {
        const a = await make();
        const { teamId, coach } = await setup(a);
        const N = 650; // more than two pages of 300
        const uid = (i: number): string => `u_member${String(i).padStart(4, '0')}`;
        await seed(a, Array.from({ length: N }, (_, i) => [paths.member(teamId, uid(i)), { uid: uid(i), role: 'player', displayName: `M${i}`, joinedAt: T0 + 1000 + i, revokedAt: i % 10 === 0 ? T0 : null }] as [string, DocData]));
        const members = await a.call<Array<{ uid: string; joinedAt: number }>>(coach, 'members.list', { params: { teamId } });
        if (!members.ok) throw new Error('members.list failed');
        expect(members.value.length).toBe(3 + N - N / 10); // the coach, Pat and Sam, and the active seeded ones (the tombstones are left out)
        expect(members.value.map((m) => m.joinedAt)).toEqual([...members.value.map((m) => m.joinedAt)].sort((x, y) => x - y));
        expect(members.value[members.value.length - 1]!.uid).toBe(uid(N - 1));

        const inv = (i: number, extra: DocData): [string, DocData] => [paths.invite(teamId, `inv_p${i}`), { id: `inv_p${i}`, teamId, role: 'player', tokenHash: `h${i}`, createdBy: coach, createdAt: T0 + i, expiresAt: T0 + 7 * DAY, ...extra }];
        await seed(a, Array.from({ length: 400 }, (_, i) => inv(i, {})));
        const list = await a.call<Array<{ id: string }>>(coach, 'invitations.list', { params: { teamId } });
        if (!list.ok) throw new Error('invitations.list failed');
        expect(list.value.length).toBe(400 + 0); // pending ones only (no other pending invitation exists in this team)
        expect(list.value[0]!.id).toBe('inv_p0');
        expect(list.value[list.value.length - 1]!.id).toBe('inv_p399');

        const before = (await a.store.query(paths.auditAll, { where: [{ field: 'teamId', op: '==', value: teamId }] })).length;
        await seed(a, Array.from({ length: N }, (_, i) => [paths.audit(`aud_p${i}`), { op: 'invite', teamId, byUid: coach, at: T0 + 10 + i }] as [string, DocData]));
        const audit = await a.call<Array<{ at: number }>>(coach, 'audit.list', { params: { teamId } });
        if (!audit.ok) throw new Error('audit.list failed');
        expect(audit.value.length).toBe(before + N);
        expect(audit.value.map((r) => r.at)).toEqual([...audit.value.map((r) => r.at)].sort((x, y) => x - y));
      });
    });

    // ---------------------------------------------------------------- pruning

    describe('pruning (lazy, best effort)', () => {
      const old = (a: Api, days: number): number => a.clock.now() - days * DAY;
      const inviteDoc = (teamId: string, id: string, by: string, extra: DocData): [string, DocData] => [
        paths.invite(teamId, id),
        { id, teamId, role: 'player', tokenHash: `hash_${id}`, createdBy: by, createdAt: T0 - 60 * DAY, expiresAt: T0 - 53 * DAY, ...extra },
      ];

      /** The seeded invitations still there (the ones the setup made are used a moment ago and stay). */
      const seeded = async (teamId: string): Promise<string[]> => (await a_().store.query(paths.invites(teamId))).map((d) => d.id).filter((id) => /^inv_(used|rev|exp|pending|s\d)/.test(id)).sort();
      const a_ = (): Api => open[open.length - 1]!;

      it('invitations that ended more than 30 days ago go with their index entry; younger and pending ones stay', async () => {
        const a = await make();
        const { teamId, coach } = await setup(a);
        const docs: Array<[string, DocData]> = [
          inviteDoc(teamId, 'inv_used_old', coach, { usedBy: 'u_x', usedAt: old(a, 31) }),
          inviteDoc(teamId, 'inv_used_new', coach, { usedBy: 'u_x', usedAt: old(a, 29) }),
          inviteDoc(teamId, 'inv_used_edge', coach, { usedBy: 'u_x', usedAt: old(a, 30) }), // exactly 30 days: kept (strictly more than)
          inviteDoc(teamId, 'inv_rev_old', coach, { revokedAt: old(a, 45) }),
          inviteDoc(teamId, 'inv_rev_new', coach, { revokedAt: old(a, 2) }),
          inviteDoc(teamId, 'inv_exp_old', coach, { expiresAt: old(a, 31) }),
          inviteDoc(teamId, 'inv_exp_new', coach, { expiresAt: old(a, 5) }),
          inviteDoc(teamId, 'inv_pending', coach, { createdAt: T0, expiresAt: T0 + 7 * DAY }),
        ];
        await seed(a, docs);
        await seed(a, docs.map(([, d]) => [`apps/futsal/inviteIndex/${d['tokenHash'] as string}`, { teamId, inviteId: d['id'] as string }] as [string, DocData]));
        const list = await a.call<Array<{ id: string }>>(coach, 'invitations.list', { params: { teamId } });
        expect(list.ok && list.value.map((i) => i.id)).toEqual(['inv_pending']);
        const left = await seeded(teamId);
        expect(left).toEqual(['inv_exp_new', 'inv_pending', 'inv_rev_new', 'inv_used_edge', 'inv_used_new']);
        for (const id of ['inv_used_old', 'inv_rev_old', 'inv_exp_old']) expect(await a.store.get(`apps/futsal/inviteIndex/hash_${id}`), id).toBeNull();
        for (const id of left) expect(await a.store.get(`apps/futsal/inviteIndex/hash_${id}`), id).not.toBeNull();
        // creating an invitation prunes too
        a.clock.set(T0 + 2 * DAY); // 'inv_used_edge' is now 32 days old, 'inv_used_new' 31
        expect((await a.call(coach, 'invitations.create', { params: { teamId }, body: { role: 'player' } })).ok).toBe(true);
        const after = await seeded(teamId);
        expect(after).not.toContain('inv_used_edge');
        expect(after).not.toContain('inv_used_new');
        expect(after).toContain('inv_pending');
      });

      it('one list call removes at most half a batch of invitations; the next call continues', async () => {
        const a = await make();
        const { teamId, coach } = await setup(a);
        const half = Math.floor(defaultServerConfig.batchSize / 2);
        await seed(a, Array.from({ length: half + 30 }, (_, i) => inviteDoc(teamId, `inv_s${i}`, coach, { usedBy: 'u_x', usedAt: old(a, 40) })));
        await a.call(coach, 'invitations.list', { params: { teamId } });
        expect(await seeded(teamId)).toHaveLength(30);
        await a.call(coach, 'invitations.list', { params: { teamId } });
        expect(await seeded(teamId)).toEqual([]);
      });

      it('a prune that fails never fails the request; the next request prunes', async () => {
        let flaky: FlakyStore | undefined;
        const a = await make(async () => {
          const h = await factory();
          flaky = new FlakyStore(h.store);
          return { store: flaky, cleanup: h.cleanup };
        });
        const { teamId, coach } = await setup(a);
        await seed(a, [inviteDoc(teamId, 'inv_s0_old', coach, { usedBy: 'u_x', usedAt: old(a, 40) })]);
        flaky!.failOn('runTransaction', 1); // the prune is the only transaction of the call
        expect(await a.call(coach, 'invitations.list', { params: { teamId } })).toEqual({ ok: true, value: [] });
        expect(await seeded(teamId)).toEqual(['inv_s0_old']);
        flaky!.heal();
        await a.call(coach, 'invitations.list', { params: { teamId } });
        expect(await seeded(teamId)).toEqual([]);
      });

      it('audit records older than 365 days go; at most one pass an hour per instance; a failing pass never fails the request', async () => {
        let flaky: FlakyStore | undefined;
        const a = await make(async () => {
          const h = await factory();
          flaky = new FlakyStore(h.store);
          return { store: flaky, cleanup: h.cleanup };
        });
        const { teamId, coach } = await setup(a);
        const rec = (id: string, days: number): [string, DocData] => [paths.audit(id), { op: 'invite', teamId, byUid: coach, at: old(a, days) }];
        const ids = async (): Promise<string[]> => (await a.store.query(paths.auditAll)).map((d) => d.id).filter((id) => id.startsWith('aud_t')).sort();
        a.clock.set(T0 + 2 * 3_600_000); // the throttle of the setup calls has passed
        await seed(a, [rec('aud_t_old1', 366), rec('aud_t_old2', 400), rec('aud_t_edge', 365), rec('aud_t_new', 364)]);
        expect((await a.call(coach, 'members.list', { params: { teamId } })).ok).toBe(true);
        expect(await ids()).toEqual(['aud_t_edge', 'aud_t_new']);
        // throttled: a new old record survives the next calls inside the hour, and goes after it
        await seed(a, [rec('aud_t_old3', 500)]);
        a.clock.set(a.clock.now() + 30 * 60_000);
        await a.call(coach, 'members.list', { params: { teamId } });
        expect(await ids()).toContain('aud_t_old3');
        a.clock.set(a.clock.now() + 31 * 60_000);
        await a.call(coach, 'members.list', { params: { teamId } });
        expect(await ids()).not.toContain('aud_t_old3');
        // a failing pass: the request still answers, the record stays until the next pass
        await seed(a, [rec('aud_t_old4', 500)]);
        a.clock.set(a.clock.now() + 61 * 60_000);
        flaky!.failOn('runTransaction', 1);
        expect((await a.call(coach, 'members.list', { params: { teamId } })).ok).toBe(true);
        expect(await ids()).toContain('aud_t_old4');
        flaky!.heal();
        a.clock.set(a.clock.now() + 61 * 60_000);
        await a.call(coach, 'members.list', { params: { teamId } });
        expect(await ids()).not.toContain('aud_t_old4');
      });
    });

    describe('pruning, latency (review of STORY-140)', () => {
      it('the audit pass handles ONE batch per call; a full batch (more left) or a failure allows a retry after a minute, a finished pass an hour', async () => {
        const a = await make();
        const { teamId, coach } = await setup(a);
        const batch = defaultServerConfig.batchSize;
        a.clock.set(T0 + 2 * 3_600_000);
        await seed(a, Array.from({ length: batch + 50 }, (_, i) => [paths.audit(`aud_o${i}`), { op: 'invite', teamId, byUid: coach, at: a.clock.now() - 400 * DAY }] as [string, DocData]));
        const left = async (): Promise<number> => (await a.store.query(paths.auditAll)).filter((d) => d.id.startsWith('aud_o')).length;
        await a.call(coach, 'members.list', { params: { teamId } });
        expect(await left()).toBe(50); // one batch of 400, not five
        await a.call(coach, 'members.list', { params: { teamId } });
        expect(await left()).toBe(50); // inside the retry delay: no pass
        a.clock.set(a.clock.now() + 61_000);
        await a.call(coach, 'members.list', { params: { teamId } });
        expect(await left()).toBe(0); // the retry delay, not an hour
        // that pass was short of a full batch: now the hour applies
        await seed(a, [[paths.audit('aud_o_late'), { op: 'invite', teamId, byUid: coach, at: a.clock.now() - 400 * DAY }]]);
        a.clock.set(a.clock.now() + 5 * 60_000);
        await a.call(coach, 'members.list', { params: { teamId } });
        expect(await left()).toBe(1);
      });

      it('the throttle is not consumed by a failed attempt: the next call after the retry delay prunes', async () => {
        let flaky: FlakyStore | undefined;
        const a = await make(async () => {
          const h = await factory();
          flaky = new FlakyStore(h.store);
          return { store: flaky, cleanup: h.cleanup };
        });
        const { teamId, coach } = await setup(a);
        a.clock.set(T0 + 2 * 3_600_000);
        await seed(a, [[paths.audit('aud_o_f'), { op: 'invite', teamId, byUid: coach, at: a.clock.now() - 400 * DAY }]]);
        flaky!.failOn('runTransaction', 1);
        expect((await a.call(coach, 'members.list', { params: { teamId } })).ok).toBe(true);
        flaky!.heal();
        expect(await a.store.get(paths.audit('aud_o_f'))).not.toBeNull();
        a.clock.set(a.clock.now() + 61_000);
        await a.call(coach, 'members.list', { params: { teamId } });
        expect(await a.store.get(paths.audit('aud_o_f'))).toBeNull();
      });

      it('deleteInBatches checks the deadline before every chunk', async () => {
        const a = await make();
        const docs = Array.from({ length: 25 }, (_, i) => `apps/futsal/zz/doc${i}`);
        await seed(a, docs.map((p) => [p, { x: 1 }] as [string, DocData]));
        let checks = 0;
        const deadline = { check: (what: string) => void (++checks > 2 && (() => { throw new RetryLater(what); })()) };
        await expect(deleteInBatches(a.store, docs, 10, deadline, 'zz')).rejects.toBeInstanceOf(RetryLater);
        expect((await a.store.query('apps/futsal/zz')).length).toBe(5); // two chunks of ten went, the third was not started
      });
    });

    // ---------------------------------------------------------------- the team delete cascade

    describe('team delete cascade at scale', () => {
      const uidOf = (i: number): string => `u_z${String(i).padStart(5, '0')}`;
      /** A team with many tactics (some with comments), members (each with a mirror), invitations (each with an index entry), audit records and counters. */
      async function bigTeam(a: Api, n: { tactics: number; members: number; invites: number; audit: number; commentsOn: number }) {
        const base = await setup(a);
        const { teamId } = base;
        await save(a, base.pat, teamId, 'through the API'); // the counters document exists (the seeded documents below make it stale; the cascade does not care)
        const docs: Array<[string, DocData]> = [];
        for (let i = 0; i < n.tactics; i++) docs.push(tacticDoc(teamId, `tac_z${i}`, base.pat, i % 3 === 0 ? 'private' : 'team'));
        for (let i = 0; i < n.commentsOn; i++) docs.push([paths.comment(teamId, `tac_z${i}`, `com_z${i}`), { id: `com_z${i}`, tacticId: `tac_z${i}`, authorUid: base.pat, body: 'x', createdAt: T0 }]);
        for (let i = 0; i < n.members; i++) {
          docs.push([paths.member(teamId, uidOf(i)), { uid: uidOf(i), role: 'player', displayName: `M${i}`, joinedAt: T0 + i, revokedAt: null }]);
          docs.push([paths.user(uidOf(i)), { uid: uidOf(i), isAdmin: false, teamIds: [teamId, 'team_other'] }]);
        }
        for (let i = 0; i < n.invites; i++) {
          docs.push([paths.invite(teamId, `inv_z${i}`), { id: `inv_z${i}`, teamId, role: 'player', tokenHash: `hz${i}`, createdBy: base.coach, createdAt: T0, expiresAt: T0 + 7 * DAY }]);
          docs.push([`apps/futsal/inviteIndex/hz${i}`, { teamId, inviteId: `inv_z${i}` }]);
        }
        for (let i = 0; i < n.audit; i++) docs.push([paths.audit(`aud_z${i}`), { op: 'invite', teamId, byUid: base.coach, at: T0 + i }]);
        await seed(a, docs);
        return base;
      }
      const leftovers = async (a: Api, teamId: string, n: { invites: number; members: number }): Promise<string[]> => {
        const out: string[] = [];
        for (const c of ['members', 'invites', 'tactics', 'meta']) for (const d of await a.store.query(`${paths.team(teamId)}/${c}`)) out.push(d.path);
        for (let i = 0; i < 450; i++) if (await a.store.get(paths.comment(teamId, `tac_z${i}`, `com_z${i}`))) out.push(`comment ${i}`);
        for (let i = 0; i < n.invites; i++) if (await a.store.get(`apps/futsal/inviteIndex/hz${i}`)) out.push(`index ${i}`);
        for (const d of await a.store.query(paths.auditAll, { where: [{ field: 'teamId', op: '==', value: teamId }] })) if (d.data['op'] !== 'teamDelete') out.push(d.path); // the one closing record stays by design
        for (let i = 0; i < n.members; i++) if (String((await a.store.get(paths.user(uidOf(i))))!['teamIds']) !== 'team_other') out.push(`mirror ${i}`);
        if (await a.store.get(paths.team(teamId))) out.push(paths.team(teamId));
        return out;
      };

      it('450 tactics, members, invitations and audit records are deleted across batch boundaries (batches of 400, counters and meta included)', async () => {
        const a = await make();
        const n = { tactics: 450, members: 450, invites: 450, audit: 450, commentsOn: 450 };
        const { admin, teamId } = await bigTeam(a, n);
        expect(await a.store.get(paths.teamCounters(teamId))).not.toBeNull();
        expect(await a.call(admin, 'teams.delete', { params: { teamId }, body: { confirmName: 'Falcons' } })).toEqual({ ok: true, value: {} });
        expect(await leftovers(a, teamId, n)).toEqual([]);
        expect(await a.store.get(paths.teamCounters(teamId))).toBeNull();
        const audits = (await a.store.query(paths.auditAll, { where: [{ field: 'teamId', op: '==', value: teamId }] })).map((d) => d.data['op']);
        expect(audits).toEqual(['teamDelete']); // earlier records are gone; the closing record (who, which team, when) stays
      }, 120_000);

      it('resumable: a store that fails after k writes, repeated until done, leaves nothing and never reopens the team', async () => {
        let wb: WriteBudgetStore | undefined;
        const a = await make(
          async () => {
            const h = await factory();
            wb = new WriteBudgetStore(h.store);
            return { store: wb, cleanup: h.cleanup };
          },
          { config: { ...relaxedConfig, batchSize: 40 } },
        );
        const n = { tactics: 130, members: 90, invites: 90, audit: 60, commentsOn: 50 };
        const { admin, teamId, pat } = await bigTeam(a, n);
        let attempts = 0;
        let before = Number.POSITIVE_INFINITY;
        for (;;) {
          attempts++;
          expect(attempts, 'the delete must make progress on every attempt').toBeLessThan(80);
          wb!.refill(100);
          try {
            const r = await a.call(admin, 'teams.delete', { params: { teamId }, body: { confirmName: 'Falcons' } });
            expect(r).toEqual({ ok: true, value: {} });
            break;
          } catch {
            const team = await a.store.get(paths.team(teamId));
            expect(team!['status']).toBe('deleting'); // closed from the first attempt on
            expect(await a.call(pat, 'tactics.list', { params: { teamId } })).toEqual({ ok: false, error: { code: 'not_found' } });
            const remaining = (await a.store.query(paths.tactics(teamId))).length + (await a.store.query(paths.members(teamId))).length + (await a.store.query(paths.invites(teamId))).length;
            expect(remaining).toBeLessThanOrEqual(before);
            before = remaining;
          }
        }
        expect(attempts).toBeGreaterThan(3);
        wb!.refill(Number.POSITIVE_INFINITY);
        expect(await leftovers(a, teamId, n)).toEqual([]);
      }, 120_000);

      it('deadline: a call that runs out of time stops with RetryLater, the team stays closed, a repeat finishes (503 and Retry-After at the router)', async () => {
        const a = await make(factory, { config: { ...relaxedConfig, deadlineMs: 0 } });
        const n = { tactics: 60, members: 5, invites: 5, audit: 5, commentsOn: 10 };
        const { admin, teamId } = await bigTeam(a, n);
        // the router: 503 with the one body every 503 has, plus Retry-After
        const token = await a.app.ctxFor(admin).minter.mint(admin, { futsal: true });
        const res = await a.fetch(new Request(`${BASE}/teams/${teamId}`, { method: 'DELETE', body: JSON.stringify({ confirmName: 'Falcons' }), headers: { authorization: `Bearer ${token}` } }));
        expect(res.status).toBe(503);
        expect(await res.text()).toBe('{"code":"unavailable"}');
        expect(res.headers.get('retry-after')).toBe('1');
        expect((await a.store.get(paths.team(teamId)))!['status']).toBe('deleting');
        // mid-run: a clock that moves on every reading, a small batch and a short deadline: some work is done, some is left
        let t = T0;
        const ticking: Clock = { now: () => (t += 1) };
        const ctx = { ...a.ctx(admin), clock: ticking, config: { ...relaxedConfig, batchSize: 10, deadlineMs: 12 } };
        await expect(deleteTeamCascade(ctx, teamId, admin)).rejects.toBeInstanceOf(RetryLater);
        const left = (await a.store.query(paths.tactics(teamId))).length;
        expect(left).toBeGreaterThan(0);
        expect(left).toBeLessThan(61);
        // the repeat, with time enough, finishes the job
        expect(await deleteTeamCascade({ ...a.ctx(admin), config: relaxedConfig }, teamId, admin)).toEqual({ ok: true, value: undefined });
        expect(await leftovers(a, teamId, n)).toEqual([]);
      });
    });
  });
}
