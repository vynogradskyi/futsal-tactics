// Ports the futsal backend, its contract, the permission core and their tests from this repository into a checkout of the
// platform repository (docs/08 section 18). Local files only: no network, no git, no credentials, no deploy.
//
//   node tools/port-to-platform.mjs --out /path/to/platform-checkout [--check]
//
// What it does: copies a fixed list of files to their platform locations and rewrites every import specifier of a copied file
// (the `@/` alias, extensionless relative paths) to the NodeNext form the platform uses (`./x.js`). It also (re)writes the
// futsal block of `firestore.rules` between two marker comments, with every function name prefixed (`futsalIsMember`) so
// it cannot collide with the platform's own functions. `--check` writes nothing and exits 1 when a platform file differs
// from what a fresh port would write (used to see drift while this repository is still the source).
//
// After the cut-over (the platform owns the code) this script is not run again; its output is the first commit.
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(fileURLToPath(new URL('..', import.meta.url)));
const args = process.argv.slice(2);
const outIdx = args.indexOf('--out');
const check = args.includes('--check');
if (outIdx < 0 || !args[outIdx + 1]) {
  console.error('usage: node tools/port-to-platform.mjs --out <platform checkout> [--check]');
  process.exit(2);
}
const out = resolve(args[outIdx + 1]);
if (!existsSync(join(out, 'api', 'package.json')) || !existsSync(join(out, 'firestore.rules'))) {
  console.error(`${out} does not look like the platform repository (api/package.json or firestore.rules missing)`);
  process.exit(2);
}

const FUTSAL = 'api/src/futsal';
const TESTS = 'api/tests/futsal';
const RTESTS = 'tests/futsal';

/** Source file (repo-relative, POSIX) -> destination (platform-relative), or null when it is not ported. */
function destOf(src) {
  const teamsKeep = ['index', 'roles', 'permissions', 'guards', 'quotas', 'invitations', 'ids', 'validate', 'sanitize', 'config', 'preview'];
  let m;
  if (src === 'src/core/config.ts') return `${FUTSAL}/core/config.ts`;
  if ((m = /^src\/core\/ports\/(.+)$/.exec(src))) return `${FUTSAL}/core/ports/${m[1]}`;
  if ((m = /^src\/core\/teams\/(\w+)\.ts$/.exec(src))) return teamsKeep.includes(m[1]) ? `${FUTSAL}/core/teams/${m[1]}.ts` : null;
  if (src === 'src/contract/export.ts') return null;
  if ((m = /^src\/contract\/(.+)$/.exec(src))) return `${FUTSAL}/contract/${m[1]}`;
  if (src === 'backend/src/telegramSign.ts' || src === 'backend/src/fakeTokens.ts') return `${TESTS}/support/${src.split('/').pop()}`;
  if (src === 'backend/src/store/emulator.ts') return `${TESTS}/support/emulatorStore.ts`;
  if ((m = /^backend\/src\/(.+)$/.exec(src))) return `${FUTSAL}/${m[1]}`;
  if ((m = /^tests\/backend\/(.+)\.emu\.test\.ts$/.exec(src))) return `${TESTS}/backend/${m[1]}.emulator.test.ts`;
  if ((m = /^tests\/backend\/(.+)$/.exec(src))) return `${TESTS}/backend/${m[1]}`;
  if ((m = /^tests\/support\/(.+)$/.exec(src))) return `${TESTS}/support/${m[1]}`;
  if ((m = /^tests\/unit\/teams\/(.+)$/.exec(src))) return /commentView/.test(m[1]) ? null : `${TESTS}/unit/teams/${m[1]}`;
  if (src === 'tests/unit/sanitize.test.ts') return `${TESTS}/unit/sanitize.test.ts`;
  if ((m = /^tests\/rules\/(.+)\.emu\.test\.ts$/.exec(src))) return /firebaseAdapter|smoke/.test(m[1]) ? null : `${RTESTS}/rules/${m[1]}.emulator.test.ts`;
  if ((m = /^tests\/rules\/(.+)$/.exec(src))) return `${RTESTS}/rules/${m[1]}`;
  return null;
}

