import type { Clock } from '@/core/ports';
import type { RateLimit, ServerConfig } from './config';

/**
 * Sliding-window limiter (STORY-092). Keeps the timestamps of the accepted hits per key and action; a hit is refused when
 * `limit` hits already fall inside the last `windowMs`. Refused hits are not recorded (hammering does not extend the lock).
 * The clock is injected, so tests move time instead of waiting. State is per process: the production deployment needs a
 * shared store (platform decision, PP-1); this is the mechanism and the numbers (`ServerConfig`, assumed).
 *
 * Memory is bounded (review fix): keys whose hits are all older than their window are dropped (a sweep at most once a second), and `maxKeys` caps what a flood of distinct keys can hold: the
 * oldest-inserted keys go first (their owners start a fresh window, the safe direction for availability).
 */
const SWEEP_EVERY_MS = 1000;
const DEFAULT_MAX_KEYS = 50_000;

interface Entry {
  readonly windowMs: number;
  hits: number[];
}

export class RateLimiter {
  private readonly entries = new Map<string, Entry>();
  private lastSweep: number;
  private readonly maxKeys: number;

  constructor(
    private readonly clock: Clock,
    private readonly config: ServerConfig['rateLimits'],
    opts: { readonly maxKeys?: number } = {},
  ) {
    this.maxKeys = opts.maxKeys ?? DEFAULT_MAX_KEYS;
    this.lastSweep = clock.now();
  }

  limitFor(action: string): RateLimit {
    return this.config.byRoute[action] ?? this.config.default;
  }

  /** Number of keys held (tests and monitoring). */
  get size(): number {
    return this.entries.size;
  }

  private sweep(now: number): void {
    this.lastSweep = now;
    for (const [id, e] of this.entries) {
      e.hits = e.hits.filter((t) => now - t < e.windowMs);
      if (e.hits.length === 0) this.entries.delete(id);
    }
  }

  /** True when the hit is allowed (and counted). */
  allow(key: string, action: string): boolean {
    const { limit, windowMs } = this.limitFor(action);
    const now = this.clock.now();
    if (now - this.lastSweep >= SWEEP_EVERY_MS || now < this.lastSweep) this.sweep(now);
    const id = `${action}\u0000${key}`;
    const known = this.entries.get(id);
    const kept = (known?.hits ?? []).filter((t) => now - t < windowMs);
    if (kept.length >= limit) {
      if (known) known.hits = kept;
      return false;
    }
    kept.push(now);
    if (known) known.hits = kept;
    else {
      while (this.entries.size >= this.maxKeys) {
        const oldest = this.entries.keys().next();
        if (oldest.done) break;
        this.entries.delete(oldest.value);
      }
      this.entries.set(id, { windowMs, hits: kept });
    }
    return true;
  }
}
