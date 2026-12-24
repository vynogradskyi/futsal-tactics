import type { Result } from '@/core/ports';
import { liveApiError, liveRoutes } from './liveContract';

/**
 * Live-compatibility guard (docs/09 7.2): every answer the backend gives to a route the LIVE client already calls must parse with the
 * frozen response schema of that client (`liveContract.ts`). `makeApi().call` runs it on every answer of every backend suite, memory and
 * emulator, so a new field in an old answer fails the suite that produced it. Routes the live client does not know are skipped.
 * Failures name the route and the schema paths only, never the data.
 */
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
    const e = liveApiError.safeParse(r.error);
    if (!e.success) throw new Error(`live client cannot parse the error answer of ${routeId}`);
    return;
  }
  if (newDataOnly(routeId, r.value)) return;
  const p = route.res.safeParse(r.value ?? {});
  if (!p.success) {
    throw new Error(`live client cannot parse the answer of ${routeId}: ${[...new Set(p.error.issues.map((i) => `${i.code}@${i.path.map((k) => (typeof k === 'number' ? '#' : k)).join('.')}`))].slice(0, 8).join(', ')}`);
  }
}
