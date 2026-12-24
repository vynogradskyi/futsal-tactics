import { readdirSync, readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { comment as COMMENT, tactic as TACTIC, tacticContent, U_COACH, U_PLAYER } from '@/contract/fixtures';
import type { Services, Session } from '@/core/ports';

const last = <T,>(a: readonly T[]): T | undefined => a[a.length - 1];

/**
 * The real adapters against MOCKED Firebase modules (nothing here touches a project, a network or an emulator). The mocks record
 * every query, so the tests pin the exact query shapes the rules accept (docs/08 12a, 16.2), the projection (no raw documents),
 * revocation teardown (N9), error mapping and laziness. The emulator test of the same shapes against the REAL rules file is
 * `tests/rules/firebaseAdapter.emu.test.ts`.
 */
type Cb = (snap: unknown) => void;
interface Listener {
  readonly ref: { kind: string; path: string; constraints?: unknown[] };
  readonly next: Cb;
  readonly error: Cb;
  off: boolean;
  options?: { includeMetadataChanges?: boolean };
}
const h = vi.hoisted(() => ({
  loads: { app: 0, auth: 0, fs: 0 },
  listeners: [] as Listener[],
  authCb: null as null | ((u: { uid: string } | null) => void),
  currentUid: null as string | null,
  signedOut: 0,
  onSignOut: null as null | (() => void),
  signIns: [] as string[],
  getDocResult: null as unknown,
  getDocError: null as unknown,
  initConfigs: [] as unknown[],
  failFs: false,
  getAuthCalls: 0,
  authInits: [] as unknown[],
}));

const mockApp = () => {
  h.loads.app++;
  return { getApps: () => [], initializeApp: (c: unknown) => (h.initConfigs.push(c), { app: true }) };
};
const mockAuth = () => {
  h.loads.auth++;
  const authInstance = {
    get currentUser() {
      return h.currentUid === null ? null : { uid: h.currentUid, getIdToken: async () => 'id-token-1' };
    },
  };
  return {
    // getAuth must NOT be used (its popup/redirect resolver); the mock fails loudly if it is
    getAuth: () => {
      h.getAuthCalls++;
      return authInstance;
    },
    indexedDBLocalPersistence: { type: 'INDEXEDDB' },
    browserLocalPersistence: { type: 'LOCAL' },
    initializeAuth: (_app: unknown, deps: unknown) => {
      h.authInits.push(deps);
      return authInstance;
    },
    onAuthStateChanged: (_a: unknown, cb: (u: { uid: string } | null) => void) => {
      h.authCb = cb;
      queueMicrotask(() => cb(h.currentUid === null ? null : { uid: h.currentUid }));
      return () => undefined;
    },
    signInWithCustomToken: async (_a: unknown, token: string) => {
      h.signIns.push(token);
      h.currentUid = U_PLAYER;
      h.authCb?.({ uid: U_PLAYER });
    },
    signOut: async () => {
      h.onSignOut?.();
      h.signedOut++;
      h.currentUid = null;
      h.authCb?.(null);
    },
  };
};
const mockFirestore = () => {
  if (h.failFs) throw new Error('chunk failed to load');
  h.loads.fs++;
  return {
    getFirestore: () => ({ db: true }),
    collection: (_db: unknown, path: string) => ({ kind: 'collection', path }),
    doc: (_db: unknown, path: string) => ({ kind: 'doc', path }),
    where: (f: string, op: string, v: unknown) => ({ where: [f, op, v] }),
    orderBy: (f: string, dir: string) => ({ orderBy: [f, dir] }),
    query: (c: { path: string }, ...constraints: unknown[]) => ({ kind: 'query', path: c.path, constraints }),
    getDoc: async () => {
      if (h.getDocError !== null) throw h.getDocError;
      return h.getDocResult;
    },
    onSnapshot: (ref: Listener['ref'], options: { includeMetadataChanges?: boolean }, next: Cb, error: Cb) => {
      const l: Listener = { ref, next, error, off: false, options };
      h.listeners.push(l);
      return () => void (l.off = true);
    },
  };
};

const ENV = {
  VITE_FIREBASE_API_KEY: 'test-key',
  VITE_FIREBASE_AUTH_DOMAIN: 'demo-example.test',
  VITE_FIREBASE_PROJECT_ID: 'demo-example',
  VITE_FIREBASE_APP_ID: '1:1:web:1',
  VITE_API_BASE: 'https://api.example.test/v1/futsal/',
};
const TEAM = 'team_alpha';
const ME = U_PLAYER;
const OTHER = U_COACH;

const docSnap = (id: string, data: object | null) => ({ id, exists: () => data !== null, data: () => data ?? undefined });
const qSnap = (docs: Array<{ id: string; data: object }>) => ({ docs: docs.map((d) => docSnap(d.id, d.data)) });
const live = (path: string, kind?: string): Listener[] => h.listeners.filter((l) => l.ref.path === path && (kind === undefined || l.ref.kind === kind) && !l.off);
const find = (path: string, kind?: string): Listener => {
  const l = live(path, kind)[0];
  if (!l) throw new Error(`no live listener on ${path}`);
  return l;
};
const flush = async (): Promise<void> => {
  for (let i = 0; i < 8; i++) await new Promise((r) => setTimeout(r, 0));
};

interface Call {
  readonly url: string;
  readonly init: RequestInit;
}
let calls: Call[] = [];
let answers: Array<(url: string, init: RequestInit) => Response | Promise<Response>> = [];
const json = (body: unknown, status = 200): Response => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
const SESSION: Session = { uid: ME, profile: { uid: ME, displayName: 'Ann' }, isAdmin: false, teamIds: [TEAM] };

async function boot(over: Record<string, unknown> = {}): Promise<Services> {
  const mod = await import('@/adapters/firebase');
  return mod.createRealServices({ ...ENV, ...over });
}
/** A signed-in client: the SDK restored a persisted user and `GET /session` answered. */
async function signedIn(session: Session = SESSION): Promise<Services> {
  h.currentUid = session.uid;
  answers.push(() => json(session));
  const s = await boot();
  const seen: Array<Session | null> = [];
  s.auth.watchSession((x) => seen.push(x));
  await flush();
  expect(last(seen)?.uid).toBe(session.uid);
  return s;
}

beforeEach(() => {
  vi.resetModules();
  // registered again for every test, so each test loads the (mock) modules afresh and the load counters mean something
  vi.doMock('firebase/app', mockApp);
  vi.doMock('firebase/auth', mockAuth);
  vi.doMock('firebase/firestore', mockFirestore);
  h.loads.app = h.loads.auth = h.loads.fs = 0;
  h.getAuthCalls = 0;
  h.authInits.length = 0;
  h.listeners.length = 0;
  h.authCb = null;
  h.currentUid = null;
  h.signedOut = 0;
  h.signIns.length = 0;
  h.getDocResult = null;
  h.getDocError = null;
  h.initConfigs.length = 0;
  h.failFs = false;
  calls = [];
  answers = [];
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init: RequestInit) => {
      calls.push({ url, init });
      const a = answers.shift();
      return a ? a(url, init) : json({ code: 'invalid' }, 400);
    }),
  );
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe('configuration and laziness', () => {
  it('without every variable the real build is "not configured" (the shell shows the not-available message)', async () => {
    const mod = await import('@/adapters/firebase');
    await expect(mod.createRealServices({})).rejects.toBeInstanceOf(mod.NotConfiguredError);
    for (const k of Object.keys(ENV)) await expect(mod.createRealServices({ ...ENV, [k]: '' })).rejects.toBeInstanceOf(mod.NotConfiguredError);
    await expect(mod.createRealServices({ ...ENV, VITE_FIREBASE_API_KEY: '<placeholder>' })).rejects.toBeInstanceOf(mod.NotConfiguredError);
    await expect(mod.createRealServices({ ...ENV, VITE_API_BASE: 'http://api.example.test/v1/futsal' })).rejects.toBeInstanceOf(mod.NotConfiguredError);
    await expect(mod.createRealServices({ ...ENV, VITE_API_BASE: 'https://u:p@api.example.test/v1/futsal' })).rejects.toBeInstanceOf(mod.NotConfiguredError);
  });

  it('config: https base only (http only on loopback), trailing slash removed', async () => {
    const { readRealConfig, normalizeApiBase } = await import('@/adapters/firebase/config');
    expect(readRealConfig(ENV)?.apiBase).toBe('https://api.example.test/v1/futsal');
    expect(normalizeApiBase('http://127.0.0.1:8080/v1/futsal')).toBe('http://127.0.0.1:8080/v1/futsal');
    expect(normalizeApiBase('http://example.test/v1')).toBeNull();
    expect(normalizeApiBase('https://x.test/v1?a=1')).toBeNull();
    expect(normalizeApiBase('not a url')).toBeNull();
  });

  it('nothing runs before the first port call: no Firebase module is loaded, no request is made, no listener is started', async () => {
    const s = await boot();
    expect(h.loads).toEqual({ app: 0, auth: 0, fs: 0 });
    expect(calls).toEqual([]);
    // creating a watch is a call: only then does Firebase load
    s.auth.watchSession(() => undefined);
    await flush();
    expect(h.loads).toEqual({ app: 1, auth: 1, fs: 1 });
    expect(h.initConfigs).toEqual([{ apiKey: 'test-key', authDomain: 'demo-example.test', projectId: 'demo-example', appId: '1:1:web:1' }]);
  });

  it('a public call (invitation check) needs no Firebase at all', async () => {
    answers.push(() => json({ teamName: 'Alpha' }));
    const s = await boot();
    const r = await s.auth.peekInvitation('x'.repeat(24));
    expect(r).toEqual({ ok: true, value: { teamName: 'Alpha' } });
    expect(h.loads).toEqual({ app: 0, auth: 0, fs: 0 });
    expect(calls[0]?.url).toBe('https://api.example.test/v1/futsal/invitations/peek');
    expect((calls[0]?.init.headers as Record<string, string>)['authorization']).toBeUndefined();
  });

  it('the source has no static Firebase import (lint also enforces it)', () => {
    for (const f of readdirSync('src/adapters/firebase').filter((n) => n.endsWith('.ts'))) {
      const text = readFileSync(`src/adapters/firebase/${f}`, 'utf8');
      const staticImports = text.split('\n').filter((l) => /^\s*(import|export)\s(?!type\b)[^;]*from\s+['"](firebase|@firebase)(\/|['"])/.test(l));
      expect(staticImports, f).toEqual([]);
    }
  });
});

describe('transport: built from the route table', () => {
  it('sends the method, path, bearer ID token and JSON body of the route; the answer is parsed with the route schema', async () => {
    const s = await signedIn();
    answers.push(() => json({ ...TACTIC, id: 'tac_new', teamId: TEAM, authorUid: ME }));
    const input = { title: 'T', tags: [], visibility: 'team' as const, content: tacticContent };
    const r = await s.tactics.saveTactic(TEAM, input);
    expect(r.ok).toBe(true);
    const c = last(calls)!;
    expect(c.url).toBe(`https://api.example.test/v1/futsal/teams/${TEAM}/tactics`);
    expect(c.init.method).toBe('POST');
    expect((c.init.headers as Record<string, string>)['authorization']).toBe('Bearer id-token-1');
    expect(JSON.parse(String(c.init.body))).toEqual(input);
    expect(c.init.credentials).toBe('omit');
  });

  it('the idempotency key travels in the body of Save and createTeam only when given (STORY-141); an old call has no key', async () => {
    const s = await signedIn();
    answers.push(() => json({ ...TACTIC, id: 'tac_new', teamId: TEAM, authorUid: ME }));
    const input = { title: 'T', tags: [], visibility: 'team' as const, content: tacticContent };
    await s.tactics.saveTactic(TEAM, input, 'req_synthetic_key_0001');
    expect(JSON.parse(String(last(calls)!.init.body))).toEqual({ ...input, requestId: 'req_synthetic_key_0001' });
    answers.push(() => json({ id: 'team_x', name: 'X', status: 'active', memberCount: 0, teamAdmins: [], createdAt: 1 }));
    await s.teams.createTeam('X', 'req_synthetic_key_0002');
    expect(JSON.parse(String(last(calls)!.init.body))).toEqual({ name: 'X', requestId: 'req_synthetic_key_0002' });
    answers.push(() => json({ id: 'team_y', name: 'Y', status: 'active', memberCount: 0, teamAdmins: [], createdAt: 1 }));
    await s.teams.createTeam('Y');
    expect(JSON.parse(String(last(calls)!.init.body))).toEqual({ name: 'Y' });
  });

  it('encodes path parameters and maps every write to its route', async () => {
    const s = await signedIn();
    answers.push(() => json({}), () => json({}), () => json({}));
    await s.teams.removeMember('t/1', 'u_x y');
    expect(last(calls)!.url).toBe('https://api.example.test/v1/futsal/teams/t%2F1/members/u_x%20y');
    expect(last(calls)!.init.method).toBe('DELETE');
    answers.push(() => json({ ...COMMENT, version: 2, editedAt: 1 }));
    await s.comments.updateComment(TEAM, 'tac1', 'c1', 'New text', 1);
    expect(last(calls)!.url).toMatch(/\/teams\/team_alpha\/tactics\/tac1\/comments\/c1$/);
    expect(last(calls)!.init.method).toBe('PATCH');
    expect(JSON.parse(String(last(calls)!.init.body))).toEqual({ body: 'New text', expectedVersion: 1 });
    await s.comments.deleteComment(TEAM, 'tac1', 'c1');
    expect(last(calls)!.url).toMatch(/\/teams\/team_alpha\/tactics\/tac1\/comments\/c1$/);
    await s.teams.deleteTeam(TEAM, 'Alpha');
    expect(JSON.parse(String(last(calls.filter((c) => c.init.method === 'DELETE'))!.init.body))).toEqual({ confirmName: 'Alpha' });
  });

  it('auth is initialised without the popup/redirect resolver: initializeAuth with IndexedDB then local storage, never getAuth', async () => {
    await signedIn();
    expect(h.getAuthCalls).toBe(0);
    expect(h.authInits).toEqual([{ persistence: [{ type: 'INDEXEDDB' }, { type: 'LOCAL' }] }]);
  });

  it('maps error JSON {code} to an ApiError, status codes when the body has none, and 5xx to a transport failure', async () => {
    const s = await signedIn();
    const ask = async () => (await s.teams.createTeam('X')) as { ok: false; error: { code: string } };
    for (const code of ['quota', 'rate_limited', 'forbidden', 'not_found', 'invalid', 'revoked', 'invitation_unavailable', 'account_deleting']) {
      answers.push(() => json({ code }, 400));
      if (code === 'forbidden' || code === 'revoked') answers.push(() => json(SESSION)); // they start the session check (STORY-042); it finds the session alive
      expect((await ask()).error.code).toBe(code);
      await flush();
    }
    answers.push(() => json({ code: 'surprise' }, 400));
    expect((await ask()).error.code).toBe('invalid');
    for (const [status, code] of [[401, 'forbidden'], [403, 'forbidden'], [404, 'not_found'], [429, 'rate_limited']] as const) {
      answers.push(() => new Response('', { status }));
      if (code === 'forbidden') answers.push(() => json(SESSION)); // the session check of STORY-042 finds it alive
      expect((await ask()).error.code).toBe(code);
      await flush();
    }
    const { TransportFailure } = await import('@/adapters/firebase/transport');
    answers.push(() => json({ code: 'forbidden' }, 503));
    const down = await ask();
    expect(down.error).toBeInstanceOf(TransportFailure);
    expect(down.error).toMatchObject({ code: 'invalid', reason: 'unavailable' });
    answers.push(() => {
      throw new TypeError('network down');
    });
    expect((await ask()).error).toMatchObject({ code: 'invalid', reason: 'network' });
    answers.push(() => new Response('<html>', { status: 200 }));
    expect((await ask()).error).toMatchObject({ code: 'invalid', reason: 'malformed' });
    // a 4xx with a body that is not JSON (a proxy, a gateway) maps by status, it is not "malformed"
    for (const [status, code] of [[404, 'not_found'], [413, 'invalid'], [400, 'invalid'], [401, 'forbidden'], [403, 'forbidden'], [429, 'rate_limited']] as const) {
      answers.push(() => new Response('<html>nope</html>', { status, headers: { 'content-type': 'text/html' } }));
      if (code === 'forbidden') answers.push(() => json(SESSION));
      const r = await ask();
      expect(r.error.code).toBe(code);
      expect(r.error).not.toBeInstanceOf(TransportFailure);
      await flush();
    }
  });

  it('fetch never follows a redirect (the bearer token must not leave for another address)', async () => {
    const s = await signedIn();
    answers.push(() => json({ id: 'team_x', name: 'X', status: 'active', memberCount: 1, teamAdmins: [] }));
    await s.teams.createTeam('X');
    expect(last(calls)!.init.redirect).toBe('error');
  });

  it('an answer with a field the contract does not list (a Telegram id, say) is refused, not passed on', async () => {
    const s = await signedIn();
    answers.push(() => json({ id: 'team_x', name: 'X', status: 'active', memberCount: 1, teamAdmins: [], telegramId: 123456789 }));
    const r = await s.teams.createTeam('X');
    expect(r).toMatchObject({ ok: false, error: { code: 'invalid', reason: 'malformed' } });
  });

  it('a signed-out call to a user route sends nothing and says forbidden', async () => {
    const s = await boot();
    const r = await s.teams.createTeam('X');
    expect(r).toEqual({ ok: false, error: { code: 'forbidden' } });
    expect(calls).toEqual([]);
  });
});

describe('login and session', () => {
  it('login: POST auth/telegram with the signed fields and the invite token, then signInWithCustomToken, then the session is announced', async () => {
    answers.push(() => json({ customToken: 'custom-token-1', session: SESSION }));
    const s = await boot();
    const seen: Array<Session | null> = [];
    s.auth.watchSession((x) => seen.push(x));
    await flush();
    expect(seen).toEqual([null]); // restored: nobody
    const fields = { id: '1', first_name: 'A', auth_date: '1', hash: 'ab' };
    const r = await s.auth.signInWithTelegram({ fields, inviteToken: 'i'.repeat(24) });
    expect(r).toEqual({ ok: true, value: SESSION });
    expect(calls[0]?.url).toBe('https://api.example.test/v1/futsal/auth/telegram');
    expect(JSON.parse(String(calls[0]?.init.body))).toEqual({ fields, inviteToken: 'i'.repeat(24) });
    expect((calls[0]?.init.headers as Record<string, string>)['authorization']).toBeUndefined();
    expect(h.signIns).toEqual(['custom-token-1']);
    expect(last(seen)).toEqual(SESSION);
    expect(calls).toHaveLength(1); // the auth-state change during the login did not read the session a second time
    expect(find(`apps/futsal/users/${ME}`, 'doc')).toBeTruthy(); // the mirror document is watched
  });

  it('login refused by the server: the code comes back, Firebase is not signed in', async () => {
    answers.push(() => json({ code: 'invitation_required' }, 400));
    const s = await boot();
    const r = await s.auth.signInWithTelegram({ fields: { id: '1', hash: 'x' } });
    expect(r).toEqual({ ok: false, error: { code: 'invitation_required' } });
    expect(h.signIns).toEqual([]);
  });

  it('login whose custom token Firebase refuses is an invalid refusal, no session', async () => {
    answers.push(() => json({ customToken: 'bad', session: SESSION }));
    const s = await boot();
    const seen: Array<Session | null> = [];
    s.auth.watchSession((x) => seen.push(x));
    await flush();
    const auth = await import('firebase/auth');
    vi.spyOn(auth, 'signInWithCustomToken').mockRejectedValueOnce(new Error('auth/invalid-custom-token'));
    const r = await s.auth.signInWithTelegram({ fields: { id: '1', hash: 'x' } });
    expect(r).toEqual({ ok: false, error: { code: 'invalid' } });
    expect(seen).toEqual([null]);
  });

  it('a restored Firebase session reads GET /session with the ID token; a refusal is an ended session: the banner signal, no sign-out of the SDK (STORY-042)', async () => {
    h.currentUid = ME;
    answers.push(() => json({ code: 'forbidden' }, 403));
    const s = await boot();
    const seen: Array<Session | null> = [];
    const expired: boolean[] = [];
    s.auth.watchExpiry((e) => expired.push(e));
    s.auth.watchSession((x) => seen.push(x));
    await flush();
    expect(calls[0]?.url).toBe('https://api.example.test/v1/futsal/session');
    expect((calls[0]?.init.headers as Record<string, string>)['authorization']).toBe('Bearer id-token-1');
    expect(seen).toEqual([null]);
    expect(expired).toEqual([true]);
    expect(h.signedOut).toBe(0);
  });

  it('a change of the mirror document re-reads the session and announces it; the first snapshot does not', async () => {
    const s = await signedIn();
    const seen: Array<Session | null> = [];
    s.auth.watchSession((x) => seen.push(x));
    await flush();
    const mirror = find(`apps/futsal/users/${ME}`, 'doc');
    mirror.next(docSnap(ME, { uid: ME, isAdmin: false, teamIds: [TEAM], telegramId: 5 }));
    await flush();
    expect(calls).toHaveLength(1);
    answers.push(() => json({ ...SESSION, teamIds: [TEAM, 'team_beta'] }));
    mirror.next(docSnap(ME, { uid: ME, isAdmin: false, teamIds: [TEAM, 'team_beta'] }));
    await flush();
    expect(calls).toHaveLength(2);
    expect(last(seen)?.teamIds).toEqual([TEAM, 'team_beta']);
  });

  it('logout: every listener is unsubscribed, Firebase signs out, the session is null, a second unsubscribe is harmless', async () => {
    const s = await signedIn();
    const un = s.tactics.watchTactics(TEAM, {}, () => undefined, () => undefined);
    s.comments.watchComments(TEAM, 'tac1', () => undefined, () => undefined);
    await flush();
    expect(h.listeners.filter((l) => !l.off).length).toBeGreaterThan(4);
    const seen: Array<Session | null> = [];
    s.auth.watchSession((x) => seen.push(x));
    await flush();
    expect(await s.auth.signOut()).toEqual({ ok: true, value: undefined });
    expect(h.listeners.filter((l) => !l.off)).toEqual([]);
    expect(h.signedOut).toBe(1);
    expect(last(seen)).toBeNull();
    un();
    un();
  });

  it('deleteAccount: DELETE /account with the choice, the session ends like a logout; `revoked` counts as done; a refusal carries its detail, a 503 is a transport failure and the session stays', async () => {
    const s = await signedIn();
    const un = s.tactics.watchTactics(TEAM, {}, () => undefined, () => undefined);
    const seen: Array<Session | null> = [];
    s.auth.watchSession((x) => seen.push(x));
    await flush();
    // refusals: the detail passes (validated), nothing else
    answers.push(() => json({ code: 'invalid', blockingTeams: [{ id: 't_1', name: 'Alpha' }, { id: 't_2', name: 'Beta', extra: 1 }], lastAdmin: 'yes' }, 400));
    const blocked = await s.auth.deleteAccount({ deleteContent: false });
    expect(blocked).toEqual({ ok: false, error: { code: 'invalid', blockingTeams: [{ id: 't_1', name: 'Alpha' }, { id: 't_2', name: 'Beta' }] } });
    answers.push(() => json({ code: 'invalid', lastAdmin: true }, 400));
    expect(await s.auth.deleteAccount({ deleteContent: true })).toEqual({ ok: false, error: { code: 'invalid', lastAdmin: true } });
    answers.push(() => json({ code: 'invalid', blockingTeams: [{ id: 5, name: 'x' }] }, 400));
    expect(await s.auth.deleteAccount({ deleteContent: true })).toEqual({ ok: false, error: { code: 'invalid' } });
    answers.push(() => json({ code: 'unavailable' }, 503));
    const down = await s.auth.deleteAccount({ deleteContent: false });
    expect(down.ok).toBe(false);
    expect(h.signedOut).toBe(0);
    expect(last(seen)?.uid).toBe(ME);
    // success
    answers.push(() => json({}));
    expect(await s.auth.deleteAccount({ deleteContent: true })).toEqual({ ok: true, value: undefined });
    const del = calls.filter((c) => c.url.endsWith('/account'));
    expect(del.map((c) => c.init.method)).toEqual(['DELETE', 'DELETE', 'DELETE', 'DELETE', 'DELETE']);
    expect(JSON.parse(String(del[0]?.init.body))).toEqual({ deleteContent: false });
    expect(JSON.parse(String(del[4]?.init.body))).toEqual({ deleteContent: true });
    expect(h.listeners.filter((l) => !l.off)).toEqual([]);
    expect(h.signedOut).toBe(1);
    expect(last(seen)).toBeNull();
    un();
  });

  it('deleteAccount: `revoked` (the account is already gone) is success', async () => {
    const s = await signedIn();
    const seen: Array<Session | null> = [];
    s.auth.watchSession((x) => seen.push(x));
    await flush();
    answers.push(() => json({ code: 'revoked' }, 401));
    expect(await s.auth.deleteAccount({ deleteContent: false })).toEqual({ ok: true, value: undefined });
    expect(h.signedOut).toBe(1);
    expect(last(seen)).toBeNull();
  });

  it('privacy notice: getPrivacyAck is GET /profile/privacy, acknowledgePrivacy is POST /profile/privacy with the version; both unwrap the answer; an answer with an extra field is malformed (STORY-079)', async () => {
    const s = await signedIn();
    answers.push(() => json({ ack: null }));
    expect(await s.auth.getPrivacyAck()).toEqual({ ok: true, value: null });
    expect(last(calls)!.init.method).toBe('GET');
    expect(last(calls)!.url).toBe('https://api.example.test/v1/futsal/profile/privacy');
    answers.push(() => json({ ack: { version: 1, at: 1_700_000_000_000 } }));
    expect(await s.auth.getPrivacyAck()).toEqual({ ok: true, value: { version: 1, at: 1_700_000_000_000 } });
    answers.push(() => json({ ack: { version: 2, at: 5 } }));
    expect(await s.auth.acknowledgePrivacy(2)).toEqual({ ok: true, value: { version: 2, at: 5 } });
    expect(last(calls)!.init.method).toBe('POST');
    expect(last(calls)!.url).toBe('https://api.example.test/v1/futsal/profile/privacy');
    expect(JSON.parse(String(last(calls)!.init.body))).toEqual({ version: 2 });
    answers.push(() => json({ ack: null, extra: 1 }));
    const bad = await s.auth.getPrivacyAck();
    expect(bad.ok).toBe(false);
    answers.push(() => json({ code: 'unavailable' }, 503));
    expect((await s.auth.getPrivacyAck()).ok).toBe(false);
    answers.push(() => json({ code: 'invalid' }, 400));
    expect(await s.auth.acknowledgePrivacy(2)).toEqual({ ok: false, error: { code: 'invalid' } });
  });

  it('profile update is PATCH /profile and the session is announced with the new profile', async () => {
    const s = await signedIn();
    const seen: Array<Session | null> = [];
    s.auth.watchSession((x) => seen.push(x));
    await flush();
    answers.push(() => json({ uid: ME, displayName: 'Anna', language: 'uk' }));
    const r = await s.auth.updateProfile({ displayName: 'Anna', language: 'uk' });
    expect(r.ok).toBe(true);
    expect(last(calls)!.init.method).toBe('PATCH');
    expect(last(calls)!.url).toBe('https://api.example.test/v1/futsal/profile');
    expect(last(seen)?.profile.displayName).toBe('Anna');
  });
});

const T = `apps/futsal/teams/${TEAM}`;
const tacticDoc = (over: Record<string, unknown> = {}) => ({ ...TACTIC, teamId: TEAM, ...over });

describe('reads: the exact queries the rules accept', () => {
  it('tactics, both lists: one query for shared (visibility == team), one for my drafts (authorUid == me and private), never one query for both', async () => {
    const s = await signedIn();
    const got: unknown[] = [];
    s.tactics.watchTactics(TEAM, {}, (v) => got.push(v), () => undefined);
    await flush();
    const qs = live(`${T}/tactics`, 'query');
    expect(qs.map((l) => l.ref.constraints)).toEqual([
      [{ where: ['visibility', '==', 'team'] }],
      [{ where: ['authorUid', '==', ME] }, { where: ['visibility', '==', 'private'] }],
    ]);
    // each query has no orderBy and no array-contains: nothing that needs a composite index
    expect(JSON.stringify(qs.map((l) => l.ref.constraints))).not.toMatch(/orderBy|array-contains/);
    qs[0]!.next(qSnap([{ id: 'a', data: tacticDoc({ title: 'Old', updatedAt: 10 }) }, { id: 'b', data: tacticDoc({ title: 'New', updatedAt: 30 }) }]));
    expect(got).toEqual([]); // waits for the other query
    qs[1]!.next(qSnap([{ id: 'c', data: tacticDoc({ title: 'Draft', visibility: 'private', authorUid: ME, updatedAt: 20 }) }]));
    expect((got[0] as Array<{ id: string }>).map((t) => t.id)).toEqual(['b', 'c', 'a']); // newest first
  });

  it('tactics: filter visibility team asks only the shared query, private only my drafts; the tag filter runs here (normalised)', async () => {
    const s = await signedIn();
    s.tactics.watchTactics(TEAM, { visibility: 'team', tag: ' Corner ' }, () => undefined, () => undefined);
    s.tactics.watchTactics(TEAM, { visibility: 'private' }, () => undefined, () => undefined);
    await flush();
    const qs = live(`${T}/tactics`, 'query');
    expect(qs).toHaveLength(2);
    expect(qs[0]!.ref.constraints).toEqual([{ where: ['visibility', '==', 'team'] }]);
    expect(qs[1]!.ref.constraints).toEqual([{ where: ['authorUid', '==', ME] }, { where: ['visibility', '==', 'private'] }]);
    const got: Array<Array<{ id: string }>> = [];
    s.tactics.watchTactics(TEAM, { visibility: 'team', tag: 'Corner' }, (v) => got.push(v as never), () => undefined);
    await flush();
    live(`${T}/tactics`, 'query')[2]!.next(qSnap([{ id: 'a', data: tacticDoc({ tags: ['corner'] }) }, { id: 'b', data: tacticDoc({ tags: ['press'] }) }]));
    expect(got[0]!.map((t) => t.id)).toEqual(['a']);
  });

  it('tactics: documents are projected field by field (no Telegram id, no raw extras, no content), a document that does not fit the contract is dropped', async () => {
    const s = await signedIn();
    const got: unknown[] = [];
    s.tactics.watchTactics(TEAM, { visibility: 'team' }, (v) => got.push(v), () => undefined);
    await flush();
    live(`${T}/tactics`, 'query')[0]!.next(
      qSnap([
        { id: 'ok', data: tacticDoc({ telegramId: 987654321, username: 'secret_name', createdAt: 5, content: tacticContent }) },
        { id: 'broken', data: tacticDoc({ visibility: 'public' }) },
        { id: 'noteam', data: { title: 'x' } },
      ]),
    );
    const text = JSON.stringify(got);
    expect(text).not.toMatch(/987654321|secret_name|telegram|username|createdAt|content/);
    expect((got[0] as Array<{ id: string }>).map((t) => t.id)).toEqual(['ok']);
    expect(Object.keys((got[0] as object[])[0]!).sort()).toEqual(['authorUid', 'id', 'preview', 'stepCount', 'tags', 'teamId', 'title', 'updatedAt', 'version', 'visibility']);
  });

  it('members: where revokedAt == null on the member collection; sorted by join date; the Telegram id never passes', async () => {
    const s = await signedIn();
    const got: unknown[] = [];
    s.teams.watchMembers(TEAM, (v) => got.push(v), () => undefined);
    await flush();
    const q = find(`${T}/members`, 'query');
    expect(q.ref.constraints).toEqual([{ where: ['revokedAt', '==', null] }]);
    q.next(
      qSnap([
        { id: OTHER, data: { uid: OTHER, role: 'teamAdmin', displayName: 'Coach', joinedAt: 5, revokedAt: null, telegramId: 111222333, cleanupPending: false } },
        { id: ME, data: { uid: ME, role: 'player', displayName: 'Ann', joinedAt: 2, revokedAt: null, username: 'ann_tg' } },
      ]),
    );
    expect(got[0]).toEqual([
      { uid: ME, role: 'player', displayName: 'Ann', joinedAt: 2 },
      { uid: OTHER, role: 'teamAdmin', displayName: 'Coach', joinedAt: 5 },
    ]);
    expect(JSON.stringify(got)).not.toMatch(/111222333|ann_tg|revokedAt|cleanupPending/);
  });

  it('a snapshot answered from the local cache only (possibly a partial list) is not shown; the server answer is', async () => {
    const s = await signedIn();
    const got: unknown[] = [];
    s.teams.watchMembers(TEAM, (v) => got.push(v), () => undefined);
    await flush();
    const q = find(`${T}/members`, 'query');
    const one = { id: ME, data: { uid: ME, role: 'player', displayName: 'Ann', joinedAt: 2, revokedAt: null } };
    q.next({ ...qSnap([one]), metadata: { fromCache: true } });
    expect(got).toEqual([]);
    q.next({ ...qSnap([one]), metadata: { fromCache: false } });
    expect(got).toHaveLength(1);
  });

  it('every listener asks for metadata changes (a fromCache true to false flip with equal data is the first server answer)', async () => {
    const s = await signedIn();
    s.teams.watchMembers(TEAM, () => undefined, () => undefined);
    s.tactics.watchTactics(TEAM, {}, () => undefined, () => undefined);
    s.comments.watchComments(TEAM, 'tac1', () => undefined, () => undefined);
    await flush();
    expect(h.listeners.length).toBeGreaterThan(4);
    expect(h.listeners.every((l) => l.options?.includeMetadataChanges === true)).toBe(true);
  });

  it('comments: orderBy createdAt asc on the comments collection, no where; the parent tactic is watched too', async () => {
    const s = await signedIn();
    const got: unknown[] = [];
    s.comments.watchComments(TEAM, 'tac1', (v) => got.push(v), () => undefined);
    await flush();
    const q = find(`${T}/tactics/tac1/comments`, 'query');
    expect(q.ref.constraints).toEqual([{ orderBy: ['createdAt', 'asc'] }]);
    q.next(qSnap([{ id: 'c1', data: { ...COMMENT, tacticId: 'tac1', authorUid: null, body: 'Hi', telegramId: 5 } }]));
    expect(got[0]).toEqual([{ id: 'c1', tacticId: 'tac1', authorUid: null, body: 'Hi', createdAt: COMMENT.createdAt, version: 1 }]);
    // an edited comment carries its version and the time of the edit; a comment stored before editing has neither (version 1)
    q.next(qSnap([{ id: 'c2', data: { ...COMMENT, tacticId: 'tac1', body: 'Hi again', version: 3, editedAt: 1_700_000_500_000 } }]));
    expect(got[1]).toEqual([{ id: 'c2', tacticId: 'tac1', authorUid: COMMENT.authorUid, body: 'Hi again', createdAt: COMMENT.createdAt, version: 3, editedAt: 1_700_000_500_000 }]);
    expect(find(`${T}/tactics/tac1`, 'doc')).toBeTruthy();
  });

  it('comments: the tactic is made private or deleted while the thread is open: the thread is torn down with forbidden', async () => {
    const s = await signedIn();
    const errs: string[] = [];
    s.comments.watchComments(TEAM, 'tac1', () => undefined, (e) => errs.push(e.code));
    await flush();
    find(`${T}/tactics/tac1`, 'doc').next(docSnap('tac1', tacticDoc({ visibility: 'private' })));
    expect(errs).toEqual(['forbidden']);
    expect(live(`${T}/tactics/tac1/comments`)).toEqual([]);
    expect(live(`${T}/tactics/tac1`)).toEqual([]);
  });

  it('teams of a member: one document listener per team id of the session (by id, no list query); a closing or unreadable team leaves the list', async () => {
    const s = await signedIn({ ...SESSION, teamIds: [TEAM, 'team_beta'] });
    const got: Array<Array<{ id: string }>> = [];
    s.teams.watchTeams((v) => got.push(v as never), () => undefined);
    await flush();
    expect(live('apps/futsal/teams', 'collection')).toEqual([]);
    const a = find(T, 'doc');
    const b = find('apps/futsal/teams/team_beta', 'doc');
    const doc = (id: string, name: string, status = 'active') => docSnap(id, { id, name, status, memberCount: 2, teamAdmins: [{ uid: OTHER, displayName: 'Coach', telegramId: 1 }], createdAt: 1 });
    a.next(doc(TEAM, 'Alpha'));
    expect(got).toEqual([]);
    b.next(doc('team_beta', 'Beta'));
    expect(got[0]!.map((t) => t.id)).toEqual([TEAM, 'team_beta']);
    expect(JSON.stringify(got)).not.toMatch(/telegramId|createdAt/);
    b.next(doc('team_beta', 'Beta', 'deleting'));
    expect(last(got)!.map((t) => t.id)).toEqual([TEAM]);
    a.error({ code: 'permission-denied' });
    expect(last(got)).toEqual([]);
  });

  it('teams of the Admin: the collection listener; his own teams are not read by id', async () => {
    const s = await signedIn({ ...SESSION, isAdmin: true, teamIds: [] });
    const got: Array<Array<{ id: string }>> = [];
    s.teams.watchTeams((v) => got.push(v as never), () => undefined);
    await flush();
    const l = find('apps/futsal/teams', 'collection');
    l.next(
      qSnap([
        { id: 'b', data: { name: 'B', status: 'active', memberCount: 1, teamAdmins: [], createdAt: 2 } },
        { id: 'a', data: { name: 'A', status: 'deleting', memberCount: 0, teamAdmins: [], createdAt: 1 } },
      ]),
    );
    expect(got[0]!.map((t) => t.id)).toEqual(['a', 'b']);
  });

  it('getTactic reads one document; absent and refused are both not_found; a good one is projected with its content', async () => {
    const s = await signedIn();
    h.getDocResult = docSnap('tac1', tacticDoc({ id: 'tac1', telegramId: 5 }));
    const ok = await s.tactics.getTactic(TEAM, 'tac1');
    expect(ok.ok && ok.value.content).toEqual(tacticContent);
    expect(JSON.stringify(ok)).not.toMatch(/telegramId/);
    h.getDocResult = docSnap('x', null);
    expect(await s.tactics.getTactic(TEAM, 'x')).toEqual({ ok: false, error: { code: 'not_found' } });
    h.getDocError = { code: 'permission-denied' };
    expect(await s.tactics.getTactic(TEAM, 'x')).toEqual({ ok: false, error: { code: 'not_found' } });
    h.getDocError = { code: 'unavailable' };
    expect(await s.tactics.getTactic(TEAM, 'x')).toMatchObject({ ok: false, error: { code: 'invalid' } });
  });
});

describe('revocation and errors', () => {
  const watchAll = async (s: Services, team = TEAM) => {
    const errs: string[] = [];
    const e = (tag: string) => (x: { code: string }) => errs.push(`${tag}:${x.code}`);
    s.tactics.watchTactics(team, {}, () => undefined, e('tactics'));
    s.comments.watchComments(team, 'tac1', () => undefined, e('comments'));
    s.teams.watchMembers(team, () => undefined, e('members'));
    await flush();
    return errs;
  };

  it('N9 my member document gets a revokedAt: every listener of THAT team is torn down and reports forbidden; one guard serves all of them', async () => {
    const s = await signedIn({ ...SESSION, teamIds: [TEAM, 'team_beta'] });
    const errs = await watchAll(s);
    const otherErrs = await watchAll(s, 'team_beta');
    expect(live(`${T}/members/${ME}`, 'doc')).toHaveLength(1);
    expect(live(T, 'doc')).toHaveLength(1);
    find(`${T}/members/${ME}`, 'doc').next(docSnap(ME, { uid: ME, role: 'player', displayName: 'Ann', joinedAt: 1, revokedAt: 123 }));
    expect(errs.sort()).toEqual(['comments:forbidden', 'members:forbidden', 'tactics:forbidden']);
    expect(live(`${T}/tactics`).concat(live(`${T}/members`), live(`${T}/tactics/tac1/comments`), live(`${T}/members/${ME}`), live(T))).toEqual([]);
    expect(otherErrs).toEqual([]);
    expect(live('apps/futsal/teams/team_beta/tactics', 'query')).toHaveLength(2);
  });

  it('N9 the member document is deleted, becomes unreadable, or the team is closing: same teardown', async () => {
    for (const trigger of [
      (g: { m: Listener; t: Listener }) => g.m.next(docSnap(ME, null)),
      (g: { m: Listener; t: Listener }) => g.m.error({ code: 'permission-denied' }),
      (g: { m: Listener; t: Listener }) => g.t.next(docSnap(TEAM, { status: 'deleting' })),
      (g: { m: Listener; t: Listener }) => g.t.error({ code: 'permission-denied' }),
    ]) {
      h.listeners.length = 0;
      const s = await signedIn();
      const errs = await watchAll(s);
      answers.push(() => json({ ...SESSION, teamIds: [] })); // the session is read again after a revocation
      trigger({ m: find(`${T}/members/${ME}`, 'doc'), t: find(T, 'doc') });
      expect(errs.sort()).toEqual(['comments:forbidden', 'members:forbidden', 'tactics:forbidden']);
      expect(h.listeners.filter((l) => !l.off && l.ref.path.startsWith(T))).toEqual([]);
      await flush();
      expect(last(calls)!.url).toMatch(/\/session$/);
      expect(live(`apps/futsal/users/${ME}`, 'doc')).toHaveLength(1); // the mirror listener was started afresh
      calls = [];
    }
  });

  it('an unrelated change of the guard documents keeps everything running; the Admin who is no member needs no member guard for the member list', async () => {
    const s = await signedIn();
    const errs = await watchAll(s);
    find(`${T}/members/${ME}`, 'doc').next(docSnap(ME, { revokedAt: null, role: 'teamAdmin' }));
    find(T, 'doc').next(docSnap(TEAM, { status: 'active', name: 'Renamed' }));
    expect(errs).toEqual([]);
    h.listeners.length = 0;
    const admin = await signedIn({ uid: ME, profile: SESSION.profile, isAdmin: true, teamIds: [] });
    admin.teams.watchMembers('team_other', () => undefined, () => undefined);
    await flush();
    expect(live('apps/futsal/teams/team_other/members/' + ME)).toEqual([]);
    expect(live('apps/futsal/teams/team_other/members', 'query')).toHaveLength(1);
  });

  it('a refused query (permission-denied) reports forbidden once and ends that watch only; other errors are invalid', async () => {
    const s = await signedIn();
    const a: string[] = [];
    const b: string[] = [];
    s.tactics.watchTactics(TEAM, { visibility: 'team' }, () => undefined, (e) => a.push(e.code));
    s.teams.watchMembers(TEAM, () => undefined, (e) => b.push(e.code));
    await flush();
    find(`${T}/tactics`, 'query').error({ code: 'permission-denied' });
    expect(a).toEqual(['forbidden']);
    expect(live(`${T}/tactics`)).toEqual([]);
    expect(b).toEqual([]);
    find(`${T}/members`, 'query').error({ code: 'internal' });
    expect(b).toEqual(['invalid']);
  });

  it('unsubscribe removes the Firestore listeners and the guard once nobody uses it', async () => {
    const s = await signedIn();
    const u1 = s.tactics.watchTactics(TEAM, {}, () => undefined, () => undefined);
    const u2 = s.comments.watchComments(TEAM, 'tac1', () => undefined, () => undefined);
    await flush();
    u1();
    expect(live(`${T}/tactics`)).toEqual([]);
    expect(live(`${T}/members/${ME}`)).toHaveLength(1); // still guarding the comments
    u2();
    u2();
    expect(h.listeners.filter((l) => !l.off && l.ref.path.startsWith(T))).toEqual([]);
  });

  it('signed out: a watch fails with forbidden and starts no listener', async () => {
    const s = await boot();
    const errs: string[] = [];
    s.tactics.watchTactics(TEAM, {}, () => undefined, (e) => errs.push(e.code));
    await flush();
    expect(errs).toEqual(['forbidden']);
    expect(h.listeners).toEqual([]);
  });

  it('a Firebase module that fails to load ends the watch with invalid and can be retried', async () => {
    const s = await boot();
    const errs: string[] = [];
    h.failFs = true;
    s.tactics.watchTactics(TEAM, {}, () => undefined, (e) => errs.push(e.code));
    await flush();
    expect(errs).toEqual(['invalid']);
    // the failed load is not remembered: the same client works once the chunk can be fetched
    h.failFs = false;
    vi.resetModules();
    h.currentUid = ME;
    answers.push(() => json(SESSION));
    s.auth.watchSession(() => undefined);
    await flush();
    expect(calls).toHaveLength(1);
  });
});

describe('invitations (closed to clients by the rules: read through the API)', () => {
  it('lists through GET /teams/:id/invitations, repeats on a timer, refreshes after an own create, stops on unsubscribe', async () => {
    const s = await signedIn();
    vi.useFakeTimers();
    const inv = { id: 'inv1', teamId: TEAM, role: 'player', createdBy: OTHER, createdAt: 1, expiresAt: 2, status: 'pending' };
    answers.push(() => json([inv]), () => json([inv]), () => json([inv, { ...inv, id: 'inv2' }]), () => json([]));
    const got: unknown[][] = [];
    const un = s.teams.watchInvitations(TEAM, (v) => got.push([...v]), () => undefined);
    await vi.advanceTimersByTimeAsync(10);
    expect(got).toHaveLength(1);
    expect(last(calls)!.url).toMatch(/\/teams\/team_alpha\/invitations$/);
    await vi.advanceTimersByTimeAsync(15_100);
    expect(calls.filter((c) => c.url.endsWith('/invitations'))).toHaveLength(2);
    expect(got).toHaveLength(1); // unchanged answer is not repeated
    answers.unshift(() => json({ invitation: { ...inv, id: 'inv2' }, token: 't'.repeat(32) }));
    await s.teams.createInvitation(TEAM, { role: 'player' });
    await vi.advanceTimersByTimeAsync(10);
    expect(got).toHaveLength(2);
    un();
    const n = calls.length;
    await vi.advanceTimersByTimeAsync(60_000);
    expect(calls).toHaveLength(n);
  });

  it('polling pauses while the tab is hidden, reads once on return, and stops with the watch and on logout', async () => {
    const s = await signedIn();
    vi.useFakeTimers();
    const doc = Object.assign(new EventTarget(), { hidden: false });
    vi.stubGlobal('document', doc);
    const setHidden = (v: boolean): void => {
      doc.hidden = v;
      doc.dispatchEvent(new Event('visibilitychange'));
    };
    const inv = { id: 'inv1', teamId: TEAM, role: 'player', createdBy: OTHER, createdAt: 1, expiresAt: 2, status: 'pending' };
    for (let i = 0; i < 12; i++) answers.push(() => json([inv]));
    const count = (): number => calls.filter((c) => c.url.endsWith('/invitations')).length;
    const un = s.teams.watchInvitations(TEAM, () => undefined, () => undefined);
    await vi.advanceTimersByTimeAsync(10);
    expect(count()).toBe(1);
    setHidden(true);
    await vi.advanceTimersByTimeAsync(120_000);
    expect(count()).toBe(1); // nothing while hidden
    setHidden(false);
    await vi.advanceTimersByTimeAsync(10);
    expect(count()).toBe(2); // one read on return
    await vi.advanceTimersByTimeAsync(15_100);
    expect(count()).toBe(3); // and the timer runs again
    setHidden(true); // hidden while a read is the last thing: no new timer
    await vi.advanceTimersByTimeAsync(60_000);
    expect(count()).toBe(3);
    un();
    setHidden(false);
    await vi.advanceTimersByTimeAsync(60_000);
    expect(count()).toBe(3); // stopped: no listener left, no read
    vi.unstubAllGlobals();
  });

  it('a refusal ends the watch with forbidden (not_found is reported as forbidden, like the rules would)', async () => {
    const s = await signedIn();
    answers.push(() => json({ code: 'not_found' }, 404));
    const errs: string[] = [];
    s.teams.watchInvitations(TEAM, () => undefined, (e) => errs.push(e.code));
    await flush();
    expect(errs).toEqual(['forbidden']);
  });
});

describe('session expiry signal (STORY-042)', () => {
  const marker = (on: boolean): void => {
    const m = new Map<string, string>(on ? [['futsal.session', '1']] : []);
    vi.stubGlobal('window', { localStorage: { getItem: (k: string) => m.get(k) ?? null, setItem: () => undefined, removeItem: () => undefined } });
  };
  const watch = async (s: Services): Promise<boolean[]> => {
    const seen: boolean[] = [];
    s.auth.watchExpiry((e) => seen.push(e));
    await flush();
    return seen;
  };

  it('a call refused with forbidden AND a session check that also says forbidden: the signal; the person stays signed in (state untouched)', async () => {
    const s = await signedIn();
    const expired = await watch(s);
    const sessions: Array<Session | null> = [];
    s.auth.watchSession((x) => sessions.push(x));
    answers.push(() => json({ code: 'forbidden' }, 401));
    answers.push(() => json({ code: 'forbidden' }, 401)); // the check: the token no longer works
    await s.teams.createTeam('X');
    await flush();
    expect(expired).toEqual([true]);
    expect(h.signedOut).toBe(0);
    expect(sessions.filter((x) => x === null)).toEqual([]);
  });

  it('revoked (deleted account) on a call and on the check raises it too', async () => {
    const s = await signedIn();
    const expired = await watch(s);
    answers.push(() => json({ code: 'revoked' }, 403));
    answers.push(() => json({ code: 'revoked' }, 403));
    await s.teams.createTeam('X');
    await flush();
    expect(expired).toEqual([true]);
  });

  it('a plain permission refusal (forbidden on the call, the session still fine) does not raise it', async () => {
    const s = await signedIn();
    const expired = await watch(s);
    answers.push(() => json({ code: 'forbidden' }, 403));
    answers.push(() => json(SESSION));
    await s.teams.createTeam('X');
    await flush();
    expect(calls.map((c) => c.url.split('/v1/futsal')[1])).toEqual(['/session', '/teams', '/session']);
    expect(expired).toEqual([]);
  });

  it('a removed member answered revoked on a team write (the session is fine) does not raise it', async () => {
    const s = await signedIn();
    const expired = await watch(s);
    answers.push(() => json({ code: 'revoked' }, 403));
    answers.push(() => json(SESSION));
    await s.tactics.saveTactic(TEAM, { title: 'T', tags: [], visibility: 'private', content: tacticContent }, 'k'.repeat(16));
    await flush();
    expect(expired).toEqual([]);
  });

  it('a network error, a timeout or a 5xx on the call or on the check never raises it', async () => {
    const s = await signedIn();
    const expired = await watch(s);
    answers.push(() => json({ code: 'invalid' }, 503));
    await s.teams.createTeam('X');
    answers.push(() => json({ code: 'forbidden' }, 403));
    answers.push(() => json({}, 502)); // the check cannot be made: not an expiry
    await s.teams.createTeam('X');
    answers.push(() => json({ code: 'forbidden' }, 403));
    answers.push(() => {
      throw new TypeError('network down');
    });
    await s.teams.createTeam('X');
    await flush();
    expect(expired).toEqual([]);
  });

  it('a guest (never signed in) makes no check and raises nothing', async () => {
    marker(false);
    const s = await boot();
    const expired = await watch(s);
    s.auth.watchSession(() => undefined);
    await flush();
    answers.push(() => json({ code: 'forbidden' }, 403));
    await s.teams.createTeam('X');
    await flush();
    expect(expired).toEqual([]);
    expect(calls.filter((c) => c.url.endsWith('/session'))).toEqual([]);
  });

  it('the SDK has no user although this device had a session (the marker): the refresh token is gone, the signal; the session is announced as null', async () => {
    marker(true);
    const s = await boot(); // currentUid null
    const expired = await watch(s);
    const sessions: Array<Session | null> = [];
    s.auth.watchSession((x) => sessions.push(x));
    await flush();
    expect(expired).toEqual([true]);
    expect(sessions).toEqual([null]);
  });

  it('no user and no marker is a guest; a deliberate logout never raises it, with the marker still set', async () => {
    marker(false);
    const g = await boot();
    expect(await watch(g)).toEqual([]);
    vi.resetModules();
    vi.doMock('firebase/app', mockApp);
    vi.doMock('firebase/auth', mockAuth);
    vi.doMock('firebase/firestore', mockFirestore);
    marker(true);
    const s = await signedIn();
    const expired = await watch(s);
    await s.auth.signOut();
    await flush();
    expect(expired).toEqual([]);
  });

  it('a deliberate logout and an account deletion clear the session marker BEFORE the SDK signs out, so another tab never takes the sign-out for an expiry', async () => {
    for (const how of ['logout', 'delete'] as const) {
      vi.resetModules();
      vi.doMock('firebase/app', mockApp);
      vi.doMock('firebase/auth', mockAuth);
      vi.doMock('firebase/firestore', mockFirestore);
      const m = new Map<string, string>([['futsal.session', '1']]);
      vi.stubGlobal('window', { localStorage: { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k) } });
      const s = await signedIn();
      let atSignOut: string | null | undefined;
      h.onSignOut = () => {
        atSignOut = m.get('futsal.session') ?? null; // what another tab would read the moment the SDK reports "no user"
      };
      if (how === 'logout') await s.auth.signOut();
      else {
        answers.push(() => json({}, 200));
        await s.auth.deleteAccount({ deleteContent: false });
      }
      expect(atSignOut, how).toBeNull();
      h.onSignOut = null;
    }
  });

  it('a new login clears the signal; a deliberate account deletion never raises it', async () => {
    const s = await signedIn();
    const expired = await watch(s);
    answers.push(() => json({ code: 'forbidden' }, 403));
    answers.push(() => json({ code: 'forbidden' }, 403));
    await s.teams.createTeam('X');
    await flush();
    expect(expired).toEqual([true]);
    answers.push(() => json({ customToken: 'custom-token-2', session: SESSION }));
    await s.auth.signInWithTelegram({ fields: { id: '1', hash: 'x' } });
    expect(expired).toEqual([true, false]);

    answers.push(() => json({}, 200));
    await s.auth.deleteAccount({ deleteContent: false });
    await flush();
    expect(expired).toEqual([true, false]);
  });
});
