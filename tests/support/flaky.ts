import type { DocData, QueryDoc, QueryOptions, Store, Transaction } from '../../backend/src/store/Store';

/**
 * A Store that delegates to another and fails ONE chosen operation, to prove resumability (the delete cascade, the
 * anonymising pass). `failOn` counts calls of that operation from now on; the n-th one throws, the rest pass.
 */
export class FlakyStore implements Store {
  private counts = new Map<string, number>();
  private hook: { match: string; fn: () => Promise<void>; done: boolean } | null = null;
  private queryHook: { match: string; fn: () => Promise<void>; done: boolean } | null = null;
  private plan: { op: 'recursiveDelete' | 'runTransaction' | 'delete'; nth: number } | null = null;

  constructor(private readonly inner: Store) {}

  failOn(op: 'recursiveDelete' | 'runTransaction' | 'delete', nth: number): void {
    this.counts.clear();
    this.plan = { op, nth };
  }
  /** Runs `fn` ONCE, right after the first `recursiveDelete` of a path that contains `match` (a "something else happened meanwhile" point). */
  afterRecursiveDelete(match: string, fn: () => Promise<void>): void {
    this.hook = { match, fn, done: false };
  }
  /** Runs `fn` ONCE, after the first `query` of a collection whose path contains `match` that returned something and before the caller sees the answer. */
  afterQuery(match: string, fn: () => Promise<void>): void {
    this.queryHook = { match, fn, done: false };
  }
  heal(): void {
    this.plan = null;
  }
  private tick(op: string): void {
    const n = (this.counts.get(op) ?? 0) + 1;
    this.counts.set(op, n);
    if (this.plan && this.plan.op === op && this.plan.nth === n) throw new Error(`injected failure in ${op} #${n}`);
  }

  get(path: string): Promise<DocData | null> {
    return this.inner.get(path);
  }
  async query(c: string, o?: QueryOptions): Promise<readonly QueryDoc[]> {
    const docs = await this.inner.query(c, o);
    if (this.queryHook && !this.queryHook.done && docs.length > 0 && c.includes(this.queryHook.match)) {
      this.queryHook.done = true;
      await this.queryHook.fn();
    }
    return docs;
  }
  set(p: string, d: DocData): Promise<void> {
    return this.inner.set(p, d);
  }
  update(p: string, d: DocData): Promise<void> {
    return this.inner.update(p, d);
  }
  async delete(p: string): Promise<void> {
    this.tick('delete');
    return this.inner.delete(p);
  }
  async recursiveDelete(p: string): Promise<number> {
    this.tick('recursiveDelete');
    const n = await this.inner.recursiveDelete(p);
    if (this.hook && !this.hook.done && p.includes(this.hook.match)) {
      this.hook.done = true;
      await this.hook.fn();
    }
    return n;
  }
  async runTransaction<T>(fn: (tx: Transaction) => Promise<T>): Promise<T> {
    this.tick('runTransaction');
    return this.inner.runTransaction(fn);
  }
}