/** Files that are copied: seeds, plus everything they import that has a destination (checked below). */
function walk(dir, acc = []) {
  for (const name of readdirSync(join(root, dir))) {
    const rel = `${dir}/${name}`;
    if (statSync(join(root, rel)).isDirectory()) walk(rel, acc);
    else if (rel.endsWith('.ts')) acc.push(rel);
  }
  return acc;
}
const seeds = [
  ...walk('backend/src'), ...walk('src/core/ports'), ...walk('src/contract'), ...walk('src/core/teams'),
  'src/core/config.ts', ...walk('tests/backend'), ...walk('tests/support'), ...walk('tests/rules'), ...walk('tests/unit/teams'), 'tests/unit/sanitize.test.ts',
].filter((s) => existsSync(join(root, s)) && destOf(s) !== null);

const resolveSource = (fromSrc, spec) => {
  let base;
  if (spec.startsWith('@/')) base = `src/${spec.slice(2)}`;
  else if (spec.startsWith('.')) base = relative(root, resolve(root, dirname(fromSrc), spec)).split(sep).join('/');
  else return null;
  for (const c of [`${base}.ts`, `${base}/index.ts`, base]) if (c.endsWith('.ts') && existsSync(join(root, c)) && statSync(join(root, c)).isFile()) return c;
  return undefined; // internal-looking but not found
};

const problems = [];
const files = new Map(); // dest -> content

