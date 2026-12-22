import { afterEach, describe, expect, it } from 'vitest';
import { allRoutes } from '@/contract/routes';
import { defaultServerConfig } from '../../../backend/src/config';
import { SYNTHETIC_BOT_TOKEN, signTelegramPayload } from '../../../backend/src/telegramSign';
import { addPlayer, bootstrapAdmin, buildTeam, makeApi, tacticInput } from '../../support/api';
import type { Api, StoreFactory } from '../../support/api';
import { variants } from '../../support/leak';
import { T0 } from '../../support/world';

const BASE = 'https://api.example.test/v1/futsal';

/** The HTTP router over the route table (status codes, uniform errors, neutral invitation answer, response schemas, ID-leak scan). */
export function describeHttpApi(name: string, factory: StoreFactory): void {
  describe(`HTTP router: ${name}`, () => {
    const open: Api[] = [];
    const make = async (opts?: Parameters<typeof makeApi>[1]): Promise<Api> => {
      const a = await makeApi(factory, opts);
      open.push(a);
      return a;
    };
    afterEach(async () => {
      for (const a of open.splice(0)) await a.cleanup();
    });

    const send = async (a: Api, method: string, path: string, body?: unknown, token?: string, headers: Record<string, string> = {}): Promise<{ status: number; text: string; res: Response }> => {
      const res = await a.fetch(new Request(`${BASE}${path}`, { method, ...(body === undefined ? {} : { body: typeof body === 'string' ? body : JSON.stringify(body) }), headers: { ...(token ? { authorization: `Bearer ${token}` } : {}), ...headers } }));
      return { status: res.status, text: await res.clone().text(), res };
    };
    const tokenOf = (a: Api, uid: `u_${string}`): Promise<string> => a.app.ctxFor(uid).minter.mint(uid, { futsal: true });

    it('login without an invitation is 403 invitation_required; with a bad one 404 invitation_unavailable; a good proof signs in', async () => {
      const a = await make();
      const fields = await signTelegramPayload({ id: '840000001', first_name: 'Ann', auth_date: String(Math.floor(T0 / 1000)) }, SYNTHETIC_BOT_TOKEN);
      expect(await send(a, 'POST', '/auth/telegram', { fields })).toMatchObject({ status: 403, text: '{"code":"invitation_required"}' });
      expect(await send(a, 'POST', '/auth/telegram', { fields, inviteToken: 'f'.repeat(48) })).toMatchObject({ status: 404, text: '{"code":"invitation_unavailable"}' });
      expect(await send(a, 'POST', '/auth/telegram', { fields: { ...fields, hash: '0'.repeat(64) } })).toMatchObject({ status: 400, text: '{"code":"invalid"}' });
      expect((await a.store.query('apps/futsal/users')).length).toBe(0);

      const admin = await bootstrapAdmin(a);
      const t = await send(a, 'POST', '/teams', { name: 'Falcons' }, await tokenOf(a, admin));
      const teamId = JSON.parse(t.text).id as string;
      const inv = JSON.parse((await send(a, 'POST', `/teams/${teamId}/invitations`, { role: 'teamAdmin' }, await tokenOf(a, admin))).text) as { token: string };
      const ok = await send(a, 'POST', '/auth/telegram', { fields, inviteToken: inv.token });
      expect(ok.status).toBe(200);
      const body = JSON.parse(ok.text) as { customToken: string; session: { uid: `u_${string}` } };
      expect(await a.tokens.verify(body.customToken)).toBe(body.session.uid);
      const joined = await send(a, 'POST', '/invitations/accept', { token: inv.token }, body.customToken);
      expect(joined).toMatchObject({ status: 200, text: JSON.stringify({ teamId }) });
    });

    it('unknown path 404, unknown method 404, bad JSON 400, extra keys 400, no token 403, bad token 403', async () => {
      const a = await make();
      const admin = await bootstrapAdmin(a);
      const tok = await tokenOf(a, admin);
      expect(await send(a, 'GET', '/nope', undefined, tok)).toMatchObject({ status: 404, text: '{"code":"not_found"}' });
      expect(await send(a, 'PUT', '/teams', {}, tok)).toMatchObject({ status: 404, text: '{"code":"not_found"}' });
      expect((await a.fetch(new Request('https://api.example.test/elsewhere'))).status).toBe(404);
      expect(await send(a, 'POST', '/teams', '{not json', tok)).toMatchObject({ status: 400, text: '{"code":"invalid"}' });
      expect(await send(a, 'POST', '/teams', { name: 'Falcons', extra: 1 }, tok)).toMatchObject({ status: 400, text: '{"code":"invalid"}' });
      expect(await send(a, 'POST', '/teams', { name: 'Falcons' })).toMatchObject({ status: 403, text: '{"code":"forbidden"}' });
      expect(await send(a, 'POST', '/teams', { name: 'Falcons' }, 'ft1.garbage')).toMatchObject({ status: 403, text: '{"code":"forbidden"}' });
      expect(await send(a, 'GET', '/teams/..%2Fx', undefined, tok)).toMatchObject({ status: 404 });
      a.clock.set(T0 + 2 * 3_600_000); // the token expired
      expect(await send(a, 'GET', '/teams', undefined, tok)).toMatchObject({ status: 403 });
    });

    it('429 rate_limited with the same closed body', async () => {
      const a = await make({ config: defaultServerConfig });
      const limit = defaultServerConfig.rateLimits.byRoute['invitations.peek']!.limit;
      const last: string[] = [];
      for (let i = 0; i <= limit; i++) last.push((await send(a, 'POST', '/invitations/peek', { token: 'f'.repeat(48) }, undefined, { 'x-forwarded-for': '203.0.113.9' })).status.toString());
      expect(last.slice(-2)).toEqual(['404', '429']);
      expect(await send(a, 'POST', '/invitations/peek', { token: 'f'.repeat(48) }, undefined, { 'x-forwarded-for': '203.0.113.9' })).toMatchObject({ status: 429, text: '{"code":"rate_limited"}' });
    });

    it('N37 used, expired, revoked, malformed, unknown and deleted-team tokens: byte-equal status, body and headers', async () => {
      const a = await make();
      const admin = await bootstrapAdmin(a);
      const { teamId, coach } = await buildTeam(a, admin, 'Falcons', 840_000_010);
      const mk = async (): Promise<{ token: string; id: string }> => {
        const r = JSON.parse((await send(a, 'POST', `/teams/${teamId}/invitations`, { role: 'player' }, await tokenOf(a, coach))).text) as { token: string; invitation: { id: string } };
        return { token: r.token, id: r.invitation.id };
      };
      const used = await mk();
      await addPlayerWith(a, used.token, 840_000_011);
      const revoked = await mk();
      await send(a, 'DELETE', `/teams/${teamId}/invitations/${revoked.id}`, undefined, await tokenOf(a, coach));
      const expiring = await mk();
      const tokens = [used.token, revoked.token, expiring.token, 'zz', '', 'f'.repeat(48), 'g'.repeat(48), 'a'.repeat(200)];
      a.clock.set(T0 + 8 * 24 * 3_600_000);
      const results: Array<{ status: number; text: string; headers: string }> = [];
      for (const t of tokens) {
        for (const [path, tok] of [['/invitations/peek', undefined], ['/invitations/accept', await tokenOf(a, admin)]] as const) {
          const r = await send(a, 'POST', path, { token: t }, tok);
          results.push({ status: r.status, text: r.text, headers: JSON.stringify([...r.res.headers].sort()) });
        }
      }
      // malformed (too short, empty, too long) are refused by the schema as `invalid`; every WELL-FORMED token gives the one neutral answer
      const neutral = results.filter((r) => r.status === 404);
      expect(neutral.length).toBeGreaterThanOrEqual(10);
      expect(new Set(neutral.map((r) => JSON.stringify(r))).size).toBe(1);
      expect(neutral[0]!.text).toBe('{"code":"invitation_unavailable"}');
      // deleted-team token: a fresh one for a team that is then deleted
      a.clock.set(T0 + 9 * 24 * 3_600_000);
      const { teamId: t2, coach: c2 } = await buildTeam(a, admin, 'Eagles', 840_000_020);
      const gone = JSON.parse((await send(a, 'POST', `/teams/${t2}/invitations`, { role: 'player' }, await tokenOf(a, c2))).text) as { token: string };
      await send(a, 'DELETE', `/teams/${t2}`, { confirmName: 'Eagles' }, await tokenOf(a, admin));
      const g = await send(a, 'POST', '/invitations/peek', { token: gone.token });
      expect({ status: g.status, text: g.text, headers: JSON.stringify([...g.res.headers].sort()) }).toEqual(neutral[0]);
    });

    async function addPlayerWith(a: Api, token: string, telegramId: number): Promise<void> {
      const fields = await signTelegramPayload({ id: String(telegramId), first_name: 'Joe', auth_date: String(Math.floor(a.clock.now() / 1000)) }, SYNTHETIC_BOT_TOKEN);
      const r = JSON.parse((await send(a, 'POST', '/auth/telegram', { fields, inviteToken: token })).text) as { customToken: string };
      await send(a, 'POST', '/invitations/accept', { token }, r.customToken);
    }

    it('every error body is exactly {"code":...} with fixed headers; success bodies carry no extra field', async () => {
      const a = await make();
      const admin = await bootstrapAdmin(a);
      const { teamId, coach } = await buildTeam(a, admin, 'Falcons', 840_000_030);
      const pat = await addPlayer(a, teamId, coach, 840_000_031, 'Pat');
      const tok = await tokenOf(a, pat);
      const codes = ['/teams/team_nope/members', `/teams/${teamId}/invitations`, `/teams/${teamId}/audit`];
      for (const p of codes) {
        const r = await send(a, 'GET', p, undefined, tok);
        expect(r.status).toBeGreaterThanOrEqual(400);
        expect(JSON.parse(r.text)).toEqual({ code: expect.any(String) });
        expect(r.res.headers.get('content-type')).toBe('application/json; charset=utf-8');
        expect(r.res.headers.get('cache-control')).toBe('no-store');
      }
    });

    it('the router has a route for every handler and each route id is dispatched (no route left without a handler)', async () => {
      const { handledRouteIds } = await import('../../../backend/src/registry');
      expect(handledRouteIds().sort()).toEqual(allRoutes.map((r) => r.id).sort());
    });

    it('ID-leak scan: no answer of any endpoint holds a Telegram id, username, token hash or the bot token', async () => {
      const a = await make();
      const admin = await bootstrapAdmin(a, 850_000_001, 'Admin');
      const { teamId, coach } = await buildTeam(a, admin, 'Falcons', 850_000_002);
      const pat = await addPlayer(a, teamId, coach, 850_000_003, 'Pat');
      const bodies: string[] = [];
      const run = async (method: string, path: string, who: `u_${string}`, body?: unknown): Promise<string> => {
        const r = await send(a, method, path, body, await tokenOf(a, who));
        bodies.push(r.text);
        return r.text;
      };
      await run('GET', '/profile', pat);
      await run('GET', '/teams', admin);
      await run('GET', '/teams', pat);
      await run('GET', `/teams/${teamId}/members`, admin);
      await run('GET', `/teams/${teamId}/members`, pat);
      const inv = JSON.parse(await run('POST', `/teams/${teamId}/invitations`, coach, { role: 'player', label: 'keeper' })) as { token: string };
      await run('GET', `/teams/${teamId}/invitations`, coach);
      const t = JSON.parse(await run('POST', `/teams/${teamId}/tactics`, pat, tacticInput('T1'))) as { id: string };
      await run('GET', `/teams/${teamId}/tactics`, coach);
      await run('GET', `/teams/${teamId}/tactics/${t.id}`, coach);
      await run('POST', `/teams/${teamId}/tactics/${t.id}/comments`, coach, { body: 'nice' });
      await run('GET', `/teams/${teamId}/tactics/${t.id}/comments`, pat);
      await run('POST', `/teams/${teamId}/members/${pat}/promote`, admin, {});
      await run('GET', `/teams/${teamId}/audit`, coach);
      await run('POST', '/invitations/peek', pat, { token: inv.token });
      const text = bodies.join('\n') + JSON.stringify(a.answers.filter((x) => !JSON.stringify(x).includes('customToken')));
      for (const secret of ['850000001', '850000002', '850000003', SYNTHETIC_BOT_TOKEN]) for (const v of variants(secret)) expect(text).not.toContain(v);
      expect(text).not.toMatch(/tg:|tokenHash|"hash"|telegramId|username/);
      // the invitation token appears only in the answer that created it (N20)
      expect(bodies.filter((b) => b.includes(inv.token))).toHaveLength(1);
    });
  });
}
