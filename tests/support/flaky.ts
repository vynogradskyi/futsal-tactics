import type { DocData, QueryDoc, QueryOptions, Store, Transaction } from '../../backend/src/store/Store';

/**
 * A Store that delegates to another and fails ONE chosen operation, to prove resumability (the delete cascade, the
 * anonymising pass). `failOn` counts calls of that operation from now on; the n-th one throws, the rest pass.
 */
export class FlakyStore implements Store {
  private counts = new Map<string, number>();
  private plan: { op: 'recursiveDelete' | 'runTransaction' | 'delete'; nth: number } | null = null;

  constructor(private readonly inner: Store) {}

  failOn(op: 'recursiveDelete' | 'runTransaction' | 'delete', nth: number): void {
    this.counts.clear();
    this.plan = { op, nth };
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
  query(c: string, o?: QueryOptions): Promise<readonly QueryDoc[]> {
    return this.inner.query(c, o);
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
    return this.inner.recursiveDelete(p);
  }
  async runTransaction<T>(fn: (tx: Transaction) => Promise<T>): Promise<T> {
    this.tick('runTransaction');
    return this.inner.runTransaction(fn);
  }
}
