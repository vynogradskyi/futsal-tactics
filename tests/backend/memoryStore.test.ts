import { describe, expect, it } from 'vitest';
import { MemoryStore } from '../../backend/src/store/memory';
import { describeStore } from './storeSuite';

describeStore('MemoryStore', () => ({ store: new MemoryStore() }));

describe('MemoryStore specifics', () => {
  it('refuses a read after a write inside a transaction (as Firestore does)', async () => {
    const s = new MemoryStore();
    await expect(
      s.runTransaction(async (tx) => {
        await tx.set('a/b', { x: 1 });
        await tx.get('a/b');
      }),
    ).rejects.toMatchObject({ code: 'invalid' });
  });

  it('a transaction handle is dead after the transaction ends', async () => {
    const s = new MemoryStore();
    let leaked: Parameters<Parameters<MemoryStore['runTransaction']>[0]>[0] | undefined;
    await s.runTransaction(async (tx) => void (leaked = tx));
    await expect(leaked!.get('a/b')).rejects.toMatchObject({ code: 'invalid' });
  });

  it('plain operations queue behind a running transaction (strictly serial)', async () => {
    const s = new MemoryStore();
    await s.set('a/b', { n: 0 });
    let release!: () => void;
    const gate = new Promise<void>((r) => (release = r));
    const order: string[] = [];
    const tx = s.runTransaction(async (t) => {
      const d = await t.get('a/b');
      await gate;
      await t.set('a/b', { n: (d!['n'] as number) + 1 });
      order.push('tx');
    });
    const write = s.set('a/b', { n: 100 }).then(() => order.push('write'));
    release();
    await Promise.all([tx, write]);
    expect(order).toEqual(['tx', 'write']);
    expect(await s.get('a/b')).toEqual({ n: 100 });
  });
});
