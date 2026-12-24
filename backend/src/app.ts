import type { Clock, Hasher, Rand, UserId } from '@/core/ports';
import { defaultServerConfig } from './config';
import type { ServerConfig } from './config';
import type { Ctx, TokenMinter } from './ctx';
import { RateLimiter } from './limiter';
import type { Store } from './store/Store';

export interface AppDeps {
  readonly store: Store;
  readonly clock: Clock;
  readonly rand: Rand;
  readonly hasher: Hasher;
  readonly minter: TokenMinter;
  /** The bot token of this environment; the synthetic one in tests and fake mode. */
  readonly botToken: string;
  readonly config?: ServerConfig;
  /** Platform hook that erases the Auth user of a deleted account (absent in fake mode and tests). */
  readonly eraseAuthUser?: ((uid: UserId) => Promise<void>) | undefined;
  /** Non-identifying event log of the platform (see `Ctx.logEvent`). */
  readonly logEvent?: ((event: 'erase_auth_user_failed') => void) | undefined;
}

/** Wires the injected parts into per-request contexts. One limiter per app, so the windows survive between requests. */
export function createApp(deps: AppDeps): { ctxFor(uid: UserId | null, clientKey?: string): Ctx; readonly limiter: RateLimiter } {
  const config = deps.config ?? defaultServerConfig;
  const limiter = new RateLimiter(deps.clock, config.rateLimits);
  return {
    limiter,
    ctxFor: (uid, clientKey = 'local') => ({ store: deps.store, clock: deps.clock, rand: deps.rand, hasher: deps.hasher, uid, clientKey, config, limiter, minter: deps.minter, botToken: deps.botToken, eraseAuthUser: deps.eraseAuthUser, logEvent: deps.logEvent }),
  };
}
