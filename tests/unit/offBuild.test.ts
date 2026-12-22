import { mkdtempSync, readdirSync, readFileSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { build } from 'vite';

/**
 * Guard for the guest board (metric M4): the production build, VITE_PHASE2=off, contains no phase 2 code at all.
 * The test builds into a temporary folder itself (about a second), so it does not depend on `dist/`.
 */
// The last group are property names of the phase 2 constants (src/core/teams/config.ts): they must not sit in the guest bundle.
const FORBIDDEN = ['phase2', 'firebase', 'telegram', 'fake', 'memorystore', 'zod', 'invitationttlms', 'maxteamsperuser', 'maxtacticsperteam', 'maxuserid', 'maxfieldchars', 'teamnamemin', 'invitationtokenbytes'];
const out: string[] = [];

async function buildWith(flag: 'off' | 'fake'): Promise<string> {
  const dir = mkdtempSync(join(tmpdir(), `futsal-${flag}-`));
  out.push(dir);
  const before = process.env['VITE_PHASE2'];
  process.env['VITE_PHASE2'] = flag;
  try {
    await build({ configFile: 'vite.config.ts', logLevel: 'silent', build: { outDir: dir, emptyOutDir: true, reportCompressedSize: false } });
  } finally {
    if (before === undefined) delete process.env['VITE_PHASE2'];
    else process.env['VITE_PHASE2'] = before;
  }
  return dir;
}

function textFiles(dir: string): { file: string; text: string }[] {
  return readdirSync(dir, { recursive: true, encoding: 'utf8' })
    .filter((f) => /\.(js|css|html|json|mjs)$/.test(f) && statSync(join(dir, f)).isFile())
    .map((file) => ({ file, text: readFileSync(join(dir, file), 'utf8').toLowerCase() }));
}

afterAll(() => {
  for (const d of out) rmSync(d, { recursive: true, force: true });
});

describe('off build contains no phase 2 code', () => {
  it('has none of the forbidden strings in any emitted text file', async () => {
    const files = textFiles(await buildWith('off'));
    expect(files.length).toBeGreaterThan(3);
    const hits = files.flatMap(({ file, text }) => FORBIDDEN.filter((w) => text.includes(w)).map((w) => `${file}: ${w}`));
    expect(hits).toEqual([]);
  }, 60_000);

  it('control: the same grep does find the phase 2 chunk in a fake build', async () => {
    const files = textFiles(await buildWith('fake'));
    expect(files.some(({ text }) => text.includes('phase2'))).toBe(true);
    expect(files.some(({ file }) => /boot-.*\.js$/.test(file))).toBe(true);
  }, 60_000);
});
