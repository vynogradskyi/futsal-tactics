import { afterEach, describe, expect, it } from 'vitest';
import { teamsConfig } from '@/core/teams/config';
import { allRoutes } from '@/contract/routes';
import { paths } from '../../../backend/src/paths';
import { addPlayer, bootstrapAdmin, buildTeam, forgetCounters, makeApi, tacticInput } from '../../support/api';
import type { Api, StoreFactory } from '../../support/api';
import { FlakyStore } from '../../support/flaky';
import { T0 } from '../../support/world';

const FORBIDDEN = { ok: false, error: { code: 'forbidden' } };
const NOT_FOUND = { ok: false, error: { code: 'not_found' } };
const INVALID = { ok: false, error: { code: 'invalid' } };
type Uid = `u_${string}`;
type T = { id: string; title: string; version: number; visibility: string; authorUid: string | null; tags: string[]; content: { steps: Array<{ title: string; description: string }> } };

/** Tactic library endpoints (STORY-057 to 061, 092, 093; N7, N8, N42, N50, admin blindness, draft privacy). */
export function describeTacticsApi(name: string, factory: StoreFactory): void {
  describe(`Tactics: ${name}`, () => {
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
      const t = await buildTeam(a, admin, 'Falcons', 880_000_001);
      const pat = await addPlayer(a, t.teamId, t.coach, 880_000_002, 'Pat');
      const sam = await addPlayer(a, t.teamId, t.coach, 880_000_003, 'Sam');
      const other = await buildTeam(a, admin, 'Eagles', 880_000_004, 'Otto');
      return { admin, ...t, pat, sam, other };
    }
    const save = async (a: Api, who: Uid, teamId: string, title: string, visibility: 'private' | 'team' = 'team', tags: string[] = []): Promise<T> => {
      const r = await a.call<T>(who, 'tactics.save', { params: { teamId }, body: tacticInput(title, visibility, tags) });
      if (!r.ok) throw new Error(`save failed ${r.error.code}`);
      return r.value;
    };

    it('save returns the tactic (version 1, author, step count), get returns it with content; the same shape on every read', async () => {
      const a = await make();
      const { teamId, pat, coach } = await setup(a);
      const t = await save(a, pat, teamId, '  Corner   play ', 'team', ['Corner', ' corner ', 'Set Piece']);
      expect(t).toMatchObject({ title: 'Corner play', version: 1, visibility: 'team', authorUid: pat, tags: ['corner', 'set piece'], teamId });
      const got = await a.call<T>(coach, 'tactics.get', { params: { teamId, tacticId: t.id } });
      expect(got).toEqual({ ok: true, value: t });
    });

    it('rejects keyframes, names, images and any unknown key: from, after, name, image, theme (N42)', async () => {
      const a = await make();
      const { teamId, pat } = await setup(a);
      const base = tacticInput('x');
      const bad: unknown[] = [
        { ...base, content: { ...base.content, steps: [{ ...base.content.steps[0], actions: [{ pieceId: 'ball', from: { x: 1, y: 1 }, to: { x: 1500, y: 1000 } }] }] } },
        { ...base, content: { ...base.content, steps: [{ ...base.content.steps[0], after: {} }] } },
        { ...base, content: { ...base.content, pieces: [{ id: 's1-1', side: 1, kind: 'player', number: '7', name: 'Real Name' }, base.content.pieces[1]] } },
        { ...base, content: { ...base.content, pieces: [{ id: 's1-1', side: 1, kind: 'player', image: 'data:image/png;base64,AAAA' }, base.content.pieces[1]] } },
        { ...base, content: { ...base.content, theme: 'dark' } },
        { ...base, authorUid: 'u_other' },
        { ...base, title: '' },
        { ...base, title: 'x'.repeat(61) },
        { ...base, visibility: 'public' },
        { ...base, tags: Array.from({ length: 6 }, (_, i) => `t${i}`) },
        { ...base, tags: ['x'.repeat(21)] },
        { ...base, tags: ['bad#tag'] },
        { ...base, tags: [''] },
        { ...base, tags: ['  '] },
        { ...base, content: { ...base.content, initial: { 's1-1': { x: 99999, y: 0 }, ball: { x: 0, y: 0 } } } },
        { ...base, title: 'Zero\u200Bwidth' },
        { ...base, title: 'Rtl\u202Etitle' },
        { ...base, tags: ['ok', 'bad\u200Btag'] },
        { ...base, content: { ...base.content, steps: [{ ...base.content.steps[0], title: 'a\u202Eb' }] } },
      ];
      for (const [i, body] of bad.entries()) expect(await a.call(pat, 'tactics.save', { params: { teamId }, body }), `case ${i}`).toEqual(INVALID);
      expect((await a.store.query(paths.tactics(teamId))).length).toBe(0);
    });

    it('STORY-062 tags: NFC, trimmed, collapsed, lower-cased, deduplicated, at most 5 of 1 to 20 code points; an invalid tag refuses the save and stores nothing; update checks them the same way', async () => {
      const a = await make();
      const { teamId, pat } = await setup(a);
      const t = await save(a, pat, teamId, 'Tags', 'team', ['  Set   Piece ', 'CAF\u00c9', 'Cafe\u0301', 'Кутовий/3-2_a', 'x'.repeat(20)]);
      expect(t.tags).toEqual(['set piece', 'café', 'кутовий/3-2_a', 'x'.repeat(20)]);
      for (const tags of [['1', '2', '3', '4', '5', '6'], ['x'.repeat(21)], ['bad#'], [''], ['  '], ['a.b'], ['tab\there'], ['\u{1F600}'], ['fine', 'zero\u200Bwidth']]) {
        expect(await a.call(pat, 'tactics.save', { params: { teamId }, body: tacticInput('Bad tags', 'team', tags) }), JSON.stringify(tags)).toEqual(INVALID);
      }
      expect((await a.store.query(paths.tactics(teamId))).length).toBe(1);
      const upd = (tags: string[], expectedVersion: number) => a.call<T>(pat, 'tactics.update', { params: { teamId, tacticId: t.id }, body: { input: tacticInput('Tags', 'team', tags), expectedVersion } });
      expect(await upd(['Corner', 'corner', ' Press '], 1)).toMatchObject({ ok: true, value: { tags: ['corner', 'press'], version: 2 } });
      expect(await upd(['bad#'], 2)).toEqual(INVALID);
      expect(await upd([], 2)).toMatchObject({ ok: true, value: { tags: [], version: 3 } });
    });

    it('STORY-062 tags: a tactic stored under older, looser rules keeps its tags when they are sent back unchanged, and is checked strictly once they change', async () => {
      const a = await make();
      const { teamId, pat } = await setup(a);
      const t = await save(a, pat, teamId, 'Old', 'team');
      const upd = (tags: string[], title: string, expectedVersion: number) => a.call<T>(pat, 'tactics.update', { params: { teamId, tacticId: t.id }, body: { input: tacticInput(title, 'team', tags), expectedVersion } });
      // older rules allowed 8 tags of 24 characters of any kind; the contract now bounds the request at 5 tags, so the list kept as it is stays within that
      await a.store.update(paths.tactic(teamId, t.id), { tags: ['Old Tag!', 'x'.repeat(24)] });
      expect(await upd(['Old Tag!', 'x'.repeat(24)], 'Renamed', 1)).toMatchObject({ ok: true, value: { title: 'Renamed', tags: ['Old Tag!', 'x'.repeat(24)], version: 2 } });
      expect(await upd(['Old Tag!'], 'Renamed', 2)).toEqual(INVALID); // changed: strict
      expect(await upd(['old tag'], 'Renamed', 2)).toMatchObject({ ok: true, value: { tags: ['old tag'] } });
    });

    it('draft privacy: a draft is the author\'s alone, also against team admins, the Admin and other teams (N7)', async () => {
      const a = await make();
      const { admin, teamId, coach, pat, sam, other } = await setup(a);
      const draft = await save(a, pat, teamId, 'Secret plan', 'private');
      const pub = await save(a, pat, teamId, 'Public plan', 'team');
      for (const who of [coach, sam, admin, other.coach]) {
        expect(await a.call(who, 'tactics.get', { params: { teamId, tacticId: draft.id } }), who).toEqual(NOT_FOUND);
        expect(await a.call(who, 'tactics.update', { params: { teamId, tacticId: draft.id }, body: { input: tacticInput('x'), expectedVersion: 1 } }), who).toEqual(NOT_FOUND);
        expect(await a.call(who, 'tactics.delete', { params: { teamId, tacticId: draft.id } }), who).toEqual(NOT_FOUND);
        expect(await a.call(who, 'comments.add', { params: { teamId, tacticId: draft.id }, body: { body: 'peek' } }), who).toEqual(NOT_FOUND);
        expect(await a.call(who, 'comments.list', { params: { teamId, tacticId: draft.id } }), who).toEqual(NOT_FOUND);
      }
      const asCoach = await a.call<T[]>(coach, 'tactics.list', { params: { teamId } });
      expect(asCoach.ok && asCoach.value.map((t) => t.id)).toEqual([pub.id]);
      const asPat = await a.call<T[]>(pat, 'tactics.list', { params: { teamId } });
      expect(asPat.ok && asPat.value.map((t) => t.id).sort()).toEqual([draft.id, pub.id].sort());
      const filtered = await a.call<T[]>(pat, 'tactics.list', { params: { teamId }, body: { visibility: 'private' } });
      expect(filtered.ok && filtered.value.map((t) => t.id)).toEqual([draft.id]);
      // sharing the draft later makes it readable; making it private again hides it again
      const shared = await a.call<T>(pat, 'tactics.update', { params: { teamId, tacticId: draft.id }, body: { input: { ...tacticInput('Secret plan', 'team') }, expectedVersion: 1 } });
      expect(shared).toMatchObject({ ok: true, value: { version: 2, visibility: 'team' } });
      expect((await a.call(coach, 'tactics.get', { params: { teamId, tacticId: draft.id } })).ok).toBe(true);
    });

    it('admin blindness: the Admin who is no member gets not_found on EVERY content endpoint, whatever exists; nothing counts or lists', async () => {
      const a = await make();
      const { admin, teamId, pat } = await setup(a);
      const t = await save(a, pat, teamId, 'Shared', 'team');
      const draft = await save(a, pat, teamId, 'Draft', 'private');
      for (const tacticId of [t.id, draft.id, 'tac_nothing']) {
        const p = { teamId, tacticId };
        expect(await a.call(admin, 'tactics.get', { params: p })).toEqual(NOT_FOUND);
        expect(await a.call(admin, 'tactics.update', { params: p, body: { input: tacticInput('x'), expectedVersion: 1 } })).toEqual(NOT_FOUND);
        expect(await a.call(admin, 'tactics.delete', { params: p })).toEqual(NOT_FOUND);
        expect(await a.call(admin, 'comments.list', { params: p })).toEqual(NOT_FOUND);
        expect(await a.call(admin, 'comments.add', { params: p, body: { body: 'x' } })).toEqual(NOT_FOUND);
        expect(await a.call(admin, 'comments.delete', { params: { ...p, commentId: 'com_x' } })).toEqual(NOT_FOUND);
        expect(await a.call(admin, 'comments.update', { params: { ...p, commentId: 'com_x' }, body: { body: 'x', expectedVersion: 1 } })).toEqual(NOT_FOUND);
      }
      expect(await a.call(admin, 'tactics.list', { params: { teamId } })).toEqual(NOT_FOUND);
      expect(await a.call(admin, 'tactics.save', { params: { teamId }, body: tacticInput('x') })).toEqual(NOT_FOUND);
      // the same code for an existing and a missing team's content: no count or existence leak
      expect(await a.call(admin, 'tactics.list', { params: { teamId: 'team_missing' } })).toEqual(NOT_FOUND);
      // the Admin sees names and member lists only; teams carry no content count
      const teams = await a.call<Array<Record<string, unknown>>>(admin, 'teams.list');
      expect(teams.ok && Object.keys(teams.value[0]!).sort()).toEqual(['id', 'memberCount', 'name', 'status', 'teamAdmins']);
      // an Admin who is also a player of the team reads the shared tactics through that role only, never another member's draft
      const coachInv = await a.call<{ token: string }>((await a.store.query(paths.members(teamId))).find((d) => d.data['role'] === 'teamAdmin')!.id as Uid, 'invitations.create', { params: { teamId }, body: { role: 'player' } });
      await a.call(admin, 'invitations.accept', { body: { token: (coachInv as { value: { token: string } }).value.token } });
      expect((await a.call(admin, 'tactics.get', { params: { teamId, tacticId: t.id } })).ok).toBe(true);
      expect(await a.call(admin, 'tactics.get', { params: { teamId, tacticId: draft.id } })).toEqual(NOT_FOUND);
    });

    it('N8 only the author edits; others get forbidden; a version mismatch is invalid; the author and time stay; the version counts up', async () => {
      const a = await make();
      const { teamId, coach, pat, sam } = await setup(a);
      const t = await save(a, pat, teamId, 'Plan', 'team');
      const input = tacticInput('Plan v2', 'team', ['press']);
      expect(await a.call(coach, 'tactics.update', { params: { teamId, tacticId: t.id }, body: { input, expectedVersion: 1 } })).toEqual(FORBIDDEN);
      expect(await a.call(sam, 'tactics.update', { params: { teamId, tacticId: t.id }, body: { input, expectedVersion: 1 } })).toEqual(FORBIDDEN);
      a.clock.set(T0 + 5000);
      const renamed = await a.call<T>(pat, 'tactics.update', { params: { teamId, tacticId: t.id }, body: { input, expectedVersion: 1 } });
      expect(renamed).toMatchObject({ ok: true, value: { title: 'Plan v2', version: 2, authorUid: pat, tags: ['press'], updatedAt: T0 + 5000 } });
      expect(await a.call(pat, 'tactics.update', { params: { teamId, tacticId: t.id }, body: { input, expectedVersion: 1 } })).toEqual(INVALID);
      // step titles and descriptions
      const steps = { ...input, content: { ...input.content, steps: [{ ...input.content.steps[0]!, title: 'Pass back', description: 'Line one\nLine two' }] } };
      const edited = await a.call<T>(pat, 'tactics.update', { params: { teamId, tacticId: t.id }, body: { input: steps, expectedVersion: 2 } });
      expect(edited.ok && edited.value.content.steps[0]).toMatchObject({ title: 'Pass back', description: 'Line one\nLine two' });
      expect(await a.call(pat, 'tactics.update', { params: { teamId, tacticId: 'tac_nothing' }, body: { input, expectedVersion: 1 } })).toEqual(NOT_FOUND);
      // two simultaneous updates on one version: exactly one wins
      const rs = await Promise.all([1, 2].map((n) => a.call(pat, 'tactics.update', { params: { teamId, tacticId: t.id }, body: { input: tacticInput(`Race ${n}`), expectedVersion: 3 } })));
      expect(rs.filter((r) => r.ok)).toHaveLength(1);
    });

    it('delete: the author deletes; another member is forbidden; a team admin cannot delete an ACTIVE member\'s tactic; other teams cannot see it; comments go with it', async () => {
      const a = await make();
      const { teamId, coach, pat, sam, other } = await setup(a);
      const t = await save(a, pat, teamId, 'Plan', 'team');
      await a.call(sam, 'comments.add', { params: { teamId, tacticId: t.id }, body: { body: 'hi' } });
      expect(await a.call(sam, 'tactics.delete', { params: { teamId, tacticId: t.id } })).toEqual(FORBIDDEN);
      expect(await a.call(coach, 'tactics.delete', { params: { teamId, tacticId: t.id } })).toEqual(FORBIDDEN);
      expect(await a.call(other.coach, 'tactics.delete', { params: { teamId, tacticId: t.id } })).toEqual(NOT_FOUND);
      expect(await a.call(pat, 'tactics.delete', { params: { teamId, tacticId: t.id } })).toEqual({ ok: true, value: {} });
      expect(await a.call(coach, 'tactics.get', { params: { teamId, tacticId: t.id } })).toEqual(NOT_FOUND);
      expect(await a.store.query(paths.comments(teamId, t.id))).toEqual([]);
      expect(await a.call(pat, 'tactics.delete', { params: { teamId, tacticId: t.id } })).toEqual(NOT_FOUND);
    });

    it('other teams: a member of B cannot reach A\'s tactics by guessing ids; a team id in the body is refused', async () => {
      const a = await make();
      const { teamId, pat, other } = await setup(a);
      const t = await save(a, pat, teamId, 'Plan', 'team');
      expect(await a.call(other.coach, 'tactics.get', { params: { teamId, tacticId: t.id } })).toEqual(NOT_FOUND);
      expect(await a.call(other.coach, 'tactics.get', { params: { teamId: other.teamId, tacticId: t.id } })).toEqual(NOT_FOUND);
      expect(await a.call(other.coach, 'tactics.list', { params: { teamId } })).toEqual(NOT_FOUND);
      expect(await a.call(other.coach, 'tactics.save', { params: { teamId }, body: tacticInput('x') })).toEqual(NOT_FOUND);
      expect(await a.call(other.coach, 'tactics.save', { params: { teamId: other.teamId }, body: { ...tacticInput('x'), teamId } })).toEqual(INVALID);
    });

    it('library: tag and name filters run on the server, newest first, drafts of others never appear', async () => {
      const a = await make();
      const { teamId, coach, pat } = await setup(a);
      await save(a, pat, teamId, 'Corner left', 'team', ['corner', 'attack']);
      a.clock.set(T0 + 1000);
      await save(a, pat, teamId, 'Corner right', 'team', ['corner']);
      a.clock.set(T0 + 2000);
      await save(a, pat, teamId, 'Press high', 'team', ['press']);
      await save(a, pat, teamId, 'Corner secret', 'private', ['corner']);
      const titles = async (body: Record<string, unknown>): Promise<string[] | null> => {
        const r = await a.call<T[]>(coach, 'tactics.list', { params: { teamId }, body });
        return r.ok ? r.value.map((t) => t.title) : null;
      };
      expect(await titles({})).toEqual(['Press high', 'Corner right', 'Corner left']);
      expect(await titles({ tag: 'corner' })).toEqual(['Corner right', 'Corner left']);
      expect(await titles({ tag: ' CORNER ' })).toEqual(['Corner right', 'Corner left']);
      expect(await titles({ q: 'PRESS' })).toEqual(['Press high']);
      expect(await titles({ tag: 'corner', q: 'left' })).toEqual(['Corner left']);
      expect(await titles({ tag: 'nothing' })).toEqual([]);
      expect(await titles({ visibility: 'private' })).toEqual([]);
      expect(await titles({ unknown: 1 })).toBeNull();
      // the list carries summaries, never content
      const r = await a.call<Array<Record<string, unknown>>>(coach, 'tactics.list', { params: { teamId } });
      expect(r.ok && r.value.every((s) => !('content' in s))).toBe(true);
    });

    it('quotas: per author and per team refuse with quota and change nothing (rate limits aside)', async () => {
      const a = await make();
      const { teamId, pat, sam } = await setup(a);
      for (let i = 0; i < teamsConfig.maxTacticsPerAuthor; i++) await a.store.set(paths.tactic(teamId, `tac_fill${i}`), { id: `tac_fill${i}`, authorUid: pat, visibility: 'private' });
      expect(await a.call(pat, 'tactics.save', { params: { teamId }, body: tacticInput('one too many') })).toEqual({ ok: false, error: { code: 'quota' } });
      expect((await a.call(sam, 'tactics.save', { params: { teamId }, body: tacticInput('fine') })).ok).toBe(true);
      // the 100 drafts above do not count for the team; 199 shared ones, with sam's own fill it
      for (let i = 0; i < teamsConfig.maxTacticsPerTeam - 1; i++) await a.store.set(paths.tactic(teamId, `tac_sh${i}`), { id: `tac_sh${i}`, authorUid: null, visibility: 'team' });
      await forgetCounters(a.store, teamId); // documents written by hand: the handlers recount once
      expect(await a.call(sam, 'tactics.save', { params: { teamId }, body: tacticInput('team is full') })).toEqual({ ok: false, error: { code: 'quota' } });
    });

    it('delete order: comments go first and the tactic last, so a failure leaves a tactic that can be deleted again (no orphan comments)', async () => {
      let flaky: FlakyStore | undefined;
      const a = await make(async () => {
        const h = await factory();
        flaky = new FlakyStore(h.store);
        return { store: flaky, cleanup: h.cleanup };
      });
      const { teamId, pat, sam } = await setup(a);
      const t = await save(a, pat, teamId, 'Plan', 'team');
      await a.call(sam, 'comments.add', { params: { teamId, tacticId: t.id }, body: { body: 'one' } });
      await a.call(sam, 'comments.add', { params: { teamId, tacticId: t.id }, body: { body: 'two' } });
      flaky!.failOn('recursiveDelete', 1);
      await expect(a.call(pat, 'tactics.delete', { params: { teamId, tacticId: t.id } })).rejects.toThrow(/injected failure/);
      // the tactic is still there (it goes last), so nobody can be left with comments of a missing tactic
      expect(await a.store.get(paths.tactic(teamId, t.id))).not.toBeNull();
      flaky!.heal();
      expect(await a.call(pat, 'tactics.delete', { params: { teamId, tacticId: t.id } })).toEqual({ ok: true, value: {} });
      expect(await a.store.get(paths.tactic(teamId, t.id))).toBeNull();
      expect(await a.store.query(paths.comments(teamId, t.id))).toEqual([]);
    });

    it('team quota counts shared tactics only: other people\'s drafts never fill it (no quota leak), and a draft promoted to the team obeys it', async () => {
      const a = await make();
      const { teamId, pat, sam } = await setup(a);
      for (let i = 0; i < teamsConfig.maxTacticsPerTeam; i++) await a.store.set(paths.tactic(teamId, `tac_d${i}`), { id: `tac_d${i}`, authorUid: pat, visibility: 'private' });
      // pat's own cap is reached by drafts; sam still saves, shared and private
      expect((await a.call(sam, 'tactics.save', { params: { teamId }, body: tacticInput('shared', 'team') })).ok).toBe(true);
      expect((await a.call(sam, 'tactics.save', { params: { teamId }, body: tacticInput('draft', 'private') })).ok).toBe(true);
      // fill the shared side to the cap
      for (let i = 1; i < teamsConfig.maxTacticsPerTeam; i++) await a.store.set(paths.tactic(teamId, `tac_s${i}`), { id: `tac_s${i}`, authorUid: null, visibility: 'team' });
      await forgetCounters(a.store, teamId);
      expect(await a.call(sam, 'tactics.save', { params: { teamId }, body: tacticInput('over', 'team') })).toEqual({ ok: false, error: { code: 'quota' } });
      const d = await save(a, sam, teamId, 'my draft 2', 'private'); // drafts do not meet the team cap
      expect(await a.call(sam, 'tactics.update', { params: { teamId, tacticId: d.id }, body: { input: tacticInput('my draft 2', 'team'), expectedVersion: 1 } })).toEqual({ ok: false, error: { code: 'quota' } });
    });

    it('a removed member writes with `revoked`, not a stale success (N9)', async () => {
      const a = await make();
      const { teamId, coach, pat } = await setup(a);
      const t = await save(a, pat, teamId, 'Plan', 'team');
      await a.call(coach, 'members.remove', { params: { teamId, uid: pat } });
      expect(await a.call(pat, 'tactics.save', { params: { teamId }, body: tacticInput('late') })).toEqual({ ok: false, error: { code: 'revoked' } });
      expect(await a.call(pat, 'tactics.update', { params: { teamId, tacticId: t.id }, body: { input: tacticInput('late'), expectedVersion: 1 } })).toEqual({ ok: false, error: { code: 'revoked' } });
      expect(await a.call(pat, 'tactics.get', { params: { teamId, tacticId: t.id } })).toEqual(NOT_FOUND);
    });

    it('every content route of the table is covered by the blindness test above', () => {
      const content = allRoutes.filter((r) => /tactic|comment/.test(r.id)).map((r) => r.id).sort();
      expect(content).toEqual(['comments.add', 'comments.delete', 'comments.list', 'comments.update', 'tactics.delete', 'tactics.get', 'tactics.list', 'tactics.save', 'tactics.update']);
    });
  });
}
