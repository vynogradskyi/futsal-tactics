import { fixedClock } from '@/core/ports';
import type { Result, TeamId, TeamRole, UserId } from '@/core/ports';
import { createApp } from '../../backend/src/app';
import { defaultServerConfig } from '../../backend/src/config';
import type { ServerConfig } from '../../backend/src/config';
import type { Ctx } from '../../backend/src/ctx';
import { FakeSessionTokens } from '../../backend/src/fakeTokens';
import { dispatch } from '../../backend/src/registry';
import { paths } from '../../backend/src/paths';
import { SYNTHETIC_BOT_TOKEN, signTelegramPayload } from '../../backend/src/telegramSign';
import { MemoryStore } from '../../backend/src/store/memory';
import type { Store } from '../../backend/src/store/Store';
import { createRouter } from '../../backend/src/http';
import { tacticContent } from '@/contract/fixtures';
import { T0 } from './world';
import { seededRand, testHasher } from './rand';
import { assertLiveParses } from './liveGuard';

/** What a suite needs from a store: an EMPTY one per test, and an optional cleanup (the emulator store, slice 4). */
export interface StoreHarness {
  readonly store: Store;
  cleanup?: (() => Promise<void>) | undefined;
}
export type StoreFactory = () => Promise<StoreHarness> | StoreHarness;
export const memoryFactory: StoreFactory = () => ({ store: new MemoryStore() });

/** Limits so high that only the tests that WANT a limit meet one. */
export const relaxedConfig: ServerConfig = { ...defaultServerConfig, rateLimits: { default: { limit: 1_000_000, windowMs: 60_000 }, byRoute: {} } };

export const DAY = 24 * 3600 * 1000;

export interface Call {
  readonly params?: Record<string, string>;
  readonly body?: unknown;
}

export interface Api {
  readonly store: Store;
  readonly clock: ReturnType<typeof fixedClock>;
  readonly tokens: FakeSessionTokens;
  /** Every answer returned by `call`, `login` and `fetch` bodies, for the ID-leak scan. */
  readonly answers: unknown[];
  readonly app: ReturnType<typeof createApp>;
  ctx(uid: UserId | null, clientKey?: string): Ctx;
  /** Runs one route as `uid` (null = not signed in) through the same dispatcher the HTTP router uses. */
  call<T = unknown>(uid: UserId | null, routeId: string, c?: Call, clientKey?: string): Promise<Result<T>>;
  /**
   * Like `call`, but behind a stand-in for the PLATFORM's token gate: the platform refuses a token whose access record is missing or not enabled
   * (docs/04 N11) before the request reaches this server. Tests that resume a half-done deletion must go through it, because a gate that refuses a
   * disabled access record would lock the person out of the very call that finishes the deletion.
   */
  callGated<T = unknown>(uid: UserId, routeId: string, c?: Call, clientKey?: string): Promise<Result<T>>;
  /** Real login through `auth.telegram` with a payload signed by the synthetic bot token. */
  login(telegramId: number, firstName: string, inviteToken?: string, clientKey?: string): Promise<Result<{ customToken: string; session: { uid: UserId; isAdmin: boolean; teamIds: string[] } }>>;
  /** A user created through the real login path with a throw-away team-admin-free setup: the account is made by an invitation of `inviter`'s team. */
  fetch: (req: Request) => Promise<Response>;
  cleanup(): Promise<void>;
}

