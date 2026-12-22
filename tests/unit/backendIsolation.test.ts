import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const walk = (dir: string): string[] =>
  readdirSync(dir).flatMap((f) => {
    const p = join(dir, f);
    return statSync(p).isDirectory() ? walk(p) : /\.(ts|tsx)$/.test(p) ? [p] : [];
  });

describe('backend code stays out of the guest bundle', () => {
  const src = walk('src');
  const importsBackend = (text: string): boolean => /from\s+['"][^'"]*backend\/|import\(\s*['"][^'"]*backend\//.test(text);

  it('only src/phase2 and src/adapters/fake may import backend code (fake mode); the main entry path never does', () => {
    const offenders = src.filter((f) => importsBackend(readFileSync(f, 'utf8')) && !/^src\/(phase2|adapters\/fake)\//.test(f));
    expect(offenders).toEqual([]);
  });

  it('the test signer is reachable only from fake-mode code, never from the shared adapters or the guest entry', () => {
    const offenders = src.filter((f) => /telegramSign/.test(readFileSync(f, 'utf8')) && !/^src\/(phase2|adapters\/fake)\//.test(f));
    expect(offenders).toEqual([]);
  });

  it('the backend has no ambient time or randomness (lint also enforces this)', () => {
    for (const f of walk('backend/src')) {
      const text = readFileSync(f, 'utf8').replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, '');
      expect(text, f).not.toMatch(/Date\.now|Math\.random|new Date\(\)|randomUUID|performance\.now/);
    }
  });

  it('the synthetic bot token is the only token string in the repository sources', () => {
    const files = [...walk('backend'), ...walk('src'), ...walk('tests')];
    const real = files.filter((f) => /\b\d{8,10}:[A-Za-z0-9_-]{35}\b/.test(readFileSync(f, 'utf8')));
    expect(real).toEqual([]);
  });
});
