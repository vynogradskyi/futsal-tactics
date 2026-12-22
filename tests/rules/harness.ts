import type { RulesTestEnvironment } from '@firebase/rules-unit-testing';
import { collection, collectionGroup, doc, getCountFromServer, getDoc, getDocs, query, setLogLevel, where } from 'firebase/firestore';
import type { Firestore, Query } from 'firebase/firestore';

// Denied requests are expected here: keep the SDK's own error log out of the test output.
setLogLevel('silent');

/** What a client read can come to: allowed, or refused by the rules. Any other failure is a broken test and is thrown. */
export async function allowed(p: Promise<unknown>): Promise<boolean> {
  try {
    await p;
    return true;
  } catch (e) {
    if ((e as { code?: string }).code === 'permission-denied') return false;
    throw e;
  }
}

export const ROOT = 'apps/futsal';
export const readDoc = (db: Firestore, path: string): Promise<unknown> => getDoc(doc(db, path));
export const readList = (db: Firestore, path: string, ...w: Array<[string, '==', unknown]>): Promise<unknown> =>
  getDocs(w.length === 0 ? collection(db, path) : query(collection(db, path), ...w.map(([f, op, v]) => where(f, op, v))));
export const readCount = (db: Firestore, path: string, ...w: Array<[string, '==', unknown]>): Promise<unknown> => {
  const q: Query = w.length === 0 ? collection(db, path) : query(collection(db, path), ...w.map(([f, op, v]) => where(f, op, v)));
  return getCountFromServer(q);
};
export const readGroup = (db: Firestore, id: string): Promise<unknown> => getDocs(collectionGroup(db, id));

export type Token = { firebase?: { sign_in_provider: 'custom' | 'google.com' | 'password' | 'anonymous' }; futsal?: boolean };
export const VALID: Token = { firebase: { sign_in_provider: 'custom' }, futsal: true };

/** A Firestore client for `uid` with the given token (`null` = not signed in). Cached by the caller. */
export function clientFor(env: RulesTestEnvironment, uid: string | null, token: Token = VALID): Firestore {
  const ctx = uid === null ? env.unauthenticatedContext() : env.authenticatedContext(uid, token as never);
  return ctx.firestore() as unknown as Firestore;
}
