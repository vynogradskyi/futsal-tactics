import { err, ok } from '@/core/ports';
import type {
  ApiErrorCode, AuditRecord, AuthPort, CommentsApi, Invitation, InvitationCreated, Member, OnData, OnError, PrivacyAck, Profile, ProfilePatch, Result,
  Services, Session, Tactic, TacticComment, TacticListFilter, TacticsRepo, TacticSummary, Team, TeamsApi, TelegramLoginPayload, Unsubscribe,
} from '@/core/ports';
import { createEndWatch, isEndAnswer } from '@/core/sessionEnd';
import { normalizeTags } from '@/core/teams';
import { clearSessionMarker, hasSessionMarker } from '../sessionMarker';
import { list, projectComment, projectMember, projectMirror, projectSummary, projectTactic, projectTeam } from './projection';
import type { Sdk } from './sdk';
import { TransportFailure } from './transport';
import type { Transport } from './transport';

/**
 * The real adapters: the four ports over Firebase Auth, Firestore listeners (reads) and `platform-api` (every write, login, session).
 * DISABLED until the owner approves PP-1, PP-3 and PP-6: nothing selects this unless a `real` build has every `VITE_FIREBASE_*`
 * variable (docs/08 section 17). It talks to the platform only; never to a project of this repository's own.
 *
 * Reads use EXACTLY the queries the rules accept (backend/firestore.rules, docs/08 12a and 16.2):
 *   tactics   shared: `where visibility == 'team'`; own drafts: `where authorUid == <me>` (+ `visibility == 'private'`), never one query for both
 *   members   `where revokedAt == null`
 *   comments  `orderBy createdAt`, no filter (the parent tactic's rule proves it)
 *   teams     a member reads each of his teams BY ID (ids from the session); the Admin lists the collection
 * No query has an `orderBy` next to a `where` and none uses `array-contains`: sorting and tag filtering happen here, so no composite
 * index is needed (docs/08 section 17.3). Documents are projected field by field (`projection.ts`).
 *
 * Revocation (N9): an open listener is not cut when only the membership document changes (emulator finding, docs/08 12a). So every
 * team-scoped read also holds a guard on the person's own member document and the team document; when either disappears or turns
 * unreadable, ALL listeners of that team are torn down and report `forbidden`.
 */

const ROOT = 'apps/futsal';
const INVITATION_POLL_MS = 15_000;
const doc = (): Document | undefined => (typeof document === 'undefined' ? undefined : document);
const hidden = (): boolean => doc()?.hidden === true;

export interface Deps {
  /** Loads Firebase (first call only) and returns the handles; a failed load may be tried again. */
  readonly sdk: () => Promise<Sdk>;
  readonly transport: Transport;
}

type Raw = Readonly<Record<string, unknown>>;
interface DocSnap {
  readonly id: string;
  exists(): boolean;
  data(): unknown;
}
interface QuerySnap {
  readonly docs: readonly DocSnap[];
}

const isDenied = (e: unknown): boolean => (e as { code?: unknown } | null)?.code === 'permission-denied';
const errorCode = (e: unknown): ApiErrorCode => (isDenied(e) ? 'forbidden' : 'invalid');
const raw = (d: DocSnap): Raw => (d.data() ?? {}) as Raw;
const microtask = (f: () => void): void => void Promise.resolve().then(f);
/**
 * A snapshot answered from the local cache only (`metadata.fromCache`) can be a PARTIAL list (documents another listener of this page
 * already holds), so it is not shown: the first answer is the server's. Offline the SDK has nothing complete to give anyway.
 */
const fromServer = <S,>(cb: (snap: S) => void) => (snap: S): void => {
  if ((snap as { metadata?: { fromCache?: boolean } }).metadata?.fromCache === true) return;
  cb(snap);
};
type Raw0 = (ref: unknown, options: { includeMetadataChanges: boolean }, next: (snap: never) => void, error: (e: unknown) => void) => () => void;
/**
 * `onSnapshot` with the cache rule above; every listener of this file goes through it. `includeMetadataChanges` is REQUIRED: the
 * server's first answer often has the same data as the cache (a one-member team, an empty list), and the SDK then reports it only as
 * a metadata change (`fromCache` true to false). Without the option that answer is never delivered and the screen stays loading.
 */
