import { StoreError } from './Store';
import type { DocData, Json, QueryDoc, QueryOptions, Store, Transaction, Where } from './Store';

/** Splits and validates a path; an even segment count is a document, an odd one a collection. */
function segments(path: string): string[] {
  const parts = path.split('/');
  if (parts.length === 0 || parts.some((p) => p === '' || p === '.' || p === '..' || p.startsWith('__'))) throw new StoreError('invalid', `bad path: ${path}`);
  return parts;
}
const docPath = (path: string): string => {
  if (segments(path).length % 2 !== 0) throw new StoreError('invalid', `not a document path: ${path}`);
  return path;
};
const collectionPath = (path: string): string => {
  if (segments(path).length % 2 !== 1) throw new StoreError('invalid', `not a collection path: ${path}`);
  return path;
};

function assertJson(v: unknown, at = ''): asserts v is Json {
  if (v === null || typeof v === 'string' || typeof v === 'boolean') return;
  if (typeof v === 'number') {
    if (!Number.isFinite(v)) throw new StoreError('invalid', `non-finite number at ${at}`);
    return;
  }
  if (Array.isArray(v)) return v.forEach((x, i) => assertJson(x, `${at}[${i}]`));
  if (typeof v === 'object' && Object.getPrototypeOf(v) === Object.prototype) {
    for (const [k, x] of Object.entries(v)) assertJson(x, `${at}.${k}`);
    return;
  }
  throw new StoreError('invalid', `unsupported value at ${at || 'root'}`);
}
function checkedDoc(data: unknown): DocData {
  if (typeof data !== 'object' || data === null || Array.isArray(data)) throw new StoreError('invalid', 'a document is an object');
  assertJson(data);
  return structuredClone(data) as DocData;
}

const fieldOf = (data: DocData, field: string): Json | undefined => {
  let cur: Json | undefined = data;
  for (const k of field.split('.')) {
    if (cur === null || typeof cur !== 'object' || Array.isArray(cur)) return undefined;
    cur = (cur as { readonly [key: string]: Json })[k];
  }
  return cur;
};

/** Firestore-like ordering for the scalar types used here: numbers before strings; same-type values compare naturally. */
function compare(a: Json | undefined, b: Json | undefined): number {
  const rank = (v: Json | undefined): number => (v === undefined || v === null ? 0 : typeof v === 'boolean' ? 1 : typeof v === 'number' ? 2 : typeof v === 'string' ? 3 : 4);
  const ra = rank(a);
  const rb = rank(b);
  if (ra !== rb) return ra - rb;
  if (ra === 4) return JSON.stringify(a) < JSON.stringify(b) ? -1 : JSON.stringify(a) > JSON.stringify(b) ? 1 : 0;
  return a! < b! ? -1 : a! > b! ? 1 : 0;
}
const equal = (a: Json | undefined, b: Json | undefined): boolean => compare(a, b) === 0 && JSON.stringify(a) === JSON.stringify(b);

function matches(data: DocData, w: Where): boolean {
  const v = fieldOf(data, w.field);
  switch (w.op) {
    case '==':
      return v !== undefined && equal(v, w.value);
    case '!=':
      return v !== undefined && !equal(v, w.value);
    case '<':
      return v !== undefined && compare(v, w.value) < 0;
    case '<=':
      return v !== undefined && compare(v, w.value) <= 0;
    case '>':
      return v !== undefined && compare(v, w.value) > 0;
    case '>=':
      return v !== undefined && compare(v, w.value) >= 0;
    case 'in':
      return v !== undefined && Array.isArray(w.value) && w.value.some((x) => equal(v, x));
    case 'array-contains':
      return Array.isArray(v) && v.some((x) => equal(x, w.value));
  }
}

type Docs = Map<string, DocData>;

