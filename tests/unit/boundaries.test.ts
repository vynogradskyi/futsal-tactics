import { ESLint } from 'eslint';
import { describe, expect, it } from 'vitest';

/** The module-boundary rules must actually fire (ADR section 4). */
const eslint = new ESLint();
async function messages(code: string, filePath: string): Promise<string[]> {
  const [r] = await eslint.lintText(code, { filePath });
  return (r?.messages ?? []).map((m) => `${m.ruleId}: ${m.message}`);
}

describe('ESLint module boundaries', () => {
  it('core cannot import render, features, react or touch the DOM and clock', async () => {
    expect((await messages("import { x } from '@/render/tokens';\nexport const y = x;", 'src/core/a.ts')).join()).toMatch(/no-restricted-imports/);
    expect((await messages("import { x } from '@/features/board/BoardScreen';\nexport const y = x;", 'src/core/a.ts')).join()).toMatch(/no-restricted-imports/);
    expect((await messages("import React from 'react';\nexport const y = React;", 'src/core/a.ts')).join()).toMatch(/no-restricted-imports/);
    expect((await messages('export const y = window.innerWidth;', 'src/core/a.ts')).join()).toMatch(/no-restricted-globals/);
    expect((await messages('export const y = Date.now();', 'src/core/a.ts')).join()).toMatch(/no-restricted-properties/);
    expect((await messages('export const y = Math.random();', 'src/core/a.ts')).join()).toMatch(/no-restricted-properties/);
  });

  it('render/scene cannot import features, adapters or react', async () => {
    expect((await messages("import { x } from '@/features/board/BoardScreen';\nexport const y = x;", 'src/render/scene/a.ts')).join()).toMatch(/no-restricted-imports/);
    expect((await messages("import React from 'react';\nexport const y = React;", 'src/render/scene/a.ts')).join()).toMatch(/no-restricted-imports/);
  });

  it('adapters cannot import features; features cannot import firebase', async () => {
    expect((await messages("import { x } from '@/features/board/BoardScreen';\nexport const y = x;", 'src/adapters/a.ts')).join()).toMatch(/no-restricted-imports/);
    expect((await messages("import { x } from 'firebase/app';\nexport const y = x;", 'src/features/a.ts')).join()).toMatch(/no-restricted-imports/);
  });

  it('allowed imports stay clean', async () => {
    expect(await messages("import { config } from './config';\nexport const y = config;", 'src/core/a.ts')).toEqual([]);
    expect(await messages("import { config } from '@/core/config';\nexport const y = config;", 'src/render/scene/a.ts')).toEqual([]);
  });

  it('zod, wouter and firebase stay out of core, render, gif, features, i18n and the main entry', async () => {
    for (const file of ['src/core/a.ts', 'src/render/scene/a.ts', 'src/gif/a.ts', 'src/features/a.ts', 'src/adapters/boardStore.ts', 'src/main.tsx', 'src/i18n/a.ts']) {
      for (const lib of ['zod', 'wouter', 'firebase/app']) {
        expect((await messages(`import * as x from '${lib}';\nexport const y = x;`, file)).join(), `${lib} in ${file}`).toMatch(/no-restricted-imports/);
      }
    }
  });

  it('features and the main entry cannot statically import phase 2 code or the contract', async () => {
    expect((await messages("import { boot } from '@/phase2/boot';\nexport const y = boot;", 'src/features/a.ts')).join()).toMatch(/no-restricted-imports/);
    expect((await messages("import { routes } from '@/contract/routes';\nexport const y = routes;", 'src/features/a.ts')).join()).toMatch(/no-restricted-imports/);
    expect((await messages("import { routes } from '@/contract/routes';\nexport const y = routes;", 'src/main.tsx')).join()).toMatch(/no-restricted-imports/);
  });

  it('core cannot import the contract, phase 2 or the backend', async () => {
    expect((await messages("import { routes } from '@/contract/routes';\nexport const y = routes;", 'src/core/a.ts')).join()).toMatch(/no-restricted-imports/);
    expect((await messages("import { boot } from '@/phase2/boot';\nexport const y = boot;", 'src/core/a.ts')).join()).toMatch(/no-restricted-imports/);
  });

  it('contract imports only core and zod', async () => {
    expect(await messages("import { z } from 'zod';\nimport { config } from '@/core/config';\nexport const y = [z, config];", 'src/contract/a.ts')).toEqual([]);
    for (const bad of ["'@/render/tokens'", "'@/features/board/BoardScreen'", "'@/adapters/boardStore'", "'react'", "'firebase/app'", "'node:fs'", "'wouter'"]) {
      expect((await messages(`import * as x from ${bad};\nexport const y = x;`, 'src/contract/a.ts')).join(), bad).toMatch(/no-restricted-imports/);
    }
    expect((await messages('export const y = Date.now();', 'src/contract/a.ts')).join()).toMatch(/no-restricted-properties/);
  });

  it('backend imports only core and contract (firebase-admin only in the firestore store)', async () => {
    expect(await messages("import { routes } from '@/contract/routes';\nimport { config } from '@/core/config';\nexport const y = [routes, config];", 'backend/src/a.ts')).toEqual([]);
    for (const bad of ["'@/render/tokens'", "'@/features/board/BoardScreen'", "'@/adapters/boardStore'", "'@/phase2/boot'", "'react'", "'firebase/app'"]) {
      expect((await messages(`import * as x from ${bad};\nexport const y = x;`, 'backend/src/a.ts')).join(), bad).toMatch(/no-restricted-imports/);
    }
    expect((await messages("import { getFirestore } from 'firebase-admin/firestore';\nexport const y = getFirestore;", 'backend/src/handlers.ts')).join()).toMatch(/no-restricted-imports/);
    expect(await messages("import { getFirestore } from 'firebase-admin/firestore';\nexport const y = getFirestore;", 'backend/src/store/firestore.ts')).toEqual([]);
    expect(await messages("import { getFirestore } from 'firebase-admin/firestore';\nexport const y = getFirestore;", 'backend/src/store/emulator.ts')).toEqual([]);
    expect((await messages('export const y = Math.random();', 'backend/src/a.ts')).join()).toMatch(/no-restricted-properties/);
  });

  it('src/adapters/firebase may use firebase only dynamically; fake adapters never', async () => {
    const fb = 'src/adapters/firebase/a.ts';
    expect((await messages("import { initializeApp } from 'firebase/app';\nexport const y = initializeApp;", fb)).join()).toMatch(/no-restricted-syntax/);
    expect((await messages("export { getAuth } from 'firebase/auth';", fb)).join()).toMatch(/no-restricted-syntax/);
    expect(await messages("import type { FirebaseApp } from 'firebase/app';\nexport const load = async (): Promise<FirebaseApp> => (await import('firebase/app')).initializeApp({});", fb)).toEqual([]);
    expect((await messages("import { z } from 'zod';\nexport const y = z;", 'src/adapters/fake/a.ts')).join()).toBe('');
    expect((await messages("import { initializeApp } from 'firebase/app';\nexport const y = initializeApp;", 'src/adapters/fake/a.ts')).join()).toMatch(/no-restricted-imports/);
    expect((await messages("import { z } from 'zod';\nexport const y = z;", 'src/adapters/firebase/b.ts')).join()).toBe('');
  });

  it('the main entry may load phase 2 dynamically', async () => {
    expect(await messages("export const y = import('@/phase2/boot');", 'src/main.tsx')).toEqual([]);
  });
});
