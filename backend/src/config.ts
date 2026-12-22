/**
 * Server-side numbers of the platform-api logic (not the guest bundle's `core/config`). Each is "documented" (from docs/04,
 * docs/03) or "assumed" (the developer's conservative choice, to confirm with the owner: sdlc/rules.md, "Developer decisions,
 * phase 2 slice 3").
 */
export interface RateLimit {
  readonly limit: number;
  readonly windowMs: number;
}

export interface ServerConfig {
  /** Documented (docs/04 6.6 item 4): 5 attempts a minute per account for the invitation endpoints; login per client. Everything else ASSUMED. */
  readonly rateLimits: { readonly default: RateLimit; readonly byRoute: Readonly<Record<string, RateLimit>> };
  /** Assumed: documents handled per batch of the delete cascade and the anonymising pass (docs/04 6.6: at most 500 writes). */
  readonly batchSize: number;
  /** Assumed: bearer lifetime of the fake session token. The real token is the platform's (PP-1). */
  readonly fakeTokenTtlMs: number;
}

const MINUTE = 60_000;

export const defaultServerConfig: ServerConfig = {
  rateLimits: {
    default: { limit: 120, windowMs: MINUTE },
    byRoute: {
      'auth.telegram': { limit: 10, windowMs: MINUTE },
      'invitations.peek': { limit: 10, windowMs: MINUTE },
      'invitations.accept': { limit: 5, windowMs: MINUTE },
      'invitations.create': { limit: 20, windowMs: MINUTE },
      'comments.add': { limit: 20, windowMs: MINUTE },
      'tactics.save': { limit: 30, windowMs: MINUTE },
      'tactics.update': { limit: 60, windowMs: MINUTE },
      'teams.create': { limit: 10, windowMs: MINUTE },
      'profile.update': { limit: 20, windowMs: MINUTE },
    },
  },
  batchSize: 500,
  fakeTokenTtlMs: 60 * MINUTE,
};
