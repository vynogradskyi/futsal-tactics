import { FirestoreStore } from '../../backend/src/store/firestore';
import type { StoreFactory } from './api';

/** The emulator project of every emulator test (never a real one; `FirestoreStore` refuses anything not `demo-`). */
export const EMU_PROJECT = 'demo-futsal';

/** An EMPTY Firestore store on the local emulator per call; `cleanup` empties the project and closes the connection. */
export const firestoreFactory: StoreFactory = async () => {
  const store = new FirestoreStore({ projectId: EMU_PROJECT });
  await store.clearAll();
  return { store, cleanup: async () => (await store.clearAll(), await store.close()) };
};
