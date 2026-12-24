import { err, ok } from '@/core/ports';
import { createEndWatch, fakeTokenExpiry, isEndAnswer } from '@/core/sessionEnd';
import type {
  AuthPort, CommentsApi, PrivacyAck, DevTools, Invitation, InvitationCreated, Member, OnData, OnError, Profile, ProfilePatch, Result, Services, Session,
  TacticsRepo, Tactic, TacticSummary, TeamsApi, Team, TacticComment, TelegramLoginPayload, Unsubscribe, AuditRecord,
} from '@/core/ports';
import type { FakeBackend } from './backend';
import { PERSONAS, personaById } from './personas';
import { paths } from '../../../backend/src/paths';
import { FakeTransport, watchRead } from './transport';

export const TOKEN_KEY = 'futsal.fake.token';
type Storage3 = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

export interface ClientOptions {
  /** Where this browser tab keeps its bearer token; default `window.sessionStorage` (null = memory only). */
  readonly storage?: Storage3 | null;
}

/**
 * One signed-in browser of the fake world: the four ports over the fake transport. Several clients may share one backend (unit
 * tests do that to check that removing a member errors HIS listeners and nobody else's).
 *
 * The bearer token lives in `sessionStorage` (`TOKEN_KEY`, this tab only). Logout removes it, ends every listener of this client and
 * announces `null`. The client keeps no copy of team data: every read is a live subscription that holds its value in the component
 * that asked.
 */
