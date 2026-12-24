import type { ApiError, ApiErrorCode, Result, UserId } from '@/core/ports';
import { allRoutes } from '@/contract/routes';
import type { Route } from '@/contract/routes';
import type { Ctx } from './ctx';
import { RetryLater } from './handlers/drain';
import { dispatch } from './registry';

/**
 * A tiny router over the route table: `(Request) => Promise<Response>` with Web-standard Request and Response, so the same
 * code runs in Node (tests, a future Cloud Run server) and in the browser (the fake backend's transport). It owns no rights:
 * the handlers decide with `can()`; the router only maps the wire to `dispatch` and the result to a status.
 *
 * Uniform errors: every refusal is the same JSON `{"code": "..."}` with fixed headers, whatever the cause (N37: used, expired,
 * revoked, malformed, unknown and deleted-team tokens are byte-equal). Every success body is checked against the route's
 * strict response schema before it leaves, so a field that should not be there (a Telegram id, a token hash) fails closed.
 */

export interface RouterDeps {
  /** A context for this request (the injected store, clock, limiter and so on). */
  ctxFor(uid: UserId | null, clientKey: string): Ctx;
  /** The user behind a bearer token, or null. The real check is the platform's (PP-1); fake mode uses `FakeSessionTokens.verify`. */
  authenticate(token: string): Promise<UserId | null>;
  /** Path prefix of the API, default `/v1/futsal`. */
  readonly basePath?: string;
  /**
   * The rate-limit key of the caller. The platform MUST supply the trusted hop here (the address its own load balancer saw, or
   * the entry its proxy appended), because everything before it in `x-forwarded-for` is client-controlled. The default takes
   * the LAST `x-forwarded-for` entry (the one the nearest proxy appended), which is only right behind exactly one trusted proxy
   * (docs/08); with no header every caller shares the one key `unknown`, so a missing header is never a free pass.
   */
  clientKey?(request: Request): string;
}

const STATUS: Readonly<Record<ApiErrorCode, number>> = {
  invitation_required: 403,
  invitation_unavailable: 404,
  forbidden: 403,
  not_found: 404,
  quota: 409,
  rate_limited: 429,
  invalid: 400,
  revoked: 403,
  account_deleting: 409,
};

const HEADERS = { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' } as const;

const json = (status: number, body: unknown): Response => new Response(JSON.stringify(body), { status, headers: HEADERS });
export const errorResponse = (code: ApiErrorCode, detail?: Pick<ApiError, 'blockingTeams' | 'lastAdmin'>): Response =>
  json(STATUS[code], { code, ...(detail?.blockingTeams !== undefined ? { blockingTeams: detail.blockingTeams } : {}), ...(detail?.lastAdmin === true ? { lastAdmin: true } : {}) });
/** Transport-level failure (a store error, a response that failed its schema): not a domain code, nothing about the cause. A repeated delete finishes a half-done one (docs/04 6.6). */
const unavailable = (retryAfterSec?: number): Response => {
  const res = json(503, { code: 'unavailable' });
  if (retryAfterSec !== undefined) res.headers.set('retry-after', String(retryAfterSec));
  return res;
};

interface Compiled {
  readonly route: Route;
  readonly names: readonly string[];
  readonly re: RegExp;
}

const compile = (route: Route): Compiled => {
  const names: string[] = [];
  const pattern = route.path.replace(/:([A-Za-z]+)/g, (_m, n: string) => (names.push(n), '([^/]+)'));
  return { route, names, re: new RegExp(`^${pattern}$`) };
};

/** Default client key: the last forwarded entry (appended by the nearest proxy, not by the client). */
export const lastForwardedKey = (req: Request): string => (req.headers.get('x-forwarded-for') ?? '').split(',').pop()?.trim() || 'unknown';

export function createRouter(deps: RouterDeps): (req: Request) => Promise<Response> {
  const base = deps.basePath ?? '/v1/futsal';
  const table = allRoutes.map(compile);
  const keyOf = deps.clientKey ?? lastForwardedKey;

  return async (req) => {
    try {
      const url = new URL(req.url);
      if (!url.pathname.startsWith(`${base}/`)) return errorResponse('not_found');
      const path = url.pathname.slice(base.length);
      let hit: { c: Compiled; params: Record<string, string> } | undefined;
      for (const c of table) {
        if (c.route.method !== req.method) continue;
        const m = c.re.exec(path);
        if (!m) continue;
        const params: Record<string, string> = {};
        try {
          c.names.forEach((n, i) => (params[n] = decodeURIComponent(m[i + 1]!)));
        } catch {
          return errorResponse('not_found'); // malformed percent-encoding names nothing we have
        }
        hit = { c, params };
        break;
      }
      if (!hit) return errorResponse('not_found');

      let body: unknown = {};
      if (req.method === 'GET') body = Object.fromEntries(url.searchParams);
      else {
        const text = await req.text();
        if (text.length > 256 * 1024) return errorResponse('invalid');
        if (text !== '') {
          try {
            body = JSON.parse(text);
          } catch {
            return errorResponse('invalid');
          }
        }
      }

      let uid: UserId | null = null;
      const auth = req.headers.get('authorization');
      if (auth !== null) {
        const m = /^Bearer (\S+)$/.exec(auth);
        uid = m ? await deps.authenticate(m[1]!) : null;
      }
      const clientKey = keyOf(req);
      const result: Result<unknown> = await dispatch(deps.ctxFor(uid, clientKey), hit.c.route.id, { params: hit.params, body });
      if (!result.ok) return errorResponse(result.error.code, result.error);
      const checked = hit.c.route.res.safeParse(result.value);
      return checked.success ? json(200, checked.data) : unavailable();
    } catch (e) {
      // A long operation that ran out of time (team delete): the work done stays done, a repeat continues (`Retry-After` says so). Same body as every 503.
      return unavailable(e instanceof RetryLater ? 1 : undefined);
    }
  };
}
