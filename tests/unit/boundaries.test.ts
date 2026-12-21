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
});
