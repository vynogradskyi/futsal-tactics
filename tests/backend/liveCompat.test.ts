import { describe, expect, it } from 'vitest';
import { addPlayer, bootstrapAdmin, buildTeam, makeApi, tacticInput } from '../support/api';
import { assertLiveParses, liveRouteIds } from '../support/liveGuard';
import { liveRouteById } from '../support/liveContract';
import { liveSeen } from '../support/liveGuard';
import { errorResponse } from '../../backend/src/http';

/**
 * Live-compatibility guard (docs/09 7.2, sdlc/rules.md): the LIVE client (main, bdc25e4) validates every answer with a strict schema, so a new
 * field in an old answer makes it say "not sent" although the call worked. `makeApi().call` parses every answer of every backend suite with the
 * frozen live schemas; this file walks the routes the live client uses and proves the guard itself bites.
 */
describe('live client compatibility (frozen schemas of main)', () => {
  it('the frozen schemas know the routes the live client calls', () => {
    expect(liveRouteIds()).toEqual(expect.arrayContaining(['auth.telegram', 'session.get', 'teams.list', 'teams.create', 'invitations.create', 'invitations.list', 'invitations.accept', 'members.list', 'tactics.save', 'tactics.get', 'tactics.list', 'tactics.update', 'comments.add', 'comments.list', 'comments.delete', 'profile.get', 'profile.update']));
  });

  it('every answer of a normal session parses (the guard throws inside `call` otherwise)', async () => {
    const api = await makeApi();
    const admin = await bootstrapAdmin(api);
    const { teamId, coach } = await buildTeam(api, admin, 'Falcons', 820_000_001);
    const pat = await addPlayer(api, teamId, coach, 820_000_002, 'Pat');
    const seen = new Set<string>();
    const ok = async <T>(uid: string, id: string, c: { params?: Record<string, string>; body?: unknown } = {}): Promise<T> => {
      const r = await api.call<T>(uid as never, id, c);
      seen.add(id);
      if (!r.ok) throw new Error(`${id} refused: ${r.error.code}`);
      return r.value;
    };
    await ok(pat, 'session.get');
    await ok(admin, 'teams.list');
    await ok(admin, 'teams.create', { body: { name: 'Owls', requestId: 'req_aaaaaaaaaaaaaaaaaaaa' } });
    await ok(coach, 'invitations.create', { params: { teamId }, body: { role: 'player', label: 'x' } });
    await ok(coach, 'invitations.list', { params: { teamId } });
    await ok(coach, 'members.list', { params: { teamId } });
    await ok(coach, 'profile.get');
    await ok(coach, 'profile.update', { body: { displayName: 'Coach 2' } });
    const t = await ok<{ id: string; version: number }>(coach, 'tactics.save', { params: { teamId }, body: { ...tacticInput('Corner', 'team', ['Press', 'set piece']), requestId: 'req_bbbbbbbbbbbbbbbbbbbb' } });
    await ok(coach, 'tactics.get', { params: { teamId, tacticId: t.id } });
    await ok(coach, 'tactics.list', { params: { teamId } });
    await ok(coach, 'tactics.update', { params: { teamId, tacticId: t.id }, body: { input: tacticInput('Corner 2', 'team', ['press']), expectedVersion: t.version } });
    const c = await ok<{ id: string }>(pat, 'comments.add', { params: { teamId, tacticId: t.id }, body: { body: 'Nice' } });
    await ok(pat, 'comments.list', { params: { teamId, tacticId: t.id } });
    await ok(pat, 'comments.delete', { params: { teamId, tacticId: t.id, commentId: c.id } });
    await ok(coach, 'audit.list', { params: { teamId } });
    expect(seen.size).toBeGreaterThanOrEqual(15);
  });

  it('an edited comment is new data: comments.update is not a live route and an edited list is exempt, nothing else is', async () => {
    const api = await makeApi();
    const admin = await bootstrapAdmin(api);
    const { teamId, coach } = await buildTeam(api, admin, 'Falcons', 820_000_011);
    const t = await api.call<{ id: string }>(coach, 'tactics.save', { params: { teamId }, body: tacticInput('A') });
    if (!t.ok) throw new Error('save');
    const c = await api.call<{ id: string }>(coach, 'comments.add', { params: { teamId, tacticId: t.value.id }, body: { body: 'one' } });
    if (!c.ok) throw new Error('add');
    const u = await api.call(coach, 'comments.update', { params: { teamId, tacticId: t.value.id, commentId: c.value.id }, body: { body: 'two', expectedVersion: 1 } });
    expect(u.ok).toBe(true);
    expect(liveRouteIds()).not.toContain('comments.update');
    expect(liveRouteIds()).not.toContain('account.delete');
  });

  it('a code the live client does not know is read by its HTTP status: account_deleting is 409, which the live transport maps to `invalid`', () => {
    // the live transport (main, bdc25e4) keeps a body code only when it knows it and otherwise decides by status: 401/403 forbidden, 404 not_found, 429 rate_limited, else invalid
    expect(errorResponse('account_deleting').status).toBe(409);
    expect(liveSeen({ code: 'account_deleting' })).toEqual({ code: 'invalid' });
    expect(liveSeen({ code: 'revoked' })).toEqual({ code: 'revoked' });
    expect(() => assertLiveParses('auth.telegram', { ok: false, error: { code: 'account_deleting' } })).not.toThrow();
    expect(() => assertLiveParses('teams.list', { ok: false, error: { code: 'account_deleting' } })).not.toThrow();
    expect(() => assertLiveParses('teams.list', { ok: false, error: { code: 'something_else' } as never })).toThrow();
  });

  it('the guard bites: a new field or a changed shape in an old answer is rejected', () => {
    const base = { id: 'c1', tacticId: 't1', authorUid: 'u_abcdefgh', body: 'x', createdAt: 1 };
    expect(liveRouteById('comments.add').res.safeParse(base).success).toBe(true);
    expect(liveRouteById('comments.add').res.safeParse({ ...base, version: 1 }).success).toBe(false);
    expect(() => assertLiveParses('comments.add', { ok: true, value: { ...base, version: 1 } })).toThrow(/comments.add/);
    expect(() => assertLiveParses('comments.add', { ok: true, value: base })).not.toThrow();
    expect(() => assertLiveParses('teams.list', { ok: true, value: [{ id: 'x', extra: 1 }] })).toThrow();
    expect(() => assertLiveParses('comments.add', { ok: false, error: { code: 'brand_new_code' } as never })).toThrow();
    expect(() => assertLiveParses('some.new.route', { ok: true, value: { anything: 1 } })).not.toThrow();
  });
});