const rewrite = (src, text) => {
  const dest = destOf(src);
  return text.replace(/((?:from|import|mock|importActual)\s*\(?\s*)(['"])([^'"]+)\2/g, (whole, lead, q, spec) => {
    const target = resolveSource(src, spec);
    if (target === null) return whole; // a package
    if (target === undefined) {
      problems.push(`${src}: cannot resolve '${spec}'`);
      return whole;
    }
    const to = destOf(target);
    if (to === null) {
      problems.push(`${src}: imports ${target}, which is not ported`);
      return whole;
    }
    let rel = relative(dirname(dest), to).split(sep).join('/').replace(/\.ts$/, '.js');
    if (!rel.startsWith('.')) rel = `./${rel}`;
    return `${lead}${q}${rel}${q}`;
  });
};

for (const src of seeds) {
  let text = readFileSync(join(root, src), 'utf8');
  if (src === 'src/core/teams/index.ts') continue;
  text = rewrite(src, text);
  // test environment details of the platform: the demo project and the platform rules file
  if (destOf(src).includes('tests/') || destOf(src).startsWith('tests/')) {
    text = text.replaceAll("'demo-futsal'", "'demo-platform'").replaceAll("'backend/firestore.rules'", "'firestore.rules'");
  }
  if (destOf(src) === `${TESTS}/support/emulatorStore.ts`) text = text.replace("from './firestore.js'", `from '../../../src/futsal/store/firestore.js'`);
  files.set(destOf(src), text);
}

// The teams index of the platform: only the server-side parts.
files.set(
  `${FUTSAL}/core/teams/index.ts`,
  `// Server-side domain: roles, the permission matrix, invitation state machine, guards, quotas, validators.\n` +
    ['roles', 'permissions', 'guards', 'quotas', 'invitations', 'ids', 'validate', 'sanitize', 'preview'].map((n) => `export * from './${n}.js';`).join('\n') +
    '\n',
);

// emulatorStore.ts imports './firestore.js' relative to its OLD place: fix it to the platform location.
{
  const k = `${TESTS}/support/emulatorStore.ts`;
  files.set(k, files.get(k).replace(/from '[^']*firestore\.js'/, `from '../../../src/futsal/store/firestore.js'`));
}

const sha = execFileSync('git', ['rev-parse', 'HEAD'], { cwd: root, encoding: 'utf8' }).trim();
const dirty = execFileSync('git', ['status', '--porcelain', '--', 'backend', 'src/core', 'src/contract', 'tests'], { cwd: root, encoding: 'utf8' }).trim() !== '';
files.set(
  `${FUTSAL}/PORTED_FROM.md`,
  `# Ported from the futsal repository\n\nSource: \`vynogradskyi/futsal-tactics\` (working name), commit \`${sha.slice(0, 12)}\`${dirty ? ' plus uncommitted changes' : ''}.\nGenerated by \`tools/port-to-platform.mjs\` of that repository: framework-free handlers, the contract (zod), the permission core and the Firestore store.\nNo file here imports anything outside \`api/src/futsal\` and its packages. The glue to \`platform-api\` is \`platform/\` (hand-written, platform only).\nAfter the cut-over this folder belongs to the platform; fixes are made here, not re-ported.\n`,
);

if (problems.length) {
  console.error(problems.join('\n'));
  process.exit(1);
}

// The language-neutral contract (generated in this repository by `npm run contract:export`).
files.set('docs/futsal-contract.json', readFileSync(join(root, 'docs/contract/contract.json'), 'utf8'));

// ---- Firestore Rules block ------------------------------------------------------------------------------------------
const rules = readFileSync(join(root, 'backend/firestore.rules'), 'utf8');
const startMark = '    // ---- identity and gate';
const endMark = '    // Everything else is closed';
const body = rules.slice(rules.indexOf(startMark), rules.indexOf(endMark)).trimEnd();
const names = ['tg', 'accessPath', 'gate', 'isAdmin', 'teamPath', 'memberPath', 'teamOpen', 'isMember', 'isTeamAdmin'];
let block = body;
for (const n of names) {
  const prefixed = `futsal${n[0].toUpperCase()}${n.slice(1)}`;
  block = block.replace(new RegExp(`(?<![A-Za-z0-9_.])${n}\\(`, 'g'), `${prefixed}(`);
}
const BEGIN = '    // >>> futsal (generated by tools/port-to-platform.mjs from backend/firestore.rules of the futsal repository; edit there until the cut-over)';
const END = '    // <<< futsal';
const rulesBlock = `${BEGIN}\n${block}\n${END}\n`;

const rulesPath = join(out, 'firestore.rules');
let platformRules = readFileSync(rulesPath, 'utf8');
let newRules;
if (platformRules.includes(BEGIN)) {
  newRules = platformRules.slice(0, platformRules.indexOf(BEGIN)) + rulesBlock + platformRules.slice(platformRules.indexOf(END) + END.length + 1);
} else {
  const anchor = '    // Contact records and any other family data are not migrated by this release.';
  if (!platformRules.includes(anchor)) {
    console.error('anchor for the futsal block not found in the platform firestore.rules');
    process.exit(1);
  }
  newRules = platformRules.replace(anchor, `${rulesBlock}${anchor}`);
}

// ---- write -------------------------------------------------------------------------------------------------------------
let drift = 0;
for (const [dest, text] of files) {
  const p = join(out, dest);
  const current = existsSync(p) ? readFileSync(p, 'utf8') : null;
  if (current === text) continue;
  drift++;
  if (check) {
    console.log(`differs: ${dest}`);
    continue;
  }
  mkdirSync(dirname(p), { recursive: true });
  writeFileSync(p, text);
}
if (newRules !== platformRules) {
  drift++;
  if (check) console.log('differs: firestore.rules (futsal block)');
  else writeFileSync(rulesPath, newRules);
}
console.log(`${check ? 'would change' : 'wrote'} ${drift} file(s) of ${files.size + 1}; source ${sha.slice(0, 12)}${dirty ? '+dirty' : ''}`);
process.exit(check && drift ? 1 : 0);
