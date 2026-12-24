import { afterEach, describe, expect, it } from 'vitest';
import { paths } from '../../../backend/src/paths';
import { addPlayer, bootstrapAdmin, buildTeam, makeApi, tacticInput } from '../../support/api';
import type { Api, StoreFactory } from '../../support/api';
import { FlakyStore } from '../../support/flaky';
import { T0 } from '../../support/world';

const FORBIDDEN = { ok: false, error: { code: 'forbidden' } };
const NOT_FOUND = { ok: false, error: { code: 'not_found' } };
const INVALID = { ok: false, error: { code: 'invalid' } };

/** Team endpoints and the delete cascade (STORY-045, 046, 047, 048; N10, N19, AC-DEL). */
export function describeTeamsApi(name: string, factory: StoreFactory): void {
  describe(`Teams and delete cascade: ${name}`, () => {
    const open: Api[] = [];
    const make = async (f: StoreFactory = factory): Promise<Api> => {
      const a = await makeApi(f);
      open.push(a);
      return a;
    };
    afterEach(async () => {
      for (const a of open.splice(0)) await a.cleanup();
    });

    describe('create, rename, list', () => {
      it('only the Admin creates a team; a team admin and a player are forbidden', async () => {
        const a = await make();
        const admin = await bootstrapAdmin(a);
        const { teamId, coach } = await buildTeam(a, admin, 'Falcons', 820_000_001);
        const player = await addPlayer(a, teamId, coach, 820_000_002, 'Pat');
        expect(await a.call(coach, 'teams.create', { body: { name: 'Eagles' } })).toEqual(FORBIDDEN);
        expect(await a.call(player, 'teams.create', { body: { name: 'Eagles' } })).toEqual(FORBIDDEN);
        const r = await a.call<{ id: string; status: string; memberCount: number; teamAdmins: unknown[] }>(admin, 'teams.create', { body: { name: '  Eagles   United ' } });
        expect(r).toMatchObject({ ok: true, value: { name: 'Eagles United', status: 'active', memberCount: 0, teamAdmins: [] } });
        const audit = await a.store.query(paths.auditAll, { where: [{ field: 'op', op: '==', value: 'teamCreate' }] });
        expect(audit.length).toBe(2);
      });

      it('names are 3 to 40 plain characters and unique, case-insensitively', async () => {
        const a = await make();
        const admin = await bootstrapAdmin(a);
        for (const name of ['ab', 'x'.repeat(41), '   ', 'Bad\u200BName', 'Rtl\u202Ename', 'Line\nbreak']) expect(await a.call(admin, 'teams.create', { body: { name } }), JSON.stringify(name)).toEqual(INVALID);
        expect((await a.call(admin, 'teams.create', { body: { name: 'abc' } })).ok).toBe(true);
        expect((await a.call(admin, 'teams.create', { body: { name: 'x'.repeat(40) } })).ok).toBe(true);
        expect(await a.call(admin, 'teams.create', { body: { name: 'Falcons' } })).toMatchObject({ ok: true });
        for (const dup of ['falcons', 'FALCONS', ' Falcons ', 'Fal\u0063ons']) expect(await a.call(admin, 'teams.create', { body: { name: dup } }), dup).toEqual(INVALID);
      });

      it('two simultaneous creates of one name: exactly one wins', async () => {
        const a = await make();
        const admin = await bootstrapAdmin(a);
        const rs = await Promise.all([a.call(admin, 'teams.create', { body: { name: 'Falcons' } }), a.call(admin, 'teams.create', { body: { name: 'FALCONS' } })]);
        expect(rs.filter((r) => r.ok)).toHaveLength(1);
        expect(rs.filter((r) => !r.ok)).toEqual([INVALID]);
      });

      it('rename: Admin only, unique, a case change of its own name is allowed, the old name is free again', async () => {
        const a = await make();
        const admin = await bootstrapAdmin(a);
        const { teamId, coach } = await buildTeam(a, admin, 'Falcons', 820_000_010);
        const other = (await a.call<{ id: string }>(admin, 'teams.create', { body: { name: 'Eagles' } })) as { value: { id: string } };
        expect(await a.call(coach, 'teams.rename', { params: { teamId }, body: { name: 'Hawks' } })).toEqual(FORBIDDEN);
        expect(await a.call(admin, 'teams.rename', { params: { teamId }, body: { name: 'eagles' } })).toEqual(INVALID);
        expect(await a.call(admin, 'teams.rename', { params: { teamId }, body: { name: 'FALCONS' } })).toMatchObject({ ok: true, value: { name: 'FALCONS' } });
        expect(await a.call(admin, 'teams.rename', { params: { teamId }, body: { name: 'Hawks' } })).toMatchObject({ ok: true });
        expect(await a.call(admin, 'teams.rename', { params: { teamId: other.value.id }, body: { name: 'Falcons' } })).toMatchObject({ ok: true });
        expect(await a.call(admin, 'teams.rename', { params: { teamId: 'team_missing' }, body: { name: 'Zzz' } })).toEqual(NOT_FOUND);
      });

      it('my teams: members see their own teams only; the Admin sees every team; a stranger sees none', async () => {
        const a = await make();
        const admin = await bootstrapAdmin(a);
        const t1 = await buildTeam(a, admin, 'Falcons', 820_000_020);
        const t2 = await buildTeam(a, admin, 'Eagles', 820_000_021);
        const mine = await a.call<Array<{ id: string; name: string }>>(t1.coach, 'teams.list');
        expect(mine.ok && mine.value.map((t) => t.id)).toEqual([t1.teamId]);
        const all = await a.call<Array<{ id: string }>>(admin, 'teams.list');
        expect(all.ok && all.value.map((t) => t.id).sort()).toEqual([t1.teamId, t2.teamId].sort());
        const solo = await addPlayer(a, t2.teamId, t2.coach, 820_000_022, 'Sam');
        await a.call(solo, 'members.leave', { params: { teamId: t2.teamId } });
        expect(await a.call(solo, 'teams.list')).toEqual({ ok: true, value: [] });
      });

      it('members: names, roles and opaque ids; the Admin reads any team, a stranger and a former member get not_found', async () => {
        const a = await make();
        const admin = await bootstrapAdmin(a);
        const { teamId, coach } = await buildTeam(a, admin, 'Falcons', 820_000_030);
        a.clock.set(T0 + 5000);
        const pat = await addPlayer(a, teamId, coach, 820_000_031, 'Pat');
        const other = await buildTeam(a, admin, 'Eagles', 820_000_032);
        const asAdmin = await a.call<Array<{ uid: string; role: string; displayName: string }>>(admin, 'members.list', { params: { teamId } });
        expect(asAdmin.ok && asAdmin.value.map((m) => [m.uid, m.role, m.displayName])).toEqual([[coach, 'teamAdmin', 'Coach'], [pat, 'player', 'Pat']]);
        expect((await a.call(pat, 'members.list', { params: { teamId } })).ok).toBe(true);
        expect(await a.call(other.coach, 'members.list', { params: { teamId } })).toEqual(NOT_FOUND);
        await a.call(pat, 'members.leave', { params: { teamId } });
        expect(await a.call(pat, 'members.list', { params: { teamId } })).toEqual(NOT_FOUND);
      });
    });

    describe('delete and the cascade', () => {
      async function populated(a: Api): Promise<{ admin: `u_${string}`; teamId: string; coach: `u_${string}`; pat: `u_${string}`; keepTeam: string; keepCoach: `u_${string}` }> {
        const admin = await bootstrapAdmin(a);
        const { teamId, coach } = await buildTeam(a, admin, 'Falcons', 830_000_001);
        const pat = await addPlayer(a, teamId, coach, 830_000_002, 'Pat');
        const keep = await buildTeam(a, admin, 'Eagles', 830_000_003, 'Keeper');
        await a.call(pat, 'invitations.accept', { body: { token: (await mintFor(a, keep.teamId, keep.coach)).token } }); // Pat is in two teams
        for (let i = 0; i < 3; i++) {
          const t = (await a.call<{ id: string }>(coach, 'tactics.save', { params: { teamId }, body: tacticInput(`Shared ${i}`) })) as { value: { id: string } };
          await a.call(pat, 'comments.add', { params: { teamId, tacticId: t.value.id }, body: { body: `c${i}` } });
        }
        await a.call(pat, 'tactics.save', { params: { teamId }, body: tacticInput('Pat draft', 'private') });
        await a.call(keep.coach, 'tactics.save', { params: { teamId: keep.teamId }, body: tacticInput('Keep me') });
        await mintFor(a, teamId, coach); // a pending invitation with its index entry
        return { admin, teamId, coach, pat, keepTeam: keep.teamId, keepCoach: keep.coach };
      }
      const mintFor = async (a: Api, teamId: string, by: `u_${string}`): Promise<{ token: string }> => ((await a.call<{ token: string }>(by, 'invitations.create', { params: { teamId }, body: { role: 'player' } })) as { value: { token: string } }).value;

      const everythingUnder = async (a: Api, teamId: string): Promise<string[]> => {
        const out: string[] = [];
        for (const t of await a.store.query(paths.tactics(teamId))) out.push(t.path);
        for (const c of ['members', 'invites', 'tactics']) for (const d of await a.store.query(`${paths.team(teamId)}/${c}`)) out.push(d.path);
        if (await a.store.get(paths.team(teamId))) out.push(paths.team(teamId));
        return out;
      };

      it('needs the Admin and the exact team name; a wrong name changes nothing', async () => {
        const a = await make();
        const { admin, teamId, coach, pat } = await populated(a);
        expect(await a.call(coach, 'teams.delete', { params: { teamId }, body: { confirmName: 'Falcons' } })).toEqual(FORBIDDEN);
        expect(await a.call(pat, 'teams.delete', { params: { teamId }, body: { confirmName: 'Falcons' } })).toEqual(FORBIDDEN);
        for (const confirmName of ['falcons', 'Falcons ', '', 'Falcon']) expect(await a.call(admin, 'teams.delete', { params: { teamId }, body: { confirmName } }), confirmName).toEqual(INVALID);
        expect((await a.store.get(paths.team(teamId)))!['status']).toBe('active');
        expect(await a.call(admin, 'teams.delete', { params: { teamId: 'team_missing' }, body: { confirmName: 'x' } })).toEqual(NOT_FOUND);
      });

      it('removes everything below the team, the mirrors and the name, keeps other teams, and leaves one teamDelete audit record', async () => {
        const a = await make();
        const { admin, teamId, coach, pat, keepTeam, keepCoach } = await populated(a);
        expect(await a.call(admin, 'teams.delete', { params: { teamId }, body: { confirmName: 'Falcons' } })).toEqual({ ok: true, value: {} });
        expect(await everythingUnder(a, teamId)).toEqual([]);
        expect(await a.store.query(`${paths.team(teamId)}/members`)).toEqual([]);
        // comments of the deleted tactics are gone too (nothing at all under the team path)
        for (const d of await a.store.query(paths.teams)) expect(d.path).not.toContain(teamId);
        // invitation index entries of this team are gone, and the user mirrors dropped the team
        for (const d of await a.store.query('apps/futsal/inviteIndex')) expect(d.data['teamId']).not.toBe(teamId);
        expect((await a.store.get(paths.user(coach)))!['teamIds']).toEqual([]);
        expect((await a.store.get(paths.user(pat)))!['teamIds']).toEqual([keepTeam]);
        // the name is free again; the other team is intact
        expect((await a.call(admin, 'teams.create', { body: { name: 'falcons' } })).ok).toBe(true);
        expect((await a.call(keepCoach, 'tactics.list', { params: { teamId: keepTeam } })) as { ok: boolean; value: unknown[] }).toMatchObject({ ok: true });
        const kept = await a.call<unknown[]>(keepCoach, 'tactics.list', { params: { teamId: keepTeam } });
        expect(kept.ok && kept.value.length).toBe(1);
        // audit: earlier records of the team are gone, one closed teamDelete record remains (who, which team, when; no names, no counts)
        const audits = (await a.store.query(paths.auditAll)).map((d) => d.data).filter((d) => d['teamId'] === teamId);
        expect(audits).toEqual([{ op: 'teamDelete', teamId, byUid: admin, at: T0 }]);
        // a repeat finds nothing
        expect(await a.call(admin, 'teams.delete', { params: { teamId }, body: { confirmName: 'Falcons' } })).toEqual(NOT_FOUND);
      });

      it('N10 a team in deleting is closed to every member at once; the Admin still reads its metadata and members', async () => {
        const a = await make();
        const { admin, teamId, coach, pat } = await populated(a);
        const t = (await a.call<Array<{ id: string }>>(coach, 'tactics.list', { params: { teamId } })) as { value: Array<{ id: string }> };
        await a.store.update(paths.team(teamId), { status: 'deleting' }); // the state in the middle of a cascade
        for (const who of [coach, pat]) {
          expect(await a.call(who, 'tactics.list', { params: { teamId } }), 'list').toEqual(NOT_FOUND);
          expect(await a.call(who, 'tactics.get', { params: { teamId, tacticId: t.value[0]!.id } })).toEqual(NOT_FOUND);
          expect(await a.call(who, 'tactics.save', { params: { teamId }, body: tacticInput('New') })).toEqual(NOT_FOUND);
          expect(await a.call(who, 'comments.add', { params: { teamId, tacticId: t.value[0]!.id }, body: { body: 'late' } })).toEqual(NOT_FOUND);
          expect(await a.call(who, 'members.list', { params: { teamId } })).toEqual(NOT_FOUND);
          expect(await a.call(who, 'invitations.create', { params: { teamId }, body: { role: 'player' } })).toEqual(NOT_FOUND);
          expect(await a.call(who, 'members.leave', { params: { teamId } })).toEqual(NOT_FOUND);
        }
        const mine = await a.call<Array<{ id: string }>>(pat, 'teams.list');
        expect(mine.ok && mine.value.map((x) => x.id)).not.toContain(teamId);
        const asAdmin = await a.call<Array<{ id: string; status: string }>>(admin, 'teams.list');
        expect(asAdmin.ok && asAdmin.value.find((x) => x.id === teamId)?.status).toBe('deleting');
        expect((await a.call(admin, 'members.list', { params: { teamId } })).ok).toBe(true);
        expect(await a.call(admin, 'teams.rename', { params: { teamId }, body: { name: 'New name' } })).toEqual(FORBIDDEN);
        // an old invitation does not work any more
        expect(await a.call(admin, 'teams.delete', { params: { teamId }, body: { confirmName: 'Falcons' } })).toEqual({ ok: true, value: {} });
      });

      it.each([
        ['the comments of a tactic', 'recursiveDelete', 2],
        ['the comments of the first tactic', 'recursiveDelete', 1],
        ['the token index delete', 'runTransaction', 2],
        ['the invitation delete', 'runTransaction', 3],
        ['the tactics batch', 'runTransaction', 4],
        ['the members batch', 'runTransaction', 5],
        ['the audit batch', 'runTransaction', 6],
        ['the team bookkeeping', 'recursiveDelete', 4],
        ['the final transaction', 'runTransaction', 7],
      ] as const)('resumable: a failure in %s leaves a closed, half-empty team, and repeating the delete finishes it', async (_label, op, nth) => {
        let flaky: FlakyStore | undefined;
        const a = await make(async () => {
          const h = await factory();
          flaky = new FlakyStore(h.store);
          return { store: flaky, cleanup: h.cleanup };
        });
        const { admin, teamId, pat } = await populated(a);
        flaky!.failOn(op, nth);
        await expect(a.call(admin, 'teams.delete', { params: { teamId }, body: { confirmName: 'Falcons' } })).rejects.toThrow(/injected failure/);
        // closed: members cannot read or write, whatever is left
        expect((await a.store.get(paths.team(teamId)))!['status']).toBe('deleting');
        expect(await a.call(pat, 'tactics.list', { params: { teamId } })).toEqual(NOT_FOUND);
        // the Admin repeats and it completes; nothing is left, nothing of another team is touched
        flaky!.heal();
        expect(await a.call(admin, 'teams.delete', { params: { teamId }, body: { confirmName: 'Falcons' } })).toEqual({ ok: true, value: {} });
        expect(await everythingUnder(a, teamId)).toEqual([]);
        expect(await a.store.get(paths.team(teamId))).toBeNull();
        const audits = (await a.store.query(paths.auditAll)).filter((d) => d.data['teamId'] === teamId).map((d) => d.data['op']);
        expect(audits).toEqual(['teamDelete']);
      });

      it('very many tactics are removed in batches (batch size from config)', async () => {
        const a = await make();
        const admin = await bootstrapAdmin(a);
        const { teamId, coach } = await buildTeam(a, admin, 'Falcons', 830_000_050);
        for (let i = 0; i < 12; i++) await a.store.set(paths.tactic(teamId, `tac_${i}`), { id: `tac_${i}`, teamId, authorUid: coach });
        await a.store.set(paths.comment(teamId, 'tac_3', 'com_1'), { id: 'com_1' });
        const small = { ...a.app.ctxFor(admin).config, batchSize: 5 };
        const { deleteTeamCascade } = await import('../../../backend/src/handlers/cascade');
        expect(await deleteTeamCascade({ ...a.ctx(admin), config: small }, teamId, admin)).toEqual({ ok: true, value: undefined });
        expect(await a.store.query(paths.tactics(teamId))).toEqual([]);
        expect(await a.store.get(paths.comment(teamId, 'tac_3', 'com_1'))).toBeNull();
      });
    });
  });
}
