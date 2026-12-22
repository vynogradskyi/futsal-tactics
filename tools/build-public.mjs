#!/usr/bin/env node
// Builds public/ (the Firebase Hosting root, git-ignored, fully generated) from an explicit allow-list.
// No dependencies, no network. Run `npm run build` first: the real app is dist/ (Vite output).
// Usage (from the repo root):  npm run build && node tools/build-public.mjs
// public/ = dist/ (the app, at the site root) + tools/public-static/ (404.html, robots.txt)
//         + /prototype/ and /probe/ (kept for device tests; own CSP in firebase.json).
import { cp, rm, mkdir, readdir, stat, access } from 'node:fs/promises';
import { dirname, join, relative, extname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const pub = join(root, 'public');
const dist = join(root, 'dist');

// [source relative to repo root, destination relative to public/]
const ALLOW = [
  ['tools/public-static/404.html', '404.html'],
  ['tools/public-static/robots.txt', 'robots.txt'],
  ['docs/design-prototype.html', 'prototype/index.html'],
  ['tools/device-probe/index.html', 'probe/index.html'],
  ['tools/device-probe/probe.js', 'probe/probe.js'],
];
// Files the Vite build must have produced.
const DIST_REQUIRED = ['index.html', 'sw.js', 'version.json'];
const OK_EXT = new Set(['.html', '.js', '.txt', '.css', '.svg', '.png', '.ico', '.json', '.woff2']);

const fail = (m) => { console.error('BUILD FAILED: ' + m); process.exit(1); };

for (const f of DIST_REQUIRED) {
  try { await access(join(dist, f)); } catch { fail('dist/' + f + ' missing: run `npm run build` first'); }
}
await rm(pub, { recursive: true, force: true });
await mkdir(pub, { recursive: true });
await cp(dist, pub, { recursive: true });
for (const [src, dst] of ALLOW) {
  try { await stat(join(root, src)); } catch { fail('allow-listed source not found: ' + src); }
  await mkdir(dirname(join(pub, dst)), { recursive: true });
  await cp(join(root, src), join(pub, dst));
}

// Check the result: only known extensions, no dotfiles, no source maps, no env files.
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
  if (f.endsWith('.map')) fail('source map in public/: ' + f);
  if (!OK_EXT.has(extname(f))) fail('unexpected file type in public/: ' + f);
}
for (const f of ['index.html', 'sw.js', 'version.json', '404.html', 'robots.txt', 'prototype/index.html', 'probe/index.html']) {
  if (!found.includes(f)) fail('expected file missing: ' + f);
}
console.log('public/ ready (' + found.length + ' files):\n  ' + found.sort().join('\n  '));
