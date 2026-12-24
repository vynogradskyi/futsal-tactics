import { afterEach, describe, expect, it } from 'vitest';
import { fixedClock } from '@/core/ports';
import { allRoutes } from '@/contract/routes';
import { defaultServerConfig } from '../../../backend/src/config';
import { RateLimiter } from '../../../backend/src/limiter';
import { paths } from '../../../backend/src/paths';
import { dispatch, handledRouteIds } from '../../../backend/src/registry';
import { SYNTHETIC_BOT_TOKEN, signTelegramPayload } from '../../../backend/src/telegramSign';
import { addPlayer, buildTeam, bootstrapAdmin, makeApi } from '../../support/api';
import type { Api, StoreFactory } from '../../support/api';
import { variants } from '../../support/leak';
import { T0 } from '../../support/world';

/** Login, session and profile endpoints (STORY-040, 044, 092, 093; N11, N19, N38). Re-run over FirestoreStore in slice 4 through `factory`. */
export function describeAuthApi(name: string, factory: StoreFactory): void {
  describe(`Auth, profile, limits: ${name}`, () => {
    const open: Api[] = [];
    const make = async (opts?: Parameters<typeof makeApi>[1]): Promise<Api> => {
      const a = await makeApi(factory, opts);
      open.push(a);
      return a;
    };
    afterEach(async () => {
      for (const a of open.splice(0)) await a.cleanup();
    });
    const counts = async (a: Api): Promise<Record<string, number>> => {
      const out: Record<string, number> = {};
      for (const c of ['telegramIndex', 'profiles', 'users', 'teams', 'audit']) out[c] = (await a.store.query(`apps/futsal/${c}`)).length;
      return out;
    };

    describe('POST auth/telegram', () => {
      it('a new person logs in only through a valid invitation; the token carries futsal and the session has opaque ids', async () => {
        const a = await make();
        const admin = await bootstrapAdmin(a);
        const team = await a.call<{ id: string }>(admin, 'teams.create', { body: { name: 'Falcons' } });
        const inv = await a.call<{ token: string }>(admin, 'invitations.create', { params: { teamId: (team as { value: { id: string } }).value.id }, body: { role: 'teamAdmin' } });
        const token = (inv as { value: { token: string } }).value.token;
        const r = await a.login(810_000_050, 'Mia', token);
        expect(r.ok).toBe(true);
        if (!r.ok) return;
        expect(r.value.session.uid).toMatch(/^u_[a-z0-9]{20}$/);
        expect(r.value.session.isAdmin).toBe(false);
        expect(r.value.session.teamIds).toEqual([]);
        expect(await a.tokens.verify(r.value.customToken)).toBe(r.value.session.uid);
        // the login did not consume the invitation: it is still pending
        const pending = await a.call(admin, 'invitations.list', { params: { teamId: (team as { value: { id: string } }).value.id } });
        expect(pending.ok && (pending.value as unknown[]).length).toBe(1);
      });

      it('N38 login without an invitation: invitation_required, and NOTHING is created, also on a repeat', async () => {
        const a = await make();
        const before = await counts(a);
        for (let i = 0; i < 3; i++) expect(await a.login(810_000_060, 'Nobody')).toEqual({ ok: false, error: { code: 'invitation_required' } });
        expect(await counts(a)).toEqual(before);
        expect((await a.store.query('apps/futsal/telegramIndex')).length).toBe(0);
      });

      it('a created account gets the platform ACL record in the same step; login without an invitation writes no access record (docs/08 delta)', async () => {
        const a = await make();
        expect((await a.store.query('access')).length).toBe(0);
        await a.login(810_000_062, 'Nobody');
        expect((await a.store.query('access')).length).toBe(0);
        const admin = await bootstrapAdmin(a);
        const team = await a.call<{ id: string }>(admin, 'teams.create', { body: { name: 'Falcons' } });
        const inv = await a.call<{ token: string }>(admin, 'invitations.create', { params: { teamId: (team as { value: { id: string } }).value.id }, body: { role: 'teamAdmin' } });
        const r = await a.login(810_000_063, 'Mia', (inv as { value: { token: string } }).value.token);
        expect(r.ok).toBe(true);
        if (!r.ok) return;
        const doc = await a.store.get(`access/${r.value.session.uid}`);
        expect(doc).toEqual({ enabled: true, globalRole: 'user', email: '', apps: { futsal: 'viewer' } });
        expect(JSON.stringify(doc)).not.toContain('810000063');
      });

      it('N11 the ACL record is the kill switch: a disabled, missing or futsal-less record gets no token on login', async () => {
        const a = await make();
        const admin = await bootstrapAdmin(a);
        const { coach } = await buildTeam(a, admin, 'Falcons', 810_000_071);
        const uid = coach;
        const original = await a.store.get(`access/${uid}`);
        expect(original).not.toBeNull();
        for (const bad of [{ ...original!, enabled: false }, { ...original!, apps: {} }, { ...original!, apps: { futsal: 'owner' } }]) {
          await a.store.set(`access/${uid}`, bad as never);
          expect(await a.login(810_000_071, 'Coach')).toEqual({ ok: false, error: { code: 'forbidden' } });
        }
        await a.store.delete(`access/${uid}`);
        expect(await a.login(810_000_071, 'Coach')).toEqual({ ok: false, error: { code: 'forbidden' } });
        await a.store.set(`access/${uid}`, original!);
        expect((await a.login(810_000_071, 'Coach')).ok).toBe(true);
      });

      it('N38 login with a bad invitation: invitation_unavailable, nothing created', async () => {
        const a = await make();
        for (const t of ['x'.repeat(48), 'not-a-token-at-all-not-a-token', 'f'.repeat(48)]) expect(await a.login(810_000_061, 'Nobody', t)).toEqual({ ok: false, error: { code: 'invitation_unavailable' } });
        expect(Object.values(await counts(a)).reduce((x, y) => x + y, 0)).toBe(0);
      });

      it('a returning user logs in with no invitation or a bad one; a former member (no team) can log in too', async () => {
        const a = await make();
        const admin = await bootstrapAdmin(a);
        const { teamId, coach } = await buildTeam(a, admin, 'Falcons', 810_000_070);
        expect((await a.login(810_000_070, 'Coach')).ok).toBe(true);
        expect((await a.login(810_000_070, 'Coach', 'f'.repeat(48))).ok).toBe(true);
        // a second team admin so the first may leave
        const p = await addPlayer(a, teamId, coach, 810_000_071, 'Pat');
        expect((await a.call(p, 'members.leave', { params: { teamId } })).ok).toBe(true);
        const again = await a.login(810_000_071, 'Pat');
        expect(again.ok && again.value.session.teamIds).toEqual([]);
      });

      it('every failed proof is the same invalid; a wrong bot token and a tampered field are refused', async () => {
        const a = await make();
        const f = { id: '810000080', first_name: 'Eve', auth_date: String(Math.floor(T0 / 1000)) };
        const good = await signTelegramPayload(f, SYNTHETIC_BOT_TOKEN);
        const cases = [{ ...good, first_name: 'Mallory' }, await signTelegramPayload(f, '999999:OTHER_SYNTHETIC'), { ...good, hash: '0'.repeat(64) }, { id: f.id }];
        for (const fields of cases) {
          const r = await dispatch(a.ctx(null), 'auth.telegram', { params: {}, body: { fields } });
          expect(r).toEqual({ ok: false, error: { code: 'invalid' } });
        }
      });

      it('N11 a disabled account is refused at login and on every endpoint', async () => {
        const a = await make();
        const admin = await bootstrapAdmin(a);
        const { teamId, coach } = await buildTeam(a, admin, 'Falcons', 810_000_090);
        await a.store.update(paths.user(coach), { disabled: true });
        expect(await a.login(810_000_090, 'Coach')).toEqual({ ok: false, error: { code: 'forbidden' } });
        expect(await a.call(coach, 'teams.list')).toEqual({ ok: false, error: { code: 'forbidden' } });
        expect(await a.call(coach, 'invitations.create', { params: { teamId }, body: { role: 'player' } })).toEqual({ ok: false, error: { code: 'forbidden' } });
      });

      it('N19 without a session every signed-in endpoint answers forbidden; with a token of no account (deleted) it answers revoked (STORY-043)', async () => {
        const a = await make();
        const ghost = 'u_ghost0000000000000000' as const;
        for (const r of allRoutes.filter((x) => x.auth === 'user' && handledRouteIds().includes(x.id))) {
          const params = Object.fromEntries([...r.path.matchAll(/:([A-Za-z]+)/g)].map((m) => [m[1]!, 'x1']));
          expect(await a.call(null, r.id, { params, body: {} }), r.id).toEqual({ ok: false, error: { code: 'forbidden' } });
          expect(await a.call(ghost, r.id, { params, body: {} }), r.id).toEqual({ ok: false, error: { code: 'revoked' } });
        }
      });
    });

    describe('profile', () => {
      it('updates the display name (sanitised), propagates it to the member record and the team admin summary, and sets the language', async () => {
        const a = await make();
        const admin = await bootstrapAdmin(a);
        const { teamId, coach } = await buildTeam(a, admin, 'Falcons', 810_000_100);
        const r = await a.call<{ displayName: string; language?: string }>(coach, 'profile.update', { body: { displayName: '  Coach   Carl ', language: 'uk' } });
        expect(r).toEqual({ ok: true, value: { uid: coach, displayName: 'Coach Carl', language: 'uk' } });
        const team = await a.store.get(paths.team(teamId));
        expect(team!['teamAdmins']).toEqual([{ uid: coach, displayName: 'Coach Carl' }]);
        expect((await a.store.get(paths.member(teamId, coach)))!['displayName']).toBe('Coach Carl');
        expect(await a.call(coach, 'profile.get')).toEqual({ ok: true, value: { uid: coach, displayName: 'Coach Carl', language: 'uk' } });
      });

      it('refuses empty, over-long, invisible and bidi-override names and an empty update', async () => {
        const a = await make();
        const admin = await bootstrapAdmin(a);
        const bad = ['', '   ', 'x'.repeat(31), 'Zero\u200BWidth', 'Rtl\u202Eevil', 'Tab\tName', 'New\nline', 'Bell\u0007', 'Lone\uD800', 'Iso\u2066late'];
        for (const displayName of bad) expect(await a.call(admin, 'profile.update', { body: { displayName } }), JSON.stringify(displayName)).toEqual({ ok: false, error: { code: 'invalid' } });
        expect(await a.call(admin, 'profile.update', { body: {} })).toEqual({ ok: false, error: { code: 'invalid' } });
        expect(await a.call(admin, 'profile.update', { body: { language: 'xx' } })).toEqual({ ok: false, error: { code: 'invalid' } });
        expect(await a.call(admin, 'profile.update', { body: { displayName: 'x'.repeat(30) } })).toMatchObject({ ok: true });
      });
    });

    describe('rate limits (STORY-092)', () => {
      it('login is limited per client key; the window slides with the injected clock', async () => {
        const a = await make({ config: defaultServerConfig });
        const limit = defaultServerConfig.rateLimits.byRoute['auth.telegram']!.limit;
        for (let i = 0; i < limit; i++) expect((await a.login(810_000_110 + i, 'X', undefined, 'ip-1')).ok).toBe(false);
        expect(await a.login(810_000_999, 'X', undefined, 'ip-1')).toEqual({ ok: false, error: { code: 'rate_limited' } });
        expect(await a.login(810_000_999, 'X', undefined, 'ip-2')).toEqual({ ok: false, error: { code: 'invitation_required' } }); // another client is not affected
        a.clock.set(T0 + 61_000);
        expect(await a.login(810_000_999, 'X', undefined, 'ip-1')).toEqual({ ok: false, error: { code: 'invitation_required' } });
      });

      it('accepting invitations is limited to 5 attempts a minute per account (docs/04 6.6), refused attempts do not extend the lock', async () => {
        const a = await make({ config: defaultServerConfig });
        const admin = await bootstrapAdmin(a);
        for (let i = 0; i < 5; i++) expect(await a.call(admin, 'invitations.accept', { body: { token: 'f'.repeat(48) } })).toEqual({ ok: false, error: { code: 'invitation_unavailable' } });
        for (let i = 0; i < 3; i++) expect(await a.call(admin, 'invitations.accept', { body: { token: 'f'.repeat(48) } })).toEqual({ ok: false, error: { code: 'rate_limited' } });
        a.clock.set(T0 + 60_001);
        expect(await a.call(admin, 'invitations.accept', { body: { token: 'f'.repeat(48) } })).toEqual({ ok: false, error: { code: 'invitation_unavailable' } });
      });

      it('the limiter itself: per key and per action, sliding window, injected clock', () => {
        const clock = fixedClock(0);
        const l = new RateLimiter(clock, { default: { limit: 2, windowMs: 1000 }, byRoute: { slow: { limit: 1, windowMs: 5000 } } });
        expect([l.allow('k', 'a'), l.allow('k', 'a'), l.allow('k', 'a')]).toEqual([true, true, false]);
        expect(l.allow('other', 'a')).toBe(true);
        expect(l.allow('k', 'b')).toBe(true);
        clock.set(999);
        expect(l.allow('k', 'a')).toBe(false);
        clock.set(1000);
        expect(l.allow('k', 'a')).toBe(true); // the hit at t=0 left the window
        expect([l.allow('k', 'slow'), l.allow('k', 'slow')]).toEqual([true, false]);
        clock.set(5999);
        expect(l.allow('k', 'slow')).toBe(false);
        clock.set(6000);
        expect(l.allow('k', 'slow')).toBe(true);
      });
    });

    it('no secret of any login appears in any answer (ID leak, N43, N49)', async () => {
      const a = await make();
      const admin = await bootstrapAdmin(a, 810_000_201, 'Admin');
      await buildTeam(a, admin, 'Falcons', 810_000_202);
      await a.login(810_000_202, 'Coach');
      await a.login(810_000_203, 'Nobody');
      const text = JSON.stringify(a.answers);
      for (const secret of ['810000201', '810000202', '810000203', SYNTHETIC_BOT_TOKEN, 'SYNTHETIC_TEST_TOKEN']) for (const v of variants(secret)) expect(text).not.toContain(v);
      expect(text).not.toMatch(/tg:|"hash"/);
    });
  });
}
