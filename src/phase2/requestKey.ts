import type { Rand } from '@/core/ports';

/**
 * The platform CSPRNG for idempotency keys (STORY-141). The key logic itself lives in `core/teams/ids.ts` and takes the source as a
 * parameter, so the core stays free of DOM globals; this is the one place the browser's `crypto` is handed to it.
 */
export const webRand: Rand = {
  bytes(n) {
    const out = new Uint8Array(n);
    crypto.getRandomValues(out);
    return out;
  },
};
