import { EmulatorStore } from '../../backend/src/store/emulator';
import type { StoreFactory } from './api';

/** The emulator project of every emulator test (never a real one; `EmulatorStore` refuses anything not `demo-`). */
export const EMU_PROJECT = 'demo-futsal';

/** An EMPTY Firestore store on the local emulator per call; `cleanup` empties the project and closes the connection. */
export const firestoreFactory: StoreFactory = async () => {
  const store = EmulatorStore.create({ projectId: EMU_PROJECT });
  await store.clearAll();
  return { store, cleanup: async () => (await store.clearAll(), await store.close()) };
};
