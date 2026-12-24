import { err, ok } from '@/core/ports';
import type { Result, UserId } from '@/core/ports';
import type { ServerConfig } from './config';
import type { Env } from './env';
import type { RateLimiter } from './limiter';
import type { UserDoc } from './model';
import { paths } from './paths';

/**
 * Mints the session token after a verified login. The real signing belongs to the platform (Firebase custom token with the
 * `futsal` claim, PP-1, not approved); fake mode and tests inject `FakeSessionTokens`. The claims are fixed: `futsal: true`.
 */
export interface TokenMinter {
  mint(uid: UserId, claims: { readonly futsal: true }): Promise<string>;
}

/** What every handler gets. No ambient time, randomness or global state: `clock`, `rand`, `hasher` and the `store` are injected. */
export interface Ctx extends Env {
  /** The signed-in user, null before login (public routes). */
  readonly uid: UserId | null;
  /** Opaque key of the caller for rate limits of public routes (the client address in production). */
  readonly clientKey: string;
  readonly config: ServerConfig;
  readonly limiter: RateLimiter;
  readonly minter: TokenMinter;
  /** The bot token of THIS environment; server-only (Secret Manager in the platform). */
  readonly botToken: string;
  /**
   * Erases the platform sign-in (Firebase Auth user) of an account that was just deleted (STORY-043). Injected by the platform; absent in fake mode
   * and in tests. Runs AFTER the last transaction (the data is gone first, the person can no longer resume anyway); a failure is swallowed
   * and leaves an orphan sign-in with no futsal data, for the platform's sweep (docs/09).
   */
  readonly eraseAuthUser?: ((uid: UserId) => Promise<void>) | undefined;
  /**
   * Where the server reports a swallowed failure (the platform hook `eraseAuthUser`): a closed, NON-identifying event name only, never an id, a name or an
   * error text. Injected by the platform (its logger); absent means silent. The sweep that this event asks for is in docs/09.
   */
  readonly logEvent?: ((event: 'erase_auth_user_failed') => void) | undefined;
}

/** The caller as the handlers of signed-in routes see him: loaded and checked by the dispatcher before the handler runs. */
export interface Actor {
  readonly uid: UserId;
  readonly isAdmin: boolean;
  readonly teamIds: readonly string[];
}

export interface UserCtx extends Ctx {
  readonly uid: UserId;
  readonly actor: Actor;
}

export interface Req {
  readonly params: Readonly<Record<string, string>>;
  readonly body: unknown;
}

export type Handler = (ctx: Ctx, req: Req) => Promise<Result<unknown>>;
export type UserHandler = (ctx: UserCtx, req: Req) => Promise<Result<unknown>>;

/**
 * Loads the signed-in account. No account (never made, or deleted) is `revoked`; one being deleted answers `account_deleting` on every route but the
 * deletion itself; a disabled one is `forbidden` (N19, N11).
 */
export async function loadActor(ctx: Ctx, routeId?: string): Promise<Result<Actor>> {
  if (ctx.uid === null) return err('forbidden');
  const user = (await ctx.store.get(paths.user(ctx.uid))) as UserDoc | null;
  // A deleted account (no document) or one being deleted: the old token is `revoked` everywhere, except the call that finishes the deletion.
  if (!user) return err('revoked');
  if (user.deleting === true && routeId !== 'account.delete') return err('account_deleting');
  if (user.disabled === true) return err('forbidden');
  return ok({ uid: ctx.uid, isAdmin: user.isAdmin, teamIds: [...user.teamIds] });
}
