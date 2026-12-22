import { afterEach, describe, expect, it } from 'vitest';
import { teamsConfig } from '@/core/teams/config';
import { paths } from '../../../backend/src/paths';
import { DAY, addPlayer, bootstrapAdmin, buildTeam, makeApi } from '../../support/api';
import type { Api, StoreFactory } from '../../support/api';
import { T0 } from '../../support/world';

const FORBIDDEN = { ok: false, error: { code: 'forbidden' } };
const NOT_FOUND = { ok: false, error: { code: 'not_found' } };
const NEUTRAL = { ok: false, error: { code: 'invitation_unavailable' } };
type Uid = `u_${string}`;
type Inv = { token: string; invitation: { id: string; role: string; label?: string; status: string } };

/** Invitation endpoints (STORY-049, 050; N17 to N20, N35 to N40). */
export function describeInvitationsApi(name: string, factory: StoreFactory): void {
  describe(`Invitations: ${name}`, () => {
    const open: Api[] = [];
    const make = async (): Promise<Api> => {
      const a = await makeApi(factory);
      open.push(a);
      return a;
    };
    afterEach(async () => {
      for (const a of open.splice(0)) await a.cleanup();
    });
    const create = async (a: Api, by: Uid, teamId: string, role: 'player' | 'teamAdmin' = 'player', label?: string): Promise<Inv> => {
      const r = await a.call<Inv>(by, 'invitations.create', { params: { teamId }, body: { role, ...(label !== undefined ? { label } : {}) } });
      if (!r.ok) throw new Error(`create failed ${r.error.code}`);
      return r.value;
    };
    const newcomer = async (a: Api, id: number, token: string): Promise<Uid> => {
      const r = await a.login(id, `P${id}`, token);
      if (!r.ok) throw new Error('login failed');
      return r.value.session.uid;
    };
    async function setup(a: Api) {
      const admin = await bootstrapAdmin(a);
      const t = await buildTeam(a, admin, 'Falcons', 860_000_001);
      const other = await buildTeam(a, admin, 'Eagles', 860_000_002, 'Otto');
      const player = await addPlayer(a, t.teamId, t.coach, 860_000_003, 'Pat');
      return { admin, ...t, player, other };
    }

    it('N39 who may create which link: team admin creates player links for his own team only; teamAdmin links are the Admin only; a player none', async () => {
      const a = await make();
      const { admin, teamId, coach, player, other } = await setup(a);
      expect((await a.call(coach, 'invitations.create', { params: { teamId }, body: { role: 'player' } })).ok).toBe(true);
      expect(await a.call(coach, 'invitations.create', { params: { teamId }, body: { role: 'teamAdmin' } })).toEqual(FORBIDDEN);
      expect(await a.call(player, 'invitations.create', { params: { teamId }, body: { role: 'player' } })).toEqual(FORBIDDEN);
      expect(await a.call(player, 'invitations.create', { params: { teamId }, body: { role: 'teamAdmin' } })).toEqual(FORBIDDEN);
      expect(await a.call(coach, 'invitations.create', { params: { teamId: other.teamId }, body: { role: 'player' } })).toEqual(NOT_FOUND);
      expect(await a.call(admin, 'invitations.create', { params: { teamId }, body: { role: 'player' } })).toEqual(FORBIDDEN);
      expect((await a.call(admin, 'invitations.create', { params: { teamId }, body: { role: 'teamAdmin' } })).ok).toBe(true);
      expect(await a.call(admin, 'invitations.create', { params: { teamId: 'team_none' }, body: { role: 'teamAdmin' } })).toEqual(NOT_FOUND);
    });

    it('list: pending only; a team admin sees player links of his team, the Admin only the team-admin links; a player and outsiders nothing', async () => {
      const a = await make();
      const { admin, teamId, coach, player, other } = await setup(a);
      const p1 = await create(a, coach, teamId, 'player', 'for the keeper');
      const p2 = await create(a, coach, teamId, 'player');
      const ta = await create(a, admin, teamId, 'teamAdmin');
      await a.call(coach, 'invitations.revoke', { params: { teamId, invitationId: p2.invitation.id } });
      const mine = await a.call<Array<{ id: string; label?: string; status: string; role: string }>>(coach, 'invitations.list', { params: { teamId } });
      expect(mine.ok && mine.value.map((i) => [i.id, i.label, i.status, i.role])).toEqual([[p1.invitation.id, 'for the keeper', 'pending', 'player']]);
      const adm = await a.call<Array<{ id: string; role: string }>>(admin, 'invitations.list', { params: { teamId } });
      expect(adm.ok && adm.value.map((i) => i.id)).toEqual([ta.invitation.id]);
      expect(await a.call(player, 'invitations.list', { params: { teamId } })).toEqual(FORBIDDEN);
      expect(await a.call(other.coach, 'invitations.list', { params: { teamId } })).toEqual(NOT_FOUND);
      // the answer never carries the token or its hash
      expect(JSON.stringify(mine)).not.toContain(p1.token);
      expect(JSON.stringify(mine)).not.toMatch(/tokenHash|[0-9a-f]{64}/);
    });

    it('revoke: the creating team admin (or the Admin for team-admin links); others get forbidden or not_found; a revoked link is neutral; repeating is harmless', async () => {
      const a = await make();
      const { admin, teamId, coach, player, other } = await setup(a);
      const p = await create(a, coach, teamId);
      const ta = await create(a, admin, teamId, 'teamAdmin');
      expect(await a.call(player, 'invitations.revoke', { params: { teamId, invitationId: p.invitation.id } })).toEqual(FORBIDDEN);
      expect(await a.call(other.coach, 'invitations.revoke', { params: { teamId, invitationId: p.invitation.id } })).toEqual(NOT_FOUND);
      expect(await a.call(coach, 'invitations.revoke', { params: { teamId, invitationId: ta.invitation.id } })).toEqual(FORBIDDEN);
      expect(await a.call(admin, 'invitations.revoke', { params: { teamId, invitationId: p.invitation.id } })).toEqual(FORBIDDEN);
      expect(await a.call(coach, 'invitations.revoke', { params: { teamId, invitationId: p.invitation.id } })).toEqual({ ok: true, value: {} });
      expect(await a.call(coach, 'invitations.revoke', { params: { teamId, invitationId: p.invitation.id } })).toEqual({ ok: true, value: {} });
      expect(await a.call(admin, 'invitations.revoke', { params: { teamId, invitationId: ta.invitation.id } })).toEqual({ ok: true, value: {} });
      expect(await a.call(coach, 'invitations.revoke', { params: { teamId, invitationId: 'inv_none' } })).toEqual(NOT_FOUND);
      expect(await a.call(null, 'invitations.peek', { body: { token: p.token } })).toEqual(NEUTRAL);
      expect(await a.call(admin, 'invitations.accept', { body: { token: ta.token } })).toEqual(NEUTRAL);
    });

    it('N17 peek and accept give the neutral answer for every unusable token; a valid peek shows the team name only', async () => {
      const a = await make();
      const { teamId, coach, player } = await setup(a);
      const good = await create(a, coach, teamId);
      expect(await a.call(null, 'invitations.peek', { body: { token: good.token } })).toEqual({ ok: true, value: { teamName: 'Falcons' } });
      const used = await create(a, coach, teamId);
      const joiner = await newcomer(a, 860_000_010, used.token);
      expect((await a.call(joiner, 'invitations.accept', { body: { token: used.token } })).ok).toBe(true);
      const expired = await create(a, coach, teamId);
      a.clock.set(T0 + 7 * DAY + 1);
      for (const t of [used.token, expired.token, 'f'.repeat(48), 'F'.repeat(48), 'z'.repeat(48)]) {
        expect(await a.call(null, 'invitations.peek', { body: { token: t } }), t).toEqual(NEUTRAL);
        expect(await a.call(player, 'invitations.accept', { body: { token: t } }), t).toEqual(NEUTRAL);
      }
    });

    it('N18 the same user repeating gets the same success with one membership; an existing member is a no-op that does not consume the link or change the role', async () => {
      const a = await make();
      const { teamId, coach, player } = await setup(a);
      const inv = await create(a, coach, teamId);
      const joiner = await newcomer(a, 860_000_020, inv.token);
      const before = (await a.store.query(paths.members(teamId))).length;
      for (let i = 0; i < 3; i++) expect(await a.call(joiner, 'invitations.accept', { body: { token: inv.token } })).toEqual({ ok: true, value: { teamId } });
      expect((await a.store.query(paths.members(teamId))).length).toBe(before + 1);
      // a team admin opening a player link, and a player opening another player link: no-ops
      const fresh = await create(a, coach, teamId);
      expect(await a.call(coach, 'invitations.accept', { body: { token: fresh.token } })).toEqual({ ok: true, value: { teamId } });
      expect(await a.call(player, 'invitations.accept', { body: { token: fresh.token } })).toEqual({ ok: true, value: { teamId } });
      expect((await a.store.get(paths.member(teamId, coach)))!['role']).toBe('teamAdmin');
      const list = await a.call<unknown[]>(coach, 'invitations.list', { params: { teamId } });
      expect(list.ok && list.value.length).toBe(1); // the fresh link is still pending
    });

    it('N35 two people race on one link: exactly one joins, the other gets the neutral answer, one usedBy', async () => {
      const a = await make();
      const { teamId, coach } = await setup(a);
      const inv = await create(a, coach, teamId);
      const x = await newcomer(a, 860_000_030, inv.token);
      const y = await newcomer(a, 860_000_031, inv.token);
      const rs = await Promise.all([a.call(x, 'invitations.accept', { body: { token: inv.token } }), a.call(y, 'invitations.accept', { body: { token: inv.token } })]);
      expect(rs.filter((r) => r.ok)).toHaveLength(1);
      expect(rs.filter((r) => !r.ok)).toEqual([NEUTRAL]);
      const rec = (await a.store.get(paths.invite(teamId, inv.invitation.id)))!;
      expect([x, y]).toContain(rec['usedBy']);
    });

    it('N36 expiry boundary and a revoke racing an accept end in exactly one outcome', async () => {
      const a = await make();
      const { teamId, coach } = await setup(a);
      const edge = await create(a, coach, teamId);
      const p = await newcomer(a, 860_000_040, edge.token);
      a.clock.set(T0 + 7 * DAY - 1);
      expect((await a.call(p, 'invitations.accept', { body: { token: edge.token } })).ok).toBe(true);
      const late = await create(a, coach, teamId);
      const q = await newcomer(a, 860_000_041, late.token);
      a.clock.set(a.clock.now() + 7 * DAY);
      expect(await a.call(q, 'invitations.accept', { body: { token: late.token } })).toEqual(NEUTRAL);
      // revoke versus accept
      a.clock.set(T0 + 8 * DAY);
      const race = await create(a, coach, teamId);
      const r = await newcomer(a, 860_000_042, race.token);
      const [rev, acc] = await Promise.all([a.call(coach, 'invitations.revoke', { params: { teamId, invitationId: race.invitation.id } }), a.call(r, 'invitations.accept', { body: { token: race.token } })]);
      expect(rev.ok).toBe(true);
      const member = (await a.store.get(paths.member(teamId, r))) !== null;
      expect(acc.ok).toBe(member); // joined only when the accept went first; never both a refusal and a membership
    });

    it('N40 the sixth team is refused with quota and the link is NOT consumed; leaving frees a slot', async () => {
      const a = await make();
      const admin = await bootstrapAdmin(a);
      const teams: Array<{ teamId: string; coach: Uid }> = [];
      for (let i = 0; i < teamsConfig.maxTeamsPerUser + 1; i++) teams.push(await buildTeam(a, admin, `Team number ${i}`, 860_000_100 + i, `C${i}`));
      const target = teams[0]!;
      const traveller = await addPlayer(a, target.teamId, target.coach, 860_000_200, 'Trav');
      for (let i = 1; i < teamsConfig.maxTeamsPerUser; i++) await addPlayerExisting(a, teams[i]!, traveller);
      const sixth = teams[teamsConfig.maxTeamsPerUser]!;
      const inv = await create(a, sixth.coach, sixth.teamId);
      expect(await a.call(traveller, 'invitations.accept', { body: { token: inv.token } })).toEqual({ ok: false, error: { code: 'quota' } });
      expect((await a.call<unknown[]>(sixth.coach, 'invitations.list', { params: { teamId: sixth.teamId } }))).toMatchObject({ ok: true });
      const still = await a.call<unknown[]>(sixth.coach, 'invitations.list', { params: { teamId: sixth.teamId } });
      expect(still.ok && still.value.length).toBe(1); // not consumed
      await a.call(traveller, 'members.leave', { params: { teamId: teams[1]!.teamId } });
      expect(await a.call(traveller, 'invitations.accept', { body: { token: inv.token } })).toEqual({ ok: true, value: { teamId: sixth.teamId } });
    });
    async function addPlayerExisting(a: Api, t: { teamId: string; coach: Uid }, who: Uid): Promise<void> {
      const inv = await create(a, t.coach, t.teamId);
      expect((await a.call(who, 'invitations.accept', { body: { token: inv.token } })).ok).toBe(true);
    }

    it('creator of a team-admin link cannot use it himself; an Admin who is a player can still be promoted separately (AC-S055)', async () => {
      const a = await make();
      const { admin, teamId } = await setup(a);
      const ta = await create(a, admin, teamId, 'teamAdmin');
      expect(await a.call(admin, 'invitations.accept', { body: { token: ta.token } })).toEqual(NEUTRAL);
      expect((await a.store.get(paths.user(admin)))!['teamIds']).toEqual([]);
    });

    it('label: plain text up to 30 characters; invisible or over-long labels are invalid; quota of pending links', async () => {
      const a = await make();
      const { teamId, coach } = await setup(a);
      for (const label of ['x'.repeat(31), 'a\u200Bb', 'a\u202Eb']) expect(await a.call(coach, 'invitations.create', { params: { teamId }, body: { role: 'player', label } }), label).toEqual({ ok: false, error: { code: 'invalid' } });
      for (let i = 0; i < teamsConfig.maxPendingInvitationsPerTeam; i++) await create(a, coach, teamId);
      expect(await a.call(coach, 'invitations.create', { params: { teamId }, body: { role: 'player' } })).toEqual({ ok: false, error: { code: 'quota' } });
    });

    it('N20 the token appears in no stored document and no path, only in the answer of the create call', async () => {
      const a = await make();
      const { teamId, coach } = await setup(a);
      const inv = await create(a, coach, teamId);
      await newcomer(a, 860_000_300, inv.token);
      const seen: string[] = [];
      for (const c of ['telegramIndex', 'profiles', 'users', 'teams', 'inviteIndex', 'audit', 'teamNames']) for (const d of await a.store.query(`apps/futsal/${c}`)) seen.push(d.path, JSON.stringify(d.data));
      for (const c of ['members', 'invites']) for (const d of await a.store.query(`${paths.team(teamId)}/${c}`)) seen.push(d.path, JSON.stringify(d.data));
      expect(seen.join('\n')).not.toContain(inv.token);
      const answers = a.answers.filter((x) => JSON.stringify(x).includes(inv.token));
      expect(answers).toHaveLength(1);
    });
  });
}
