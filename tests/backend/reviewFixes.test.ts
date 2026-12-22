import { describe, expect, it } from 'vitest';
import { fixedClock } from '@/core/ports';
import { teamsConfig } from '@/core/teams/config';
import { createRouter } from '../../backend/src/http';
import { defaultServerConfig } from '../../backend/src/config';
import { RateLimiter } from '../../backend/src/limiter';
import { paths } from '../../backend/src/paths';
import type { DocData, QueryDoc, QueryOptions, Store, Transaction } from '../../backend/src/store/Store';
import type { ProfileDoc } from '../../backend/src/model';
import { findOrCreateUser } from '../../backend/src/users';
import { bootstrapAdmin, buildTeam, makeApi } from '../support/api';
import { makeWorld, tgUser } from '../support/world';

/** Phase 2 review fixes (22.12.2026): one place for the defects found by the independent review. */

describe('display name from Telegram first_name (review 1)', () => {
  const nameOf = async (first: string): Promise<string> => {
    const w = makeWorld(5);
    const r = await findOrCreateUser(w, tgUser(870_000_001, first), { allowCreate: true });
    return ((await w.store.get(paths.profile(r!.uid))) as unknown as ProfileDoc).displayName;
  };

  it('a name with bidi controls, zero-width characters or a line break falls back to "Player"', async () => {
    for (const bad of ['\u202Eevil', 'a\u200Bb', 'a\nb', 'a\u2066b\u2069', '\u00ADx', 'a\u0000b', '\uFEFFx', '\u200F']) expect(await nameOf(bad), JSON.stringify(bad)).toBe('Player');
  });
  it('an empty or blank name falls back too; a normal one is cleaned and cut by code points', async () => {
    expect(await nameOf('   ')).toBe('Player');
    expect(await nameOf('  Ann   Lee ')).toBe('Ann Lee');
    expect(await nameOf('😀'.repeat(teamsConfig.displayNameMax + 5))).toBe('😀'.repeat(teamsConfig.displayNameMax));
  });
});

describe('rate limit client key and limiter memory (review 2)', () => {
  const BASE = 'https://api.example.test/v1/futsal';
  const peek = (a: Awaited<ReturnType<typeof makeApi>>, xff: string): Promise<Response> =>
    a.fetch(new Request(`${BASE}/invitations/peek`, { method: 'POST', body: JSON.stringify({ token: 'f'.repeat(48) }), headers: { 'x-forwarded-for': xff } }));

  it('rotating the first (client supplied) forwarded entry does not bypass the limit; the last entry is the key', async () => {
    const a = await makeApi(undefined, { config: defaultServerConfig });
    const limit = defaultServerConfig.rateLimits.byRoute['invitations.peek']!.limit;
    const statuses: number[] = [];
    for (let i = 0; i < limit + 3; i++) statuses.push((await peek(a, `198.51.100.${i}, 203.0.113.9`)).status);
    expect(statuses.slice(0, limit).every((s) => s === 404)).toBe(true);
    expect(statuses.slice(limit)).toEqual([429, 429, 429]);
    // a different trusted hop is a different client
    expect((await peek(a, '198.51.100.1, 203.0.113.10')).status).toBe(404);
  });

  it('the resolver is injected: the platform supplies the trusted hop', async () => {
    const a = await makeApi(undefined, { config: defaultServerConfig });
    const seen: string[] = [];
    const router = createRouter({
      ctxFor: (uid, key) => (seen.push(key), a.app.ctxFor(uid, key)),
      authenticate: (t) => a.tokens.verify(t),
      clientKey: (req) => `hop:${req.headers.get('x-trusted-hop') ?? 'none'}`,
    });
    await router(new Request(`${BASE}/invitations/peek`, { method: 'POST', body: JSON.stringify({ token: 'f'.repeat(48) }), headers: { 'x-forwarded-for': '1.2.3.4', 'x-trusted-hop': 'h1' } }));
    expect(seen).toEqual(['hop:h1']);
  });

  it('without a forwarded header the key is one shared "unknown" bucket (never a free pass)', async () => {
    const a = await makeApi(undefined, { config: defaultServerConfig });
    const limit = defaultServerConfig.rateLimits.byRoute['invitations.peek']!.limit;
    let last = 0;
    for (let i = 0; i <= limit; i++) last = (await a.fetch(new Request(`${BASE}/invitations/peek`, { method: 'POST', body: JSON.stringify({ token: 'f'.repeat(48) }) }))).status;
    expect(last).toBe(429);
  });

  it('the limiter forgets expired keys and caps the number of keys', () => {
    const clock = fixedClock(0);
    const l = new RateLimiter(clock, { default: { limit: 2, windowMs: 1000 }, byRoute: {} }, { maxKeys: 50 });
    for (let i = 0; i < 40; i++) l.allow(`k${i}`, 'a');
    expect(l.size).toBe(40);
    clock.set(5000); // every window is over
    l.allow('fresh', 'a');
    expect(l.size).toBe(1);
    for (let i = 0; i < 500; i++) l.allow(`flood${i}`, 'a'); // a flood inside one window stays bounded
    expect(l.size).toBeLessThanOrEqual(50);
    // a refused hit never creates state for an unknown key, and a limited key stays limited while its window lasts
    expect([l.allow('x', 'a'), l.allow('x', 'a'), l.allow('x', 'a')]).toEqual([true, true, false]);
  });
});