const listen = <S,>(fs: Sdk['fs'], ref: unknown, next: (snap: S) => void, error: (e: unknown) => void): (() => void) =>
  (fs.onSnapshot as unknown as Raw0)(ref, { includeMetadataChanges: true }, fromServer(next) as (snap: never) => void, error);

export function createFirebaseServices(deps: Deps): Services {
  const plain = deps.transport;
  // Every answer of a user call is shown to the session-end watch (STORY-042): a refusal is only a suspicion until the follow-up `session.get` agrees.
  const watchEnd = createEndWatch({
    check: () => plain.call<Session>('session.get'),
    raise: () => setExpired(true),
    active: () => session !== null && !ending && !signingIn,
  });
  const transport: Transport = {
    call: async <T,>(routeId: Parameters<Transport['call']>[0], args?: Parameters<Transport['call']>[1]): Promise<Result<T>> => {
      const r = await plain.call<T>(routeId, args);
      watchEnd(r);
      return r;
    },
  };
  const stops = new Set<Unsubscribe>();
  let sdkPromise: Promise<Sdk> | null = null;
  const getSdk = (): Promise<Sdk> => {
    sdkPromise ??= deps.sdk().catch((e: unknown) => {
      sdkPromise = null;
      throw e;
    });
    return sdkPromise;
  };

  // ---------------------------------------------------------------- session (Firebase Auth + GET /session)
  const sessionWatchers = new Set<(s: Session | null) => void>();
  let session: Session | null = null;
  let ready = false;
  let last = 'null';
  let started = false;
  let signingIn = false;
  // The session ended unexpectedly (STORY-042). The person is not signed out: the screen stays, a banner asks him to sign in again.
  const expiryWatchers = new Set<(e: boolean) => void>();
  let expired = false;
  /** True during a deliberate sign-out or an account deletion: the SDK reporting no user then is not an expiry. */
  let ending = false;
  const setExpired = (v: boolean): void => {
    if (expired === v) return;
    expired = v;
    for (const w of [...expiryWatchers]) w(v);
  };

  const announce = (s: Session | null): void => {
    const j = JSON.stringify(s);
    if (ready && j === last) return;
    session = s;
    last = j;
    ready = true;
    for (const w of [...sessionWatchers]) w(s);
  };
  const stopAll = (): void => {
    for (const s of [...stops]) s();
    stops.clear();
    for (const g of [...guards.values()]) g.close();
    guards.clear();
  };
  const dropSession = async (): Promise<void> => {
    ending = true;
    // The marker goes FIRST: the SDK's sign-out reaches the other tabs of this device, and a tab that still finds the marker would take "no user" for an expiry.
    clearSessionMarker();
    try {
      stopAll();
      try {
        await (await getSdk()).auth.signOut();
      } catch {
        /* the SDK could not be reached: there is nothing more to sign out of */
      }
      setExpired(false);
      announce(null);
    } finally {
      ending = false;
    }
  };

  let refreshing: Promise<void> | null = null;
  /** Re-reads the session (own teams, Admin flag, profile) and announces it when it changed. */
  const refresh = (): Promise<void> => {
    refreshing ??= (async () => {
      const r = await transport.call<Session>('session.get');
      if (r.ok) announce(r.value);
      else if (isEndAnswer(r.error) && !ending && session !== null) setExpired(true); // an account that is gone or disabled, or a token that no longer works: the banner, nothing is dropped
    })().finally(() => {
      refreshing = null;
    });
    return refreshing;
  };

  let mirrorOff: (() => void) | null = null;
  let mirrorKey: string | null = null;
  /**
   * The mirror document `users/{uid}` (own read only) changes when the person's teams or Admin flag change on the server (invitation
   * accepted, removed, team deleted): the session is read again. A refusal on it (account disabled, N11) also triggers a re-read,
   * and the API then answers `forbidden`.
   */
  const startMirror = async (uid: string): Promise<void> => {
    if (mirrorOff !== null) return;
    const { fs, db } = await getSdk();
    if (session?.uid !== uid || mirrorOff !== null) return;
    let first = true;
    const off = listen(fs, 
      fs.doc(db, `${ROOT}/users/${uid}`),
      (snap: DocSnap) => {
        const key = JSON.stringify(snap.exists() ? projectMirror(raw(snap)) : null);
        const was = mirrorKey;
        mirrorKey = key;
        if (first) {
          first = false;
          if (was === null || was === key) return;
        }
        if (was !== key) void refresh();
      },
      () => void refresh(),
    );
    mirrorOff = () => {
      off();
      mirrorOff = null;
      mirrorKey = null;
    };
    stops.add(mirrorOff);
  };

  /**
   * A guard fired (membership gone, team closing). The server's refusal of one listener can leave the mirror listener silent (emulator
   * finding, docs/08 17.4), so the session is read again at once and the mirror is started afresh.
   */
  const revoked = (): void => {
    const uid = session?.uid;
    mirrorOff?.();
    void refresh().then(() => (uid !== undefined && session?.uid === uid ? startMirror(uid) : undefined));
  };

  const onUid = (uid: string | null): void => {
    if (signingIn) return; // signInWithTelegram announces the session itself
    if (uid === null) {
      // The SDK has no user. If this device had a session (the marker says so) and nobody signed out on purpose, it ended on its own (refresh token
      // revoked or expired): the banner. A guest (no marker), a sign-out in another tab (the marker is gone) and a deliberate sign-out here are not.
      if (!ending && hasSessionMarker()) setExpired(true);
      stopAll();
      announce(null);
      return;
    }
    if (session?.uid === uid) return;
    void (async () => {
      const r = await transport.call<Session>('session.get');
      if (r.ok) {
        announce(r.value);
        await startMirror(uid);
      } else if (isEndAnswer(r.error)) {
        setExpired(true); // the SDK holds a user the platform no longer accepts (deleted or disabled account): the banner, and no page is shown as signed in
        announce(null);
      } else announce(null); // the platform could not be reached: shown as signed out; the person logs in again (the SDK keeps its own session)
    })();
  };

  const start = (): void => {
    if (started) return;
    started = true;
    void getSdk().then(
      (sdk) => {
        sdk.auth.onUid(onUid); // stays for the life of the page: later logins and a sign-out in another tab are seen here
      },
      () => {
        started = false;
        announce(null);
      },
    );
  };

  const auth: AuthPort = {
    watchSession: (onSession) => {
      sessionWatchers.add(onSession);
      // Before the restore has finished `announce` reaches this watcher itself; afterwards it is told the current state at once.
      if (ready) microtask(() => sessionWatchers.has(onSession) && onSession(session));
      start();
      return () => void sessionWatchers.delete(onSession);
    },
    signInWithTelegram: async (payload: TelegramLoginPayload): Promise<Result<Session>> => {
      signingIn = true;
      try {
        const r = await transport.call<{ customToken: string; session: Session }>('auth.telegram', {
          body: { fields: payload.fields, ...(payload.inviteToken !== undefined ? { inviteToken: payload.inviteToken } : {}) },
        });
        if (!r.ok) return r;
        try {
          const sdk = await getSdk();
          await sdk.auth.signInWithCustomToken(r.value.customToken);
        } catch {
          return err('invalid');
        }
        setExpired(false);
        announce(r.value.session);
        void startMirror(r.value.session.uid);
        start();
        return ok(r.value.session);
      } finally {
        signingIn = false;
      }
    },
    signOut: async () => {
      await dropSession();
      return ok(undefined);
    },
    watchExpiry: (onExpired) => {
      expiryWatchers.add(onExpired);
      if (expired) microtask(() => expiryWatchers.has(onExpired) && expired && onExpired(true));
      return () => void expiryWatchers.delete(onExpired);
    },
    deleteAccount: async ({ deleteContent }) => {
      ending = true; // the answers and the mirror of the deletion itself are not an expiry
      const r = await transport.call<unknown>('account.delete', { body: { deleteContent } });
      if (!r.ok && r.error.code !== 'revoked') {
        ending = false;
        return r as Result<never>;
      }
      // `revoked`: the account is already gone, which is what was asked
      await dropSession(); // listeners and mirror stopped, the SDK signed out, `null` announced
      return ok(undefined);
    },
    updateProfile: async (patch: ProfilePatch) => {
      const r = await transport.call<Profile>('profile.update', { body: patch });
      if (r.ok && session) announce({ ...session, profile: r.value });
      return r;
    },
    peekInvitation: (token) => transport.call<{ teamName: string }>('invitations.peek', { body: { token } }),
    acceptInvitation: async (token) => {
      const r = await transport.call<{ teamId: string }>('invitations.accept', { body: { token } });
      if (r.ok) await refresh();
      return r;
    },
    // The acknowledgement of the privacy notice (STORY-079): a plain read route and a plain write route of platform-api, no listener.
    getPrivacyAck: async () => {
      const r = await transport.call<{ ack: PrivacyAck | null }>('profile.privacy');
      return r.ok ? ok(r.value.ack) : r;
    },
    acknowledgePrivacy: async (version) => {
      const r = await transport.call<{ ack: PrivacyAck }>('profile.acknowledgePrivacy', { body: { version } });
      return r.ok ? ok(r.value.ack) : r;
    },
  };

  // ---------------------------------------------------------------- watchers
  interface Ctl {
    readonly sdk: Sdk;
    /** Ends the whole watch and reports the error (once). */
    fail(code: ApiErrorCode): void;
    alive(): boolean;
    /** Adds a Firestore unsubscribe to this watch. */
    own(off: () => void): void;
  }
  /** One live subscription of a port: loads the SDK on first use, ends everything on unsubscribe, on a refusal and on logout. */
  const watch = (onError: OnError, setup: (c: Ctl) => void): Unsubscribe => {
    let live = true;
    const offs: Array<() => void> = [];
    const stop = (): void => {
      if (!live) return;
      live = false;
      stops.delete(stop);
      for (const o of offs.splice(0)) o();
    };
    const fail = (code: ApiErrorCode): void => {
      if (!live) return;
      stop();
      onError({ code });
    };
    stops.add(stop);
    getSdk().then(
      (sdk) => {
        if (live) setup({ sdk, fail, alive: () => live, own: (o) => (live ? void offs.push(o) : o()) });
      },
      () => fail('invalid'),
    );
    return stop;
  };

  // Guards: one pair of listeners per team (own member document, team document) shared by every watch of that team.
  interface Guard {
    readonly kills: Set<(code: ApiErrorCode) => void>;
    close(): void;
  }
  const guards = new Map<string, Guard>();
  const joinGuard = (c: Ctl, teamId: string, uid: string): void => {
    let g = guards.get(teamId);
    if (!g) {
      const kills = new Set<(code: ApiErrorCode) => void>();
      const { fs, db } = c.sdk;
      const offs: Array<() => void> = [];
      const close = (): void => {
        for (const o of offs.splice(0)) o();
        if (guards.get(teamId) === guard) guards.delete(teamId);
      };
      const gone = (): void => {
        const ks = [...kills];
        close();
        kills.clear();
        for (const k of ks) k('forbidden');
        revoked();
      };
      const guard: Guard = { kills, close };
      guards.set(teamId, guard);
      const onErr = (e: unknown): void => {
        if (isDenied(e)) gone();
      };
      offs.push(
        listen(fs, fs.doc(db, `${ROOT}/teams/${teamId}/members/${uid}`), (s: DocSnap) => (!s.exists() || raw(s)['revokedAt'] !== null ? gone() : undefined), onErr),
        listen(fs, fs.doc(db, `${ROOT}/teams/${teamId}`), (s: DocSnap) => (!s.exists() || raw(s)['status'] !== 'active' ? gone() : undefined), onErr),
      );
      g = guard;
    }
    const kill = (code: ApiErrorCode): void => c.fail(code);
    g.kills.add(kill);
    const mine = g;
    c.own(() => {
      mine.kills.delete(kill);
      if (mine.kills.size === 0) mine.close();
    });
  };

  const emitOnChange = <T,>(onData: OnData<T>): OnData<T> => {
    let prev: string | null = null;
    return (v) => {
      const j = JSON.stringify(v);
      if (j === prev) return;
      prev = j;
      onData(v);
    };
  };
  const myUid = (): string | null => session?.uid ?? null;

  // ---------------------------------------------------------------- teams
  const teamPath = (id: string): string => `${ROOT}/teams/${id}`;

  const watchTeams = (onData: OnData<readonly Team[]>, onError: OnError): Unsubscribe => {
    const emit = emitOnChange(onData);
    return watch(onError, (c) => {
      const { fs, db } = c.sdk;
      const perTeam = new Map<string, Team | null>();
      const perOff = new Map<string, () => void>();
      let listOff: (() => void) | null = null;
      let adminMode: boolean | null = null;
      const dropPer = (): void => {
        for (const o of perOff.values()) o();
        perOff.clear();
        perTeam.clear();
      };
      const reconcile = (s: Session | null): void => {
        if (s === null || !c.alive()) return;
        if (s.isAdmin) {
          if (adminMode === true) return;
          adminMode = true;
          dropPer();
          listOff = listen(fs, 
            fs.collection(db, `${ROOT}/teams`),
            (snap: QuerySnap) => {
              const items = snap.docs.map((d) => ({ t: projectTeam(d.id, raw(d)), at: Number(raw(d)['createdAt'] ?? 0) }));
              emit(list(items.sort((a, b) => a.at - b.at).map((x) => x.t)));
            },
            (e: unknown) => c.fail(errorCode(e)),
          );
          c.own(() => listOff?.());
          return;
        }
        if (adminMode !== false) {
          listOff?.();
          listOff = null;
          adminMode = false;
        }
        for (const id of [...perOff.keys()]) {
          if (s.teamIds.includes(id)) continue;
          perOff.get(id)?.();
          perOff.delete(id);
          perTeam.delete(id);
        }
        for (const id of s.teamIds) {
          if (perOff.has(id)) continue;
          const off = listen(fs, 
            fs.doc(db, teamPath(id)),
            (snap: DocSnap) => {
              const t = snap.exists() ? projectTeam(snap.id, raw(snap)) : null;
              perTeam.set(id, t !== null && t.status === 'active' ? t : null); // a closing or vanished team simply leaves the list
              publish();
            },
            (e: unknown) => {
              if (isDenied(e)) {
                perTeam.set(id, null); // not readable any more (removed, team closing): not an error of the whole list
                publish();
              } else c.fail(errorCode(e));
            },
          );
          perOff.set(id, off);
        }
        publish();
      };
      const publish = (): void => {
        const s = session;
        if (s === null || s.isAdmin) return;
        if (!s.teamIds.every((id) => perTeam.has(id))) return; // wait until every team has answered once
        emit(list(s.teamIds.map((id) => perTeam.get(id) ?? null)));
      };
      const onSession = (s: Session | null): void => reconcile(s);
      sessionWatchers.add(onSession);
      c.own(() => {
        sessionWatchers.delete(onSession);
        dropPer();
        listOff?.();
      });
      if (session === null) c.fail('forbidden');
      else reconcile(session);
    });
  };

  const watchMembers = (teamId: string, onData: OnData<readonly Member[]>, onError: OnError): Unsubscribe => {
    const emit = emitOnChange(onData);
    return watch(onError, (c) => {
      const { fs, db } = c.sdk;
      const me = myUid();
      if (me === null) return c.fail('forbidden');
      // The Admin who is no member reads the list through the Admin right; no membership document to guard.
      if (!session?.isAdmin) joinGuard(c, teamId, me);
      c.own(
        listen(fs, 
          fs.query(fs.collection(db, `${teamPath(teamId)}/members`), fs.where('revokedAt', '==', null)),
          (snap: QuerySnap) => {
            const ms = list(snap.docs.map((d) => projectMember(d.id, raw(d))));
            emit(ms.sort((a, b) => a.joinedAt - b.joinedAt || a.uid.localeCompare(b.uid)));
          },
          (e: unknown) => c.fail(errorCode(e)),
        ),
      );
    });
  };

  // Invitations are closed to clients by the rules (the token hash lives there): they are read through the API, again every few
  // seconds while the screen is open and after this client's own create or revoke. Costs: one small request per poll.
  const inviteRefreshers = new Map<string, Set<() => void>>();
  const pokeInvitations = (teamId: string): void => inviteRefreshers.get(teamId)?.forEach((f) => f());
  const watchInvitations = (teamId: string, onData: OnData<readonly Invitation[]>, onError: OnError): Unsubscribe => {
    const emit = emitOnChange(onData);
    let live = true;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let running = false;
    let again = false;
    const tick = async (): Promise<void> => {
      if (!live) return;
      if (running) {
        again = true;
        return;
      }
      running = true;
      clearTimeout(timer);
      try {
        const r = await transport.call<Invitation[]>('invitations.list', { params: { teamId } });
        if (!live) return;
        if (r.ok) emit(r.value);
        else {
          stop();
          onError(r.error.code === 'not_found' ? { code: 'forbidden' } : r.error);
          return;
        }
      } finally {
        running = false;
      }
      if (!live) return;
      if (again) {
        again = false;
        void tick();
      } else if (!hidden()) timer = setTimeout(() => void tick(), INVITATION_POLL_MS);
    };
    const poke = (): void => void tick();
    // A hidden tab does not poll (one Cloud Run request per 15 s for nobody to see); coming back reads once and the timer restarts.
    const onVisibility = (): void => {
      if (hidden()) clearTimeout(timer);
      else void tick();
    };
    doc()?.addEventListener('visibilitychange', onVisibility);
    const set = inviteRefreshers.get(teamId) ?? new Set<() => void>();
    inviteRefreshers.set(teamId, set);
    set.add(poke);
    const stop = (): void => {
      if (!live) return;
      live = false;
      clearTimeout(timer);
      doc()?.removeEventListener('visibilitychange', onVisibility);
      set.delete(poke);
      stops.delete(stop);
    };
    stops.add(stop);
    void tick();
    return stop;
  };

  const settle = async (r: Result<unknown>, after?: () => Promise<void> | void): Promise<Result<void>> => {
    if (!r.ok) return r;
    await after?.();
    return ok(undefined);
  };

  const teams: TeamsApi = {
    watchTeams,
    watchMembers,
    watchInvitations,
    createTeam: (name, requestId) => transport.call<Team>('teams.create', { body: { name, ...(requestId !== undefined ? { requestId } : {}) } }),
    renameTeam: (teamId, name) => transport.call<Team>('teams.rename', { params: { teamId }, body: { name } }),
    deleteTeam: async (teamId, confirmName) => settle(await transport.call<unknown>('teams.delete', { params: { teamId }, body: { confirmName } }), refresh),
    createInvitation: async (teamId, input) => {
      const r = await transport.call<InvitationCreated>('invitations.create', { params: { teamId }, body: input });
      if (r.ok) pokeInvitations(teamId);
      return r;
    },
    revokeInvitation: async (teamId, invitationId) => settle(await transport.call<unknown>('invitations.revoke', { params: { teamId, invitationId } }), () => pokeInvitations(teamId)),
    promote: (teamId, uid) => transport.call<Member>('members.promote', { params: { teamId, uid } }),
    demote: (teamId, uid) => transport.call<Member>('members.demote', { params: { teamId, uid } }),
    leaveTeam: async (teamId) => settle(await transport.call<unknown>('members.leave', { params: { teamId } }), refresh),
    removeMember: async (teamId, uid) => settle(await transport.call<unknown>('members.remove', { params: { teamId, uid } })),
    listAudit: (teamId) => transport.call<AuditRecord[]>('audit.list', { params: { teamId } }),
  };

  // ---------------------------------------------------------------- tactics
  const watchTactics = (teamId: string, filter: TacticListFilter, onData: OnData<readonly TacticSummary[]>, onError: OnError): Unsubscribe => {
    const emit = emitOnChange(onData);
    const tag = filter.tag === undefined ? undefined : normalizeTags([filter.tag])[0];
    return watch(onError, (c) => {
      const { fs, db } = c.sdk;
      const me = myUid();
      if (me === null) return c.fail('forbidden');
      joinGuard(c, teamId, me);
      const col = fs.collection(db, `${teamPath(teamId)}/tactics`);
      const sources: Array<[string, ReturnType<typeof fs.query>]> = [];
      if (filter.visibility !== 'private') sources.push(['shared', fs.query(col, fs.where('visibility', '==', 'team'))]);
      if (filter.visibility !== 'team') sources.push(['mine', fs.query(col, fs.where('authorUid', '==', me), fs.where('visibility', '==', 'private'))]);
      const got = new Map<string, TacticSummary[]>();
      for (const [name, q] of sources) {
        c.own(
          listen(fs, 
            q,
            (snap: QuerySnap) => {
              got.set(name, list(snap.docs.map((d) => projectSummary(d.id, raw(d)))));
              if (got.size < sources.length) return; // wait until every query has answered once
              const all = [...got.values()].flat().filter((t) => tag === undefined || t.tags.includes(tag));
              emit(all.sort((a, b) => b.updatedAt - a.updatedAt || a.id.localeCompare(b.id)));
            },
            (e: unknown) => c.fail(errorCode(e)),
          ),
        );
      }
    });
  };

  const tactics: TacticsRepo = {
    watchTactics,
    getTactic: async (teamId, id): Promise<Result<Tactic>> => {
      try {
        const { fs, db } = await getSdk();
        const snap = (await fs.getDoc(fs.doc(db, `${teamPath(teamId)}/tactics/${id}`))) as DocSnap;
        const t = snap.exists() ? projectTactic(snap.id, raw(snap)) : null;
        return t ? ok(t) : err('not_found');
      } catch (e) {
        // Rules cannot tell "no such tactic" from "not yours" (docs/08 12a): both are `not_found`, the neutral answer.
        return isDenied(e) ? err('not_found') : { ok: false, error: new TransportFailure('network') };
      }
    },
    saveTactic: (teamId, input, requestId) => transport.call<Tactic>('tactics.save', { params: { teamId }, body: requestId !== undefined ? { ...input, requestId } : input }),
    updateTactic: (teamId, tacticId, input, expectedVersion) => transport.call<Tactic>('tactics.update', { params: { teamId, tacticId }, body: { input, expectedVersion } }),
    deleteTactic: async (teamId, tacticId) => settle(await transport.call<unknown>('tactics.delete', { params: { teamId, tacticId } })),
  };

  // ---------------------------------------------------------------- comments
  const watchComments = (teamId: string, tacticId: string, onData: OnData<readonly TacticComment[]>, onError: OnError): Unsubscribe => {
    const emit = emitOnChange(onData);
    return watch(onError, (c) => {
      const { fs, db } = c.sdk;
      const me = myUid();
      if (me === null) return c.fail('forbidden');
      joinGuard(c, teamId, me);
      const tacticRef = `${teamPath(teamId)}/tactics/${tacticId}`;
      // An open comments listener is not re-evaluated when the parent tactic is made private (docs/08 12a): watch the tactic too.
      c.own(
        listen(fs, 
          fs.doc(db, tacticRef),
          (snap: DocSnap) => (!snap.exists() || raw(snap)['visibility'] !== 'team' ? c.fail('forbidden') : undefined),
          (e: unknown) => c.fail(errorCode(e)),
        ),
      );
      c.own(
        listen(fs, 
          fs.query(fs.collection(db, `${tacticRef}/comments`), fs.orderBy('createdAt', 'asc')),
          (snap: QuerySnap) => emit(list(snap.docs.map((d) => projectComment(d.id, raw(d))))),
          (e: unknown) => c.fail(errorCode(e)),
        ),
      );
    });
  };

  const comments: CommentsApi = {
    watchComments,
    addComment: (teamId, tacticId, body) => transport.call<TacticComment>('comments.add', { params: { teamId, tacticId }, body: { body } }),
    updateComment: (teamId, tacticId, commentId, body, expectedVersion) => transport.call<TacticComment>('comments.update', { params: { teamId, tacticId, commentId }, body: { body, expectedVersion } }),
    deleteComment: async (teamId, tacticId, commentId) => settle(await transport.call<unknown>('comments.delete', { params: { teamId, tacticId, commentId } })),
  };

  return { auth, teams, tactics, comments };
}
