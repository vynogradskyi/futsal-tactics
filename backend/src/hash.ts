import type { Hasher } from '@/core/ports';

/** SHA-256 as lowercase hex through WebCrypto. */
export const webCryptoHasher: Hasher = {
  async sha256Hex(text) {
    const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
    return [...new Uint8Array(d)].map((b) => b.toString(16).padStart(2, '0')).join('');
  },
};