describe('malformed percent-encoding (review 6)', () => {
  it('is a plain 404 not_found, not a 503', async () => {
    const a = await makeApi();
    const admin = await bootstrapAdmin(a);
    const tok = await a.app.ctxFor(admin).minter.mint(admin, { futsal: true });
    for (const path of ['/teams/%E0%A4%A', '/teams/%', '/teams/%zz/members']) {
      const res = await a.fetch(new Request(`https://api.example.test/v1/futsal${path}`, { headers: { authorization: `Bearer ${tok}` } }));
      expect(res.status, path).toBe(404);
      expect(await res.text()).toBe('{"code":"not_found"}');
    }
  });
});

/** Counts transactions of the store, to see what shares one. */
class CountingStore implements Store {
  txns = 0;
  constructor(private readonly inner: Store) {}
  get(p: string): Promise<DocData | null> {
    return this.inner.get(p);
  }
  query(c: string, o?: QueryOptions): Promise<readonly QueryDoc[]> {
    return this.inner.query(c, o);
  }
  set(p: string, d: DocData): Promise<void> {
    return this.inner.set(p, d);
  }
  update(p: string, d: DocData): Promise<void> {
    return this.inner.update(p, d);
  }
  delete(p: string): Promise<void> {
    return this.inner.delete(p);
  }
  recursiveDelete(p: string): Promise<number> {
    return this.inner.recursiveDelete(p);
  }
  runTransaction<T>(fn: (tx: Transaction) => Promise<T>): Promise<T> {
    this.txns++;
    return this.inner.runTransaction(fn);
  }
}

describe('account creation is tied to the invitation check (review 8)', () => {
  it('checking the invitation and creating the account happen in ONE transaction', async () => {
    let counting: CountingStore | undefined;
    const a = await makeApi(async () => {
      const { MemoryStore } = await import('../../backend/src/store/memory');
      counting = new CountingStore(new MemoryStore());
      return { store: counting };
    });
    const admin = await bootstrapAdmin(a);
    const team = await a.call<{ id: string }>(admin, 'teams.create', { body: { name: 'Falcons' } });
    const inv = await a.call<{ token: string }>(admin, 'invitations.create', { params: { teamId: (team as { value: { id: string } }).value.id }, body: { role: 'teamAdmin' } });
    const token = (inv as { value: { token: string } }).value.token;

    counting!.txns = 0;
    expect((await a.login(870_100_001, 'Mia', token)).ok).toBe(true);
    expect(counting!.txns).toBe(1);

    counting!.txns = 0;
    expect((await a.login(870_100_001, 'Mia', token)).ok).toBe(true); // a returning user
    expect(counting!.txns).toBe(1);

    counting!.txns = 0;
    expect(await a.login(870_100_002, 'Bob', 'f'.repeat(48))).toEqual({ ok: false, error: { code: 'invitation_unavailable' } });
    expect(counting!.txns).toBe(1);
    expect((await a.store.query('apps/futsal/telegramIndex')).length).toBe(2); // admin bootstrap + Mia, not Bob
  });

  it('an invitation revoked before login creates no account', async () => {
    const a = await makeApi();
    const admin = await bootstrapAdmin(a);
    const { teamId, coach } = await buildTeam(a, admin, 'Falcons', 870_100_010);
    const inv = (await a.call<{ token: string; invitation: { id: string } }>(coach, 'invitations.create', { params: { teamId }, body: { role: 'player' } })) as { value: { token: string; invitation: { id: string } } };
    await a.call(coach, 'invitations.revoke', { params: { teamId, invitationId: inv.value.invitation.id } });
    const before = (await a.store.query('apps/futsal/profiles')).length;
    expect(await a.login(870_100_011, 'Late', inv.value.token)).toEqual({ ok: false, error: { code: 'invitation_unavailable' } });
    expect((await a.store.query('apps/futsal/profiles')).length).toBe(before);
  });
});
