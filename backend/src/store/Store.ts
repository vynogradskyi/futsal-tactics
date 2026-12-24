/**
 * The path-addressed subset of Firestore that the handlers use. `MemoryStore` (fake mode, unit tests) and `FirestoreStore`
 * (emulator only, slice 4) implement it; both must pass the shared contract suite `describeStore` (tests/backend/storeSuite.ts).
 *
 * Paths are slash-separated; an even number of segments is a document (`apps/futsal/teams/t1`), an odd number a collection
 * (`apps/futsal/teams/t1/members`). Documents are plain JSON objects: strings, finite numbers, booleans, null, arrays and
 * nested objects. `undefined`, `NaN`, functions and class instances are refused (Firestore refuses them too).
 */
export type Json = string | number | boolean | null | readonly Json[] | { readonly [key: string]: Json };
export type DocData = { readonly [key: string]: Json };

export type WhereOp = '==' | '!=' | '<' | '<=' | '>' | '>=' | 'in' | 'array-contains';
/** `field` may be a dotted path into nested objects (`a.b`). */
export interface Where {
  readonly field: string;
  readonly op: WhereOp;
  readonly value: Json;
}
export interface QueryOptions {
  readonly where?: readonly Where[];
  readonly orderBy?: { readonly field: string; readonly dir?: 'asc' | 'desc' };
  readonly limit?: number;
  /**
   * Paging: only documents whose id sorts strictly after this one, in id order (ascending). Needs no index. Valid without `orderBy`
   * only (a page of a field order has no stable cursor here); combining the two is `invalid`.
   */
  readonly startAfterId?: string;
}
export interface QueryDoc {
  readonly id: string;
  readonly path: string;
  readonly data: DocData;
}

export type StoreErrorCode = 'not_found' | 'invalid' | 'conflict' | 'contention';
export class StoreError extends Error {
  constructor(
    readonly code: StoreErrorCode,
    message?: string,
  ) {
    super(message ?? code);
    this.name = 'StoreError';
  }
}

export interface Reader {
  /** The document, or null when it does not exist. */
  get(path: string): Promise<DocData | null>;
  query(collection: string, options?: QueryOptions): Promise<readonly QueryDoc[]>;
}

export interface Writer {
  /** Creates or replaces the document. */
  set(path: string, data: DocData): Promise<void>;
  /** Merges top-level fields into an existing document; a missing document is `not_found`. Dotted keys are NOT paths here: top-level keys only. */
  update(path: string, patch: DocData): Promise<void>;
  delete(path: string): Promise<void>;
}

/**
 * Transaction handle. Like Firestore, all reads come before the first write (a read after a write is `invalid`), and the
 * writes become visible together when the function returns; if it throws, none of them apply. Writes on the handle are
 * buffered, so `set`, `update` and `delete` resolve at once.
 */
export interface Transaction extends Reader, Writer {}

export interface Store extends Reader, Writer {
  /**
   * Runs `fn` atomically. Races have exactly one winner: two transactions that read and then write the same document
   * serialise (MemoryStore) or one retries (Firestore). `fn` may run more than once, so it must be free of outside effects.
   */
  runTransaction<T>(fn: (tx: Transaction) => Promise<T>): Promise<T>;
  /** Deletes the document at `path` (when it is a document) and everything below it, subcollections included; returns how many documents were removed. A collection path deletes every document in it. */
  recursiveDelete(path: string): Promise<number>;
}
