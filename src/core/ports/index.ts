/** Clock port: domain code never reads the time directly. */
export interface Clock {
  now(): number;
}

/** Id generator port: domain code never calls Math.random or crypto directly. */
export interface IdGenerator {
  next(): string;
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
export { ok, err } from './result';
