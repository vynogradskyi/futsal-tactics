import { afterEach, describe, expect, it, vi } from 'vitest';
import { paths } from '../../../backend/src/paths';
import { dispatch } from '../../../backend/src/registry';
import { SYNTHETIC_BOT_TOKEN, signTelegramPayload } from '../../../backend/src/telegramSign';
import { RetryLater } from '../../../backend/src/handlers/drain';
import { assertCountersMatchData } from '../../support/counters';
import { addPlayer, bootstrapAdmin, buildTeam, makeApi, tacticInput } from '../../support/api';
import type { Api, StoreFactory } from '../../support/api';
import { FlakyStore } from '../../support/flaky';
import { findDisallowedTraces, findTraces } from '../../support/scan';

type Uid = `u_${string}`;
const REVOKED = { ok: false, error: { code: 'revoked' } };
const DELETING = { ok: false, error: { code: 'account_deleting' } };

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
        it(`a failure in ${op} #${nth} leaves a marked account; the same call finishes it, also behind the platform's gate`, async () => {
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
            expect(await a.call(s.pat, 'teams.list')).toEqual(DELETING);
            // the ACCESS RECORD stays enabled until the last transaction, so the platform's gate lets the retry through
            expect((await a.store.get(paths.access(s.pat)))!['enabled']).toBe(true);
            // the body of the repeat does not change the choice made in the first call
            expect(await a.callGated(s.pat, 'account.delete', { body: {} })).toEqual({ ok: true, value: {} });
            expect((await a.store.get(paths.access(s.pat)))).toBeNull();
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

    const flakyApi = async (opts: Parameters<typeof makeApi>[1] = {}): Promise<{ a: Api; flaky: FlakyStore }> => {
      let flaky: FlakyStore | undefined;
      const a = await make(async () => {
        const h = await factory();
        flaky = new FlakyStore(h.store);
        return { store: flaky, cleanup: h.cleanup };
      }, opts);
      return { a, flaky: flaky! };
    };

    describe('review fixes: resume behind the platform gate, every step (AC2.7)', () => {
      for (const op of ['runTransaction', 'recursiveDelete', 'delete'] as const) {
        it(`stopped after each ${op} of the deletion in turn: every retry (through the gate) finishes it, with exactly one audit record`, async () => {
          for (let nth = 1; nth <= 80; nth++) {
            const { a, flaky } = await flakyApi();
            const s = await setup(a);
            flaky.failOn(op, nth);
            let stopped = false;
            try {
              expect(await a.callGated(s.pat, 'account.delete', { body: { deleteContent: nth % 2 === 0 } })).toEqual({ ok: true, value: {} });
            } catch (e) {
              expect(String(e)).toMatch(/injected/);
              stopped = true;
            }
            if (!stopped) {
              expect(nth, `${op}: the sweep must have met at least one step`).toBeGreaterThan(1);
              break;
            }
            flaky.heal();
            const mid = await a.store.get(paths.user(s.pat));
            if (mid !== null) {
              if (mid['deleting'] === true) {
                expect((await a.store.get(paths.access(s.pat)))!['enabled'], `${op} #${nth}`).toBe(true);
                expect(await a.callGated(s.pat, 'teams.list'), `${op} #${nth}`).toEqual(DELETING);
              }
              expect(await a.callGated(s.pat, 'account.delete', { body: {} }), `${op} #${nth}`).toEqual({ ok: true, value: {} }); // an unmarked account (the first step failed) simply starts again
            }
            expect(await findTraces(a.store, [s.pat, String(PAT_TG)]), `${op} #${nth}`).toEqual([]);
            expect((await a.store.query(paths.auditAll)).filter((d) => d.data['op'] === 'accountDelete'), `${op} #${nth}`).toHaveLength(1);
            await assertCountersMatchData(a.store, s.f.teamId, { present: true });
            await assertCountersMatchData(a.store, s.e.teamId, { present: true });
            await a.cleanup();
            open.splice(open.indexOf(a), 1);
          }
        }, 300_000);
      }
    });

    describe('review fixes: concurrent deletions keep the blocks (AC2.4)', () => {
      it('two team admins of one team delete themselves at the same moment: one is refused, the team keeps an admin', async () => {
        const a = await make();
        const admin = await bootstrapAdmin(a, 944_000_000);
        const f = await buildTeam(a, admin, 'Falcons', 944_000_001);
        const pat = await addPlayer(a, f.teamId, f.coach, 944_000_002, 'Pat');
        expect((await a.call(admin, 'members.promote', { params: { teamId: f.teamId, uid: pat } })).ok).toBe(true);
        const [x, y] = await Promise.all([a.call(f.coach, 'account.delete', { body: {} }), a.call(pat, 'account.delete', { body: {} })]);
        const results = [x, y];
        expect(results.filter((r) => r.ok)).toHaveLength(1);
        const refused = results.find((r) => !r.ok)!;
        expect(refused).toMatchObject({ ok: false, error: { code: 'invalid', blockingTeams: [{ id: f.teamId, name: 'Falcons' }] } });
        const team = await a.store.get(paths.team(f.teamId));
        expect((team!['teamAdmins'] as unknown[]).length).toBe(1);
        expect(team!['memberCount']).toBe(1);
        const stayer = x.ok ? pat : f.coach;
        expect((await a.call(stayer, 'teams.list')).ok).toBe(true);
        expect((await a.store.get(paths.user(stayer)))!['deleting']).toBeUndefined();
      });

      it('two platform Admins delete themselves at the same moment: one is refused (lastAdmin), one Admin stays', async () => {
        const a = await make();
        const one = await bootstrapAdmin(a, 945_000_000, 'One');
        const two = await bootstrapAdmin(a, 945_000_001, 'Two');
        const results = await Promise.all([a.call(one, 'account.delete', { body: {} }), a.call(two, 'account.delete', { body: {} })]);
        expect(results.filter((r) => r.ok)).toHaveLength(1);
        expect(results.find((r) => !r.ok)).toEqual({ ok: false, error: { code: 'invalid', lastAdmin: true } });
        const admins = (await a.store.query(paths.users)).filter((u) => u.data['isAdmin'] === true);
        expect(admins).toHaveLength(1);
      });

      it('an admin whose deletion is under way does not count as the one who stays: the other admin can neither leave nor be demoted', async () => {
        const { a, flaky } = await flakyApi();
        const admin = await bootstrapAdmin(a, 946_000_000);
        const f = await buildTeam(a, admin, 'Falcons', 946_000_001);
        const pat = await addPlayer(a, f.teamId, f.coach, 946_000_002, 'Pat');
        await a.call(admin, 'members.promote', { params: { teamId: f.teamId, uid: pat } });
        flaky.failOn('runTransaction', 2); // marked (1), stopped before leaving the team
        await expect(a.call(pat, 'account.delete', { body: {} })).rejects.toThrow(/injected/);
        flaky.heal();
        expect((await a.store.get(paths.user(pat)))!['deleting']).toBe(true);
        expect(await a.call(f.coach, 'members.leave', { params: { teamId: f.teamId } })).toEqual({ ok: false, error: { code: 'invalid' } });
        expect(await a.call(admin, 'members.demote', { params: { teamId: f.teamId, uid: f.coach } })).toEqual({ ok: false, error: { code: 'invalid' } });
        expect(await a.call(admin, 'members.promote', { params: { teamId: f.teamId, uid: f.coach } })).toMatchObject({ ok: true }); // unchanged: already a team admin
        // the deletion finishes, the coach still administers the team
        expect(await a.callGated(pat, 'account.delete', { body: {} })).toEqual({ ok: true, value: {} });
        const team = await a.store.get(paths.team(f.teamId));
        expect(team!['teamAdmins']).toEqual([{ uid: f.coach, displayName: 'Coach' }]);
      });

      it('the re-check in the transaction that leaves calls the deletion off (mark removed, the team named) when the admin who was to stay has gone', async () => {
        const { a, flaky } = await flakyApi();
        const admin = await bootstrapAdmin(a, 947_000_000);
        const f = await buildTeam(a, admin, 'Falcons', 947_000_001);
        const pat = await addPlayer(a, f.teamId, f.coach, 947_000_002, 'Pat');
        await a.call(admin, 'members.promote', { params: { teamId: f.teamId, uid: pat } });
        flaky.failOn('runTransaction', 2);
        await expect(a.call(pat, 'account.delete', { body: {} })).rejects.toThrow(/injected/);
        flaky.heal();
        // behind the guards of the routes: the coach disappears from the team (a platform tool, not a route)
        await a.store.update(paths.member(f.teamId, f.coach), { role: 'player' });
        const r = await a.callGated(pat, 'account.delete', { body: {} });
        expect(r).toEqual({ ok: false, error: { code: 'invalid', blockingTeams: [{ id: f.teamId, name: 'Falcons' }] } });
        expect((await a.store.get(paths.user(pat)))!['deleting']).toBeUndefined();
        expect((await a.call(pat, 'teams.list')).ok).toBe(true); // a normal account again
        expect((await a.store.get(paths.member(f.teamId, pat)))!['revokedAt']).toBeNull();
      });
    });

    describe('review fixes: a join or a write racing the deletion (AC2.7)', () => {
      it('an invitation accepted by a deleting account, a save, a comment and a keyed team create are all refused inside their transaction', async () => {
        const { a, flaky } = await flakyApi();
        const s = await setup(a);
        flaky.failOn('runTransaction', 2);
        await expect(a.call(s.pat, 'account.delete', { body: {} })).rejects.toThrow(/injected/);
        flaky.heal();
        const inv = await a.call<{ token: string }>(s.f.coach, 'invitations.create', { params: { teamId: s.f.teamId }, body: { role: 'player' } });
        if (!inv.ok) throw new Error('invite');
        const ctx = a.ctx(s.pat);
        const { redeemInvitation } = await import('../../../backend/src/invites');
        expect(await redeemInvitation(ctx, inv.value.token, s.pat)).toEqual({ ok: false, error: { code: 'account_deleting' } });
        // the handlers, called past the dispatcher's own check (the race: it passed before the mark)
        const user = { ...ctx, uid: s.pat, actor: { uid: s.pat, isAdmin: false, teamIds: [s.f.teamId, s.e.teamId] } };
        const { tacticsSave } = await import('../../../backend/src/handlers/tactics');
        const { commentsAdd } = await import('../../../backend/src/handlers/comments');
        expect(await tacticsSave(user, { params: { teamId: s.f.teamId }, body: tacticInput('Late', 'team') })).toEqual({ ok: false, error: { code: 'account_deleting' } });
        expect(await commentsAdd(user, { params: { teamId: s.f.teamId, tacticId: s.coachTactic }, body: { body: 'late' } })).toEqual({ ok: false, error: { code: 'account_deleting' } });
        expect(await a.callGated(s.pat, 'account.delete', { body: {} })).toEqual({ ok: true, value: {} });
        expect(await findTraces(a.store, [s.pat])).toEqual([]);
      });

      it('a keyed team create of an Admin who is deleting himself is refused: no idempotency record appears after the sweep', async () => {
        const { a, flaky } = await flakyApi();
        const root = await bootstrapAdmin(a, 948_500_000, 'Root');
        await bootstrapAdmin(a, 948_500_001, 'Second');
        flaky.failOn('runTransaction', 2);
        await expect(a.call(root, 'account.delete', { body: {} })).rejects.toThrow(/injected/);
        flaky.heal();
        const ctx = a.ctx(root);
        const { teamsCreate } = await import('../../../backend/src/handlers/teams');
        const user = { ...ctx, uid: root, actor: { uid: root, isAdmin: true, teamIds: [] } };
        expect(await teamsCreate(user, { params: {}, body: { name: 'Late team', requestId: 'req_late_aaaaaaaaaaaaaa' } })).toEqual({ ok: false, error: { code: 'account_deleting' } });
        expect(await a.callGated(root, 'account.delete', { body: {} })).toEqual({ ok: true, value: {} });
        expect(await a.store.query(paths.idemAll(root))).toEqual([]);
        expect(await a.store.query(paths.teams)).toEqual([]);
      });

      it('a team attached again after the sweep (a join that raced the mark) sends the call back: nothing of him is left in it', async () => {
        const { a, flaky } = await flakyApi();
        const s = await setup(a);
        const g = await buildTeam(a, s.admin, 'Gulls', 948_000_001, 'Gus');
        // right after the idempotency sweep (step 3) a join lands: member document, team summary and the user's team list, as a racing accept would write them
        flaky.afterRecursiveDelete('/idem', async () => {
          const u = (await a.store.get(paths.user(s.pat)))!;
          await a.store.set(paths.member(g.teamId, s.pat), { uid: s.pat, role: 'player', displayName: 'Pat', joinedAt: a.clock.now(), revokedAt: null });
          await a.store.update(paths.team(g.teamId), { memberCount: 2 });
          await a.store.update(paths.user(s.pat), { teamIds: [...(u['teamIds'] as string[]), g.teamId] });
        });
        const patInGulls = await a.call<{ id: string }>(g.coach, 'tactics.save', { params: { teamId: g.teamId }, body: tacticInput('Gulls plan', 'team') });
        expect(patInGulls.ok).toBe(true);
        expect(await a.call(s.pat, 'account.delete', { body: {} })).toEqual({ ok: true, value: {} });
        expect(await findTraces(a.store, [s.pat, String(PAT_TG)])).toEqual([]);
        expect(await a.store.get(paths.member(g.teamId, s.pat))).toBeNull();
        expect((await a.store.get(paths.team(g.teamId)))!['memberCount']).toBe(1);
        const audits = (await a.store.query(paths.auditAll)).filter((d) => d.data['op'] === 'accountDelete');
        expect(audits).toHaveLength(1);
        expect(audits[0]!.data['teamIds']).toContain(g.teamId);
      });
    });

    describe('review fixes: only an opaque id may remain (PM ruling 24.12.2026)', () => {
      it('a team left earlier keeps an anonymous tombstone; his invitations and the rest hold nothing but allowed references', async () => {
        const a = await make();
        const s = await setup(a);
        // Pat leaves Eagles first (his link there is revoked at once), then deletes the account while still in Falcons
        expect((await a.call(s.pat, 'members.leave', { params: { teamId: s.e.teamId } })).ok).toBe(true);
        const tomb = (await a.store.get(paths.member(s.e.teamId, s.pat)))!;
        expect(tomb['displayName']).toBe('');
        expect(tomb['revokedAt']).not.toBeNull();
        expect(Object.keys(tomb).sort()).toEqual(['cleanupPending', 'displayName', 'joinedAt', 'revokedAt', 'role', 'uid'].filter((k) => k in tomb).sort());
        const link = (await a.store.get(paths.invite(s.e.teamId, s.patLink)))!;
        expect(link['revokedAt']).toBeDefined(); // an open link of his is revoked at once, it does not wait to expire
        expect(await a.call(s.pat, 'account.delete', { body: {} })).toEqual({ ok: true, value: {} });
        // the earlier team keeps the tombstone and the (revoked) link with his id; everything else is clean
        expect(await a.store.get(paths.member(s.e.teamId, s.pat))).not.toBeNull();
        expect(await a.store.get(paths.member(s.f.teamId, s.pat))).toBeNull();
        expect(await findDisallowedTraces(a.store, s.pat, String(PAT_TG))).toEqual([]);
        // and the check bites: a name in the tombstone, an id in another field, the Telegram id anywhere
        await a.store.update(paths.member(s.e.teamId, s.pat), { displayName: 'Pat' });
        expect((await findDisallowedTraces(a.store, s.pat, String(PAT_TG))).join('\n')).toMatch(/not an anonymous tombstone/);
        await a.store.update(paths.member(s.e.teamId, s.pat), { displayName: '' });
        await a.store.update(paths.invite(s.e.teamId, s.patLink), { label: s.pat });
        expect((await findDisallowedTraces(a.store, s.pat, String(PAT_TG))).join('\n')).toMatch(/outside createdBy and usedBy/);
      });

      it('an invitation whose creator no longer exists can still be accepted; the Admin who made it is gone', async () => {
        const a = await make();
        const admin = await bootstrapAdmin(a, 949_000_000, 'Root');
        await bootstrapAdmin(a, 949_000_001, 'Second');
        const team = await a.call<{ id: string }>(admin, 'teams.create', { body: { name: 'Orphans' } });
        if (!team.ok) throw new Error('team');
        const inv = await a.call<{ token: string }>(admin, 'invitations.create', { params: { teamId: team.value.id }, body: { role: 'teamAdmin' } });
        if (!inv.ok) throw new Error('inv');
        expect(await a.call(admin, 'account.delete', { body: {} })).toEqual({ ok: true, value: {} });
        const login = await a.login(949_100_000, 'Newcomer', inv.value.token);
        if (!login.ok) throw new Error(`login ${login.error.code}`);
        expect(await a.call(login.value.session.uid, 'invitations.accept', { body: { token: inv.value.token } })).toEqual({ ok: true, value: { teamId: team.value.id } });
        // the invitation still names the deleted id, an allowed residue, and nothing else does
        expect(await findDisallowedTraces(a.store, admin, String(949_000_000))).toEqual([]);
      });

      it('an invitation he accepted that was pruned meanwhile does not stop the deletion', async () => {
        const { a, flaky } = await flakyApi();
        const s = await setup(a);
        flaky.afterQuery(paths.invites(s.e.teamId), async () => {
          // the accepted invitation vanishes between the read of the batch and its update
          for (const d of await a.store.query(paths.invites(s.e.teamId))) if (d.data['usedBy'] === s.pat) await a.store.delete(d.path);
        });
        expect(await a.call(s.pat, 'account.delete', { body: {} })).toEqual({ ok: true, value: {} });
        expect(await findTraces(a.store, [s.pat])).toEqual([]);
      });

      it('in delete mode a comment that was removed meanwhile is not counted down twice', async () => {
        const { a, flaky } = await flakyApi();
        const s = await setup(a);
        // while his comment under the coach's tactic is being removed, the coach (a team admin) deletes it
        flaky.afterQuery(paths.comments(s.f.teamId, s.coachTactic), async () => {
          await a.call(s.f.coach, 'comments.delete', { params: { teamId: s.f.teamId, tacticId: s.coachTactic, commentId: s.patOnCoach } });
        });
        expect(await a.call(s.pat, 'account.delete', { body: { deleteContent: true } })).toEqual({ ok: true, value: {} });
        expect((await a.store.get(paths.tactic(s.f.teamId, s.coachTactic)))!['commentCount']).toBe(0);
        await assertCountersMatchData(a.store, s.f.teamId, { present: true });
      });
    });

    describe('review fixes: login and sessions while the deletion is under way (PM ruling 24.12.2026)', () => {
      it('a login of a deleting account issues no session, carries the deletion on and answers account_deleting; the next login is a stranger\'s', async () => {
        const { a, flaky } = await flakyApi();
        const s = await setup(a);
        flaky.failOn('runTransaction', 3);
        await expect(a.call(s.pat, 'account.delete', { body: { deleteContent: true } })).rejects.toThrow(/injected/);
        flaky.heal();
        expect((await a.store.get(paths.user(s.pat)))!['deleting']).toBe(true);
        const minted = vi.spyOn(a.tokens, 'mint');
        const login = await a.login(PAT_TG, 'Pat');
        expect(login).toEqual(DELETING);
        expect(minted).not.toHaveBeenCalled();
        // the login did the work (the stored content choice was used): nothing of him is left and the audit record is single
        expect(await a.store.get(paths.user(s.pat))).toBeNull();
        expect(await findTraces(a.store, [s.pat, String(PAT_TG)])).toEqual([]);
        expect(await a.store.get(paths.tactic(s.f.teamId, s.patShared))).toBeNull();
        expect((await a.store.query(paths.auditAll)).filter((d) => d.data['op'] === 'accountDelete')).toHaveLength(1);
        expect(await a.login(PAT_TG, 'Pat')).toEqual({ ok: false, error: { code: 'invitation_required' } });
        // with an invitation the next login makes a NEW account
        const inv = await a.call<{ token: string }>(s.f.coach, 'invitations.create', { params: { teamId: s.f.teamId }, body: { role: 'player' } });
        if (!inv.ok) throw new Error('inv');
        const again = await a.login(PAT_TG, 'Pat', inv.value.token);
        expect(again.ok && again.value.session.uid).not.toBe(s.pat);
      });

      it('a login that runs out of time still answers account_deleting and issues nothing; a later call finishes', async () => {
        const a = await make();
        const s = await setup(a);
        // mark by hand: the person is deleting, nothing else done
        await a.store.update(paths.user(s.pat), { deleting: true, deleteContent: false, deletingTeams: [s.f.teamId, s.e.teamId], affectedTeams: [s.f.teamId, s.e.teamId] });
        const tight = (uid: Uid | null) => ({ ...a.ctx(uid), config: { ...a.ctx(uid).config, deadlineMs: 0 } });
        const fields = await signTelegramPayload({ id: String(PAT_TG), first_name: 'Pat', auth_date: String(Math.floor(a.clock.now() / 1000)) }, SYNTHETIC_BOT_TOKEN);
        expect(await dispatch(tight(null), 'auth.telegram', { params: {}, body: { fields } })).toEqual(DELETING);
        expect((await a.store.get(paths.user(s.pat)))!['deleting']).toBe(true);
        expect(await a.callGated(s.pat, 'account.delete', { body: {} })).toEqual({ ok: true, value: {} });
      });

      it('an existing session may call only account.delete while deleting; every other route answers account_deleting (HTTP 409); after the end it is revoked', async () => {
        const { a, flaky } = await flakyApi();
        const s = await setup(a);
        flaky.failOn('runTransaction', 2);
        await expect(a.call(s.pat, 'account.delete', { body: {} })).rejects.toThrow(/injected/);
        flaky.heal();
        const token = await a.tokens.mint(s.pat, { futsal: true });
        for (const [id, c] of [['session.get', {}], ['teams.list', {}], ['profile.get', {}], ['profile.privacy', {}], ['tactics.list', { params: { teamId: s.f.teamId } }], ['invitations.accept', { body: { token: 'x'.repeat(40) } }]] as const) {
          expect(await a.call(s.pat, id, c as never), id).toEqual(DELETING);
        }
        const http = await a.fetch(new Request('http://x/v1/futsal/teams', { headers: { authorization: `Bearer ${token}` } }));
        expect(http.status).toBe(409);
        expect(await http.json()).toEqual({ code: 'account_deleting' });
        expect(await a.callGated(s.pat, 'account.delete', { body: {} })).toEqual({ ok: true, value: {} });
        expect(await a.call(s.pat, 'teams.list')).toEqual(REVOKED);
        expect(await a.callGated(s.pat, 'teams.list')).toEqual({ ok: false, error: { code: 'forbidden' } }); // the gate: no access record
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
