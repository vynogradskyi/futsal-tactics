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
  /** Assumed: documents handled per batch of the delete cascade, the anonymising pass and pruning. At most 400, so a batch of plain deletes stays far below the 500-write limit of one transaction (docs/04 6.6). */
  readonly batchSize: number;
  /** Assumed: how long one call of a long operation (the team delete cascade) may run before it stops with a retryable `unavailable` (503); a repeated call continues. Must stay well below the 60 s at which a Hosting rewrite cuts the request, and below the Cloud Run request timeout (at least 60 s, see docs/09). Checked per chunk of writes. */
  readonly deadlineMs: number;
  /** Assumed: how long finished data is kept (STORY-140; the audit age is the owner-to-confirm 12 months of docs/08 and sdlc/rules.md). Pruning is lazy and best effort. */
  readonly retention: {
    /** Invitations that are used, revoked or expired for longer than this are deleted (with their index entry). */
    readonly invitationsMs: number;
    /** Audit records older than this are deleted. */
    readonly auditMs: number;
    /** The audit pruning pass runs at most this often per server instance. */
    readonly auditEveryMs: number;
    /** After a pass that failed or that left more old records behind, the next may start this soon (a shorter delay than `auditEveryMs`). */
    readonly auditRetryMs: number;
  };
  /** Assumed (ruling 6, owner to confirm): idempotency records. A key is honoured for `windowMs`; after a keyed write at most `pruneBatch` expired records of that user are deleted. */
  readonly idempotency: { readonly windowMs: number; readonly pruneBatch: number };
  /** Assumed: bearer lifetime of the fake session token. The real token is the platform's (PP-1). */
  readonly fakeTokenTtlMs: number;
}

const MINUTE = 60_000;
const DAY = 24 * 60 * MINUTE;

export const defaultServerConfig: ServerConfig = {
  rateLimits: {
    default: { limit: 120, windowMs: MINUTE },
    byRoute: {
      'auth.telegram': { limit: 10, windowMs: MINUTE },
      'invitations.peek': { limit: 10, windowMs: MINUTE },
      'invitations.accept': { limit: 5, windowMs: MINUTE },
      'invitations.create': { limit: 20, windowMs: MINUTE },
      'comments.add': { limit: 20, windowMs: MINUTE },
      'comments.update': { limit: 30, windowMs: MINUTE },
      'tactics.save': { limit: 30, windowMs: MINUTE },
      'tactics.update': { limit: 60, windowMs: MINUTE },
      'teams.create': { limit: 10, windowMs: MINUTE },
      'profile.update': { limit: 20, windowMs: MINUTE },
    },
  },
  batchSize: 400,
  deadlineMs: 25_000,
  retention: { invitationsMs: 30 * DAY, auditMs: 365 * DAY, auditEveryMs: 60 * MINUTE, auditRetryMs: MINUTE },
  idempotency: { windowMs: DAY, pruneBatch: 20 },
  fakeTokenTtlMs: 60 * MINUTE,
};
