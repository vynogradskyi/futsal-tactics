import { describe, expect, it } from 'vitest';
import { EmulatorStore } from '../../backend/src/store/emulator';
import { firestoreFactory } from '../support/emu';
import { describeStore } from './storeSuite';

// The same contract suite as MemoryStore (tests/backend/memoryStore.test.ts), over the Firestore emulator.
describeStore('FirestoreStore (emulator)', firestoreFactory);

describe('FirestoreStore guards', () => {
  it('refuses a project id that does not start with demo-', () => {
    expect(() => EmulatorStore.create({ projectId: 'futsal-prod', emulatorHost: '127.0.0.1:8080' })).toThrow(/demo-/);
  });
  it('refuses a host that is not loopback', () => {
    expect(() => EmulatorStore.create({ projectId: 'demo-futsal', emulatorHost: 'firestore.googleapis.com:443' })).toThrow(/loopback/);
    expect(() => EmulatorStore.create({ projectId: 'demo-futsal', emulatorHost: '10.0.0.5:8080' })).toThrow(/loopback/);
  });
  it('recursiveDelete walks more than one batch of 500', async () => {
    const h = await firestoreFactory();
    try {
      const s = h.store;
      for (let i = 0; i < 3; i++) {
        await Promise.all(Array.from({ length: 400 }, (_, j) => s.set(`apps/futsal/teams/t1/tactics/k${i * 400 + j}`, { n: j })));
      }
      expect(await s.recursiveDelete('apps/futsal/teams/t1/tactics')).toBe(1200);
      expect(await s.query('apps/futsal/teams/t1/tactics')).toEqual([]);
    } finally {
      await h.cleanup?.();
    }
  });
});
