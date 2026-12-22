import { StoreError } from './Store';
import type { DocData, Json } from './Store';

/** Input checks shared by every Store, so both refuse the same things (paths, values a Firestore document cannot hold). */

/** Splits and validates a path; an even segment count is a document, an odd one a collection. */
export function segments(path: string): string[] {
  const parts = path.split('/');
  if (parts.length === 0 || parts.some((p) => p === '' || p === '.' || p === '..' || p.startsWith('__'))) throw new StoreError('invalid', `bad path: ${path}`);
  return parts;
}
export const docPath = (path: string): string => {
  if (segments(path).length % 2 !== 0) throw new StoreError('invalid', `not a document path: ${path}`);
  return path;
};
export const collectionPath = (path: string): string => {
  if (segments(path).length % 2 !== 1) throw new StoreError('invalid', `not a collection path: ${path}`);
  return path;
};

export function assertJson(v: unknown, at = ''): asserts v is Json {
  if (v === null || typeof v === 'string' || typeof v === 'boolean') return;
  if (typeof v === 'number') {
    if (!Number.isFinite(v)) throw new StoreError('invalid', `non-finite number at ${at}`);
    return;
  }
  if (Array.isArray(v)) {
    // Firestore refuses an array directly inside an array.
    if (v.some((x) => Array.isArray(x))) throw new StoreError('invalid', `nested array at ${at || 'root'}`);
    return v.forEach((x, i) => assertJson(x, `${at}[${i}]`));
  }
  if (typeof v === 'object' && Object.getPrototypeOf(v) === Object.prototype) {
    for (const [k, x] of Object.entries(v)) assertJson(x, `${at}.${k}`);
    return;
  }
  throw new StoreError('invalid', `unsupported value at ${at || 'root'}`);
}
export function checkedDoc(data: unknown): DocData {
  if (typeof data !== 'object' || data === null || Array.isArray(data)) throw new StoreError('invalid', 'a document is an object');
  assertJson(data);
  return structuredClone(data) as DocData;
}
