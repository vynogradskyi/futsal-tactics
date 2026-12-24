import type { Ctx } from '../ctx';
import type { QueryDoc, Reader, Store, Where } from '../store/Store';

/**
 * A long operation stopped because its time for this call ran out. NOT a failure of the data: everything done so far stays done
 * and a repeat of the same call continues. The router answers 503 `unavailable` (with `Retry-After`), the code the contract
 * already allows for transport failures, so no new error code is added.
 */
export class RetryLater extends Error {
  constructor(what: string) {
    super(`${what}: deadline reached, repeat the call`);
    this.name = 'RetryLater';
  }
}

export interface Deadline {
  /** Throws `RetryLater` once the time of this call is used up. */
  check(what: string): void;
}

/** The deadline of one call: `config.deadlineMs` from now, by the injected clock. */
export function deadlineOf(ctx: Pick<Ctx, 'clock' | 'config'>): Deadline {
  const end = ctx.clock.now() + ctx.config.deadlineMs;
  return {
    check: (what) => {
      if (ctx.clock.now() >= end) throw new RetryLater(what);
    },
  };
}

export const NO_DEADLINE: Deadline = { check: () => undefined };

/**
 * Drains a collection: reads up to `size` documents that match `where`, hands them to `handle`, and repeats until none are
 * left. `handle` MUST remove (or change so they no longer match) every document it is given; a round that returns the same
 * first and last document again is a stuck loop and throws, so a bug cannot spin forever. The deadline is checked before every
 * round. Returns how many documents were handled.
 */
export async function drain(
  r: Reader,
  collection: string,
  opts: { readonly where?: readonly Where[]; readonly size: number; readonly deadline?: Deadline; readonly what?: string },
  handle: (batch: readonly QueryDoc[]) => Promise<void>,
): Promise<number> {
  const deadline = opts.deadline ?? NO_DEADLINE;
  const what = opts.what ?? collection;
  let total = 0;
  let last = '';
  for (;;) {
    deadline.check(what);
    const batch = await r.query(collection, { ...(opts.where ? { where: opts.where } : {}), limit: opts.size });
    if (batch.length === 0) return total;
    const mark = `${batch[0]!.id}|${batch[batch.length - 1]!.id}|${batch.length}`;
    if (mark === last) throw new Error(`drain of ${what} did not make progress`);
    last = mark;
    await handle(batch);
    total += batch.length;
  }
}

/** Deletes plain documents in transactions of at most `size` deletes each (the deadline is checked before every chunk) (a blind delete needs no read; the write limit is 500 per transaction). */
export async function deleteInBatches(store: Store, docPaths: readonly string[], size: number, deadline: Deadline = NO_DEADLINE, what = 'delete'): Promise<void> {
  for (let i = 0; i < docPaths.length; i += size) {
    deadline.check(what);
    const chunk = docPaths.slice(i, i + size);
    await store.runTransaction(async (tx) => {
      for (const p of chunk) await tx.delete(p);
    });
  }
}
