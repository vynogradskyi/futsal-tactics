import type { Result } from '@/core/ports';
import { liveApiError, liveRoutes } from './liveContract';

/**
 * Live-compatibility guard (docs/09 7.2): every answer the backend gives to a route the LIVE client already calls must parse with the
 * frozen response schema of that client (`liveContract.ts`). `makeApi().call` runs it on every answer of every backend suite, memory and
 * emulator, so a new field in an old answer fails the suite that produced it. Routes the live client does not know are skipped.
 * Failures name the route and the schema paths only, never the data.
 */
/**
 * Error codes the LIVE client does not know. Its transport (`main`, `HttpTransport.call`) keeps a body code only when it is one of its eight, and otherwise
 * decides by the HTTP status (401/403 forbidden, 404 not_found, 429 rate_limited, anything else `invalid`). So a new code is safe exactly when the status the
 * server sends for it maps to a code the live client knows; `liveSeen` applies that mapping, and the strict live error schema then checks the result.
 */
const NEW_CODE_STATUS: Readonly<Record<string, number>> = { account_deleting: 409 };
const liveByStatus = (status: number): string => (status === 401 || status === 403 ? 'forbidden' : status === 404 ? 'not_found' : status === 429 ? 'rate_limited' : 'invalid');
export function liveSeen(error: { readonly code: string }): { readonly code: string } {
  const status = NEW_CODE_STATUS[error.code];
  return status === undefined ? error : { code: liveByStatus(status) };
}

export const liveRouteIds = (): string[] => liveRoutes.map((r) => r.id);

/** Answers that can only exist after the NEW client edited something: the live client never makes or reads them through these routes. */
const newDataOnly = (routeId: string, value: unknown): boolean =>
  (routeId === 'comments.list' || routeId === 'tactics.get') &&
  Array.isArray(value) &&
  value.some((c) => typeof c === 'object' && c !== null && 'editedAt' in c);

export function assertLiveParses(routeId: string, r: Result<unknown>): void {
  const route = liveRoutes.find((x) => x.id === routeId);
  if (!route) return;
  if (!r.ok) {
    const e = liveApiError.safeParse(liveSeen(r.error));
    if (!e.success) throw new Error(`live client cannot parse the error answer of ${routeId}`);
    return;
  }
  if (newDataOnly(routeId, r.value)) return;
  const p = route.res.safeParse(r.value ?? {});
  if (!p.success) {
    throw new Error(`live client cannot parse the answer of ${routeId}: ${[...new Set(p.error.issues.map((i) => `${i.code}@${i.path.map((k) => (typeof k === 'number' ? '#' : k)).join('.')}`))].slice(0, 8).join(', ')}`);
  }
}
