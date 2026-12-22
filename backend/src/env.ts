import type { Clock, Hasher, Rand } from '@/core/ports';
import type { Store } from './store/Store';

/** Everything a handler may touch. No ambient time, randomness or global state: tests and fake mode inject their own. */
export interface Env {
  readonly store: Store;
  readonly clock: Clock;
  readonly rand: Rand;
  readonly hasher: Hasher;
}
