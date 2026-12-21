#!/usr/bin/env node
// Builds public/ for Firebase Hosting from an explicit allow-list. No dependencies, no network.
// Usage (from the repo root):  node tools/build-public.mjs
// public/index.html, public/404.html and public/robots.txt are hand-written and tracked; this script
// only (re)creates /prototype/ and /probe/ and then checks the whole folder.
import { cp, rm, mkdir, readdir, stat, access } from 'node:fs/promises';
import { dirname, join, relative, extname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const pub = join(root, 'public');

// [source relative to repo root, destination relative to public/]
const ALLOW = [
  ['docs/design-prototype.html', 'prototype/index.html'],
  ['tools/device-probe/index.html', 'probe/index.html'],
  ['tools/device-probe/probe.js', 'probe/probe.js'],
];
const REQUIRED = ['index.html', '404.html', 'robots.txt'];
const OK_EXT = new Set(['.html', '.js', '.txt', '.css', '.svg', '.png', '.ico']);

const fail = (m) => { console.error('BUILD FAILED: ' + m); process.exit(1); };

for (const f of REQUIRED) {
  try { await access(join(pub, f)); } catch { fail('missing hand-written file public/' + f); }
}
await rm(join(pub, 'prototype'), { recursive: true, force: true });
await rm(join(pub, 'probe'), { recursive: true, force: true });
for (const [src, dst] of ALLOW) {
  try { await stat(join(root, src)); } catch { fail('allow-listed source not found: ' + src); }
  await mkdir(dirname(join(pub, dst)), { recursive: true });
  await cp(join(root, src), join(pub, dst));
}

// Check the result: only known extensions, no dotfiles, no maps, no env files, nothing outside the allow-list.
const expected = new Set([...REQUIRED, ...ALLOW.map(([, d]) => d)]);
const found = [];
async function walk(dir) {
  for (const e of await readdir(dir, { withFileTypes: true })) {
    const p = join(dir, e.name);
    if (e.isDirectory()) await walk(p); else found.push(relative(pub, p));
  }
}
await walk(pub);
for (const f of found) {
  const base = f.split('/').pop();
  if (base.startsWith('.')) fail('dotfile in public/: ' + f);
  if (!OK_EXT.has(extname(f))) fail('unexpected file type in public/: ' + f);
  if (!expected.has(f)) fail('file not on the allow-list: ' + f);
}
for (const e of expected) if (!found.includes(e)) fail('expected file missing: ' + e);
console.log('public/ ready (' + found.length + ' files):\n  ' + found.sort().join('\n  '));
