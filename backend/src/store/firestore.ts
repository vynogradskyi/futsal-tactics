import { deleteApp, initializeApp } from 'firebase-admin/app';
import type { App } from 'firebase-admin/app';
import { FieldPath, getFirestore } from 'firebase-admin/firestore';
import type { CollectionReference, DocumentReference, Firestore, Query, Transaction as AdminTransaction } from 'firebase-admin/firestore';
import { checkedDoc, collectionPath, docPath, segments } from './check';
import { StoreError } from './Store';
import type { DocData, QueryDoc, QueryOptions, Store, Transaction } from './Store';

/**
 * `Store` over Firestore through the Admin SDK, for the LOCAL EMULATOR ONLY (staging, docs/08). It cannot be pointed at a
 * live project by accident:
 * - the project id must start with `demo-` (the emulator's convention for projects that never exist in the cloud);
 * - `FIRESTORE_EMULATOR_HOST` must be set and name a loopback host (`127.0.0.1`, `localhost`, `[::1]`);
 * - no credentials are read or passed (the Admin SDK talks plain gRPC/REST to the emulator when the variable is set).
 * Moving to the platform's real store is a separate change that needs the owner's gate PP-1.
 */
export interface FirestoreStoreOptions {
  /** Must start with `demo-`. */
  readonly projectId: string;
  /** `host:port`; default `process.env.FIRESTORE_EMULATOR_HOST`. */
  readonly emulatorHost?: string;
  /** Transaction attempts before `contention`; default 10 (the SDK default is 5). */
  readonly maxAttempts?: number;
}

const LOOPBACK = /^(127\.0\.0\.1|localhost|\[::1\]):\d{1,5}$/;
/** Documents per batched write (the Firestore limit). */
export const BATCH_SIZE = 500;

let appCounter = 0;

export class FirestoreStore implements Store {
  private readonly app: App;
  private readonly db: Firestore;
  private readonly maxAttempts: number;
  readonly emulatorHost: string;
  readonly projectId: string;

  constructor(opts: FirestoreStoreOptions) {
    const host = opts.emulatorHost ?? process.env['FIRESTORE_EMULATOR_HOST'];
    if (!opts.projectId.startsWith('demo-')) throw new Error(`FirestoreStore works on the emulator only: the project id must start with "demo-" (got "${opts.projectId}")`);
    if (host === undefined || !LOOPBACK.test(host)) throw new Error('FirestoreStore works on the emulator only: set FIRESTORE_EMULATOR_HOST to a loopback host:port');
    // The SDK reads the variable itself; setting it here guarantees the emulator even if the caller passed the host as an option.
    process.env['FIRESTORE_EMULATOR_HOST'] = host;
    this.emulatorHost = host;
    this.projectId = opts.projectId;
    this.maxAttempts = opts.maxAttempts ?? 10;
    this.app = initializeApp({ projectId: opts.projectId }, `futsal-store-${++appCounter}`);
    this.db = getFirestore(this.app);
  }

  /** Releases the connection. */
  async close(): Promise<void> {
    await this.db.terminate();
    await deleteApp(this.app);
  }

  /** Deletes every document of the emulator project (the emulator's own REST call; refused for a non-loopback host by the constructor). */
  async clearAll(): Promise<void> {
    const res = await fetch(`http://${this.emulatorHost}/emulator/v1/projects/${this.projectId}/databases/(default)/documents`, { method: 'DELETE' });
    if (!res.ok) throw new Error(`emulator clear failed: ${res.status}`);
  }

  private doc(path: string): DocumentReference {
    return this.db.doc(docPath(path));
  }
  private col(path: string): CollectionReference {
    return this.db.collection(collectionPath(path));
  }

  get(path: string): Promise<DocData | null> {
    return this.guard(async () => {
      const snap = await this.doc(path).get();
      return snap.exists ? (snap.data() as DocData) : null;
    });
  }

  query(collection: string, options?: QueryOptions): Promise<readonly QueryDoc[]> {
    return this.guard(() => runQuery(this.build(collection, options), options));
  }

  async set(path: string, data: DocData): Promise<void> {
    const d = checkedDoc(data);
    await this.guard(() => this.doc(path).set(d));
  }

  async update(path: string, patch: DocData): Promise<void> {
    const p = checkedDoc(patch);
    // `update` with dotted keys would be a field PATH; the contract says top-level keys only, so each key is wrapped as a one-element path.
    await this.guard(() => this.doc(path).update(...flatten(p)));
  }

  async delete(path: string): Promise<void> {
    await this.guard(() => this.doc(path).delete().then(() => undefined));
  }

  /**
   * Deletes the document (if any) and everything below it, subcollections first, in batches of at most 500 writes. Documents
   * that do not exist but have subcollections ("phantom" parents) are walked too. Returns the number of documents removed.
   */
  recursiveDelete(path: string): Promise<number> {
    const parts = segments(path);
    return this.guard(() => (parts.length % 2 === 0 ? this.deleteDocTree(this.db.doc(path)) : this.deleteCollectionTree(this.db.collection(path))));
  }

