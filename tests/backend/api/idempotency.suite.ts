import { afterEach, describe, expect, it } from 'vitest';
import { teamsConfig } from '@/core/teams/config';
import { defaultServerConfig } from '../../../backend/src/config';
import { canonicalJson, pruneIdem } from '../../../backend/src/idempotency';
import { paths } from '../../../backend/src/paths';
import { DAY, addPlayer, bootstrapAdmin, buildTeam, forgetCounters, makeApi, tacticInput } from '../../support/api';
import type { Api, StoreFactory } from '../../support/api';
import { assertCountersMatchData } from '../../support/counters';
import { T0 } from '../../support/world';

const INVALID = { ok: false, error: { code: 'invalid' } };
const NOT_FOUND = { ok: false, error: { code: 'not_found' } };
type Uid = `u_${string}`;
type Tac = { id: string; title: string; version: number };
type Team = { id: string; name: string };

const rid = (n: number | string): string => `req_synthetic_key_${n}`; // 16 to 64 of [A-Za-z0-9_-]

/** STORY-141: the idempotency key of tactic Save and createTeam. Runs over MemoryStore and over the Firestore emulator. */
export function describeIdempotencyApi(name: string, factory: StoreFactory): void {
  describe(`Idempotency key: ${name}`, () => {
    const open: Api[] = [];
    const make = async (): Promise<Api> => {
      const a = await makeApi(factory);
      open.push(a);
      return a;
    };
    afterEach(async () => {
      for (const a of open.splice(0)) await a.cleanup();
    });
    async function setup(a: Api) {
      const admin = await bootstrapAdmin(a);
      const t = await buildTeam(a, admin, 'Falcons', 890_000_001);
      const pat = await addPlayer(a, t.teamId, t.coach, 890_000_002, 'Pat');
      const sam = await addPlayer(a, t.teamId, t.coach, 890_000_003, 'Sam');
      return { admin, ...t, pat, sam };
    }
    const saveKeyed = (a: Api, who: Uid, teamId: string, key: string | undefined, title = 'Corner play', visibility: 'private' | 'team' = 'team') =>
      a.call<Tac>(who, 'tactics.save', { params: { teamId }, body: { ...tacticInput(title, visibility), ...(key !== undefined ? { requestId: key } : {}) } });
    const tacticDocs = async (a: Api, teamId: string) => a.store.query(paths.tactics(teamId));
    const records = async (a: Api, uid: string) => a.store.query(paths.idemAll(uid));

    it('canonicalJson sorts keys and skips undefined properties, as JSON.stringify does', () => {
      expect(canonicalJson({ b: 1, a: 'x' })).toBe('{"a":"x","b":1}');
      expect(canonicalJson({ a: 1, b: undefined } as never)).toBe(canonicalJson({ a: 1 }));
      expect(canonicalJson({ n: { z: undefined, y: [1, { q: undefined }] } } as never)).toBe('{"n":{"y":[1,{}]}}');
    });

    describe('tactics.save', () => {
      it('the same key and the same input twice: one tactic, the same answer; the counters count it once', async () => {
        const a = await make();
        const { teamId, pat } = await setup(a);
        const first = await saveKeyed(a, pat, teamId, rid(1));
        const again = await saveKeyed(a, pat, teamId, rid(1));
        expect(first.ok).toBe(true);
        expect(again).toEqual(first);
        expect(await tacticDocs(a, teamId)).toHaveLength(1);
        await assertCountersMatchData(a.store, teamId, { present: true });
        const doc = await a.store.get(paths.teamCounters(teamId));
        expect(doc).toMatchObject({ shared: 1, [`own_${pat}`]: 1 });
      });

      it('the record is written with the tactic: scope, body hash, result id and a window of 24 hours; it holds no title, content or Telegram id', async () => {
        const a = await make();
        const { teamId, pat } = await setup(a);
        const first = await saveKeyed(a, pat, teamId, rid(2));
        const recs = await records(a, pat);
        expect(recs).toHaveLength(1);
        expect(recs[0]!.path).toMatch(/^apps\/futsal\/users\/u_[a-z0-9]{20}\/idem\/[0-9a-f]{64}$/);
        expect(recs[0]!.data).toEqual({ scope: 'tactics.save', bodyHash: expect.stringMatching(/^[0-9a-f]{64}$/), resultId: (first as { value: Tac }).value.id, createdAt: T0, expiresAt: T0 + defaultServerConfig.idempotency.windowMs });
        expect(JSON.stringify(recs[0]!.data)).not.toContain('Corner');
        expect(recs[0]!.data['expiresAt']).toBe(T0 + DAY);
      });

      it('the replay is decided BEFORE the quota: a full author quota still answers the original, and the quota is spent once', async () => {
        const a = await make();
        const { teamId, pat } = await setup(a);
        for (let i = 0; i < teamsConfig.maxTacticsPerAuthor - 1; i++) await a.store.set(paths.tactic(teamId, `tac_fill${i}`), { id: `tac_fill${i}`, authorUid: pat, visibility: 'private' });
        await forgetCounters(a.store, teamId);
        const last = await saveKeyed(a, pat, teamId, rid(3), 'The last place', 'private');
        expect(last.ok).toBe(true); // took the last free place
        expect(await saveKeyed(a, pat, teamId, rid(4), 'Over', 'private')).toEqual({ ok: false, error: { code: 'quota' } });
        expect(await saveKeyed(a, pat, teamId, rid(3), 'The last place', 'private')).toEqual(last); // the replay needs no place
        expect(await tacticDocs(a, teamId)).toHaveLength(teamsConfig.maxTacticsPerAuthor);
        await assertCountersMatchData(a.store, teamId, { present: true });
      });

      it('the same key with a different input is invalid and creates nothing (title, visibility, content or another team)', async () => {
        const a = await make();
        const { teamId, pat } = await setup(a);
        expect((await saveKeyed(a, pat, teamId, rid(5), 'One')).ok).toBe(true);
        expect(await saveKeyed(a, pat, teamId, rid(5), 'Two')).toEqual(INVALID);
        expect(await saveKeyed(a, pat, teamId, rid(5), 'One', 'private')).toEqual(INVALID);
        const other = tacticInput('One');
        other.content = { ...other.content, sideColors: { s1: '#112233', s2: '#445566' } };
        expect(await a.call(pat, 'tactics.save', { params: { teamId }, body: { ...other, requestId: rid(5) } })).toEqual(INVALID);
        expect(await tacticDocs(a, teamId)).toHaveLength(1);
        await assertCountersMatchData(a.store, teamId, { present: true });
      });

      it('equal inputs hash alike whatever the spelling: extra spaces and tag case do not make a "different" body', async () => {
        const a = await make();
        const { teamId, pat } = await setup(a);
        const one = await a.call<Tac>(pat, 'tactics.save', { params: { teamId }, body: { ...tacticInput('  Corner   play ', 'team', ['Set Piece']), requestId: rid(6) } });
        const two = await a.call<Tac>(pat, 'tactics.save', { params: { teamId }, body: { ...tacticInput('Corner play', 'team', [' set piece ']), requestId: rid(6) } });
        expect(one.ok).toBe(true);
        expect(two).toEqual(one);
      });

      it('five parallel calls with one key make exactly one tactic and all get the same answer', async () => {
        const a = await make();
        const { teamId, pat } = await setup(a);
        const rs = await Promise.all([1, 2, 3, 4, 5].map(() => saveKeyed(a, pat, teamId, rid(7))));
        expect(rs.every((r) => r.ok)).toBe(true);
        expect(new Set(rs.map((r) => (r as { value: Tac }).value.id)).size).toBe(1);
        expect(await tacticDocs(a, teamId)).toHaveLength(1);
        expect(await records(a, pat)).toHaveLength(1);
        await assertCountersMatchData(a.store, teamId, { present: true });
      });

      it('without a key two calls make two tactics (an old client behaves as before), and a key-less call writes no record', async () => {
        const a = await make();
        const { teamId, pat } = await setup(a);
        const x = await saveKeyed(a, pat, teamId, undefined);
        const y = await saveKeyed(a, pat, teamId, undefined);
        expect(x.ok && y.ok && x.value.id !== y.value.id).toBe(true);
        expect(await tacticDocs(a, teamId)).toHaveLength(2);
        expect(await records(a, pat)).toHaveLength(0);
      });

      it('the replay after the tactic was deleted is not_found, and the record does not bring it back', async () => {
        const a = await make();
        const { teamId, pat } = await setup(a);
        const first = (await saveKeyed(a, pat, teamId, rid(8))) as { ok: true; value: Tac };
        expect((await a.call(pat, 'tactics.delete', { params: { teamId, tacticId: first.value.id } })).ok).toBe(true);
        expect(await saveKeyed(a, pat, teamId, rid(8))).toEqual(NOT_FOUND);
        expect(await tacticDocs(a, teamId)).toHaveLength(0);
        await assertCountersMatchData(a.store, teamId);
      });

      it('the replay returns the tactic as it is now (a later edit is not undone)', async () => {
        const a = await make();
        const { teamId, pat } = await setup(a);
        const first = (await saveKeyed(a, pat, teamId, rid(9), 'Plan')) as { ok: true; value: Tac };
        await a.call(pat, 'tactics.update', { params: { teamId, tacticId: first.value.id }, body: { input: tacticInput('Plan B'), expectedVersion: 1 } });
        const again = await saveKeyed(a, pat, teamId, rid(9), 'Plan');
        expect(again).toMatchObject({ ok: true, value: { id: first.value.id, title: 'Plan B', version: 2 } });
        expect(await tacticDocs(a, teamId)).toHaveLength(1);
      });

      it('an expired record is ignored: the same key creates a new tactic and overwrites the record', async () => {
        const a = await make();
        const { teamId, pat } = await setup(a);
        const first = (await saveKeyed(a, pat, teamId, rid(10))) as { ok: true; value: Tac };
        a.clock.set(T0 + DAY - 1);
        expect(await saveKeyed(a, pat, teamId, rid(10))).toEqual(first); // still inside the window
        a.clock.set(T0 + DAY);
        const second = (await saveKeyed(a, pat, teamId, rid(10))) as { ok: true; value: Tac };
        expect(second.ok).toBe(true);
        expect(second.value.id).not.toBe(first.value.id);
        expect(await tacticDocs(a, teamId)).toHaveLength(2);
        const recs = await records(a, pat);
        expect(recs).toHaveLength(1);
        expect(recs[0]!.data['resultId']).toBe(second.value.id);
        await assertCountersMatchData(a.store, teamId, { present: true });
      });

      it('two people with the same key do not collide: each gets his own tactic and his own record', async () => {
        const a = await make();
        const { teamId, pat, sam } = await setup(a);
        const [x, y] = await Promise.all([saveKeyed(a, pat, teamId, rid(11)), saveKeyed(a, sam, teamId, rid(11))]);
        expect(x.ok && y.ok && x.value.id !== y.value.id).toBe(true);
        expect(await tacticDocs(a, teamId)).toHaveLength(2);
        expect(await records(a, pat)).toHaveLength(1);
        expect(await records(a, sam)).toHaveLength(1);
        // his replay is his own tactic; nobody else's key is consulted
        expect(await saveKeyed(a, sam, teamId, rid(11))).toEqual(y);
      });

      it('the key is scoped to the team: the same key for another team is a new action', async () => {
        const a = await make();
        const { admin, teamId, coach } = await setup(a);
        const other = await buildTeam(a, admin, 'Eagles', 890_000_010, 'Otto');
        const inv = (await a.call<{ token: string }>(other.coach, 'invitations.create', { params: { teamId: other.teamId }, body: { role: 'player' } })) as { value: { token: string } };
        expect((await a.login(890_000_001, 'Coach', inv.value.token)).ok).toBe(true); // the coach of Falcons (a returning account) joins Eagles too
        expect((await a.call(coach, 'invitations.accept', { body: { token: inv.value.token } })).ok).toBe(true);
        const x = (await saveKeyed(a, coach, teamId, rid(12))) as { ok: true; value: Tac };
        const y = (await saveKeyed(a, coach, other.teamId, rid(12))) as { ok: true; value: Tac };
        expect(y.ok && y.value.id !== x.value.id).toBe(true);
        expect(await saveKeyed(a, coach, other.teamId, rid(12))).toEqual(y);
        expect(await records(a, coach)).toHaveLength(2);
      });

      it('access still decides first: a stranger or a removed member gets his usual refusal, not a replay', async () => {
        const a = await make();
        const { teamId, coach, pat } = await setup(a);
        expect((await saveKeyed(a, pat, teamId, rid(13))).ok).toBe(true);
        expect((await a.call(coach, 'members.remove', { params: { teamId, uid: pat } })).ok).toBe(true);
        expect(await saveKeyed(a, pat, teamId, rid(13))).toEqual({ ok: false, error: { code: 'revoked' } });
      });

      it('a bad key is invalid: too short, too long, a forbidden character; and tactics.update takes no key', async () => {
        const a = await make();
        const { teamId, pat } = await setup(a);
        for (const bad of ['short', 'x'.repeat(65), `${'a'.repeat(15)} `, `${'a'.repeat(15)}/`, `${'a'.repeat(15)}é`, '']) expect(await saveKeyed(a, pat, teamId, bad), JSON.stringify(bad)).toEqual(INVALID);
        for (const good of ['a'.repeat(16), 'A_b-9'.repeat(12) + 'abcd']) expect((await saveKeyed(a, pat, teamId, good, `t ${good.length}`)).ok, good).toBe(true);
        const t = (await saveKeyed(a, pat, teamId, undefined, 'Plan')) as { ok: true; value: Tac };
        expect(await a.call(pat, 'tactics.update', { params: { teamId, tacticId: t.value.id }, body: { input: tacticInput('Plan 2'), expectedVersion: 1, requestId: rid(14) } })).toEqual(INVALID);
        expect(await a.call(pat, 'tactics.update', { params: { teamId, tacticId: t.value.id }, body: { input: { ...tacticInput('Plan 2'), requestId: rid(14) }, expectedVersion: 1 } })).toEqual(INVALID);
      });

      it('lazy pruning: a keyed write deletes at most 20 of the user\'s expired records, never a live one, never another user\'s', async () => {
        const a = await make();
        const { teamId, pat, sam } = await setup(a);
        const rec = (uid: string, i: number, expiresAt: number) => a.store.set(paths.idem(uid, `h${String(i).padStart(2, '0')}`), { scope: 'tactics.save', bodyHash: 'x', resultId: 'tac_gone', createdAt: T0 - 2 * DAY, expiresAt });
        for (let i = 0; i < 25; i++) await rec(pat, i, T0 - 1 - i);
        await rec(pat, 90, T0 + 1000); // still live
        await rec(sam, 0, T0 - 1); // another user's, expired
        expect((await saveKeyed(a, pat, teamId, rid(15))).ok).toBe(true);
        const mine = await records(a, pat);
        expect(mine.filter((d) => (d.data['expiresAt'] as number) <= T0)).toHaveLength(5);
        expect(mine).toHaveLength(5 + 1 + 1); // 5 left expired, the live one, the new one
        expect(await records(a, sam)).toHaveLength(1);
        // a call without a key prunes nothing
        await saveKeyed(a, pat, teamId, undefined, 'No key');
        expect(await records(a, pat)).toHaveLength(7);
        // the next keyed write finishes the job
        await saveKeyed(a, pat, teamId, rid(16), 'Another');
        expect((await records(a, pat)).filter((d) => (d.data['expiresAt'] as number) <= T0)).toHaveLength(0);
      });

      it('a team that is being deleted refuses a keyed save as not_found: no replay, no new tactic, no new record', async () => {
        const a = await make();
        const { teamId, pat } = await setup(a);
        expect((await saveKeyed(a, pat, teamId, rid(18))).ok).toBe(true);
        expect(await records(a, pat)).toHaveLength(1);
        await a.store.set(paths.team(teamId), { ...(await a.store.get(paths.team(teamId)))!, status: 'deleting' });
        expect(await saveKeyed(a, pat, teamId, rid(18))).toEqual(NOT_FOUND); // the old key: not a replay
        expect(await saveKeyed(a, pat, teamId, rid(19), 'New one')).toEqual(NOT_FOUND); // a new key: nothing is created
        expect(await records(a, pat)).toHaveLength(1);
        expect(await tacticDocs(a, teamId)).toHaveLength(1);
      });

      it('pruneIdem itself respects its batch limit: 45 expired records go in rounds of 20, then 20, then 5; live ones stay; a store failure is swallowed', async () => {
        const a = await make();
        const { pat } = await setup(a);
        for (let i = 0; i < 45; i++) await a.store.set(paths.idem(pat, `h${String(i).padStart(2, '0')}`), { scope: 'tactics.save', bodyHash: 'x', resultId: 'tac_gone', createdAt: T0 - 2 * DAY, expiresAt: T0 - 1 - i });
        await a.store.set(paths.idem(pat, 'live'), { scope: 'tactics.save', bodyHash: 'x', resultId: 'tac_gone', createdAt: T0, expiresAt: T0 + 5 });
        // a small write batch (7) must not change how many records one pass takes: the pass takes `pruneBatch` and writes them in chunks
        const ctx = { store: a.store, clock: a.clock, config: { ...defaultServerConfig, batchSize: 7 } };
        expect(await pruneIdem(ctx, pat)).toBe(20);
        expect(await records(a, pat)).toHaveLength(26);
        expect(await pruneIdem(ctx, pat)).toBe(20);
        expect(await pruneIdem(ctx, pat)).toBe(5);
        expect(await pruneIdem(ctx, pat)).toBe(0);
        expect((await records(a, pat)).map((d) => d.path.split('/').pop())).toEqual(['live']);
        const broken = { ...ctx, store: { ...a.store, query: async () => { throw new Error('store down'); } } } as unknown as typeof ctx;
        expect(await pruneIdem(broken, pat)).toBe(0);
      });

      it('a malformed or foreign record is treated as absent (a new tactic is made and the record is replaced)', async () => {
        const a = await make();
        const { teamId, pat } = await setup(a);
        const first = (await saveKeyed(a, pat, teamId, rid(17))) as { ok: true; value: Tac };
        const [r] = await records(a, pat);
        await a.store.set(r!.path, { scope: 'teams.create', resultId: 5 });
        const second = (await saveKeyed(a, pat, teamId, rid(17))) as { ok: true; value: Tac };
        expect(second.ok && second.value.id !== first.value.id).toBe(true);
        expect((await records(a, pat))[0]!.data['scope']).toBe('tactics.save');
      });
    });

    describe('teams.create', () => {
      const create = (a: Api, who: Uid, name: string, key?: string) => a.call<Team>(who, 'teams.create', { body: { name, ...(key !== undefined ? { requestId: key } : {}) } });
      const teams = async (a: Api) => a.store.query(paths.teams);

      it('the same key and name twice: one team, one audit record, the same answer (an unkeyed repeat is the duplicate-name refusal as before)', async () => {
        const a = await make();
        const admin = await bootstrapAdmin(a);
        const first = await create(a, admin, 'Falcons', rid(20));
        expect(first.ok).toBe(true);
        expect(await create(a, admin, '  Falcons  ', rid(20))).toEqual(first); // the cleaned name is the body: spaces do not make it another one
        expect(await teams(a)).toHaveLength(1);
        expect(await records(a, admin)).toHaveLength(1);
      });

      it('the same key with a different name is invalid and creates nothing', async () => {
        const a = await make();
        const admin = await bootstrapAdmin(a);
        expect((await create(a, admin, 'Falcons', rid(21))).ok).toBe(true);
        expect(await create(a, admin, 'Eagles', rid(21))).toEqual(INVALID);
        expect(await teams(a)).toHaveLength(1);
      });

      it('an unkeyed repeat is refused as a duplicate, as before; a keyed replay writes no second audit record', async () => {
        const a = await make();
        const admin = await bootstrapAdmin(a);
        const first = await create(a, admin, 'Falcons', rid(22));
        expect(await create(a, admin, 'Falcons')).toEqual(INVALID);
        expect(await create(a, admin, 'Falcons', rid(22))).toEqual(first);
        expect(await teams(a)).toHaveLength(1);
        expect(await a.store.query(paths.auditAll, { where: [{ field: 'op', op: '==', value: 'teamCreate' }] })).toHaveLength(1);
      });

      it('five parallel calls with one key make exactly one team', async () => {
        const a = await make();
        const admin = await bootstrapAdmin(a);
        const rs = await Promise.all([1, 2, 3, 4, 5].map(() => create(a, admin, 'Falcons', rid(23))));
        expect(rs.every((r) => r.ok)).toBe(true);
        expect(new Set(rs.map((r) => (r as { value: Team }).value.id)).size).toBe(1);
        expect(await teams(a)).toHaveLength(1);
        expect(await records(a, admin)).toHaveLength(1);
      });

      it('the replay after the team was deleted is not_found; an expired key makes a new team', async () => {
        const a = await make();
        const admin = await bootstrapAdmin(a);
        const first = (await create(a, admin, 'Falcons', rid(24))) as { ok: true; value: Team };
        expect((await a.call(admin, 'teams.delete', { params: { teamId: first.value.id }, body: { confirmName: 'Falcons' } })).ok).toBe(true);
        expect(await create(a, admin, 'Falcons', rid(24))).toEqual(NOT_FOUND);
        a.clock.set(T0 + DAY);
        const again = (await create(a, admin, 'Falcons', rid(24))) as { ok: true; value: Team };
        expect(again.ok && again.value.id !== first.value.id).toBe(true);
        expect(await teams(a)).toHaveLength(1);
      });

      it('two Admins with the same key do not collide; a non-Admin is forbidden before any record is read', async () => {
        const a = await make();
        const admin = await bootstrapAdmin(a);
        const admin2 = await bootstrapAdmin(a, 810_000_002, 'Admin Two');
        const [x, y] = await Promise.all([create(a, admin, 'Falcons', rid(25)), create(a, admin2, 'Eagles', rid(25))]);
        expect(x.ok && y.ok && x.value.id !== y.value.id).toBe(true);
        const { coach } = await buildTeam(a, admin, 'Lions', 890_000_020);
        expect(await create(a, coach, 'Tigers', rid(26))).toEqual({ ok: false, error: { code: 'forbidden' } });
        expect(await records(a, coach)).toHaveLength(0);
      });

      it('a bad key is invalid', async () => {
        const a = await make();
        const admin = await bootstrapAdmin(a);
        for (const bad of ['short', 'x'.repeat(65), `${'a'.repeat(15)}!`]) expect(await create(a, admin, 'Falcons', bad), bad).toEqual(INVALID);
        expect(await teams(a)).toHaveLength(0);
      });

      it('lazy pruning after a keyed team creation', async () => {
        const a = await make();
        const admin = await bootstrapAdmin(a);
        for (let i = 0; i < 3; i++) await a.store.set(paths.idem(admin, `old${i}`), { scope: 'teams.create', bodyHash: 'x', resultId: 'team_gone', createdAt: T0 - 2 * DAY, expiresAt: T0 - 1 });
        expect((await create(a, admin, 'Falcons', rid(27))).ok).toBe(true);
        expect(await records(a, admin)).toHaveLength(1);
      });
    });
  });
}
