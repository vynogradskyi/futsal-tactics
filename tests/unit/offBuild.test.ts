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
// Also the storage keys and class names of the account code (gate, session marker, pending intent, fake world): none may exist in the guest bundle.
const FORBIDDEN = ['futsal.session', 'futsal.pending', 'futsal.fake', 'account-slot', 'phase2', 'firebase', 'telegram', 'fake', 'memorystore', 'zod', 'invitationttlms', 'maxteamsperuser', 'maxtacticsperteam', 'maxuserid', 'maxfieldchars', 'teamnamemin', 'invitationtokenbytes', 'test build', 'test-build-tag'];
const out: string[] = [];

async function buildWith(flag: 'off' | 'fake', extraEnv: Record<string, string> = {}): Promise<string> {
  const dir = mkdtempSync(join(tmpdir(), `futsal-${flag}-`));
  out.push(dir);
  const names = ['VITE_PHASE2', ...Object.keys(extraEnv)];
  const before = names.map((n) => process.env[n]);
  process.env['VITE_PHASE2'] = flag;
  Object.assign(process.env, extraEnv);
  try {
    await build({ configFile: 'vite.config.ts', logLevel: 'silent', build: { outDir: dir, emptyOutDir: true, reportCompressedSize: false } });
  } finally {
    names.forEach((n, i) => (before[i] === undefined ? delete process.env[n] : (process.env[n] = before[i])));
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

  it('AC-S040-10 the fake build never contains the Telegram script (PP-6 is open); with the flag and a bot name the same grep does find it', async () => {
    const fake = textFiles(await buildWith('fake'));
    expect(fake.flatMap(({ file, text }) => ['telegram.org', 'telegram-widget'].filter((w) => text.includes(w)).map((w) => `${file}: ${w}`))).toEqual([]);
    // Control: the widget is compiled in only with VITE_TELEGRAM_REAL=1 and a bot name, in an account build.
    const real = textFiles(await buildWith('fake', { VITE_TELEGRAM_REAL: '1', VITE_TELEGRAM_BOT_NAME: 'Example_Bot' }));
    expect(real.some(({ text }) => text.includes('telegram.org/js/telegram-widget.js'))).toBe(true);
    // The flag alone, with no bot name, builds nothing in.
    const noName = textFiles(await buildWith('fake', { VITE_TELEGRAM_REAL: '1', VITE_TELEGRAM_BOT_NAME: '' }));
    expect(noName.some(({ text }) => text.includes('telegram-widget'))).toBe(false);
    // And an `off` build ignores the flag completely.
    const off = textFiles(await buildWith('off', { VITE_TELEGRAM_REAL: '1', VITE_TELEGRAM_BOT_NAME: 'Example_Bot' }));
    expect(off.flatMap(({ file, text }) => FORBIDDEN.filter((w) => text.includes(w)).map((w) => `${file}: ${w}`))).toEqual([]);
  }, 120_000);

  it('AC-PERF-4 in a fake build the entry chunk holds no backend, no zod and no router: they sit in chunks fetched only after Log in', async () => {
    const files = textFiles(await buildWith('fake'));
    const entry = files.filter(({ file }) => /^assets\/index-[\w-]+\.js$/.test(file));
    expect(entry).toHaveLength(1);
    for (const w of ['memorystore', 'zod', 'invitationttlms', 'futsal.fake', 'synthetic_test_token', 'wouter']) expect(entry[0]!.text.includes(w), w).toBe(false);
    // The service worker does not precache the account chunks (a guest would download them at install otherwise).
    const sw = files.find(({ file }) => file === 'sw.js')!;
    expect(sw.text).not.toMatch(/assets\/(boot|fake)-/);
    expect(sw.text).toMatch(/assets\/index-/);
    expect(files.some(({ file }) => /^assets\/fake-[\w-]+\.js$/.test(file))).toBe(true);
  }, 60_000);
});
