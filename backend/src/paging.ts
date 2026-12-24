import type { QueryDoc, QueryOptions, Reader } from './store/Store';

/** Documents per round trip of a paged read. Large enough to be cheap, small enough that one answer stays far below the gRPC limit. */
export const PAGE_SIZE = 300;

export interface PageOptions {
  readonly where?: QueryOptions['where'];
  readonly pageSize?: number;
  /** Resume after this document id (exclusive). */
  readonly startAfterId?: string;
}

/**
 * Reads a whole collection in pages of `pageSize` documents ordered by document id (`startAfterId`, no index). Works on a
 * store and inside a transaction (a `Reader`). The pages are yielded one by one, so a caller that only filters or counts
 * never holds the whole collection.
 */
export async function* pages(r: Reader, collection: string, opts: PageOptions = {}): AsyncGenerator<readonly QueryDoc[]> {
  const size = opts.pageSize ?? PAGE_SIZE;
  let after: string | undefined = opts.startAfterId;
  for (;;) {
    const page = await r.query(collection, { ...(opts.where ? { where: opts.where } : {}), limit: size, ...(after !== undefined ? { startAfterId: after } : {}) });
    if (page.length === 0) return;
    yield page;
    if (page.length < size) return;
    after = page[page.length - 1]!.id;
  }
}

/** The whole collection (or the part that matches `where`) as one list, read in pages. */
export async function pageAll(r: Reader, collection: string, opts: PageOptions = {}): Promise<QueryDoc[]> {
  const out: QueryDoc[] = [];
  for await (const p of pages(r, collection, opts)) out.push(...p);
  return out;
}
