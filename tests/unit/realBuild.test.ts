import { mkdtempSync, readdirSync, readFileSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { build } from 'vite';

/**
 * The `real` build (VITE_PHASE2=real, docs/08 section 17): the real adapters with Firebase in separate lazy chunks, no fake world, no
 * Telegram script unless `VITE_TELEGRAM_REAL=1` plus a bot name. Built into a temporary folder with PLACEHOLDER variables only.
 */
const out: string[] = [];
afterAll(() => {
  for (const d of out) rmSync(d, { recursive: true, force: true });
});

async function buildMode(mode: 'real' | 'fake', extraEnv: Record<string, string> = {}): Promise<{ file: string; text: string }[]> {
  const dir = mkdtempSync(join(tmpdir(), 'futsal-real-'));
  out.push(dir);
  const env = { VITE_PHASE2: mode, ...extraEnv };
  const before = Object.keys(env).map((n) => process.env[n]);
  Object.assign(process.env, env);
  try {
    await build({ configFile: 'vite.config.ts', logLevel: 'silent', build: { outDir: dir, emptyOutDir: true, reportCompressedSize: false } });
  } finally {
    Object.keys(env).forEach((n, i) => (before[i] === undefined ? delete process.env[n] : (process.env[n] = before[i])));
  }
  return readdirSync(dir, { recursive: true, encoding: 'utf8' })
    .filter((f) => /\.(js|css|html|json|mjs)$/.test(f) && statSync(join(dir, f)).isFile())
    .map((file) => ({ file, text: readFileSync(join(dir, file), 'utf8') }));
}

const buildReal = (extraEnv: Record<string, string> = {}) => buildMode('real', extraEnv);

describe('real build', () => {
  it('has the real adapters, Firebase only in lazy chunks, no fake world, no Telegram script', async () => {
    const files = await buildReal();
    const lower = files.map((f) => ({ ...f, text: f.text.toLowerCase() }));
    // the lost-answer test aid of the fake adapter (STORY-141) never ships in the real build
    for (const w of ['memorystore', 'futsal.fake', 'synthetic_test_token', 'telegram.org', 'telegram-widget', 'losenextanswer', '__futsalfake']) {
      expect(lower.filter((f) => f.text.includes(w)).map((f) => `${f.file}: ${w}`), w).toEqual([]);
    }
    const entry = lower.filter((f) => /^assets\/index-[\w-]+\.js$/.test(f.file));
    expect(entry).toHaveLength(1);
    // the guest entry never reaches Firebase, the API client or the account code
    for (const w of ['firestore', 'firebase', 'apps/futsal', 'platform-api', 'signincustomtoken', 'wouter', 'zod']) expect(entry[0]!.text.includes(w), w).toBe(false);
    // Firebase Auth and Firestore are in their own chunks, which the service worker does not precache
    const firestore = lower.filter((f) => f.file.startsWith('assets/') && f.text.includes('onsnapshot') && f.text.includes('where'));
    expect(firestore.length).toBeGreaterThan(0);
    const sw = lower.find((f) => f.file === 'sw.js')!;
    expect(sw.text).not.toMatch(/assets\/(boot|firebase|index\.esm)-/);
    expect(files.some((f) => /^assets\/boot-.*\.js$/.test(f.file))).toBe(true);
  }, 120_000);

  it('the Telegram widget is compiled in only with the flag AND a numeric bot id (control)', async () => {
    const withFlag = await buildReal({ VITE_TELEGRAM_REAL: '1', VITE_TELEGRAM_BOT_ID: '1234567890' });
    expect(withFlag.some((f) => f.text.includes('telegram.org/js/telegram-widget.js'))).toBe(true);
    const noName = await buildReal({ VITE_TELEGRAM_REAL: '1', VITE_TELEGRAM_BOT_ID: '' });
    expect(noName.some((f) => f.text.toLowerCase().includes('telegram-widget'))).toBe(false);
  }, 120_000);

  it('the fake build has the lost-answer test aid in exactly one chunk, never in the entry (control for the real-build check)', async () => {
    const files = await buildMode('fake');
    const holders = files.filter((f) => f.text.includes('loseNextAnswer') && f.text.includes('__futsalFake')).map((f) => f.file);
    expect(holders).toHaveLength(1);
    expect(holders[0]).not.toMatch(/^assets\/index-[\w-]+\.js$/);
    expect(files.filter((f) => /^assets\/index-[\w-]+\.js$/.test(f.file) && f.text.includes('__futsalFake'))).toEqual([]);
  }, 120_000);
});