export async function makeApi(factory: StoreFactory = memoryFactory, opts: { seed?: number; config?: ServerConfig; eraseAuthUser?: (uid: UserId) => Promise<void>; logEvent?: (event: 'erase_auth_user_failed') => void } = {}): Promise<Api> {
  const h = await factory();
  const clock = fixedClock(T0);
  const rand = seededRand(opts.seed ?? 7);
  const tokens = new FakeSessionTokens(testHasher, 'synthetic-fake-secret', clock, 3_600_000);
  const app = createApp({ store: h.store, clock, rand, hasher: testHasher, minter: tokens, botToken: SYNTHETIC_BOT_TOKEN, config: opts.config ?? relaxedConfig, eraseAuthUser: opts.eraseAuthUser, logEvent: opts.logEvent });
  const answers: unknown[] = [];
  const record = <T>(r: T, routeId?: string): T => (answers.push(r), routeId !== undefined && assertLiveParses(routeId, r as Result<unknown>), r);
  const api: Api = {
    answers,
    store: h.store,
    clock,
    tokens,
    app,
    ctx: (uid, key) => app.ctxFor(uid, key),
    call: async (uid, id, c = {}, key) => record(await dispatch(app.ctxFor(uid, key), id, { params: c.params ?? {}, body: c.body ?? {} }), id) as never,
    callGated: async (uid, id, c = {}, key) => {
      const access = await h.store.get(paths.access(uid));
      if (access === null || access['enabled'] !== true) return { ok: false, error: { code: 'forbidden' } } as never;
      return api.call(uid, id, c, key) as never;
    },
    login: async (telegramId, firstName, inviteToken, key) => {
      const fields = await signTelegramPayload({ id: String(telegramId), first_name: firstName, auth_date: String(Math.floor(clock.now() / 1000)) }, SYNTHETIC_BOT_TOKEN);
      return record(await dispatch(app.ctxFor(null, key), 'auth.telegram', { params: {}, body: { fields, ...(inviteToken !== undefined ? { inviteToken } : {}) } }), 'auth.telegram') as never;
    },
    fetch: createRouter({ ctxFor: (uid, key) => app.ctxFor(uid, key), authenticate: (t) => tokens.verify(t) }),
    cleanup: async () => void (await h.cleanup?.()),
  };
  return api;
}

/** Bootstrap by hand (docs/04 6.6: the first Admin is created manually): an account made through the store, flagged Admin. */
export async function bootstrapAdmin(api: Api, telegramId = 810_000_001, name = 'Admin'): Promise<UserId> {
  const { findOrCreateUser } = await import('../../backend/src/users');
  const r = await findOrCreateUser(api.ctx(null), { id: telegramId, firstName: name, authDate: T0 / 1000 }, { allowCreate: true });
  await api.store.update(paths.user(r!.uid), { isAdmin: true });
  return r!.uid;
}

const must = <T>(r: Result<T>, what: string): T => {
  if (!r.ok) throw new Error(`${what} failed: ${r.error.code}`);
  return r.value;
};

/** Admin creates a team and a team-admin invitation; a new person logs in with it and accepts. Returns the team and the first team admin. */
export async function buildTeam(api: Api, admin: UserId, name: string, coachTelegramId: number, coachName = 'Coach'): Promise<{ teamId: TeamId; coach: UserId }> {
  const team = must(await api.call<{ id: string }>(admin, 'teams.create', { body: { name } }), 'teams.create');
  const inv = must(await api.call<{ token: string }>(admin, 'invitations.create', { params: { teamId: team.id }, body: { role: 'teamAdmin' } }), 'invitations.create');
  const login = must(await api.login(coachTelegramId, coachName, inv.token), 'login');
  must(await api.call(login.session.uid, 'invitations.accept', { body: { token: inv.token } }), 'accept');
  return { teamId: team.id, coach: login.session.uid };
}

/** A team admin invites a new person as a player; the person logs in with the link and accepts. */
export async function addPlayer(api: Api, teamId: TeamId, inviter: UserId, telegramId: number, name: string, role: TeamRole = 'player'): Promise<UserId> {
  const inv = must(await api.call<{ token: string }>(inviter, 'invitations.create', { params: { teamId }, body: { role } }), 'invitations.create');
  const login = must(await api.login(telegramId, name, inv.token), 'login');
  must(await api.call(login.session.uid, 'invitations.accept', { body: { token: inv.token } }), 'accept');
  return login.session.uid;
}

/** The input of a tactic to save: the smallest valid layout (contract fixture) under a title. */
export function tacticInput(title = 'Corner play', visibility: 'private' | 'team' = 'team', tags: string[] = []): { title: string; tags: string[]; visibility: 'private' | 'team'; content: typeof tacticContent } {
  return { title, tags, visibility, content: structuredClone(tacticContent) };
}

/**
 * Makes a team look like one that was written before counters existed (STORY-140): no counters document, no `commentCount` on
 * any tactic. Tests that fill a team by writing documents straight into the store call this afterwards, because the handlers
 * (not the store) keep the counters; the first save or comment then recounts from the data, exactly as live data does today.
 */
export async function forgetCounters(store: Store, teamId: string): Promise<void> {
  await store.delete(paths.teamCounters(teamId));
  for (const t of await store.query(paths.tactics(teamId))) {
    await store.set(t.path, Object.fromEntries(Object.entries(t.data).filter(([k]) => k !== 'commentCount')));
  }
}
