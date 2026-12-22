import type { Clock, Hasher, UserId } from '@/core/ports';
import type { TokenMinter } from './ctx';

/**
 * Fake mode and tests only: an opaque, signed-looking session token (`ft1.<uid>.<expiry>.<signature>`). The signature is a
 * SHA-256 over the secret and the payload; it stops accidents in the fake backend, it is NOT the platform's token and offers
 * no security (real signing is the platform's, PP-1). Never used outside the fake backend and tests.
 */
export class FakeSessionTokens implements TokenMinter {
  constructor(
    private readonly hasher: Hasher,
    private readonly secret: string,
    private readonly clock: Clock,
    private readonly ttlMs: number,
  ) {}

  async mint(uid: UserId, claims: { readonly futsal: true }): Promise<string> {
    const payload = `${uid}.${this.clock.now() + this.ttlMs}.${claims.futsal ? 'f' : ''}`;
    return `ft1.${payload}.${await this.sign(payload)}`;
  }

  /** The uid of a valid, unexpired token, else null. */
  async verify(token: string): Promise<UserId | null> {
    const m = /^ft1\.(u_[a-z0-9]{8,40})\.(\d{1,16})\.(f)\.([0-9a-f]{64})$/.exec(token);
    if (!m) return null;
    const [, uid, exp, flag, sig] = m as unknown as [string, UserId, string, string, string];
    if ((await this.sign(`${uid}.${exp}.${flag}`)) !== sig) return null;
    return this.clock.now() < Number(exp) ? uid : null;
  }

  private sign(payload: string): Promise<string> {
    return this.hasher.sha256Hex(`${this.secret}|${payload}`);
  }
}
