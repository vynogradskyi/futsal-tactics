import { afterEach, describe, expect, it } from 'vitest';
import { paths } from '../../../backend/src/paths';
import { RetryLater } from '../../../backend/src/handlers/drain';
import { assertCountersMatchData } from '../../support/counters';
import { addPlayer, bootstrapAdmin, buildTeam, makeApi, tacticInput } from '../../support/api';
import type { Api, StoreFactory } from '../../support/api';
import { FlakyStore } from '../../support/flaky';
import { findTraces } from '../../support/scan';

type Uid = `u_${string}`;
const REVOKED = { ok: false, error: { code: 'revoked' } };

/** Account deletion (STORY-043, 080, 081; PM ruling 2; AC2.2 to AC2.7) and the privacy acknowledgement store (STORY-079, AC3.2). */
export function describeAccountApi(name: string, factory: StoreFactory): void {
  describe(`Account deletion: ${name}`, () => {
    const open: Api[] = [];
    const make = async (f: StoreFactory = factory, opts: Parameters<typeof makeApi>[1] = {}): Promise<Api> => {
      const a = await makeApi(f, opts);
      open.push(a);
      return a;
    };
    afterEach(async () => {
      for (const a of open.splice(0)) await a.cleanup();
    });

    const PAT_TG = 940_000_002;
    /** Falcons (coach, Pat, Sam) and Eagles (Otto, Pat as a second team admin): Pat is in two teams. */
    async function setup(a: Api) {
      const admin = await bootstrapAdmin(a, 940_000_000);
      const f = await buildTeam(a, admin, 'Falcons', 940_000_001);
      const pat = await addPlayer(a, f.teamId, f.coach, PAT_TG, 'Pat');
      const sam = await addPlayer(a, f.teamId, f.coach, 940_000_003, 'Sam');
      const e = await buildTeam(a, admin, 'Eagles', 940_000_004, 'Otto');
      const inv = await a.call<{ token: string }>(admin, 'invitations.create', { params: { teamId: e.teamId }, body: { role: 'teamAdmin' } });
      if (!inv.ok) throw new Error('invite');
      await a.call(pat, 'invitations.accept', { body: { token: inv.value.token } });
      const save = async (who: Uid, teamId: string, title: string, visibility: 'private' | 'team', requestId?: string): Promise<string> => {
        const r = await a.call<{ id: string }>(who, 'tactics.save', { params: { teamId }, body: { ...tacticInput(title, visibility), ...(requestId !== undefined ? { requestId } : {}) } });
        if (!r.ok) throw new Error(`save ${r.error.code}`);
        return r.value.id;
      };
      const comment = async (who: Uid, teamId: string, tacticId: string, body: string): Promise<string> => {
        const r = await a.call<{ id: string }>(who, 'comments.add', { params: { teamId, tacticId }, body: { body } });
        if (!r.ok) throw new Error(`comment ${r.error.code}`);
        return r.value.id;
      };
      // content: Pat's shared tactic with a comment of Sam, his draft, his comment under the coach's tactic, one under Otto's; a link he made; an idempotency record
      const coachTactic = await save(f.coach, f.teamId, 'Coach plan', 'team');
      const patShared = await save(pat, f.teamId, 'Pat shared', 'team', 'req_pat_shared_0001');
      const patDraft = await save(pat, f.teamId, 'Pat draft', 'private');
      const patEagles = await save(pat, e.teamId, 'Pat in Eagles', 'team');
      const samOnPat = await comment(sam, f.teamId, patShared, 'Sam on Pat');
      const patOnCoach = await comment(pat, f.teamId, coachTactic, 'Pat on coach');
      const patOnSam = await comment(f.coach, f.teamId, patShared, 'Coach on Pat');
      const link = await a.call<{ invitation: { id: string } }>(pat, 'invitations.create', { params: { teamId: e.teamId }, body: { role: 'player' } });
      if (!link.ok) throw new Error('pat link');
      return { admin, f, e, pat, sam, coachTactic, patShared, patDraft, patEagles, samOnPat, patOnCoach, patOnSam, patLink: link.value.invitation.id };
    }

    describe('default: shared content stays as "Former member"', () => {
      it('AC2.2 AC2.3 AC2.5 AC2.6 everything of the person is gone except the one audit record; shared content is anonymous; counters are right', async () => {
        const a = await make();
        const s = await setup(a);
        const before = await a.call(s.pat, 'teams.list');
        expect(before.ok && before.value).toHaveLength(2);
        const token = await a.tokens.mint(s.pat, { futsal: true });
        expect(await a.call(s.pat, 'account.delete', { body: {} })).toEqual({ ok: true, value: {} });

        // nothing with the old id or the Telegram id is left (the audit collection is the one allowed place)
        expect(await findTraces(a.store, [s.pat, String(PAT_TG)])).toEqual([]);
        expect(await a.store.get(paths.user(s.pat))).toBeNull();
        expect(await a.store.get(paths.profile(s.pat))).toBeNull();
        expect(await a.store.get(paths.access(s.pat))).toBeNull();
        expect(await a.store.get(paths.telegramIndex(PAT_TG))).toBeNull();
        expect(await a.store.query(paths.idemAll(s.pat))).toEqual([]);
        // shared tactics and comments stay, authorless; the draft is gone; his link is gone; the other teams' data is untouched
        expect((await a.store.get(paths.tactic(s.f.teamId, s.patShared)))!['authorUid']).toBeNull();
        expect((await a.store.get(paths.tactic(s.e.teamId, s.patEagles)))!['authorUid']).toBeNull();
        expect(await a.store.get(paths.tactic(s.f.teamId, s.patDraft))).toBeNull();
        expect((await a.store.get(paths.comment(s.f.teamId, s.coachTactic, s.patOnCoach)))!['authorUid']).toBeNull();
        expect((await a.store.get(paths.comment(s.f.teamId, s.patShared, s.samOnPat)))!['authorUid']).toBe(s.sam);
        expect(await a.store.get(paths.invite(s.e.teamId, s.patLink))).toBeNull();
        expect(await a.store.get(paths.member(s.f.teamId, s.pat))).toBeNull();
        // team summaries and counters
        expect((await a.store.get(paths.team(s.f.teamId)))!['memberCount']).toBe(2);
        expect((await a.store.get(paths.team(s.e.teamId)))!['memberCount']).toBe(1);
        expect((await a.store.get(paths.team(s.e.teamId)))!['teamAdmins']).toEqual([{ uid: s.e.coach, displayName: 'Otto' }]);
        await assertCountersMatchData(a.store, s.f.teamId, { present: true });
        await assertCountersMatchData(a.store, s.e.teamId, { present: true });
        const members = await a.call<Array<{ uid: string }>>(s.f.coach, 'members.list', { params: { teamId: s.f.teamId } });
        expect(members.ok && members.value.map((m) => m.uid).sort()).toEqual([s.f.coach, s.sam].sort());
        const thread = await a.call<Array<{ authorUid: string | null }>>(s.sam, 'comments.list', { params: { teamId: s.f.teamId, tacticId: s.coachTactic } });
        expect(thread.ok && thread.value.map((c) => c.authorUid)).toEqual([null]);

        // exactly one audit record about it: opaque id, time, teams, content flag; no name, no Telegram id
        const audits = (await a.store.query(paths.auditAll)).filter((d) => d.data['op'] === 'accountDelete');
        expect(audits).toHaveLength(1);
        expect(Object.keys(audits[0]!.data).sort()).toEqual(['at', 'contentDeleted', 'op', 'teamIds', 'uid']);
        expect(audits[0]!.data).toMatchObject({ uid: s.pat, contentDeleted: false, at: a.clock.now() });
        expect([...(audits[0]!.data['teamIds'] as string[])].sort()).toEqual([s.f.teamId, s.e.teamId].sort());
        expect(JSON.stringify(audits[0]!.data)).not.toContain(String(PAT_TG));
        expect(JSON.stringify(audits[0]!.data)).not.toContain('Pat');
        // no team's audit trail shows it (it carries no team id)
        const trail = await a.call<Array<{ op: string }>>(s.f.coach, 'audit.list', { params: { teamId: s.f.teamId } });
        expect(trail.ok && trail.value.some((r) => r.op === 'accountDelete')).toBe(false);

        // AC2.6 sessions: the old token answers `revoked` on every route; logging in again needs a new invitation and makes a NEW account
        await expect(a.tokens.verify(token)).resolves.toBe(s.pat); // the token itself still verifies (the platform erases the sign-in); the server refuses it
        for (const r of ['session.get', 'teams.list', 'profile.get', 'profile.privacy']) expect(await a.call(s.pat, r), r).toEqual(REVOKED);
        expect(await a.call(s.pat, 'account.delete', { body: {} })).toEqual(REVOKED); // finished: a repeat meets no account
        expect(await a.login(PAT_TG, 'Pat')).toEqual({ ok: false, error: { code: 'invitation_required' } });
        const inv = await a.call<{ token: string }>(s.f.coach, 'invitations.create', { params: { teamId: s.f.teamId }, body: { role: 'player' } });
        if (!inv.ok) throw new Error('invite');
        const again = await a.login(PAT_TG, 'Pat', inv.value.token);
        expect(again.ok && again.value.session.uid).not.toBe(s.pat);
        const fresh = await a.call<unknown[]>(again.ok ? again.value.session.uid : s.pat, 'teams.list');
        expect(fresh).toEqual({ ok: true, value: [] }); // old content is not given back, nobody is in a team yet
      });

      it('an invitation Pat accepted keeps working as "used" and holds no trace of him', async () => {
        const a = await make();
        const s = await setup(a);
        const used = (await a.store.query(paths.invites(s.e.teamId))).filter((d) => d.data['usedBy'] === s.pat);
        expect(used).toHaveLength(1);
        await a.call(s.pat, 'account.delete', { body: {} });
        const after = (await a.store.query(paths.invites(s.e.teamId))).filter((d) => d.data['usedBy'] === 'u_deleted');
        expect(after).toHaveLength(1); // still used (it cannot be accepted again), with no id of his
        expect(await findTraces(a.store, [s.pat])).toEqual([]);
      });
    });

    describe('with "also delete my shared tactics and comments"', () => {
      it('AC2.3 his shared tactics go with every comment under them, his comments under other tactics go, counters stay right', async () => {
        const a = await make();
        const s = await setup(a);
        expect(await a.call(s.pat, 'account.delete', { body: { deleteContent: true } })).toEqual({ ok: true, value: {} });
        expect(await findTraces(a.store, [s.pat, String(PAT_TG)])).toEqual([]);
        expect(await a.store.get(paths.tactic(s.f.teamId, s.patShared))).toBeNull();
        expect(await a.store.query(paths.comments(s.f.teamId, s.patShared))).toEqual([]); // Sam's and the coach's comments on it went with it
        expect(await a.store.get(paths.tactic(s.e.teamId, s.patEagles))).toBeNull();
        expect(await a.store.get(paths.tactic(s.f.teamId, s.patDraft))).toBeNull();
        expect(await a.store.get(paths.comment(s.f.teamId, s.coachTactic, s.patOnCoach))).toBeNull(); // under another person's tactic
        expect(await a.store.get(paths.tactic(s.f.teamId, s.coachTactic))).not.toBeNull(); // the coach's tactic stays
        await assertCountersMatchData(a.store, s.f.teamId, { present: true });
        await assertCountersMatchData(a.store, s.e.teamId, { present: true });
        const shared = (await a.store.get(paths.teamCounters(s.f.teamId)))!['shared'];
        expect(shared).toBe(1);
        const audits = (await a.store.query(paths.auditAll)).filter((d) => d.data['op'] === 'accountDelete');
        expect(audits[0]!.data['contentDeleted']).toBe(true);
        // other people's comments elsewhere are untouched
        const list = await a.call<unknown[]>(s.f.coach, 'comments.list', { params: { teamId: s.f.teamId, tacticId: s.coachTactic } });
        expect(list).toEqual({ ok: true, value: [] });
      });
    });

    describe('blocks (AC2.4)', () => {
      it('the only team admin of a team is refused (invalid) naming that team, and nothing changes; with a successor it works', async () => {
        const a = await make();
        const s = await setup(a);
        // the coach also plays in Eagles; he administers Falcons only: only Falcons may be named
        const inv = await a.call<{ token: string }>(s.e.coach, 'invitations.create', { params: { teamId: s.e.teamId }, body: { role: 'player' } });
        if (!inv.ok) throw new Error('invite');
        await a.call(s.f.coach, 'invitations.accept', { body: { token: inv.value.token } });
        const r = await a.call(s.f.coach, 'account.delete', { body: {} });
        expect(r).toEqual({ ok: false, error: { code: 'invalid', blockingTeams: [{ id: s.f.teamId, name: 'Falcons' }] } });
        expect(JSON.stringify(r)).not.toContain('Eagles');
        const user = await a.store.get(paths.user(s.f.coach));
        expect(user!['deleting']).toBeUndefined();
        expect((await a.call(s.f.coach, 'teams.list')).ok).toBe(true); // still a normal account
        // the Admin makes Pat a team admin; now the coach may go
        expect((await a.call(s.admin, 'members.promote', { params: { teamId: s.f.teamId, uid: s.pat } })).ok).toBe(true);
        expect(await a.call(s.f.coach, 'account.delete', { body: {} })).toEqual({ ok: true, value: {} });
        expect(await findTraces(a.store, [s.f.coach])).toEqual([]);
        const members = await a.call<Array<{ uid: string }>>(s.pat, 'members.list', { params: { teamId: s.f.teamId } });
        expect(members.ok && members.value.map((m) => m.uid)).not.toContain(s.f.coach);
      });

      it('two blocking teams are both named; a team being deleted does not block; the answer names no team the person does not administer', async () => {
        const a = await make();
        const admin = await bootstrapAdmin(a, 941_000_000);
        const x = await buildTeam(a, admin, 'Alpha', 941_000_001, 'Xena');
        const second = await a.call<{ id: string }>(admin, 'teams.create', { body: { name: 'Beta' } });
        if (!second.ok) throw new Error('team');
        const inv = await a.call<{ token: string }>(admin, 'invitations.create', { params: { teamId: second.value.id }, body: { role: 'teamAdmin' } });
        if (!inv.ok) throw new Error('inv');
        expect((await a.call(x.coach, 'invitations.accept', { body: { token: inv.value.token } })).ok).toBe(true);
        const r = await a.call<never>(x.coach, 'account.delete', { body: {} });
        expect(!r.ok && (r.error.blockingTeams ?? []).map((t) => t.name).sort()).toEqual(['Alpha', 'Beta']);
        expect(await a.call(admin, 'teams.delete', { params: { teamId: second.value.id }, body: { confirmName: 'Beta' } })).toEqual({ ok: true, value: {} });
        const r2 = await a.call<never>(x.coach, 'account.delete', { body: {} });
        expect(!r2.ok && (r2.error.blockingTeams ?? []).map((t) => t.name)).toEqual(['Alpha']);
      });

      it('the last platform Admin cannot delete himself; with a second Admin he can', async () => {
        const a = await make();
        const admin = await bootstrapAdmin(a, 942_000_000, 'Root');
        expect(await a.call(admin, 'account.delete', { body: {} })).toEqual({ ok: false, error: { code: 'invalid', lastAdmin: true } });
        expect((await a.store.get(paths.user(admin)))!['deleting']).toBeUndefined();
        const second = await bootstrapAdmin(a, 942_000_001, 'Second');
        expect(await a.call(admin, 'account.delete', { body: {} })).toEqual({ ok: true, value: {} });
        expect(await a.store.get(paths.user(admin))).toBeNull();
        expect(await a.store.get(paths.user(second))).not.toBeNull();
      });

      it('a request body with an unknown field or a wrong type is invalid and does nothing', async () => {
        const a = await make();
        const s = await setup(a);
        expect(await a.call(s.pat, 'account.delete', { body: { deleteContent: 'yes' } })).toEqual({ ok: false, error: { code: 'invalid' } });
        expect(await a.call(s.pat, 'account.delete', { body: { extra: 1 } })).toEqual({ ok: false, error: { code: 'invalid' } });
        expect((await a.call(s.pat, 'teams.list')).ok).toBe(true);
      });
    });

    describe('idempotency records (STORY-141 AC)', () => {
      it('AC2.2 users/{uid}/idem is deleted recursively', async () => {
        const a = await make();
        const s = await setup(a);
        expect((await a.store.query(paths.idemAll(s.pat))).length).toBeGreaterThan(0);
        await a.call(s.pat, 'account.delete', { body: {} });
        expect(await a.store.query(paths.idemAll(s.pat))).toEqual([]);
      });
    });

    describe('resumable (AC2.7)', () => {
      for (const [op, nth] of [['recursiveDelete', 1], ['recursiveDelete', 3], ['runTransaction', 3], ['runTransaction', 6], ['runTransaction', 12], ['delete', 1]] as const) {
        it(`a failure in ${op} #${nth} leaves a disabled account; the same call finishes it`, async () => {
          let flaky: FlakyStore | undefined;
          const a = await make(async () => {
            const h = await factory();
            flaky = new FlakyStore(h.store);
            return { store: flaky, cleanup: h.cleanup };
          });
          const s = await setup(a);
          flaky!.failOn(op, nth);
          const first = a.call(s.pat, 'account.delete', { body: { deleteContent: true } });
          await expect(first).rejects.toThrow(/injected/);
          flaky!.heal();
          const mid = await a.store.get(paths.user(s.pat));
          if (mid !== null) {
            // marked: nothing but the deletion works any more, and the choice about content is kept
            expect(mid['deleting']).toBe(true);
            expect(await a.call(s.pat, 'teams.list')).toEqual(REVOKED);
            expect((await a.store.get(paths.access(s.pat)))!['enabled']).toBe(false);
            // the body of the repeat does not change the choice made in the first call
            expect(await a.call(s.pat, 'account.delete', { body: {} })).toEqual({ ok: true, value: {} });
          }
          expect(await findTraces(a.store, [s.pat, String(PAT_TG)])).toEqual([]);
          expect(await a.store.get(paths.tactic(s.f.teamId, s.patShared))).toBeNull(); // content flag of the first call
          await assertCountersMatchData(a.store, s.f.teamId, { present: true });
          await assertCountersMatchData(a.store, s.e.teamId, { present: true });
          expect((await a.store.query(paths.auditAll)).filter((d) => d.data['op'] === 'accountDelete')).toHaveLength(1);
        });
      }

      it('a call that runs out of time stops with RetryLater and the repeat continues', async () => {
        const a = await make();
        const s = await setup(a);
        const ctx = a.ctx(s.pat);
        const tight = { ...ctx, config: { ...ctx.config, deadlineMs: 0 } };
        const { accountDelete } = await import('../../../backend/src/handlers/account');
        const user = { ...tight, uid: s.pat, actor: { uid: s.pat, isAdmin: false, teamIds: [s.f.teamId, s.e.teamId] } };
        await expect(accountDelete(user, { params: {}, body: {} })).rejects.toBeInstanceOf(RetryLater);
        expect((await a.store.get(paths.user(s.pat)))!['deleting']).toBe(true);
        expect(await a.call(s.pat, 'account.delete', { body: {} })).toEqual({ ok: true, value: {} });
        expect(await findTraces(a.store, [s.pat])).toEqual([]);
      });
    });

    describe('platform hook', () => {
      it('eraseAuthUser runs once, after the data is gone; a failing hook does not undo or fail the deletion', async () => {
        const calls: string[] = [];
        const seenData: boolean[] = [];
        const holder: { api?: Api } = {}; // filled once the app exists (the hook reads it later)
        const a = await make(factory, {
          eraseAuthUser: async (uid) => {
            calls.push(uid);
            seenData.push((await holder.api!.store.get(paths.user(uid))) === null);
          },
        });
        holder.api = a;
        const s = await setup(a);
        await a.call(s.pat, 'account.delete', { body: {} });
        expect(calls).toEqual([s.pat]);
        expect(seenData).toEqual([true]);
        const b = await make(factory, { eraseAuthUser: async () => Promise.reject(new Error('platform down')) });
        const t = await setup(b);
        expect(await b.call(t.pat, 'account.delete', { body: {} })).toEqual({ ok: true, value: {} });
        expect(await b.store.get(paths.user(t.pat))).toBeNull();
      });
    });

    describe('team being deleted and others', () => {
      it('a team that is being deleted is left to its own cascade; other people are not affected', async () => {
        const a = await make();
        const s = await setup(a);
        await a.store.update(paths.team(s.e.teamId), { status: 'deleting' });
        expect(await a.call(s.pat, 'account.delete', { body: {} })).toEqual({ ok: true, value: {} });
        // the team delete (which the Admin repeats) finishes cleanly
        expect(await a.call(s.admin, 'teams.delete', { params: { teamId: s.e.teamId }, body: { confirmName: 'Eagles' } })).toMatchObject({ ok: true });
        expect(await findTraces(a.store, [s.pat])).toEqual([]);
        expect((await a.call(s.sam, 'teams.list')).ok).toBe(true);
        expect((await a.call(s.f.coach, 'tactics.list', { params: { teamId: s.f.teamId } })).ok).toBe(true);
      });
    });
  });

  describe(`Privacy acknowledgement: ${name}`, () => {
    const open: Api[] = [];
    afterEach(async () => {
      for (const a of open.splice(0)) await a.cleanup();
    });
    it('AC3.2 starts empty; stores the version with the server time; a repeat or a lower version changes nothing; a higher one replaces', async () => {
      const a = await makeApi(factory);
      open.push(a);
      const admin = await bootstrapAdmin(a, 943_000_000);
      const t = await buildTeam(a, admin, 'Falcons', 943_000_001);
      expect(await a.call(t.coach, 'profile.privacy')).toEqual({ ok: true, value: { ack: null } });
      const first = await a.call(t.coach, 'profile.acknowledgePrivacy', { body: { version: 1 } });
      expect(first).toEqual({ ok: true, value: { ack: { version: 1, at: a.clock.now() } } });
      a.clock.set(a.clock.now() + 5000);
      expect(await a.call(t.coach, 'profile.acknowledgePrivacy', { body: { version: 1 } })).toEqual(first);
      expect(await a.call(t.coach, 'profile.privacy')).toEqual(first);
      const two = await a.call(t.coach, 'profile.acknowledgePrivacy', { body: { version: 2 } });
      expect(two.ok && (two.value as { ack: { version: number } }).ack.version).toBe(2);
      expect(await a.call(t.coach, 'profile.acknowledgePrivacy', { body: { version: 1 } })).toEqual(two);
      expect(await a.call(t.coach, 'profile.acknowledgePrivacy', { body: { version: 0 } })).toEqual({ ok: false, error: { code: 'invalid' } });
      expect(await a.call(t.coach, 'profile.acknowledgePrivacy', { body: { version: 1, at: 5 } })).toEqual({ ok: false, error: { code: 'invalid' } });
      // per person, and never visible to another one or in the session and profile answers
      expect(await a.call(admin, 'profile.privacy')).toEqual({ ok: true, value: { ack: null } });
      expect(JSON.stringify(await a.call(t.coach, 'session.get'))).not.toContain('privacy');
      expect(JSON.stringify(await a.call(t.coach, 'profile.get'))).not.toContain('privacy');
      expect(await a.call(null, 'profile.privacy')).toEqual({ ok: false, error: { code: 'forbidden' } });
    });
  });
}