  private async deleteDocTree(ref: DocumentReference): Promise<number> {
    let n = 0;
    for (const sub of await ref.listCollections()) n += await this.deleteCollectionTree(sub);
    const snap = await ref.get();
    if (snap.exists) {
      await ref.delete();
      n++;
    }
    return n;
  }

  private async deleteCollectionTree(col: CollectionReference): Promise<number> {
    let n = 0;
    for (;;) {
      const page = await col.select().limit(BATCH_SIZE).get();
      if (page.empty) break;
      for (const d of page.docs) for (const sub of await d.ref.listCollections()) n += await this.deleteCollectionTree(sub);
      const batch = this.db.batch();
      for (const d of page.docs) batch.delete(d.ref);
      await batch.commit();
      n += page.size;
    }
    // what is left are documents that do not exist themselves but hold subcollections
    for (const ref of await col.listDocuments()) n += await this.deleteDocTree(ref);
    return n;
  }

  runTransaction<T>(fn: (tx: Transaction) => Promise<T>): Promise<T> {
    return this.guard(() =>
      this.db.runTransaction(
        async (t) => {
          let wrote = false;
          let open = true;
          const live = (): void => {
            if (!open) throw new StoreError('invalid', 'transaction is finished');
          };
          const reading = (): void => {
            live();
            if (wrote) throw new StoreError('invalid', 'a transaction reads before it writes');
          };
          const tx: Transaction = {
            get: async (path) => {
              reading();
              const snap = await t.get(this.doc(path));
              return snap.exists ? (snap.data() as DocData) : null;
            },
            query: async (collection, options) => {
              reading();
              return runTxQuery(t, this.build(collection, options), options);
            },
            set: async (path, data) => {
              live();
              const d = checkedDoc(data);
              wrote = true;
              t.set(this.doc(path), d);
            },
            update: async (path, patch) => {
              live();
              const p = checkedDoc(patch);
              wrote = true;
              t.update(this.doc(path), ...flatten(p));
            },
            delete: async (path) => {
              live();
              wrote = true;
              t.delete(this.doc(path));
            },
          };
          try {
            return await fn(tx);
          } finally {
            open = false;
          }
        },
        { maxAttempts: this.maxAttempts },
      ),
    );
  }

  private build(collection: string, options: QueryOptions = {}): Query {
    let q: Query = this.col(collection);
    for (const w of options.where ?? []) q = q.where(w.field, w.op, w.value);
    if (options.orderBy) q = q.orderBy(options.orderBy.field, options.orderBy.dir ?? 'asc');
    if (options.limit !== undefined) {
      if (!Number.isInteger(options.limit) || options.limit < 0) throw new StoreError('invalid', 'limit');
      if (options.limit > 0) q = q.limit(options.limit);
    }
    return q;
  }

  /** Maps SDK failures to the Store vocabulary; a StoreError passes through. */
  private async guard<T>(fn: () => Promise<T>): Promise<T> {
    try {
      return await fn();
    } catch (e) {
      throw mapError(e);
    }
  }
}

const isZeroLimit = (o: QueryOptions | undefined): boolean => o?.limit === 0;

async function runQuery(q: Query, options: QueryOptions | undefined): Promise<readonly QueryDoc[]> {
  if (isZeroLimit(options)) return [];
  return toDocs(await q.get());
}
async function runTxQuery(t: AdminTransaction, q: Query, options: QueryOptions | undefined): Promise<readonly QueryDoc[]> {
  if (isZeroLimit(options)) return [];
  return toDocs(await t.get(q));
}
const toDocs = (snap: { docs: ReadonlyArray<{ id: string; ref: { path: string }; data(): unknown }> }): QueryDoc[] =>
  snap.docs.map((d) => ({ id: d.id, path: d.ref.path, data: d.data() as DocData }));

/** `update(field, value, ...)` form: top-level keys are literal names (a one-segment FieldPath), never dotted paths. */
function flatten(patch: DocData): [FieldPath, unknown, ...unknown[]] {
  const entries = Object.entries(patch);
  if (entries.length === 0) throw new StoreError('invalid', 'an update needs at least one field');
  return entries.flatMap(([k, v]) => [new FieldPath(k), v]) as [FieldPath, unknown, ...unknown[]];
}

const GRPC_NOT_FOUND = 5;
const GRPC_ABORTED = 10;
const GRPC_INVALID = 3;

function mapError(e: unknown): unknown {
  if (e instanceof StoreError) return e;
  const code = (e as { code?: unknown } | null)?.code;
  const message = e instanceof Error ? e.message : String(e);
  if (code === GRPC_NOT_FOUND) return new StoreError('not_found', message);
  if (code === GRPC_ABORTED || /too much contention|aborted/i.test(message)) return new StoreError('contention', message);
  if (code === GRPC_INVALID || /cannot be used|Unsupported field value|invalid/i.test(message)) return new StoreError('invalid', message);
  return e;
}
