/**
 * Framework-free platform-api logic for the futsal app (staging area, nothing deploys from here: docs/08).
 * Imports only `@/core` and `@/contract` (lint, tests/unit/boundaries.test.ts). Slice 2 onwards adds handlers,
 * the Store and the in-memory store.
 */
export { routes, routeById } from '@/contract/routes';
export const API_BASE = '/v1/futsal';
