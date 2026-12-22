import type { Rand } from '@/core/ports';

/** The production random source: the platform CSPRNG (browser and Node). Tests inject a seeded source instead. */
export const cryptoRand: Rand = {
  bytes(n) {
    const out = new Uint8Array(n);
    crypto.getRandomValues(out);
    return out;
  },
};
