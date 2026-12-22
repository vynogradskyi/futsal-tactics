import type { Plugin } from 'vite';
export function serviceWorkerPlugin(): Plugin;
/** Files (chunks and their stylesheets) that only the account code needs; the service worker does not precache them. */
export function accountChunks(bundle: Record<string, unknown>): Set<string>;
