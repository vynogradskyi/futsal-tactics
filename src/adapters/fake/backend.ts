import type { Clock, Result, TeamId, UserId } from '@/core/ports';
import { createApp } from '../../../backend/src/app';
import type { Ctx } from '../../../backend/src/ctx';
import { FakeSessionTokens } from '../../../backend/src/fakeTokens';
import { webCryptoHasher } from '../../../backend/src/hash';
import { createRouter } from '../../../backend/src/http';
import { cryptoRand } from '../../../backend/src/rand';
import { dispatch } from '../../../backend/src/registry';
import { paths } from '../../../backend/src/paths';
import { MemoryStore } from '../../../backend/src/store/memory';
import type { DocData } from '../../../backend/src/store/Store';
import { SYNTHETIC_BOT_TOKEN, signTelegramPayload } from '../../../backend/src/telegramSign';
import { findOrCreateUser } from '../../../backend/src/users';
import { TEAM_A_NAME, TEAM_B_NAME, personaById } from './personas';
import type { PersonaSpec } from './personas';

/**
 * The fake backend: the REAL platform-api handlers (`backend/src`) over a `MemoryStore`, in the browser, seeded with synthetic
 * people and two teams through those same handlers (so every document has the real shape). There is no separate mock.
 *
 * Persistence: after every write the whole store is saved to `sessionStorage` (`WORLD_KEY`), so a reload of the tab keeps the
 * fake world, the same way a real server would. It is a SERVER simulation, not a client cache: the no-leftovers scan of
 * AC-S042-3 (logout) excludes exactly this key. A new tab starts a fresh seeded world. Never present in `off` or `real` builds.
 */
export const WORLD_KEY = 'futsal.fake.world';
/** The test aid's clock skew in ms (STORY-042), kept per tab so a reload does not undo "eight days later". */
export const SKEW_KEY = 'futsal.fake.skew';
export const BASE = '/v1/futsal';

type Storage3 = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

export interface FakeBackend {
  readonly store: MemoryStore;
  readonly tokens: FakeSessionTokens;
  /** One request through the real router (same wire as the platform: JSON, Bearer token, uniform errors). */
  fetch(req: Request): Promise<Response>;
  /** Called after every write; subscribers re-read (the fake `onSnapshot`). Fires on the next tick. */
  changed(): void;
  subscribe(fn: () => void): () => void;
  uidOf(personaId: string): Promise<UserId | null>;
  signedPayload(persona: PersonaSpec): Promise<Record<string, string>>;
  /** Runs a route as `uid` (fake dev tools and seeding only). */
  call<T>(uid: UserId, routeId: string, c?: { params?: Record<string, string>; body?: unknown }): Promise<Result<T>>;
  persist(): Promise<void>;
  /** The fake world's time now (real time plus the test aid's skew). */
  now(): number;
  /** Test aid (STORY-042): moves the world's clock forward, so tokens and invitations expire. Fires the change signal so signed-in clients look again. */
  advanceClock(ms: number): void;
}


export interface BackendOptions {
  /** Where the world is kept between reloads; default `window.sessionStorage` (null = memory only). */
  readonly storage?: Storage3 | null;
  readonly clock?: Clock;
}

export async function createFakeBackend(opts: BackendOptions = {}): Promise<FakeBackend> {
  const storage = opts.storage === undefined ? safeSession() : opts.storage;
  // The world's clock is the real one plus a skew that only the test aid `advanceClock` moves (fake builds only); an injected clock is used as it is.
  let skew = readSkew(storage);
  const clock: Clock = opts.clock ?? { now: () => Date.now() + skew };
  const store = new MemoryStore();
  const tokens = new FakeSessionTokens(webCryptoHasher, 'synthetic-fake-secret', clock, 8 * 3_600_000);
  const app = createApp({ store, clock, rand: cryptoRand, hasher: webCryptoHasher, minter: tokens, botToken: SYNTHETIC_BOT_TOKEN });
  const router = createRouter({ ctxFor: (uid, key) => app.ctxFor(uid, key), authenticate: (t) => tokens.verify(t), basePath: BASE });

  const listeners = new Set<() => void>();
  let scheduled = false;
  const changed = (): void => {
    if (scheduled) return;
    scheduled = true;
    setTimeout(() => {
      scheduled = false;
      for (const l of [...listeners]) l();
    }, 0);
  };

  const persist = async (): Promise<void> => {
    try {
      storage?.setItem(WORLD_KEY, JSON.stringify(await store.snapshot()));
    } catch {
      /* storage blocked or full: the world lives as long as this page */
    }
  };

  const backend: FakeBackend = {
    store,
    tokens,
    fetch: async (req) => {
      const res = await router(req);
      if (req.method !== 'GET') {
        await persist();
        changed();
      }
      return res;
    },
    changed,
    subscribe: (fn) => {
      listeners.add(fn);
      return () => void listeners.delete(fn);
    },
    uidOf: async (personaId) => {
      const spec = personaById(personaId);
      if (!spec) return null;
      const idx = await store.get(paths.telegramIndex(spec.telegramId));
      return (idx?.['uid'] as UserId | undefined) ?? null;
    },
    signedPayload: (persona) => signedPayload(clock, persona),
    call: async <T,>(uid: UserId, routeId: string, c: { params?: Record<string, string>; body?: unknown } = {}): Promise<Result<T>> => {
      const r = (await dispatch(app.ctxFor(uid, 'dev'), routeId, { params: c.params ?? {}, body: c.body ?? {} })) as Result<T>;
      await persist();
      changed();
      return r;
    },
    persist,
    now: () => clock.now(),
    advanceClock: (ms) => {
      skew += ms;
      try {
        storage?.setItem(SKEW_KEY, String(skew));
      } catch {
        /* storage blocked or full: the skew lives as long as this page */
      }
      changed();
    },
  };

  const saved = readWorld(storage);
  if (saved) await store.restore(saved);
  else {
    await seed(app.ctxFor.bind(app), store, clock);
    await persist();
  }
  return backend;
}

