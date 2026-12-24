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
type C = { id: string; authorUid: string | null; body: string; createdAt: number; version: number; editedAt?: number };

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

    it('STORY-066 edit: the author only, 1 to 500 characters, same sanitising; version and editedAt move; the thread keeps its order and the tactic is untouched', async () => {
      const a = await make();
      const { admin, teamId, coach, author, pat, other, tactic } = await setup(a);
      const first = (await add(a, pat, teamId, tactic, 'First')) as { value: C & { version: number } };
      // Live-compatibility (docs/09 7.2): an unedited comment carries no `version` (the live client's strict answer schema rejects it); absent means 1.
      expect(first.value).not.toHaveProperty('version');
      expect(first.value).not.toHaveProperty('editedAt');
      expect('editedAt' in first.value).toBe(false);
      const before = await a.store.get(paths.tactic(teamId, tactic));
      const edit = (who: Uid, id: string, body: string, expectedVersion = 1) => a.call<C & { version: number; editedAt?: number }>(who, 'comments.update', { params: { teamId, tacticId: tactic, commentId: id }, body: { body, expectedVersion } });
      a.clock.set(T0 + 5000);
      const done = await edit(pat, first.value.id, '  Better  \r\nline two ');
      expect(done).toMatchObject({ ok: true, value: { id: first.value.id, authorUid: pat, body: 'Better  \nline two', createdAt: T0, version: 2, editedAt: T0 + 5000 } });
      expect(await a.store.get(paths.tactic(teamId, tactic))).toEqual(before); // the tactic (and its comment count) is not touched
      const list = await a.call<Array<C & { version: number; editedAt?: number }>>(coach, 'comments.list', { params: { teamId, tacticId: tactic } });
      expect(list.ok && list.value).toHaveLength(1);
      expect(list.ok && list.value[0]).toMatchObject({ body: 'Better  \nline two', version: 2, editedAt: T0 + 5000 });
      // who may NOT: a team admin, the tactic's author, another player, the Admin, another team's admin
      const second = (await add(a, pat, teamId, tactic, 'Second')) as { value: C };
      const bystander = await addPlayer(a, teamId, coach, 890_000_010, 'Bob');
      for (const who of [coach, author, bystander]) expect(await edit(who, second.value.id, 'hijack'), who).toEqual(FORBIDDEN);
      for (const who of [admin, other.coach]) expect(await edit(who, second.value.id, 'hijack'), who).toEqual(NOT_FOUND);
      expect(await edit(pat, 'com_missing', 'x')).toEqual(NOT_FOUND);
      // text: empty, blank, 501, invisible, direction marks, control characters, unknown fields
      for (const body of ['', '   ', 'x'.repeat(501), 'Zero\u200Bwidth', 'Rtl\u202Eevil', 'Bell\u0007', 'Tab\tchar', 'Lone\uD800']) expect(await edit(pat, second.value.id, body), JSON.stringify(body)).toEqual(INVALID);
      expect((await edit(pat, second.value.id, 'x'.repeat(500))).ok).toBe(true);
      expect(await a.call(pat, 'comments.update', { params: { teamId, tacticId: tactic, commentId: second.value.id }, body: { body: 'a', expectedVersion: 3, extra: 1 } })).toEqual(INVALID);
      expect(await a.call(pat, 'comments.update', { params: { teamId, tacticId: tactic, commentId: second.value.id }, body: { body: 'a' } })).toEqual(INVALID);
      expect(await a.call(pat, 'comments.update', { params: { teamId, tacticId: tactic, commentId: second.value.id }, body: { body: 'a', expectedVersion: 0 } })).toEqual(INVALID);
    });

    it('STORY-066 edit: expectedVersion conflict is invalid and changes nothing; the same text again is not an edit; a comment stored before editing counts as version 1', async () => {
      const a = await make();
      const { teamId, pat, tactic } = await setup(a);
      const c = (await add(a, pat, teamId, tactic, 'One')) as { value: C };
      const edit = (body: string, expectedVersion: number) => a.call<C & { version: number; editedAt?: number }>(pat, 'comments.update', { params: { teamId, tacticId: tactic, commentId: c.value.id }, body: { body, expectedVersion } });
      expect((await edit('Two', 1)).ok).toBe(true); // now version 2
      expect(await edit('Three', 1)).toEqual(INVALID); // stale
      expect(await edit('Three', 3)).toEqual(INVALID); // from the future
      expect(await a.store.get(paths.comment(teamId, tactic, c.value.id))).toMatchObject({ body: 'Two', version: 2 });
      a.clock.set(T0 + 9000);
      const same = await edit('Two', 2);
      expect(same).toMatchObject({ ok: true, value: { version: 2 } }); // nothing changed, no new version
      expect(await a.store.get(paths.comment(teamId, tactic, c.value.id))).toMatchObject({ editedAt: T0 });
      // a comment written by the server before this change has neither version nor editedAt
      await a.store.set(paths.comment(teamId, tactic, 'com_old'), { id: 'com_old', tacticId: tactic, authorUid: pat, body: 'Old', createdAt: T0 - 1 });
      const list = await a.call<Array<C & { version: number }>>(pat, 'comments.list', { params: { teamId, tacticId: tactic } });
      expect(list.ok && list.value.find((x) => x.id === 'com_old')).toEqual({ id: 'com_old', tacticId: tactic, authorUid: pat, body: 'Old', createdAt: T0 - 1 });
      const old = await a.call<C & { version: number }>(pat, 'comments.update', { params: { teamId, tacticId: tactic, commentId: 'com_old' }, body: { body: 'Old, fixed', expectedVersion: 1 } });
      expect(old).toMatchObject({ ok: true, value: { version: 2, body: 'Old, fixed' } });
    });

    it('STORY-066 edit: never a former member (removed, or after the anonymising pass), never in a draft, never in a deleted tactic; two parallel edits at one version: one wins', async () => {
      const a = await make();
      const { teamId, coach, author, pat, tactic, draft } = await setup(a);
      const c = (await add(a, pat, teamId, tactic, 'Mine')) as { value: C };
      const edit = (who: Uid, id: string, expectedVersion = 1) => a.call(who, 'comments.update', { params: { teamId, tacticId: tactic, commentId: id }, body: { body: 'Edited', expectedVersion } });
      const [r1, r2] = await Promise.all([edit(pat, c.value.id), a.call(pat, 'comments.update', { params: { teamId, tacticId: tactic, commentId: c.value.id }, body: { body: 'Other edit', expectedVersion: 1 } })]);
      expect([r1.ok, r2.ok].filter(Boolean)).toHaveLength(1);
      expect(await a.store.get(paths.comment(teamId, tactic, c.value.id))).toMatchObject({ version: 2 });
      const c2 = (await add(a, pat, teamId, tactic, 'Soon gone')) as { value: C };
      await a.call(coach, 'members.remove', { params: { teamId, uid: pat } });
      expect(await edit(pat, c2.value.id)).toEqual(NOT_FOUND); // a removed member
      expect((await a.store.get(paths.comment(teamId, tactic, c2.value.id)))!['authorUid']).toBeNull(); // anonymised: no author left
      expect(await edit(coach, c2.value.id)).toEqual(FORBIDDEN); // nobody edits a former member's comment, not even a team admin
      expect(await edit(author, c2.value.id)).toEqual(FORBIDDEN);
      await a.call(author, 'tactics.update', { params: { teamId, tacticId: tactic }, body: { input: tacticInput('Plan', 'private'), expectedVersion: 1 } });
      expect(await edit(author, c.value.id, 2)).toEqual(FORBIDDEN); // the tactic is a draft again: no thread for anybody
      expect(await a.call(author, 'comments.update', { params: { teamId, tacticId: draft, commentId: 'com_x' }, body: { body: 'x', expectedVersion: 1 } })).toEqual(FORBIDDEN);
    });

    it('STORY-066 edit: rate limit of its own (30 a minute per user)', async () => {
      const b = await make({ config: defaultServerConfig });
      const w = await setup(b);
      const c = (await add(b, w.pat, w.teamId, w.tactic, 'Edit me')) as { value: C };
      const limit = defaultServerConfig.rateLimits.byRoute['comments.update']!.limit;
      for (let i = 0; i < limit; i++) expect((await b.call(w.pat, 'comments.update', { params: { teamId: w.teamId, tacticId: w.tactic, commentId: c.value.id }, body: { body: `v${i}`, expectedVersion: i + 1 } })).ok, String(i)).toBe(true);
      expect(await b.call(w.pat, 'comments.update', { params: { teamId: w.teamId, tacticId: w.tactic, commentId: c.value.id }, body: { body: 'too fast', expectedVersion: limit + 1 } })).toEqual({ ok: false, error: { code: 'rate_limited' } });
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
