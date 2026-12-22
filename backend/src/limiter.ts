import type { Clock } from '@/core/ports';
import type { RateLimit, ServerConfig } from './config';

/**
 * Sliding-window limiter (STORY-092). Keeps the timestamps of the accepted hits per key and action; a hit is refused when
 * `limit` hits already fall inside the last `windowMs`. Refused hits are not recorded (hammering does not extend the lock).
 * The clock is injected, so tests move time instead of waiting. State is per process: the production deployment needs a
 * shared store (platform decision, PP-1); this is the mechanism and the numbers (`ServerConfig`, assumed).
 */
export class RateLimiter {
  private readonly hits = new Map<string, number[]>();

  constructor(
    private readonly clock: Clock,
    private readonly config: ServerConfig['rateLimits'],
  ) {}

  limitFor(action: string): RateLimit {
    return this.config.byRoute[action] ?? this.config.default;
  }

  /** True when the hit is allowed (and counted). */
  allow(key: string, action: string): boolean {
    const { limit, windowMs } = this.limitFor(action);
    const now = this.clock.now();
    const id = `${action}\u0000${key}`;
    const kept = (this.hits.get(id) ?? []).filter((t) => now - t < windowMs);
    if (kept.length >= limit) {
      this.hits.set(id, kept);
      return false;
    }
    kept.push(now);
    this.hits.set(id, kept);
    return true;
  }
}