function safeSession(): Storage3 | null {
  try {
    return window.sessionStorage;
  } catch {
    return null;
  }
}

function readSkew(storage: Storage3 | null): number {
  try {
    const n = Number(storage?.getItem(SKEW_KEY) ?? 0);
    return Number.isFinite(n) && n >= 0 ? n : 0;
  } catch {
    return 0;
  }
}

function readWorld(storage: Storage3 | null): Record<string, DocData> | null {
  try {
    const raw = storage?.getItem(WORLD_KEY);
    if (!raw) return null;
    const v = JSON.parse(raw) as unknown;
    return typeof v === 'object' && v !== null ? (v as Record<string, DocData>) : null;
  } catch {
    return null;
  }
}

/** The invented Telegram `first_name` is the persona's whole name, so the default display name reads naturally. */
function signedPayload(clock: Clock, persona: PersonaSpec): Promise<Record<string, string>> {
  return signTelegramPayload({ id: String(persona.telegramId), first_name: persona.displayName, auth_date: String(Math.floor(clock.now() / 1000)) }, SYNTHETIC_BOT_TOKEN);
}

const must = <T,>(r: Result<T>, what: string): T => {
  if (!r.ok) throw new Error(`fake seed: ${what} failed (${r.error.code})`);
  return r.value;
};

/** Builds the seeded world through the real endpoints: the first Admin is made by hand (docs/04 6.6), everything else is a real flow. */
async function seed(ctxFor: (uid: UserId | null, key?: string) => Ctx, store: MemoryStore, clock: Clock): Promise<void> {
  const run = async <T,>(uid: UserId | null, id: string, c: { params?: Record<string, string>; body?: unknown } = {}): Promise<Result<T>> =>
    (await dispatch(ctxFor(uid, 'seed'), id, { params: c.params ?? {}, body: c.body ?? {} })) as Result<T>;
  const loginAs = async (persona: PersonaSpec, inviteToken?: string): Promise<UserId> => {
    const fields = await signedPayload(clock, persona);
    const r = must(await run<{ session: { uid: UserId } }>(null, 'auth.telegram', { body: { fields, ...(inviteToken ? { inviteToken } : {}) } }), `login ${persona.id}`);
    return r.session.uid;
  };
  const spec = (id: string): PersonaSpec => personaById(id)!;

  // The first Admin: created by hand and flagged (docs/04 6.6: never through the UI).
  const env = { store, clock, rand: cryptoRand, hasher: webCryptoHasher };
  const adminSpec = spec('admin');
  const admin = (await findOrCreateUser(env, { id: adminSpec.telegramId, firstName: adminSpec.displayName, authDate: Math.floor(clock.now() / 1000) }, { allowCreate: true }))!.uid;
  await store.update(paths.user(admin), { isAdmin: true });

  const teamIds: Record<'A' | 'B', TeamId> = { A: '', B: '' };
  const coaches: Record<'A' | 'B', UserId> = { A: admin, B: admin };
  for (const [key, name, coachId] of [['A', TEAM_A_NAME, 'coachA'], ['B', TEAM_B_NAME, 'coachB']] as const) {
    const team = must(await run<{ id: string }>(admin, 'teams.create', { body: { name } }), 'teams.create');
    teamIds[key] = team.id;
    const inv = must(await run<{ token: string }>(admin, 'invitations.create', { params: { teamId: team.id }, body: { role: 'teamAdmin' } }), 'invite coach');
    const uid = await loginAs(spec(coachId), inv.token);
    must(await run(uid, 'invitations.accept', { body: { token: inv.token } }), 'accept coach');
    coaches[key] = uid;
  }
  const addPlayer = async (id: string, team: 'A' | 'B'): Promise<UserId> => {
    const inv = must(await run<{ token: string }>(coaches[team], 'invitations.create', { params: { teamId: teamIds[team] }, body: { role: 'player' } }), 'invite player');
    const uid = await loginAs(spec(id), inv.token);
    must(await run(uid, 'invitations.accept', { body: { token: inv.token } }), 'accept player');
    return uid;
  };
  await addPlayer('playerA1', 'A');
  await addPlayer('playerA2', 'A');
  await addPlayer('playerB1', 'B');
  const former = await addPlayer('former', 'A');
  must(await run(coaches.A, 'members.remove', { params: { teamId: teamIds.A, uid: former } }), 'remove former member');
}
