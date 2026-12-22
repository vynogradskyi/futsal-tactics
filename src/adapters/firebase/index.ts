import type { Services } from '@/core/ports';
import { createFirebaseServices } from './client';
import { NotConfiguredError, readRealConfig } from './config';
import { loadSdk } from './sdk';
import { HttpTransport } from './transport';

export { NotConfiguredError } from './config';
export { createFirebaseServices } from './client';

/**
 * The composition root of a `real` build. With every `VITE_FIREBASE_*` variable and `VITE_API_BASE` it returns the real adapters,
 * which do NOTHING until the first port call (Firebase is not even downloaded before that); without them it rejects with
 * `NotConfiguredError` and the shell shows "login is not available". PP-1, PP-3 and PP-6 are open: no deployed build sets them.
 */
export function createRealServices(env: Readonly<Record<string, unknown>> = import.meta.env): Promise<Services> {
  const cfg = readRealConfig(env);
  if (cfg === null) return Promise.reject(new NotConfiguredError());
  let sdk: ReturnType<typeof loadSdk> | null = null;
  // A failed load (a chunk that could not be fetched) is not remembered: the next call tries again.
  const load = (): ReturnType<typeof loadSdk> =>
    (sdk ??= loadSdk(cfg.firebase).catch((e: unknown) => {
      sdk = null;
      throw e;
    }));
  const transport = new HttpTransport({
    base: cfg.apiBase,
    token: async () => (await load()).auth.idToken(),
  });
  return Promise.resolve(createFirebaseServices({ sdk: load, transport }));
}
