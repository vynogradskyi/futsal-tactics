/**
 * Framework-free platform-api logic for the futsal app (staging area, nothing deploys from here: docs/08).
 * Imports only `@/core` and `@/contract` (lint, tests/unit/boundaries.test.ts). Slice 3: the endpoint handlers behind the
 * route table (`registry.ts`), the HTTP router (`http.ts`), the wiring (`app.ts`). `store/firestore.ts` (emulator only) is the Firestore-backed store.
 */
export { routes, routeById } from '@/contract/routes';
export const API_BASE = '/v1/futsal';
export { createApp } from './app';
export type { AppDeps } from './app';
export { createRouter } from './http';
export type { RouterDeps } from './http';
export { dispatch } from './registry';
export { defaultServerConfig } from './config';
export type { ServerConfig } from './config';
export type { Ctx, TokenMinter } from './ctx';
