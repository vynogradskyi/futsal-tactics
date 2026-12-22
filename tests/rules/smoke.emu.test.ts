import { readFileSync } from 'node:fs';
import { assertFails, initializeTestEnvironment, type RulesTestEnvironment } from '@firebase/rules-unit-testing';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { doc, getDoc, setDoc } from 'firebase/firestore';

/**
 * Smoke test of the emulator set-up (slice 1): the emulator runs, the rules file is loaded and enforced.
 * Project id is `demo-futsal` (never a real project). The real rules tests are matrix, negative and live (slice 4).
 */
let env: RulesTestEnvironment;

beforeAll(async () => {
  env = await initializeTestEnvironment({
    projectId: 'demo-futsal',
    firestore: { rules: readFileSync('backend/firestore.rules', 'utf8') },
  });
});
beforeEach(async () => {
  await env.clearFirestore();
});
afterAll(async () => {
  await env.cleanup();
});

describe('emulator smoke', () => {
  it('runs on the demo project and stores data when rules are bypassed', async () => {
    await env.withSecurityRulesDisabled(async (ctx) => {
      await setDoc(doc(ctx.firestore(), 'apps/futsal/teams/t1'), { name: 'Demo Team' });
      const snap = await getDoc(doc(ctx.firestore(), 'apps/futsal/teams/t1'));
      expect(snap.data()).toEqual({ name: 'Demo Team' });
    });
  });

  it('enforces deny-all for anonymous and for signed-in clients (reads and writes)', async () => {
    await env.withSecurityRulesDisabled(async (ctx) => {
      await setDoc(doc(ctx.firestore(), 'apps/futsal/teams/t1'), { name: 'Demo Team' });
    });
    const anon = env.unauthenticatedContext().firestore();
    const user = env.authenticatedContext('u_synthetic01').firestore();
    await assertFails(getDoc(doc(anon, 'apps/futsal/teams/t1')));
    await assertFails(getDoc(doc(user, 'apps/futsal/teams/t1')));
    await assertFails(setDoc(doc(user, 'apps/futsal/teams/t2'), { name: 'x' }));
  });
});
