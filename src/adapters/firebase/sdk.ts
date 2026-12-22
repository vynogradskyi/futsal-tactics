import type * as FS from 'firebase/firestore';
import type { Firestore } from 'firebase/firestore';
import type { FirebaseConfig } from './config';

/** The Firestore functions the adapters use (a type only: the module itself is imported dynamically). */
export type FirestoreFns = Pick<typeof FS, 'collection' | 'doc' | 'getDoc' | 'onSnapshot' | 'orderBy' | 'query' | 'where'>;

/** The few things the adapters need from Firebase Auth. Uids only; no user object leaves this seam. */
export interface AuthHandle {
  /** Calls back with the uid of the signed-in person or null; the first call reports the restored state. */
  onUid(cb: (uid: string | null) => void): () => void;
  signInWithCustomToken(token: string): Promise<void>;
  signOut(): Promise<void>;
  /** The ID token of the current person (refreshed by the SDK when it is about to expire); null when signed out. */
  idToken(): Promise<string | null>;
}

export interface Sdk {
  readonly auth: AuthHandle;
  readonly fs: FirestoreFns;
  readonly db: Firestore;
}

/**
 * Loads Firebase on first use: three dynamic imports (app, auth, firestore), each its own lazy chunk. Nothing of Firebase is in the
 * guest bundle or in the entry of the account code; a person who never logs in downloads none of it.
 */
export async function loadSdk(config: FirebaseConfig): Promise<Sdk> {
  const [appMod, authMod, fs] = await Promise.all([import('firebase/app'), import('firebase/auth'), import('firebase/firestore')]);
  const app = appMod.getApps()[0] ?? appMod.initializeApp({ apiKey: config.apiKey, authDomain: config.authDomain, projectId: config.projectId, appId: config.appId });
  // NOT getAuth(): its default resolver is the popup/redirect one, which can load an iframe from `authDomain` (blocked by the planned
  // CSP, docs/08 13.5) and is not needed: the only sign-in is a custom token. IndexedDB persistence with local storage as the fallback.
  let auth;
  try {
    auth = authMod.initializeAuth(app, { persistence: [authMod.indexedDBLocalPersistence, authMod.browserLocalPersistence] });
  } catch (e) {
    if ((e as { code?: unknown } | null)?.code !== 'auth/already-initialized') throw e;
    auth = authMod.getAuth(app); // a retry after a failed chunk load: the instance exists, getAuth only returns it
  }
  const handle: AuthHandle = {
    onUid: (cb) => authMod.onAuthStateChanged(auth, (u) => cb(u === null ? null : u.uid)),
    signInWithCustomToken: async (token) => void (await authMod.signInWithCustomToken(auth, token)),
    signOut: () => authMod.signOut(auth),
    idToken: async () => (auth.currentUser === null ? null : await auth.currentUser.getIdToken()),
  };
  return { auth: handle, fs, db: fs.getFirestore(app) };
}
