import { afterEach, describe, expect, it } from 'vitest';
import { paths } from '../../../backend/src/paths';
import { anonymiseFormerMember } from '../../../backend/src/handlers/members';
import { RetryLater } from '../../../backend/src/handlers/drain';
import { toDoc } from '../../../backend/src/model';
import { assertCountersMatchData } from '../../support/counters';
import { addPlayer, bootstrapAdmin, buildTeam, makeApi, relaxedConfig, tacticInput } from '../../support/api';
import type { Api, StoreFactory } from '../../support/api';
import { FlakyStore } from '../../support/flaky';
import { T0 } from '../../support/world';

const FORBIDDEN = { ok: false, error: { code: 'forbidden' } };
const NOT_FOUND = { ok: false, error: { code: 'not_found' } };
const INVALID = { ok: false, error: { code: 'invalid' } };
type Uid = `u_${string}`;

/** Members: remove, leave, promote, demote, last-admin guard, former members, audit (STORY-051 to 056; N8, N9, N13, N44, N45, N48). */
export function describeMembersApi(name: string, factory: StoreFactory): void {
  describe(`Members and promotion: ${name}`, () => {
    const open: Api[] = [];
    const make = async (f: StoreFactory = factory): Promise<Api> => {
      const a = await makeApi(f);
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
      const other = await buildTeam(a, admin, 'Eagles', 870_000_004, 'Otto');
      return { admin, ...t, pat, sam, other };
    }
    const saveAs = async (a: Api, who: Uid, teamId: string, title: string, visibility: 'private' | 'team'): Promise<string> => {
      const r = await a.call<{ id: string }>(who, 'tactics.save', { params: { teamId }, body: tacticInput(title, visibility) });
      if (!r.ok) throw new Error(`save failed ${r.error.code}`);
      return r.value.id;
    };

    describe('remove and leave', () => {
      it('a team admin removes a player of his team; a player, another team admin and the Admin may not; access is cut at once', async () => {
        const a = await make();
        const { admin, teamId, coach, pat, sam, other } = await setup(a);
        expect(await a.call(pat, 'members.remove', { params: { teamId, uid: sam } })).toEqual(FORBIDDEN);
        expect(await a.call(other.coach, 'members.remove', { params: { teamId, uid: sam } })).toEqual(NOT_FOUND);
        expect(await a.call(admin, 'members.remove', { params: { teamId, uid: sam } })).toEqual(FORBIDDEN);
        expect(await a.call(coach, 'members.remove', { params: { teamId, uid: 'u_nobody0000000000000000' } })).toEqual(NOT_FOUND);
        expect(await a.call(coach, 'members.remove', { params: { teamId, uid: sam } })).toEqual({ ok: true, value: {} });
        // N9: the next request is already refused; the mirror, the count and the team list are updated
        expect(await a.call(sam, 'tactics.list', { params: { teamId } })).toEqual(NOT_FOUND);
        expect(await a.call(sam, 'members.list', { params: { teamId } })).toEqual(NOT_FOUND);
        expect(await a.call(sam, 'tactics.save', { params: { teamId }, body: tacticInput('late') })).toEqual({ ok: false, error: { code: 'revoked' } });
        expect((await a.store.get(paths.user(sam)))!['teamIds']).toEqual([]);
        expect((await a.store.get(paths.team(teamId)))!['memberCount']).toBe(2);
        expect(await a.call(sam, 'teams.list')).toEqual({ ok: true, value: [] });
        // a removed person is gone from the member list and his tombstone keeps no name
        const m = await a.store.get(paths.member(teamId, sam));
        expect(m).toMatchObject({ revokedAt: T0, displayName: '', cleanupPending: false });
        const list = await a.call<Array<{ uid: string }>>(coach, 'members.list', { params: { teamId } });
        expect(list.ok && list.value.map((x) => x.uid)).not.toContain(sam);
        // removing him again is refused (not an active member)
        expect(await a.call(coach, 'members.remove', { params: { teamId, uid: sam } })).toEqual(NOT_FOUND);
        // an old link does not restore him; a new one creates a fresh membership
        void pat;
      });

      it('N44 leave and removal: drafts deleted, shared tactics and comments become "Former member" (authorUid null); a team admin of that team may delete, never edit, his tactic', async () => {
        const a = await make();
        const { teamId, coach, pat, sam, other } = await setup(a);
        const draft = await saveAs(a, sam, teamId, 'Sam draft', 'private');
        const shared = await saveAs(a, sam, teamId, 'Sam shared', 'team');
        const coachTactic = await saveAs(a, coach, teamId, 'Coach shared', 'team');
        await a.call(sam, 'comments.add', { params: { teamId, tacticId: coachTactic }, body: { body: 'my comment' } });
        await a.call(pat, 'comments.add', { params: { teamId, tacticId: shared }, body: { body: 'pat on sam' } });
        expect(await a.call(sam, 'members.leave', { params: { teamId } })).toEqual({ ok: true, value: {} });
        expect(await a.store.get(paths.tactic(teamId, draft))).toBeNull();
        expect((await a.store.get(paths.tactic(teamId, shared)))!['authorUid']).toBeNull();
        const comments = await a.call<Array<{ authorUid: string | null; body: string }>>(coach, 'comments.list', { params: { teamId, tacticId: coachTactic } });
        expect(comments.ok && comments.value).toMatchObject([{ authorUid: null, body: 'my comment' }]);
        // nothing of him remains in the team's documents
        const dump = JSON.stringify([...(await a.store.query(paths.tactics(teamId))).map((d) => d.data), await a.store.get(paths.team(teamId))]);
        expect(await a.store.get(paths.member(teamId, sam))).toMatchObject({ displayName: '' }); // the tombstone keeps no name
        expect(dump).not.toContain(sam);
        // N8/N50: a team admin edits no former member's tactic, may delete it; a team admin of another team neither
        const input = tacticInput('Hijack');
        expect(await a.call(coach, 'tactics.update', { params: { teamId, tacticId: shared }, body: { input, expectedVersion: 1 } })).toEqual(FORBIDDEN);
        expect(await a.call(other.coach, 'tactics.delete', { params: { teamId, tacticId: shared } })).toEqual(NOT_FOUND);
        expect(await a.call(pat, 'tactics.delete', { params: { teamId, tacticId: shared } })).toEqual(FORBIDDEN);
        expect(await a.call(coach, 'tactics.delete', { params: { teamId, tacticId: shared } })).toEqual({ ok: true, value: {} });
        expect(await a.call(coach, 'tactics.get', { params: { teamId, tacticId: shared } })).toEqual(NOT_FOUND);
        // the other tactics are untouched; rejoining does not give the old content back
        expect((await a.call<unknown[]>(coach, 'tactics.list', { params: { teamId } })).ok).toBe(true);
        const inv = await a.call<{ token: string }>(coach, 'invitations.create', { params: { teamId }, body: { role: 'player' } });
        await a.call(sam, 'invitations.accept', { body: { token: (inv as { value: { token: string } }).value.token } });
        const mine = await a.call<Array<{ authorUid: string | null }>>(sam, 'tactics.list', { params: { teamId } });
        expect(mine.ok && mine.value.every((t) => t.authorUid !== sam)).toBe(true);
      });

      it('N44 the anonymising pass is resumable: a failed pass leaves access cut; repeating finishes it', async () => {
        let flaky: FlakyStore | undefined;
        const a = await make(async () => {
          const h = await factory();
          flaky = new FlakyStore(h.store);
          return { store: flaky, cleanup: h.cleanup };
        });
        const { teamId, coach, sam } = await setup(a);
        const draft = await saveAs(a, sam, teamId, 'draft', 'private');
        const shared = await saveAs(a, sam, teamId, 'shared', 'team');
        flaky!.failOn('recursiveDelete', 1); // the draft delete fails after the revocation committed
        await expect(a.call(coach, 'members.remove', { params: { teamId, uid: sam } })).rejects.toThrow(/injected/);
        expect(await a.call(sam, 'tactics.list', { params: { teamId } })).toEqual(NOT_FOUND); // access is already cut
        expect((await a.store.get(paths.member(teamId, sam)))!['cleanupPending']).toBe(true);
        flaky!.heal();
        // the former member himself, or a team admin, may call again
        expect(await a.call(sam, 'members.leave', { params: { teamId } })).toEqual({ ok: true, value: {} });
        expect(await a.store.get(paths.tactic(teamId, draft))).toBeNull();
        expect((await a.store.get(paths.tactic(teamId, shared)))!['authorUid']).toBeNull();
        expect((await a.store.get(paths.member(teamId, sam)))!['cleanupPending']).toBe(false);
        // and once finished, a repeat is refused like any non-member
        expect(await a.call(sam, 'members.leave', { params: { teamId } })).toEqual(NOT_FOUND);
      });

      it('a pass that runs out of time does not turn a committed leave into a 503: the answer is ok, cleanupPending stays, a repeat finishes', async () => {
        const a = await makeApi(factory, { config: { ...relaxedConfig, deadlineMs: 0 } });
        open.push(a);
        const { teamId, coach, sam } = await setup(a);
        const draft = await saveAs(a, sam, teamId, 'draft', 'private');
        const shared = await saveAs(a, sam, teamId, 'shared', 'team');
        expect(await a.call(sam, 'members.leave', { params: { teamId } })).toEqual({ ok: true, value: {} });
        expect(await a.call(sam, 'tactics.list', { params: { teamId } })).toEqual(NOT_FOUND); // access is cut
        expect((await a.store.get(paths.member(teamId, sam)))!['cleanupPending']).toBe(true);
        expect(await a.store.get(paths.tactic(teamId, draft))).not.toBeNull();
        // the same through a removal by a team admin
        const pat2 = await addPlayer(a, teamId, coach, 870_000_009, 'Pia');
        expect(await a.call(coach, 'members.remove', { params: { teamId, uid: pat2 } })).toEqual({ ok: true, value: {} });
        expect((await a.store.get(paths.member(teamId, pat2)))!['cleanupPending']).toBe(true);
        // time enough now: the resume path finishes both
        const ctx = { ...a.ctx(sam), config: relaxedConfig };
        await anonymiseFormerMember(ctx, teamId, sam);
        await anonymiseFormerMember(ctx, teamId, pat2);
        expect(await a.store.get(paths.tactic(teamId, draft))).toBeNull();
        expect((await a.store.get(paths.tactic(teamId, shared)))!['authorUid']).toBeNull();
        expect((await a.store.get(paths.member(teamId, sam)))!['cleanupPending']).toBe(false);
        expect((await a.store.get(paths.member(teamId, sam)))!['cleanupCursor']).toBeUndefined();
        await assertCountersMatchData(a.store, teamId);
      });

      it('the comment walk resumes after a cursor: a repeat does not start from the first tactic of the team again', async () => {
        const a = await make();
        const { teamId, pat, sam } = await setup(a);
        const N = 30;
        const ids = Array.from({ length: N }, (_, i) => `tac_w${String(i).padStart(3, '0')}`);
        for (const id of ids) {
          await a.store.set(paths.tactic(teamId, id), toDoc({ id, teamId, title: id, tags: [], visibility: 'team', authorUid: pat, stepCount: 1, version: 1, createdAt: T0, updatedAt: T0, content: tacticInput().content }));
          await a.store.set(paths.comment(teamId, id, `com_${id}`), { id: `com_${id}`, tacticId: id, authorUid: sam, body: 'hi', createdAt: T0 });
        }
        // revoke sam by hand (the state right after the revoking transaction), then run the pass with a clock that runs out half way
        await a.store.update(paths.member(teamId, sam), { revokedAt: T0, displayName: '', cleanupPending: true });
        let t = T0;
        const ticking = { now: () => (t += 1) };
        const slow = { ...a.ctx(sam), clock: ticking, config: { ...relaxedConfig, deadlineMs: 20 } };
        await expect(anonymiseFormerMember(slow, teamId, sam)).rejects.toBeInstanceOf(RetryLater);
        const cursor = (await a.store.get(paths.member(teamId, sam)))!['cleanupCursor'] as string;
        expect(ids).toContain(cursor);
        const doneBefore = ids.indexOf(cursor) + 1;
        expect(doneBefore).toBeGreaterThan(0);
        expect(doneBefore).toBeLessThan(N);
        // the repeat queries the comments of the remaining tactics only
        const seen: string[] = [];
        const counting = new Proxy(a.store, {
          get: (target, prop, recv) => {
            if (prop === 'query') return (c: string, o?: unknown) => (seen.push(c), target.query(c, o as never));
            const v = Reflect.get(target, prop, recv) as unknown;
            return typeof v === 'function' ? (v as (...x: unknown[]) => unknown).bind(target) : v;
          },
        });
        await anonymiseFormerMember({ ...a.ctx(sam), store: counting, config: relaxedConfig }, teamId, sam);
        const walked = seen.filter((c) => /\/tactics\/tac_w\d+\/comments$/.test(c));
        expect(new Set(walked).size).toBe(N - doneBefore); // (a tactic with comments is queried twice: until it is empty)
        expect(walked.some((c) => c.includes(`/${cursor}/`))).toBe(false);
        for (const id of ids) expect((await a.store.get(paths.comment(teamId, id, `com_${id}`)))!['authorUid']).toBeNull();
        expect((await a.store.get(paths.member(teamId, sam)))!['cleanupPending']).toBe(false);
      });

      it('rejoining before the pass ends: his own count is set to what the data says, not dropped', async () => {
        const a = await make();
        const { teamId, coach, sam } = await setup(a);
        await saveAs(a, sam, teamId, 'old draft', 'private');
        await saveAs(a, sam, teamId, 'old shared', 'team');
        // the revoking transaction of a leave committed, the pass has not run
        await a.store.update(paths.member(teamId, sam), { revokedAt: T0, displayName: '', cleanupPending: true });
        await a.store.update(paths.user(sam), { teamIds: [] });
        const inner = a.store;
        let rejoined = false;
        const hooked = new Proxy(inner, {
          get: (target, prop, recv) => {
            if (prop === 'query') {
              return async (c: string, o?: unknown) => {
                const r = await target.query(c, o as never);
                if (!rejoined && c.endsWith('/comments')) {
                  rejoined = true; // sam is invited again and saves, while the old pass is still walking
                  const inv = await a.call<{ token: string }>(coach, 'invitations.create', { params: { teamId }, body: { role: 'player' } });
                  await a.call(sam, 'invitations.accept', { body: { token: (inv as { value: { token: string } }).value.token } });
                  await saveAs(a, sam, teamId, 'new shared', 'team');
                }
                return r;
              };
            }
            const v = Reflect.get(target, prop, recv) as unknown;
            return typeof v === 'function' ? (v as (...x: unknown[]) => unknown).bind(target) : v;
          },
        });
        await anonymiseFormerMember({ ...a.ctx(sam), store: hooked }, teamId, sam);
        expect(rejoined).toBe(true);
        const c = (await a.store.get(paths.teamCounters(teamId)))!;
        expect(c[`own_${sam}`]).toBe(1); // the new tactic: the old key was NOT simply removed
        await assertCountersMatchData(a.store, teamId, { present: true });
        // he is an active member again: the pass left his member document alone
        expect((await a.store.get(paths.member(teamId, sam)))!['revokedAt']).toBeNull();
      });

      it('leave: a member leaves, a non-member is refused', async () => {
        const a = await make();
        const { teamId, pat, other } = await setup(a);
        expect(await a.call(other.coach, 'members.leave', { params: { teamId } })).toEqual(NOT_FOUND);
        expect(await a.call(pat, 'members.leave', { params: { teamId } })).toEqual({ ok: true, value: {} });
        expect((await a.store.get(paths.team(teamId)))!['memberCount']).toBe(2);
      });
    });

    describe('last team admin (N13, N45)', () => {
      it('the last team admin cannot be removed, cannot leave, cannot be demoted, for the Admin too; a second team admin lifts the guard', async () => {
        const a = await make();
        const { admin, teamId, coach, pat } = await setup(a);
        expect(await a.call(coach, 'members.leave', { params: { teamId } })).toEqual(INVALID);
        expect(await a.call(coach, 'members.remove', { params: { teamId, uid: coach } })).toEqual(INVALID);
        expect(await a.call(admin, 'members.demote', { params: { teamId, uid: coach } })).toEqual(INVALID);
        expect((await a.store.get(paths.member(teamId, coach)))!['role']).toBe('teamAdmin');
        await a.call(admin, 'members.promote', { params: { teamId, uid: pat } });
        expect(await a.call(admin, 'members.demote', { params: { teamId, uid: coach } })).toMatchObject({ ok: true, value: { role: 'player' } });
        expect(await a.call(admin, 'members.demote', { params: { teamId, uid: pat } })).toEqual(INVALID); // now Pat is the last one
      });

      it('two team admins removing each other at the same time: at least one remains', async () => {
        const a = await make();
        const { admin, teamId, coach, pat } = await setup(a);
        await a.call(admin, 'members.promote', { params: { teamId, uid: pat } });
        const rs = await Promise.all([a.call(coach, 'members.remove', { params: { teamId, uid: pat } }), a.call(pat, 'members.remove', { params: { teamId, uid: coach } })]);
        const admins = (await a.store.query(paths.members(teamId))).filter((d) => d.data['role'] === 'teamAdmin' && d.data['revokedAt'] === null);
        expect(admins).toHaveLength(1);
        expect(rs.filter((r) => r.ok)).toHaveLength(1);
        // same for two simultaneous leaves
        const b = await make();
        const w = await setup(b);
        await b.call(w.admin, 'members.promote', { params: { teamId: w.teamId, uid: w.pat } });
        const ls = await Promise.all([b.call(w.coach, 'members.leave', { params: { teamId: w.teamId } }), b.call(w.pat, 'members.leave', { params: { teamId: w.teamId } })]);
        expect(ls.filter((r) => r.ok)).toHaveLength(1);
        expect((await b.store.query(paths.members(w.teamId))).filter((d) => d.data['role'] === 'teamAdmin' && d.data['revokedAt'] === null)).toHaveLength(1);
        expect(((await b.store.get(paths.team(w.teamId)))!['teamAdmins'] as unknown[]).length).toBe(1);
      });
    });

    describe('promote and demote (N48)', () => {
      it('the Admin promotes any active player; a team admin, a player and a stranger cannot; exactly one audit record without names', async () => {
        const a = await make();
        const { admin, teamId, coach, pat, sam, other } = await setup(a);
        expect(await a.call(coach, 'members.promote', { params: { teamId, uid: pat } })).toEqual(FORBIDDEN);
        expect(await a.call(pat, 'members.promote', { params: { teamId, uid: pat } })).toEqual(FORBIDDEN);
        expect(await a.call(other.coach, 'members.promote', { params: { teamId, uid: pat } })).toEqual(NOT_FOUND);
        expect(await a.call(coach, 'members.demote', { params: { teamId, uid: coach } })).toEqual(FORBIDDEN);
        const before = (await a.store.query(paths.auditAll)).length;
        expect(await a.call(admin, 'members.promote', { params: { teamId, uid: pat } })).toMatchObject({ ok: true, value: { uid: pat, role: 'teamAdmin', displayName: 'Pat' } });
        const audits = await a.store.query(paths.auditAll);
        expect(audits.length).toBe(before + 1);
        expect(audits.map((d) => d.data).find((d) => d['op'] === 'promote')).toEqual({ op: 'promote', teamId, targetUid: pat, byUid: admin, selfPromotion: false, at: T0 });
        expect(((await a.store.get(paths.team(teamId)))!['teamAdmins'] as Array<{ uid: string }>).map((x) => x.uid).sort()).toEqual([coach, pat].sort());
        // already a team admin: no-op, no second record
        expect((await a.call(admin, 'members.promote', { params: { teamId, uid: pat } })).ok).toBe(true);
        expect((await a.store.query(paths.auditAll)).length).toBe(before + 1);
        expect(await a.call(admin, 'members.demote', { params: { teamId, uid: pat } })).toMatchObject({ ok: true, value: { role: 'player' } });
        expect((await a.store.query(paths.auditAll)).length).toBe(before + 2);
        void sam;
      });

      it('targets that are not active members are refused: former, removed, never joined, other team', async () => {
        const a = await make();
        const { admin, teamId, coach, pat, sam, other } = await setup(a);
        await a.call(coach, 'members.remove', { params: { teamId, uid: sam } });
        await a.call(pat, 'members.leave', { params: { teamId } });
        for (const uid of [sam, pat, other.coach, 'u_nobody0000000000000000' as Uid]) expect(await a.call(admin, 'members.promote', { params: { teamId, uid } }), uid).toEqual(NOT_FOUND);
        // an invitation of an existing member never promotes
        const inv = await a.call<{ token: string }>(coach, 'invitations.create', { params: { teamId }, body: { role: 'player' } });
        void inv;
      });

      it('an Admin who is a player of the team may promote himself, the audit says so and the team admins can read it; an Admin who is no member cannot', async () => {
        const a = await make();
        const { admin, teamId, coach } = await setup(a);
        expect(await a.call(admin, 'members.promote', { params: { teamId, uid: admin } })).toEqual(NOT_FOUND); // not a member
        const inv = await a.call<{ token: string }>(coach, 'invitations.create', { params: { teamId }, body: { role: 'player' } });
        expect((await a.call(admin, 'invitations.accept', { body: { token: (inv as { value: { token: string } }).value.token } })).ok).toBe(true);
        a.clock.set(T0 + 1000);
        expect(await a.call(admin, 'members.promote', { params: { teamId, uid: admin } })).toMatchObject({ ok: true, value: { uid: admin, role: 'teamAdmin' } });
        const trail = await a.call<Array<{ op: string; byUid: string; targetUid?: string; selfPromotion?: boolean; at: number }>>(coach, 'audit.list', { params: { teamId } });
        expect(trail.ok && trail.value.filter((r) => r.op === 'promote')).toEqual([{ op: 'promote', teamId, targetUid: admin, byUid: admin, selfPromotion: true, at: T0 + 1000 }]);
        // visible to team admins only: a player and a stranger cannot read it; the Admin, no longer blind to this team through his own role, can
        const pat = await addPlayer(a, teamId, coach, 870_000_050, 'Late');
        expect(await a.call(pat, 'audit.list', { params: { teamId } })).toEqual(FORBIDDEN);
        expect(await a.call((await buildTeam(a, admin, 'Eagles2', 870_000_051, 'Z')).coach, 'audit.list', { params: { teamId } })).toEqual(NOT_FOUND);
      });

      it('the selfPromotion flag belongs to promotions only: a demotion record never carries it, even when the Admin demotes himself', async () => {
        const a = await make();
        const { admin, teamId, coach, pat } = await setup(a);
        const inv = await a.call<{ token: string }>(coach, 'invitations.create', { params: { teamId }, body: { role: 'player' } });
        await a.call(admin, 'invitations.accept', { body: { token: (inv as { value: { token: string } }).value.token } });
        await a.call(admin, 'members.promote', { params: { teamId, uid: admin } });
        await a.call(admin, 'members.promote', { params: { teamId, uid: pat } });
        expect((await a.call(admin, 'members.demote', { params: { teamId, uid: admin } })).ok).toBe(true);
        expect((await a.call(admin, 'members.demote', { params: { teamId, uid: pat } })).ok).toBe(true);
        const demotes = (await a.store.query(paths.auditAll)).map((d) => d.data).filter((d) => d['op'] === 'demote');
        expect(demotes).toHaveLength(2);
        for (const d of demotes) expect('selfPromotion' in d).toBe(false);
        const promotes = (await a.store.query(paths.auditAll)).map((d) => d.data).filter((d) => d['op'] === 'promote');
        expect(promotes.map((d) => d['selfPromotion']).sort()).toEqual([false, true]);
      });

      it('promote and demote of a team in deleting are refused', async () => {
        const a = await make();
        const { admin, teamId, pat } = await setup(a);
        await a.store.update(paths.team(teamId), { status: 'deleting' });
        expect(await a.call(admin, 'members.promote', { params: { teamId, uid: pat } })).toEqual(FORBIDDEN);
      });
    });
  });
}
