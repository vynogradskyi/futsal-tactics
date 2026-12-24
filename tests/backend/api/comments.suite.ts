import { afterEach, describe, expect, it } from 'vitest';
import { teamsConfig } from '@/core/teams/config';
import { defaultServerConfig } from '../../../backend/src/config';
import { paths } from '../../../backend/src/paths';
import { addPlayer, bootstrapAdmin, buildTeam, forgetCounters, makeApi, tacticInput } from '../../support/api';
import type { Api, StoreFactory } from '../../support/api';
import { T0 } from '../../support/world';

const FORBIDDEN = { ok: false, error: { code: 'forbidden' } };
const NOT_FOUND = { ok: false, error: { code: 'not_found' } };
const INVALID = { ok: false, error: { code: 'invalid' } };
type Uid = `u_${string}`;
type C = { id: string; authorUid: string | null; body: string; createdAt: number };

/** Comment endpoints (STORY-064, 065; N41, rate limit). */
export function describeCommentsApi(name: string, factory: StoreFactory): void {
  describe(`Comments: ${name}`, () => {
    const open: Api[] = [];
    const make = async (opts?: Parameters<typeof makeApi>[1]): Promise<Api> => {
      const a = await makeApi(factory, opts);
      open.push(a);
      return a;
    };
    afterEach(async () => {
      for (const a of open.splice(0)) await a.cleanup();
    });
    async function setup(a: Api) {
      const admin = await bootstrapAdmin(a);
      const t = await buildTeam(a, admin, 'Falcons', 890_000_001);
      const author = await addPlayer(a, t.teamId, t.coach, 890_000_002, 'Ada');
      const pat = await addPlayer(a, t.teamId, t.coach, 890_000_003, 'Pat');
      const other = await buildTeam(a, admin, 'Eagles', 890_000_004, 'Otto');
      const tactic = ((await a.call<{ id: string }>(author, 'tactics.save', { params: { teamId: t.teamId }, body: tacticInput('Plan', 'team') })) as { value: { id: string } }).value.id;
      const draft = ((await a.call<{ id: string }>(author, 'tactics.save', { params: { teamId: t.teamId }, body: tacticInput('Draft', 'private') })) as { value: { id: string } }).value.id;
      return { admin, ...t, author, pat, other, tactic, draft };
    }
    const add = (a: Api, who: Uid, teamId: string, tacticId: string, body: string) => a.call<C>(who, 'comments.add', { params: { teamId, tacticId }, body: { body } });

    it('members add plain-text comments to shared tactics; the list is oldest first; the answer has no extra field', async () => {
      const a = await make();
      const { teamId, coach, pat, tactic } = await setup(a);
      const c1 = await add(a, pat, teamId, tactic, 'First');
      a.clock.set(T0 + 1000);
      await add(a, coach, teamId, tactic, '  Second\nline two  ');
      a.clock.set(T0 + 500);
      await add(a, pat, teamId, tactic, 'Middle');
      expect(c1).toMatchObject({ ok: true, value: { authorUid: pat, body: 'First', createdAt: T0, tacticId: tactic } });
      const list = await a.call<C[]>(coach, 'comments.list', { params: { teamId, tacticId: tactic } });
      expect(list.ok && list.value.map((c) => c.body)).toEqual(['First', 'Middle', 'Second\nline two']);
    });

    it('limits: 1 to 500 characters, plain text only, drafts and other teams refused', async () => {
      const a = await make();
      const { admin, teamId, author, pat, other, tactic, draft } = await setup(a);
      expect((await add(a, pat, teamId, tactic, 'x'.repeat(500))).ok).toBe(true);
      for (const body of ['', '   ', 'x'.repeat(501), 'Zero\u200Bwidth', 'Rtl\u202Eevil', 'Bell\u0007', 'Tab\tchar', 'Lone\uD800']) expect(await add(a, pat, teamId, tactic, body), JSON.stringify(body)).toEqual(INVALID);
      expect(await a.call(pat, 'comments.add', { params: { teamId, tacticId: tactic }, body: { body: 'a', extra: 1 } })).toEqual(INVALID);
      expect(await add(a, author, teamId, draft, 'on my own draft')).toEqual(FORBIDDEN);
      expect(await add(a, pat, teamId, draft, 'on a draft')).toEqual(NOT_FOUND);
      expect(await add(a, other.coach, teamId, tactic, 'outsider')).toEqual(NOT_FOUND);
      expect(await add(a, admin, teamId, tactic, 'the Admin')).toEqual(NOT_FOUND);
      expect(await add(a, pat, teamId, 'tac_missing', 'nothing')).toEqual(NOT_FOUND);
    });

    it('N41 delete matrix: the comment\'s author and any team admin of the team; not the tactic\'s author, another player, the Admin, another team\'s admin or a removed member', async () => {
      const a = await make();
      const { admin, teamId, coach, author, pat, other, tactic } = await setup(a);
      const mk = async (who: Uid): Promise<string> => ((await add(a, who, teamId, tactic, `by ${who}`)) as { value: { id: string } }).value.id;
      const byPat = await mk(pat);
      const del = (who: Uid, id: string) => a.call(who, 'comments.delete', { params: { teamId, tacticId: tactic, commentId: id } });
      expect(await del(author, byPat)).toEqual(FORBIDDEN); // the tactic's author is not the comment's author
      expect(await del(other.coach, byPat)).toEqual(NOT_FOUND);
      expect(await del(admin, byPat)).toEqual(NOT_FOUND);
      const bystander = await addPlayer(a, teamId, coach, 890_000_010, 'Bob');
      expect(await del(bystander, byPat)).toEqual(FORBIDDEN);
      expect(await del(pat, byPat)).toEqual({ ok: true, value: {} });
      const byPat2 = await mk(pat);
      expect(await del(coach, byPat2)).toEqual({ ok: true, value: {} }); // a team admin
      const byPat3 = await mk(pat);
      await a.call(coach, 'members.remove', { params: { teamId, uid: pat } });
      expect(await del(pat, byPat3)).toEqual(NOT_FOUND); // a removed member
      expect(await del(coach, byPat3)).toEqual({ ok: true, value: {} }); // the comment is anonymous now; a team admin deletes it
      expect(await del(coach, 'com_missing')).toEqual(NOT_FOUND);
    });

    it('deleting a comment never touches the tactic; deleting the tactic removes its comments', async () => {
      const a = await make();
      const { teamId, author, pat, tactic } = await setup(a);
      const c = ((await add(a, pat, teamId, tactic, 'hello')) as { value: { id: string } }).value.id;
      const before = await a.store.get(paths.tactic(teamId, tactic));
      await a.call(pat, 'comments.delete', { params: { teamId, tacticId: tactic, commentId: c } });
      // only the count of comments changes on the tactic (STORY-140); nothing else of it is touched
      expect(await a.store.get(paths.tactic(teamId, tactic))).toEqual({ ...before, commentCount: 0 });
      await add(a, pat, teamId, tactic, 'again');
      await a.call(author, 'tactics.delete', { params: { teamId, tacticId: tactic } });
      expect(await a.store.query(paths.comments(teamId, tactic))).toEqual([]);
    });

    it('the shared tactic made private again hides its thread from everybody else', async () => {
      const a = await make();
      const { teamId, coach, author, pat, tactic } = await setup(a);
      await add(a, pat, teamId, tactic, 'visible');
      await a.call(author, 'tactics.update', { params: { teamId, tacticId: tactic }, body: { input: tacticInput('Plan', 'private'), expectedVersion: 1 } });
      expect(await a.call(coach, 'comments.list', { params: { teamId, tacticId: tactic } })).toEqual(NOT_FOUND);
      expect(await add(a, pat, teamId, tactic, 'late')).toEqual(NOT_FOUND);
    });

    it('quota: comments per tactic; rate limit: 20 a minute per user, the window slides', async () => {
      const a = await make();
      const { teamId, pat, tactic } = await setup(a);
      for (let i = 0; i < teamsConfig.maxCommentsPerTactic; i++) await a.store.set(paths.comment(teamId, tactic, `com_f${i}`), { id: `com_f${i}`, authorUid: pat, body: 'x', createdAt: T0 + i });
      await forgetCounters(a.store, teamId); // written by hand: the first comment recounts once
      expect(await add(a, pat, teamId, tactic, 'one more')).toEqual({ ok: false, error: { code: 'quota' } });

      const b = await make({ config: defaultServerConfig });
      const w = await setup(b);
      const limit = defaultServerConfig.rateLimits.byRoute['comments.add']!.limit;
      for (let i = 0; i < limit; i++) expect((await add(b, w.pat, w.teamId, w.tactic, `c${i}`)).ok).toBe(true);
      expect(await add(b, w.pat, w.teamId, w.tactic, 'too fast')).toEqual({ ok: false, error: { code: 'rate_limited' } });
      expect((await add(b, w.author, w.teamId, w.tactic, 'another user is fine')).ok).toBe(true);
      b.clock.set(T0 + 61_000);
      expect((await add(b, w.pat, w.teamId, w.tactic, 'later')).ok).toBe(true);
    });
  });
}
