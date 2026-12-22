import { routeById } from '@/contract/routes';
import type { ReadRouteId, RouteId } from '@/contract/routes';
import type { ApiError, ApiErrorCode, Result } from '@/core/ports';

const CODES: readonly ApiErrorCode[] = ['invitation_required', 'invitation_unavailable', 'forbidden', 'not_found', 'quota', 'rate_limited', 'invalid', 'revoked'];

/**
 * The closed error set of the ports has no "unavailable" code, so a transport failure (503 and other 5xx, no network, a timeout, an
 * answer that is not what the route table promises) is an `invalid` refusal that also says WHY. The UI shows one generic "could not
 * do that" sentence for it, like for the fake transport; tests and logs can tell the cases apart with `instanceof`.
 */
export class TransportFailure implements ApiError {
  readonly code = 'invalid' as const;
  constructor(readonly reason: 'unavailable' | 'network' | 'timeout' | 'malformed') {}
}

export interface CallArgs {
  readonly params?: Readonly<Record<string, string>>;
  readonly body?: unknown;
}

/** What the adapters need from HTTP: a route id and its arguments; the route table decides method and path. */
export interface Transport {
  call<T>(routeId: RouteId | ReadRouteId, args?: CallArgs): Promise<Result<T>>;
}

export interface HttpOptions {
  /** `https://<platform-api-host>/v1/futsal`, no trailing slash. */
  readonly base: string;
  /** The Firebase ID token of the signed-in person, or null when signed out. Refreshing is the SDK's job. */
  readonly token: () => Promise<string | null>;
  readonly fetch?: typeof fetch;
  readonly timeoutMs?: number;
}

/** `/teams/:teamId/members/:uid` + `{teamId, uid}` -> an encoded path. A missing parameter is a programming error. */
export function fillPath(path: string, params: Readonly<Record<string, string>> = {}): string {
  return path.replace(/:([A-Za-z]+)/g, (_, name: string) => {
    const v = params[name];
    if (v === undefined) throw new Error(`Missing path parameter ${name}`);
    return encodeURIComponent(v);
  });
}

const byStatus = (status: number): ApiErrorCode => (status === 401 || status === 403 ? 'forbidden' : status === 404 ? 'not_found' : status === 429 ? 'rate_limited' : 'invalid');

/**
 * Fetch against the platform API, built from the route table (`src/contract/routes.ts`), so the client cannot call a path the
 * backend does not have. A `user` route sends `Authorization: Bearer <ID token>`; with no token nothing is sent and the answer is
 * `forbidden`. Successful answers are parsed with the route's response schema (strict: a field the contract does not list is an
 * error, so nothing unexpected such as a Telegram id can reach the screens). Errors are `{code}` JSON.
 */
export class HttpTransport implements Transport {
  constructor(private readonly o: HttpOptions) {}

  async call<T>(routeId: RouteId | ReadRouteId, args: CallArgs = {}): Promise<Result<T>> {
    const route = routeById(routeId);
    const headers: Record<string, string> = { accept: 'application/json' };
    if (route.auth === 'user') {
      let token: string | null;
      try {
        token = await this.o.token();
      } catch {
        return { ok: false, error: new TransportFailure('network') };
      }
      if (token === null) return { ok: false, error: { code: 'forbidden' } };
      headers['authorization'] = `Bearer ${token}`;
    }
    const hasBody = route.method !== 'GET' && args.body !== undefined;
    if (hasBody) headers['content-type'] = 'application/json';
    const ctl = new AbortController();
    const timer = setTimeout(() => ctl.abort(), this.o.timeoutMs ?? 20_000);
    try {
      const doFetch = this.o.fetch ?? fetch;
      const res = await doFetch(`${this.o.base}${fillPath(route.path, args.params)}`, {
        method: route.method,
        headers,
        // The page's cookies and referrer are of no use to the API; the bearer token is the only credential.
        credentials: 'omit',
        referrerPolicy: 'no-referrer',
        // The API never redirects; following one would send the bearer token somewhere else.
        redirect: 'error',
        signal: ctl.signal,
        ...(hasBody ? { body: JSON.stringify(args.body) } : {}),
      });
      if (res.status >= 500) return { ok: false, error: new TransportFailure('unavailable') };
      let json: unknown = {};
      const raw = res.status === 204 ? '' : await res.text();
      if (raw !== '') {
        try {
          json = JSON.parse(raw);
        } catch {
          // A proxy or a gateway answers 4xx with HTML or text: the status alone decides (404 not_found, 413 and 400 invalid, ...).
          if (!res.ok) return { ok: false, error: { code: byStatus(res.status) } };
          return { ok: false, error: new TransportFailure('malformed') };
        }
      }
      if (!res.ok) {
        const code = (json as { code?: unknown } | null)?.code;
        return { ok: false, error: { code: CODES.includes(code as ApiErrorCode) ? (code as ApiErrorCode) : byStatus(res.status) } };
      }
      const parsed = route.res.safeParse(json);
      if (!parsed.success) return { ok: false, error: new TransportFailure('malformed') };
      return { ok: true, value: parsed.data as T };
    } catch (e) {
      if (e instanceof Error && e.message.startsWith('Missing path parameter')) throw e;
      return { ok: false, error: new TransportFailure(ctl.signal.aborted ? 'timeout' : 'network') };
    } finally {
      clearTimeout(timer);
    }
  }
}