function runQuery(docs: Docs, collection: string, options: QueryOptions = {}): QueryDoc[] {
  collectionPath(collection);
  const prefix = `${collection}/`;
  let out: QueryDoc[] = [];
  for (const [path, data] of docs) {
    if (!path.startsWith(prefix)) continue;
    const id = path.slice(prefix.length);
    if (id.includes('/')) continue; // a document of a subcollection
    if ((options.where ?? []).every((w) => matches(data, w))) out.push({ id, path, data: structuredClone(data) });
  }
  const dir = options.orderBy?.dir === 'desc' ? -1 : 1;
  const by = options.orderBy?.field;
  out.sort((a, b) => (by === undefined ? 0 : dir * compare(fieldOf(a.data, by), fieldOf(b.data, by))) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  if (options.limit !== undefined) {
    if (!Number.isInteger(options.limit) || options.limit < 0) throw new StoreError('invalid', 'limit');
    out = out.slice(0, options.limit);
  }
  return out;
}

function applyUpdate(docs: Docs, path: string, patch: DocData): void {
  const cur = docs.get(docPath(path));
  if (!cur) throw new StoreError('not_found', path);
  docs.set(path, { ...cur, ...checkedDoc(patch) });
}

/**
 * In-memory Store for fake mode and unit tests. Every operation, including a whole transaction, runs under one lock, so
 * the schedule is serial: two transactions that read and then write the same document cannot both succeed on a stale
 * read (races have exactly one winner, with no retry needed). A function passed to `runTransaction` must use the handle,
 * not the store (the store would wait for the lock the transaction holds).
 */
export class MemoryStore implements Store {
  private docs: Docs = new Map();
  private tail: Promise<unknown> = Promise.resolve();

  private locked<T>(fn: () => Promise<T> | T): Promise<T> {
    const run = this.tail.then(fn, fn);
    this.tail = run.catch(() => undefined);
    return run;
  }

  get(path: string): Promise<DocData | null> {
    return this.locked(() => {
      const d = this.docs.get(docPath(path));
      return d ? structuredClone(d) : null;
    });
  }
  query(collection: string, options?: QueryOptions): Promise<readonly QueryDoc[]> {
    return this.locked(() => runQuery(this.docs, collection, options));
  }
  set(path: string, data: DocData): Promise<void> {
    return this.locked(() => void this.docs.set(docPath(path), checkedDoc(data)));
  }
  update(path: string, patch: DocData): Promise<void> {
    return this.locked(() => applyUpdate(this.docs, path, patch));
  }
  delete(path: string): Promise<void> {
    return this.locked(() => void this.docs.delete(docPath(path)));
  }
  recursiveDelete(path: string): Promise<number> {
    return this.locked(() => {
      const p = segments(path).join('/');
      let n = 0;
      for (const key of [...this.docs.keys()]) {
        if (key === p || key.startsWith(`${p}/`)) {
          this.docs.delete(key);
          n++;
        }
      }
      return n;
    });
  }

  runTransaction<T>(fn: (tx: Transaction) => Promise<T>): Promise<T> {
    return this.locked(async () => {
      // Writes go to a copy-on-write overlay: the committed state changes only if `fn` completes.
      const ops: Array<() => void> = [];
      let wrote = false;
      let open = true;
      const guard = (): void => {
        if (!open) throw new StoreError('invalid', 'transaction is finished');
      };
      const staged: Docs = new Map(this.docs);
      const tx: Transaction = {
        get: async (path) => {
          guard();
          if (wrote) throw new StoreError('invalid', 'a transaction reads before it writes');
          const d = this.docs.get(docPath(path));
          return d ? structuredClone(d) : null;
        },
        query: async (collection, options) => {
          guard();
          if (wrote) throw new StoreError('invalid', 'a transaction reads before it writes');
          return runQuery(this.docs, collection, options);
        },
        set: async (path, data) => {
          guard();
          wrote = true;
          const d = checkedDoc(data);
          docPath(path);
          ops.push(() => void staged.set(path, d));
        },
        update: async (path, patch) => {
          guard();
          wrote = true;
          docPath(path);
          const p = checkedDoc(patch);
          ops.push(() => applyUpdate(staged, path, p));
        },
        delete: async (path) => {
          guard();
          wrote = true;
          docPath(path);
          ops.push(() => void staged.delete(path));
        },
      };
      try {
        const result = await fn(tx);
        open = false;
        for (const op of ops) op(); // a failing op (update of a missing document) throws before the commit below
        this.docs = staged;
        return result;
      } finally {
        open = false;
      }
    });
  }
}
