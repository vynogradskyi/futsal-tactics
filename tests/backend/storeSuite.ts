import { afterEach, describe, expect, it } from 'vitest';
import type { DocData, Store } from '../../backend/src/store/Store';
import type { StoreHarness } from '../support/api';

/**
 * The shared Store contract suite. `MemoryStore` runs it in `npm test` (tests/backend/memoryStore.test.ts); the
 * Firestore-backed store runs the same suite against the local emulator (slice 4, `*.emu.test.ts`). The factory returns an
 * EMPTY store for each test; `cleanup` (optional) releases it.
 */
export type { StoreHarness };

const BASE = 'apps/futsal/teams';

export function describeStore(name: string, factory: () => Promise<StoreHarness> | StoreHarness): void {
  describe(`Store contract: ${name}`, () => {
    let h: StoreHarness | undefined;
    const make = async (): Promise<Store> => {
      h = await factory();
      return h.store;
    };
    afterEach(async () => {
      await h?.cleanup?.();
      h = undefined;
    });

    describe('documents', () => {
      it('get of a missing document is null; set then get round-trips nested JSON', async () => {
        const s = await make();
        expect(await s.get(`${BASE}/t1`)).toBeNull();
        const doc: DocData = { name: 'Demo Team', n: 3, ok: true, nothing: null, list: [1, 'a', { z: 1 }], nested: { a: { b: 2 } } };
        await s.set(`${BASE}/t1`, doc);
        expect(await s.get(`${BASE}/t1`)).toEqual(doc);
      });

      it('returns copies: changing a result never changes the store', async () => {
        const s = await make();
        await s.set(`${BASE}/t1`, { list: [1], o: { a: 1 } });
        const got = (await s.get(`${BASE}/t1`)) as { list: number[]; o: { a: number } };
        got.list.push(2);
        got.o.a = 9;
        expect(await s.get(`${BASE}/t1`)).toEqual({ list: [1], o: { a: 1 } });
      });

      it('set replaces the whole document', async () => {
        const s = await make();
        await s.set(`${BASE}/t1`, { a: 1, b: 2 });
        await s.set(`${BASE}/t1`, { c: 3 });
        expect(await s.get(`${BASE}/t1`)).toEqual({ c: 3 });
      });

      it('update merges top-level fields and refuses a missing document', async () => {
        const s = await make();
        await s.set(`${BASE}/t1`, { a: 1, b: 2 });
        await s.update(`${BASE}/t1`, { b: 3, c: 4 });
        expect(await s.get(`${BASE}/t1`)).toEqual({ a: 1, b: 3, c: 4 });
        await expect(s.update(`${BASE}/missing`, { a: 1 })).rejects.toMatchObject({ code: 'not_found' });
        expect(await s.get(`${BASE}/missing`)).toBeNull();
      });

      it('delete is idempotent', async () => {
        const s = await make();
        await s.set(`${BASE}/t1`, { a: 1 });
        await s.delete(`${BASE}/t1`);
        await s.delete(`${BASE}/t1`);
        expect(await s.get(`${BASE}/t1`)).toBeNull();
      });

      it('refuses values a document cannot hold and bad paths', async () => {
        const s = await make();
        await expect(s.set(`${BASE}/t1`, { a: undefined } as unknown as DocData)).rejects.toMatchObject({ code: 'invalid' });
        await expect(s.set(`${BASE}/t1`, { a: Number.NaN })).rejects.toMatchObject({ code: 'invalid' });
        await expect(s.set(`${BASE}/t1`, { a: new Date(0) } as unknown as DocData)).rejects.toMatchObject({ code: 'invalid' });
        await expect(s.set(`${BASE}/t1`, { a: [[1], [2]] })).rejects.toMatchObject({ code: 'invalid' }); // an array inside an array
        await expect(s.set(BASE, { a: 1 })).rejects.toMatchObject({ code: 'invalid' }); // a collection path
        await expect(s.get(`${BASE}//t1`)).rejects.toMatchObject({ code: 'invalid' });
        await expect(s.get('')).rejects.toMatchObject({ code: 'invalid' });
        await expect(s.query(`${BASE}/t1`)).rejects.toMatchObject({ code: 'invalid' }); // a document path
        expect(await s.get(`${BASE}/t1`)).toBeNull();
      });
    });

    describe('query', () => {
      const seed = async (s: Store): Promise<void> => {
        await s.set(`${BASE}/t1/members/u_a`, { role: 'teamAdmin', joinedAt: 10, tags: ['x', 'y'], who: { name: 'A' } });
        await s.set(`${BASE}/t1/members/u_b`, { role: 'player', joinedAt: 20, tags: ['y'], who: { name: 'B' } });
        await s.set(`${BASE}/t1/members/u_c`, { role: 'player', joinedAt: 30, tags: [], who: { name: 'C' } });
        await s.set(`${BASE}/t1/members/u_a/notes/n1`, { role: 'player', joinedAt: 1 }); // a subcollection: never in the parent's result
        await s.set(`${BASE}/t2/members/u_z`, { role: 'player', joinedAt: 5 }); // another collection
      };
      const ids = (r: readonly { id: string }[]): string[] => r.map((d) => d.id);

      it('lists one collection by id, without subcollections or siblings', async () => {
        const s = await make();
        await seed(s);
        const r = await s.query(`${BASE}/t1/members`);
        expect(ids(r)).toEqual(['u_a', 'u_b', 'u_c']);
        expect(r[0]!.path).toBe(`${BASE}/t1/members/u_a`);
        expect(await s.query(`${BASE}/t9/members`)).toEqual([]);
      });

      it('where: equality, inequality, ranges, in, array-contains, nested field and a conjunction', async () => {
        const s = await make();
        await seed(s);
        const q = async (...where: Parameters<Store['query']>[1] extends infer O ? (O extends { where?: infer W } ? NonNullable<W> : never) : never) => ids(await s.query(`${BASE}/t1/members`, { where }));
        expect(await q({ field: 'role', op: '==', value: 'player' })).toEqual(['u_b', 'u_c']);
        expect(await q({ field: 'role', op: '!=', value: 'player' })).toEqual(['u_a']);
        expect(await q({ field: 'joinedAt', op: '>', value: 10 })).toEqual(['u_b', 'u_c']);
        expect(await q({ field: 'joinedAt', op: '>=', value: 10 }, { field: 'joinedAt', op: '<', value: 30 })).toEqual(['u_a', 'u_b']);
        expect(await q({ field: 'joinedAt', op: '<=', value: 10 })).toEqual(['u_a']);
        expect(await q({ field: 'role', op: 'in', value: ['teamAdmin', 'coach'] })).toEqual(['u_a']);
        expect(await q({ field: 'tags', op: 'array-contains', value: 'y' })).toEqual(['u_a', 'u_b']);
        expect(await q({ field: 'who.name', op: '==', value: 'B' })).toEqual(['u_b']);
        expect(await q({ field: 'role', op: '==', value: 'player' }, { field: 'joinedAt', op: '>', value: 20 })).toEqual(['u_c']);
      });

      it('orderBy and limit', async () => {
        const s = await make();
        await seed(s);
        const col = `${BASE}/t1/members`;
        expect(ids(await s.query(col, { orderBy: { field: 'joinedAt', dir: 'desc' } }))).toEqual(['u_c', 'u_b', 'u_a']);
        expect(ids(await s.query(col, { orderBy: { field: 'joinedAt' }, limit: 2 }))).toEqual(['u_a', 'u_b']);
        expect(ids(await s.query(col, { limit: 0 }))).toEqual([]);
      });
    });

    describe('paging (startAfterId)', () => {
      it('pages a collection by document id; with where; the last page is short; a transaction pages too', async () => {
        const s = await make();
        const col = `${BASE}/t1/tactics`;
        for (let i = 0; i < 7; i++) await s.set(`${col}/k${i}`, { n: i, even: i % 2 === 0 });
        await s.set(`${col}/k3/comments/c1`, { x: 1 }); // a subcollection document is never in the page
        const ids = (r: readonly { id: string }[]): string[] => r.map((d) => d.id);
        expect(ids(await s.query(col, { limit: 3 }))).toEqual(['k0', 'k1', 'k2']);
        expect(ids(await s.query(col, { limit: 3, startAfterId: 'k2' }))).toEqual(['k3', 'k4', 'k5']);
        expect(ids(await s.query(col, { limit: 3, startAfterId: 'k5' }))).toEqual(['k6']);
        expect(ids(await s.query(col, { limit: 3, startAfterId: 'k6' }))).toEqual([]);
        expect(ids(await s.query(col, { startAfterId: 'k0', where: [{ field: 'even', op: '==', value: true }], limit: 2 }))).toEqual(['k2', 'k4']);
        expect(ids(await s.query(col, { startAfterId: 'k1-missing' }))).toEqual(['k2', 'k3', 'k4', 'k5', 'k6']); // the cursor need not exist
        expect(ids(await s.runTransaction((tx) => tx.query(col, { limit: 2, startAfterId: 'k4' })))).toEqual(['k5', 'k6']);
      });

      it('refuses startAfterId together with orderBy, and an empty cursor', async () => {
        const s = await make();
        const col = `${BASE}/t1/tactics`;
        await s.set(`${col}/k1`, { n: 1 });
        await expect(s.query(col, { startAfterId: 'k0', orderBy: { field: 'n' } })).rejects.toMatchObject({ code: 'invalid' });
        await expect(s.query(col, { startAfterId: '' })).rejects.toMatchObject({ code: 'invalid' });
      });
    });

    describe('query edge cases (Firestore semantics)', () => {
      it('orderBy leaves out documents without the field; ties break by id in the same direction', async () => {
        const s = await make();
        const col = `${BASE}/t1/members`;
        await s.set(`${col}/u_a`, { n: 1 });
        await s.set(`${col}/u_b`, { n: 1 });
        await s.set(`${col}/u_c`, { other: true });
        await s.set(`${col}/u_d`, { n: 0 });
        const ids = (r: readonly { id: string }[]): string[] => r.map((d) => d.id);
        expect(ids(await s.query(col, { orderBy: { field: 'n' } }))).toEqual(['u_d', 'u_a', 'u_b']);
        expect(ids(await s.query(col, { orderBy: { field: 'n', dir: 'desc' } }))).toEqual(['u_b', 'u_a', 'u_d']);
        expect(ids(await s.query(col))).toEqual(['u_a', 'u_b', 'u_c', 'u_d']);
      });

      it('a range filter never matches a value of another type; != and == need the field', async () => {
        const s = await make();
        const col = `${BASE}/t1/members`;
        await s.set(`${col}/u_a`, { v: 5 });
        await s.set(`${col}/u_b`, { v: 'text' });
        await s.set(`${col}/u_c`, { w: 1 });
        const ids = async (where: Parameters<Store['query']>[1]): Promise<string[]> => (await s.query(col, where)).map((d) => d.id);
        expect(await ids({ where: [{ field: 'v', op: '>', value: 1 }] })).toEqual(['u_a']);
        expect(await ids({ where: [{ field: 'v', op: '>=', value: 'a' }] })).toEqual(['u_b']);
        expect(await ids({ where: [{ field: 'v', op: '!=', value: 5 }] })).toEqual(['u_b']);
        expect(await ids({ where: [{ field: 'v', op: '==', value: null }] })).toEqual([]);
      });
    });

    describe('transactions', () => {
      it('commits reads and writes together and returns the function result', async () => {
        const s = await make();
        await s.set(`${BASE}/t1`, { n: 1 });
        const out = await s.runTransaction(async (tx) => {
          const d = await tx.get(`${BASE}/t1`);
          await tx.set(`${BASE}/t1`, { n: (d!['n'] as number) + 1 });
          await tx.set(`${BASE}/t2`, { fresh: true });
          await tx.update(`${BASE}/t1`, { touched: true });
          return 'done';
        });
        expect(out).toBe('done');
        expect(await s.get(`${BASE}/t1`)).toEqual({ n: 2, touched: true });
        expect(await s.get(`${BASE}/t2`)).toEqual({ fresh: true });
      });

      it('a throwing function applies nothing and rethrows', async () => {
        const s = await make();
        await s.set(`${BASE}/t1`, { n: 1 });
        await expect(
          s.runTransaction(async (tx) => {
            await tx.set(`${BASE}/t1`, { n: 99 });
            await tx.set(`${BASE}/t2`, { x: 1 });
            throw new Error('boom');
          }),
        ).rejects.toThrow('boom');
        expect(await s.get(`${BASE}/t1`)).toEqual({ n: 1 });
        expect(await s.get(`${BASE}/t2`)).toBeNull();
      });

      it('an update of a missing document inside a transaction fails and applies nothing', async () => {
        const s = await make();
        await expect(
          s.runTransaction(async (tx) => {
            await tx.set(`${BASE}/t1`, { n: 1 });
            await tx.update(`${BASE}/missing`, { n: 1 });
          }),
        ).rejects.toBeDefined();
        expect(await s.get(`${BASE}/t1`)).toBeNull();
      });

      it('a delete inside a transaction applies at commit', async () => {
        const s = await make();
        await s.set(`${BASE}/t1`, { n: 1 });
        await s.runTransaction(async (tx) => {
          await tx.get(`${BASE}/t1`);
          await tx.delete(`${BASE}/t1`);
        });
        expect(await s.get(`${BASE}/t1`)).toBeNull();
      });

      it('queries inside a transaction see the committed state', async () => {
        const s = await make();
        await s.set(`${BASE}/t1/members/u_a`, { role: 'teamAdmin' });
        await s.set(`${BASE}/t1/members/u_b`, { role: 'player' });
        const n = await s.runTransaction(async (tx) => (await tx.query(`${BASE}/t1/members`, { where: [{ field: 'role', op: '==', value: 'teamAdmin' }] })).length);
        expect(n).toBe(1);
      });

      it('RACE: two accepts of one single-use invitation, exactly one wins (N35)', async () => {
        const s = await make();
        await s.set(`${BASE}/t1/invites/i1`, { usedBy: null });
        const accept = (uid: string): Promise<boolean> =>
          s.runTransaction(async (tx) => {
            const inv = await tx.get(`${BASE}/t1/invites/i1`);
            if (inv!['usedBy'] !== null) return false;
            await tx.update(`${BASE}/t1/invites/i1`, { usedBy: uid });
            await tx.set(`${BASE}/t1/members/${uid}`, { role: 'player' });
            return true;
          });
        const results = await Promise.all([accept('u_a'), accept('u_b'), accept('u_c')]);
        expect(results.filter(Boolean)).toHaveLength(1);
        const members = await s.query(`${BASE}/t1/members`);
        expect(members).toHaveLength(1);
        expect((await s.get(`${BASE}/t1/invites/i1`))!['usedBy']).toBe(members[0]!.id);
      });

      it('RACE: concurrent read-modify-write increments lose nothing', async () => {
        const s = await make();
        await s.set(`${BASE}/t1`, { n: 0 });
        await Promise.all(
          Array.from({ length: 8 }, () =>
            s.runTransaction(async (tx) => {
              const d = await tx.get(`${BASE}/t1`);
              await tx.set(`${BASE}/t1`, { n: (d!['n'] as number) + 1 });
            }),
          ),
        );
        expect((await s.get(`${BASE}/t1`))!['n']).toBe(8);
      });

      it('RACE: two removals of two team admins leave at least one (last-admin guard, AC-S056-1)', async () => {
        const s = await make();
        await s.set(`${BASE}/t1/members/u_a`, { role: 'teamAdmin', active: true });
        await s.set(`${BASE}/t1/members/u_b`, { role: 'teamAdmin', active: true });
        const remove = (uid: string): Promise<boolean> =>
          s.runTransaction(async (tx) => {
            const admins = await tx.query(`${BASE}/t1/members`, { where: [{ field: 'role', op: '==', value: 'teamAdmin' }, { field: 'active', op: '==', value: true }] });
            if (admins.length <= 1) return false;
            await tx.update(`${BASE}/t1/members/${uid}`, { active: false });
            return true;
          });
        const r = await Promise.all([remove('u_a'), remove('u_b')]);
        expect(r.filter(Boolean)).toHaveLength(1);
        const left = await s.query(`${BASE}/t1/members`, { where: [{ field: 'active', op: '==', value: true }] });
        expect(left).toHaveLength(1);
      });
    });

    describe('recursiveDelete', () => {
      const seed = async (s: Store): Promise<void> => {
        await s.set(`${BASE}/t1`, { name: 'one' });
        await s.set(`${BASE}/t1/members/u_a`, { r: 1 });
        await s.set(`${BASE}/t1/tactics/k1`, { r: 1 });
        await s.set(`${BASE}/t1/tactics/k1/comments/c1`, { r: 1 });
        await s.set(`${BASE}/t1/tactics/k1/comments/c2`, { r: 1 });
        await s.set(`${BASE}/t10`, { name: 'ten' }); // a sibling whose id starts with the same characters
        await s.set(`${BASE}/t10/members/u_z`, { r: 1 });
        await s.set(`${BASE}/t2`, { name: 'two' });
      };

      it('removes the document and everything below it, and nothing else', async () => {
        const s = await make();
        await seed(s);
        expect(await s.recursiveDelete(`${BASE}/t1`)).toBe(5);
        expect(await s.get(`${BASE}/t1`)).toBeNull();
        expect(await s.query(`${BASE}/t1/members`)).toEqual([]);
        expect(await s.query(`${BASE}/t1/tactics/k1/comments`)).toEqual([]);
        expect(await s.get(`${BASE}/t10`)).toEqual({ name: 'ten' });
        expect(await s.get(`${BASE}/t10/members/u_z`)).toEqual({ r: 1 });
        expect(await s.get(`${BASE}/t2`)).toEqual({ name: 'two' });
      });

      it('works on a collection path and on a missing document, and is repeatable', async () => {
        const s = await make();
        await seed(s);
        expect(await s.recursiveDelete(`${BASE}/t1/tactics`)).toBe(3);
        expect(await s.get(`${BASE}/t1/members/u_a`)).toEqual({ r: 1 });
        expect(await s.recursiveDelete(`${BASE}/nope`)).toBe(0);
        expect(await s.recursiveDelete(`${BASE}/t1`)).toBe(2);
        expect(await s.recursiveDelete(`${BASE}/t1`)).toBe(0);
      });

      it('removes subcollection documents even when the parent document no longer exists', async () => {
        const s = await make();
        await s.set(`${BASE}/t1/members/u_a`, { r: 1 });
        expect(await s.recursiveDelete(`${BASE}/t1`)).toBe(1);
        expect(await s.get(`${BASE}/t1/members/u_a`)).toBeNull();
      });

      it('a collection delete also reaches subcollections of documents that do not exist (orphans of a half-done delete)', async () => {
        const s = await make();
        await s.set(`${BASE}/t1/tactics/k1`, { r: 1 });
        await s.set(`${BASE}/t1/tactics/ghost/comments/c1`, { r: 1 }); // no document `ghost`, only its comment
        expect(await s.recursiveDelete(`${BASE}/t1/tactics`)).toBe(2);
        expect(await s.get(`${BASE}/t1/tactics/ghost/comments/c1`)).toBeNull();
        expect(await s.query(`${BASE}/t1/tactics`)).toEqual([]);
      });
    });
  });
}