export function createFakeClient(backend: FakeBackend, opts: ClientOptions = {}): Services {
  const storage: Storage3 | null = opts.storage === undefined ? sessionOrNull() : opts.storage;
  let token: string | null = null;
  try {
    token = storage?.getItem(TOKEN_KEY) ?? null;
  } catch {
    token = null;
  }
  const http = new FakeTransport(backend, () => token);
  const stops = new Set<Unsubscribe>();
  const track = (u: Unsubscribe): Unsubscribe => {
    stops.add(u);
    return () => {
      stops.delete(u);
      u();
    };
  };
  const watch = <T,>(read: () => Promise<Result<T>>, onData: OnData<T>, onError: OnError): Unsubscribe => track(watchRead(backend, read, onData, onError));

  // ---- session
  const sessionWatchers = new Set<(s: Session | null) => void>();
  let session: Session | null = null;
  let ready = false;
  let lastSession = 'null';
  const announce = (s: Session | null): void => {
    session = s;
    lastSession = JSON.stringify(s);
    ready = true;
    for (const w of [...sessionWatchers]) w(s);
  };
  // ---- session end (STORY-042): the session ended unexpectedly; the person is NOT signed out, the screen stays and a banner asks him to sign in again.
  const expiryWatchers = new Set<(e: boolean) => void>();
  let expired = false;
  /** True while a deliberate sign-out or an account deletion runs: the answers of that moment are not an expiry. */
  let ending = false;
  const setExpired = (v: boolean): void => {
    if (expired === v) return;
    expired = v;
    for (const w of [...expiryWatchers]) w(v);
  };
  let expiryTimer: ReturnType<typeof setTimeout> | null = null;
  const scheduleExpiry = (): void => {
    if (expiryTimer !== null) clearTimeout(expiryTimer);
    expiryTimer = null;
    const exp = token === null ? null : fakeTokenExpiry(token);
    if (exp !== null) {
      // The token passed its expiry: look again then (the answer of the check is what raises the banner).
      expiryTimer = setTimeout(() => void refresh(), Math.min(Math.max(exp - backend.now(), 0) + 20, 2 ** 31 - 1));
      (expiryTimer as { unref?: () => void }).unref?.();
    }
  };
  const setToken = (t: string | null): void => {
    token = t;
    scheduleExpiry();
    try {
      if (t === null) storage?.removeItem(TOKEN_KEY);
      else storage?.setItem(TOKEN_KEY, t);
    } catch {
      /* the token lives as long as this page */
    }
  };
  const refresh = async (): Promise<void> => {
    if (token === null) return;
    const asked = token;
    const r = await http.call<Session>({ method: 'GET', path: '/session' });
    if (token !== asked) return; // signed out (or in again) while the answer was on its way: it is not about this session
    if (r.ok) {
      if (JSON.stringify(r.value) !== lastSession) announce(r.value);
    } else if (isEndAnswer(r.error) && !ending) {
      // An account that no longer exists or is disabled, or a token that expired: the session has ended. Nothing is signed out here (no half state,
      // no redirect): the banner asks the person to sign in again and the screen stays as it is.
      setExpired(true);
    }
  };
  // Whoever signed in follows the fake world: his own teams change when somebody removes him.
  backend.subscribe(() => void refresh());
  void (async () => {
    if (token === null) return announce(null);
    scheduleExpiry();
    const r = await http.call<Session>({ method: 'GET', path: '/session' });
    if (r.ok) announce(r.value);
    else if (isEndAnswer(r.error)) {
      // A reload with a token that no longer works: the person had a session on this tab, so he is told it has ended (the token stays until he signs in or out).
      setExpired(true);
      announce(null);
    } else {
      setToken(null);
      announce(null);
    }
  })();

  http.onResult = createEndWatch({
    check: () => http.call<Session>({ method: 'GET', path: '/session' }),
    raise: () => setExpired(true),
    active: () => token !== null && !ending,
  });

  const auth: AuthPort = {
    watchSession: (onSession) => {
      sessionWatchers.add(onSession);
      // Before the restore has finished `announce` reaches this watcher itself; afterwards it is told the current state at once.
      if (ready) queueMicrotask(() => sessionWatchers.has(onSession) && onSession(session));
      return () => void sessionWatchers.delete(onSession);
    },
    signInWithTelegram: async (payload: TelegramLoginPayload) => {
      const r = await http.call<{ customToken: string; session: Session }>({
        method: 'POST',
        path: '/auth/telegram',
        body: { fields: payload.fields, ...(payload.inviteToken !== undefined ? { inviteToken: payload.inviteToken } : {}) },
      });
      if (!r.ok) return r;
      setToken(r.value.customToken);
      setExpired(false);
      announce(r.value.session);
      return ok(r.value.session);
    },
    signOut: async () => {
      setToken(null);
      for (const s of [...stops]) s();
      stops.clear();
      setExpired(false);
      announce(null);
      return ok(undefined);
    },
    deleteAccount: async ({ deleteContent }) => {
      ending = true;
      try {
        const r = await http.call<unknown>({ method: 'DELETE', path: '/account', body: { deleteContent } });
        if (!r.ok && r.error.code !== 'revoked') return r as Result<never>; // `revoked`: the account is already gone, which is what was asked
        return await auth.signOut();
      } finally {
        ending = false;
      }
    },
    watchExpiry: (onExpired) => {
      expiryWatchers.add(onExpired);
      if (expired) queueMicrotask(() => expiryWatchers.has(onExpired) && expired && onExpired(true));
      return () => void expiryWatchers.delete(onExpired);
    },
    updateProfile: async (patch: ProfilePatch) => {
      const r = await http.call<Profile>({ method: 'PATCH', path: '/profile', body: patch });
      if (r.ok && session) announce({ ...session, profile: r.value });
      return r;
    },
    peekInvitation: (t) => http.call<{ teamName: string }>({ method: 'POST', path: '/invitations/peek', body: { token: t } }),
    acceptInvitation: async (t) => {
      const r = await http.call<{ teamId: string }>({ method: 'POST', path: '/invitations/accept', body: { token: t } });
      if (r.ok) await refresh();
      return r;
    },
    getPrivacyAck: async () => {
      // Test aid (fake builds only): the end-to-end suite switches the first-login notice off for every spec except its own, so that the
      // notice does not cover the screens the other specs test. Set by an init script before the page loads; no request is made.
      if (typeof window !== 'undefined' && (window as unknown as { __futsalFakeNoNotice?: boolean }).__futsalFakeNoNotice === true) return ok({ version: 1000, at: 0 });
      const r = await http.call<{ ack: PrivacyAck | null }>({ method: 'GET', path: '/profile/privacy' });
      return r.ok ? ok(r.value.ack) : r;
    },
    acknowledgePrivacy: async (version) => {
      const r = await http.call<{ ack: PrivacyAck }>({ method: 'POST', path: '/profile/privacy', body: { version } });
      return r.ok ? ok(r.value.ack) : r;
    },
  };

  // ---- teams
  const q = (teamId: string): string => `/teams/${encodeURIComponent(teamId)}`;
  const teams: TeamsApi = {
    watchTeams: (d, e) => watch(() => http.call<Team[]>({ method: 'GET', path: '/teams' }), d, e),
    watchMembers: (id, d, e) => watch(() => http.call<Member[]>({ method: 'GET', path: `${q(id)}/members` }), d, e),
    watchInvitations: (id, d, e) => watch(() => http.call<Invitation[]>({ method: 'GET', path: `${q(id)}/invitations` }), d, e),
    createTeam: (name, requestId) => http.call<Team>({ method: 'POST', path: '/teams', body: { name, ...(requestId !== undefined ? { requestId } : {}) } }),
    renameTeam: (id, name) => http.call<Team>({ method: 'PATCH', path: q(id), body: { name } }),
    deleteTeam: async (id, confirmName) => settle(await http.call<unknown>({ method: 'DELETE', path: q(id), body: { confirmName } }), refresh),
    createInvitation: (id, input) => http.call<InvitationCreated>({ method: 'POST', path: `${q(id)}/invitations`, body: input }),
    revokeInvitation: async (id, inv) => settle(await http.call<unknown>({ method: 'DELETE', path: `${q(id)}/invitations/${encodeURIComponent(inv)}` })),
    promote: (id, uid) => http.call<Member>({ method: 'POST', path: `${q(id)}/members/${encodeURIComponent(uid)}/promote` }),
    demote: (id, uid) => http.call<Member>({ method: 'POST', path: `${q(id)}/members/${encodeURIComponent(uid)}/demote` }),
    leaveTeam: async (id) => settle(await http.call<unknown>({ method: 'POST', path: `${q(id)}/leave` }), refresh),
    removeMember: async (id, uid) => settle(await http.call<unknown>({ method: 'DELETE', path: `${q(id)}/members/${encodeURIComponent(uid)}` })),
    listAudit: (id) => http.call<AuditRecord[]>({ method: 'GET', path: `${q(id)}/audit` }),
  };

  // ---- tactics and comments
  const tactics: TacticsRepo = {
    watchTactics: (id, f, d, e) =>
      watch(() => http.call<TacticSummary[]>({ method: 'GET', path: `${q(id)}/tactics`, query: { visibility: f.visibility, tag: f.tag } }), d, e),
    getTactic: (id, tid) => http.call<Tactic>({ method: 'GET', path: `${q(id)}/tactics/${encodeURIComponent(tid)}` }),
    saveTactic: (id, input, requestId) => http.call<Tactic>({ method: 'POST', path: `${q(id)}/tactics`, body: requestId !== undefined ? { ...input, requestId } : input }),
    updateTactic: (id, tid, input, expectedVersion) => http.call<Tactic>({ method: 'PATCH', path: `${q(id)}/tactics/${encodeURIComponent(tid)}`, body: { input, expectedVersion } }),
    deleteTactic: async (id, tid) => settle(await http.call<unknown>({ method: 'DELETE', path: `${q(id)}/tactics/${encodeURIComponent(tid)}` })),
  };
  const comments: CommentsApi = {
    watchComments: (id, tid, d, e) => watch(() => http.call<TacticComment[]>({ method: 'GET', path: `${q(id)}/tactics/${encodeURIComponent(tid)}/comments` }), d, e),
    addComment: (id, tid, body) => http.call<TacticComment>({ method: 'POST', path: `${q(id)}/tactics/${encodeURIComponent(tid)}/comments`, body: { body } }),
    updateComment: (id, tid, cid, body, expectedVersion) => http.call<TacticComment>({ method: 'PATCH', path: `${q(id)}/tactics/${encodeURIComponent(tid)}/comments/${encodeURIComponent(cid)}`, body: { body, expectedVersion } }),
    deleteComment: async (id, tid, cid) => settle(await http.call<unknown>({ method: 'DELETE', path: `${q(id)}/tactics/${encodeURIComponent(tid)}/comments/${encodeURIComponent(cid)}` })),
  };

  // ---- local test login (fake builds only)
  const dev: DevTools = {
    personas: () => PERSONAS.map(({ id, displayName, kind }) => ({ id, displayName, kind })),
    loginPayload: async (id, inviteToken) => {
      const p = personaById(id);
      if (!p) throw new Error('unknown persona');
      return { fields: await backend.signedPayload(p), ...(inviteToken !== undefined ? { inviteToken } : {}) };
    },
    teams: async () => (await backend.store.query('apps/futsal/teams', { orderBy: { field: 'createdAt' } })).map((d) => ({ id: String(d.data['id']), name: String(d.data['name']) })),
    createInvitationLink: async (id, teamId, role) => {
      const uid = await backend.uidOf(id);
      if (!uid) return err('forbidden');
      const r = await backend.call<InvitationCreated>(uid, 'invitations.create', { params: { teamId }, body: { role } });
      return r.ok ? ok(`/join#${r.value.token}`) : r;
    },
  };

  // Test aid for the end-to-end suite (STORY-141): lets a test lose the answer of the next save, team creation or comment edit. Fake builds only (this file
  // is part of the fake chunk, never of the off or real build: `tests/unit/realBuild.test.ts` forbids it there); nothing here runs unless a test calls it.
  if (typeof window !== 'undefined') {
    (window as unknown as { __futsalFake?: unknown }).__futsalFake = {
      /** How many requests this client has made to the fake backend (the guest must make none). */
      requestCount: (): number => http.count,
      /** Moves the fake world's clock forward (tokens and invitations expire); signed-in clients look at their session again. */
      advanceClock: (ms: number): void => backend.advanceClock(ms),
      /** Runs a route as a persona of the fake world (the test makes invitations, revokes, deletes teams, uses a link) without touching this client's session. */
      callAs: async (persona: string, routeId: string, params: Record<string, string> = {}, body: unknown = {}): Promise<{ ok: boolean; value?: unknown; code?: string }> => {
        const uid = await backend.uidOf(persona);
        if (!uid) return { ok: false, code: 'no-account' };
        const r = await backend.call<unknown>(uid, routeId, { params, body });
        return r.ok ? { ok: true, value: r.value } : { ok: false, code: r.error.code };
      },
      /** Deletes the signed-in person's account on the server as if it was done from another device; this client is not told. */
      deleteMyAccountElsewhere: async (): Promise<void> => {
        if (session) await backend.call(session.uid, 'account.delete', { body: { deleteContent: false } });
      },
      /** Removes the signed-in person's acknowledgement from the fake world (as if he never saw the notice). */
      forgetPrivacyAck: async (): Promise<void> => {
        if (!session) return;
        const path = paths.user(session.uid);
        const doc = await backend.store.get(path);
        if (!doc) return;
        const rest = Object.fromEntries(Object.entries(doc).filter(([k]) => k !== 'privacyAck'));
        await backend.store.set(path, rest);
        await backend.persist();
      },
      loseNextAnswer: (what: 'tactics.save' | 'tactics.update' | 'teams.create' | 'teams.rename' | 'comments.update' | 'account.delete' | 'privacy.read' | 'privacy.ack' | 'invitations.peek' | 'teams.delete.unavailable'): void =>
        what === 'teams.delete.unavailable'
          ? http.loseNextAnswer('DELETE', /^\/teams\/[^/]+$/, 'unavailable')
          : what === 'account.delete'
          ? http.loseNextAnswer('DELETE', /^\/account$/)
          : what === 'invitations.peek'
            ? http.loseNextAnswer('POST', /^\/invitations\/peek$/)
          : what === 'privacy.read'
            ? http.loseNextAnswer('GET', /^\/profile\/privacy$/)
            : what === 'privacy.ack'
              ? http.loseNextAnswer('POST', /^\/profile\/privacy$/)
              : what === 'tactics.update'
            ? http.loseNextAnswer('PATCH', /^\/teams\/[^/]+\/tactics\/[^/]+$/)
            : what === 'teams.rename'
            ? http.loseNextAnswer('PATCH', /^\/teams\/[^/]+$/)
            : what === 'comments.update'
            ? http.loseNextAnswer('PATCH', /^\/teams\/[^/]+\/tactics\/[^/]+\/comments\/[^/]+$/)
            : http.loseNextAnswer('POST', what === 'teams.create' ? /^\/teams$/ : /^\/teams\/[^/]+\/tactics$/),
    };
  }

  return { auth, teams, tactics, comments, dev };
}

async function settle(r: Result<unknown>, after?: () => Promise<void>): Promise<Result<void>> {
  if (!r.ok) return r;
  await after?.();
  return ok(undefined);
}

function sessionOrNull(): Storage3 | null {
  try {
    return window.sessionStorage;
  } catch {
    return null;
  }
}
