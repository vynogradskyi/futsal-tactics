// Runs the emulator tests: `firebase emulators:exec --only firestore` (pinned firebase-tools from node_modules) with
// the project `demo-futsal`, loopback only, then `vitest run -c vitest.emu.config.ts`.
//
// Local only. Never a real project id (must start with `demo-`), never `firebase login` or `deploy`, no credentials.
// Without Java or the Firestore emulator jar it prints SKIPPED loudly and exits 0 (exit 1 when CI is set).
//
// Environment (all optional):
//   JAVA_HOME                   used if `java` is not usable; falls back to the Homebrew openjdk@21 path below
//   FUTSAL_EMU_PORT             Firestore emulator port (default: a free port)
//   FUTSAL_EMU_ALLOW_DOWNLOAD=1 let the CLI download the ~135 MB jar from Google's public storage when it is not cached
//   FUTSAL_EMU_ARGS             extra vitest arguments, e.g. a file filter
import { spawn, spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:net';
import { homedir, tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(fileURLToPath(new URL('..', import.meta.url)));
const PROJECT = 'demo-futsal';
const HOST = '127.0.0.1';
const BREW_JAVA_HOME = '/opt/homebrew/Cellar/openjdk@21/21.0.13.1/libexec/openjdk.jdk/Contents/Home';

function skip(why) {
  console.error('\n'.padEnd(72, '='));
  console.error(`EMULATOR TESTS SKIPPED: ${why}`);
  console.error('Rules and Firestore store tests did NOT run. Fix the cause and run `npm run test:emu` again.');
  console.error(''.padEnd(71, '='));
  process.exit(process.env.CI ? 1 : 0);
}

function javaWorks(env) {
  const r = spawnSync('java', ['-version'], { env, encoding: 'utf8' });
  return r.status === 0;
}

const env = { ...process.env };
if (!javaWorks(env)) {
  const candidates = [process.env.JAVA_HOME, BREW_JAVA_HOME].filter(Boolean);
  const home = candidates.find((h) => existsSync(join(h, 'bin', 'java')));
  if (home) {
    env.JAVA_HOME = home;
    env.PATH = `${join(home, 'bin')}:${env.PATH ?? ''}`;
  }
  if (!javaWorks(env)) skip('no usable Java found (set JAVA_HOME to a JDK 21+, or `brew install openjdk@21`).');
}

const cli = join(root, 'node_modules', '.bin', 'firebase');
if (!existsSync(cli)) skip('node_modules/.bin/firebase is missing: run `npm ci`.');
const info = JSON.parse(readFileSync(join(root, 'node_modules/firebase-tools/lib/emulator/downloadableEmulatorInfo.json'), 'utf8'));
const jar = join(process.env.FIREBASE_EMULATORS_PATH ?? join(homedir(), '.cache', 'firebase', 'emulators'), info.firestore.downloadPathRelativeToCacheDir);
if (!existsSync(jar) && process.env.FUTSAL_EMU_ALLOW_DOWNLOAD !== '1') {
  skip(`the Firestore emulator jar is not cached (${jar}). Set FUTSAL_EMU_ALLOW_DOWNLOAD=1 to download it (public, about ${Math.round(info.firestore.expectedSize / 1e6)} MB, no account).`);
}

const freePort = () =>
  new Promise((ok, fail) => {
    const s = createServer();
    s.once('error', fail);
    s.listen(0, HOST, () => {
      const { port } = s.address();
      s.close(() => ok(port));
    });
  });

const port = process.env.FUTSAL_EMU_PORT ? Number(process.env.FUTSAL_EMU_PORT) : await freePort();
const dir = mkdtempSync(join(tmpdir(), 'futsal-emu-'));
const config = join(dir, 'firebase.json');
// The committed backend/firebase.emu.json is the template; the port is the only thing replaced and the rules path is made absolute.
const tpl = JSON.parse(readFileSync(join(root, 'backend', 'firebase.emu.json'), 'utf8'));
tpl.firestore.rules = join(root, 'backend', tpl.firestore.rules);
tpl.emulators.firestore = { ...tpl.emulators.firestore, host: HOST, port, websocketPort: await freePort() };
tpl.emulators.hub = { host: HOST, port: await freePort() };
tpl.emulators.logging = { host: HOST, port: await freePort() };
writeFileSync(config, JSON.stringify(tpl, null, 2));

const vitest = `${join(root, 'node_modules', '.bin', 'vitest')} run -c vitest.emu.config.ts ${process.env.FUTSAL_EMU_ARGS ?? ''}`;
const args = ['emulators:exec', '--only', 'firestore', '--project', PROJECT, '--config', config, '--non-interactive', vitest];
console.log(`emulator: project ${PROJECT}, firestore ${HOST}:${port}, jar ${info.firestore.version}, java ${env.JAVA_HOME ?? 'from PATH'}`);
const child = spawn(cli, args, { cwd: root, env, stdio: 'inherit' });
child.on('exit', (code, signal) => {
  rmSync(dir, { recursive: true, force: true });
  process.exit(code ?? (signal ? 1 : 0));
});
