/** Clock port: domain code never reads the time directly. */
export interface Clock {
  now(): number;
}

/** Id generator port: domain code never calls Math.random or crypto directly. */
export interface IdGenerator {
  next(): string;
}

/** Randomness port: the only source of random bytes for tokens and opaque ids (docs/04 6.6). Real code uses the platform CSPRNG; tests inject a seeded one. */
export interface Rand {
  /** `n` random bytes. */
  bytes(n: number): Uint8Array;
}

/** Hash port: SHA-256 as lowercase hex (invitation tokens are stored as their hash only). */
export interface Hasher {
  sha256Hex(text: string): Promise<string>;
}

export const fixedClock = (t = 0): Clock & { set(v: number): void } => {
  let v = t;
  return { now: () => v, set: (n) => void (v = n) };
};

export const counterIds = (prefix = 'id'): IdGenerator => {
  let n = 0;
  return { next: () => `${prefix}_${++n}` };
};

// Phase 2 ports (types only). The UI talks to the backend through these and nothing else (sdlc/project.md "Stack and layout").
export type * from './result';
export type * from './types';
export type * from './auth';
export type * from './teams';
export type * from './tactics';
export type * from './comments';
export { ok, err, errWith, errorDetail, TransportFailure } from './result';
export type * from './dev';
export type * from './services';
