import type { Hasher, Rand } from '@/core/ports';

/** Deterministic random source for tests (xorshift128, 32-bit state words from a seed). Never use outside tests. */
export function seededRand(seed = 1): Rand {
  let a = seed | 0 || 1;
  let b = 0x9e3779b9 ^ a;
  let c = 0x243f6a88 ^ (a << 7);
  let d = 0xb7e15162 ^ (a >>> 3);
  const next = (): number => {
    const t = a ^ (a << 11);
    a = b;
    b = c;
    c = d;
    d = (d ^ (d >>> 19) ^ (t ^ (t >>> 8))) | 0;
    return d >>> 0;
  };
  for (let i = 0; i < 16; i++) next();
  return {
    bytes(n) {
      const out = new Uint8Array(n);
      for (let i = 0; i < n; i++) out[i] = next() & 255;
      return out;
    },
  };
}

/** SHA-256 through WebCrypto, the same primitive as production. */
export const testHasher: Hasher = {
  async sha256Hex(text) {
    const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
    return [...new Uint8Array(d)].map((b) => b.toString(16).padStart(2, '0')).join('');
  },
};
