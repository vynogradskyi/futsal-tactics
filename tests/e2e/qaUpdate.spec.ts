import { readFile } from 'node:fs/promises';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { extname, join, normalize } from 'node:path';
import { expect, test } from '@playwright/test';
import { dragBy } from './fixtures';

/**
 * STORY-088 update strategy, emulated: the same build is served by a small static server whose sw.js can be swapped for one
 * with another VERSION, so the browser sees "a new deployment" (a second real build is not available in one run). The app is
 * not the one from the guarded fixture: it talks to this server only, which the test checks.
 */
const TYPES: Record<string, string> = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.woff2': 'font/woff2' };

let server: Server;
let base = '';
let version: string | null = null; // null = the built sw.js as it is

test.beforeAll(async () => {
  const root = join(process.cwd(), 'dist');
  server = createServer((req, res) => {
    void (async () => {
      const path = normalize(new URL(req.url ?? '/', 'http://x').pathname).replace(/^(\.\.[/\\])+/, '');
      const file = path === '/' ? '/index.html' : path;
      try {
        let body = await readFile(join(root, file));
        if (file === '/sw.js' && version) body = Buffer.from(body.toString().replace(/const VERSION = "[^"]*"/, `const VERSION = "${version}"`));
        res.writeHead(200, { 'content-type': TYPES[extname(file)] ?? 'application/octet-stream', 'cache-control': 'no-cache' });
        res.end(body);
      } catch {
        res.writeHead(404).end();
      }
    })();
  });
  await new Promise<void>((r) => server.listen(0, 'localhost', r));
  base = `http://localhost:${(server.address() as AddressInfo).port}`;
});
test.afterAll(() => void server.close());

test('AC-S088 a new version is offered, not forced; applying it keeps the unsaved recording and drops the old cache', async ({ page }) => {
  page.on('dialog', (d) => void d.accept()); // the browser's own "leave with an unsaved recording" prompt on the reload
  const foreign: string[] = [];
  page.on('request', (r) => {
    if (!r.url().startsWith(base) && !r.url().startsWith('blob:') && !r.url().startsWith('data:')) foreign.push(r.url());
  });
  version = null;
  await page.goto(base);
  await expect(page.getByTestId('board')).toBeVisible();
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
    if (!navigator.serviceWorker.controller) await new Promise<void>((r) => navigator.serviceWorker.addEventListener('controllerchange', () => r(), { once: true }));
  });
  const cachesBefore = await page.evaluate(() => caches.keys());
  expect(cachesBefore).toHaveLength(1);
  await page.getByTestId('record').click();
  await dragBy(page, 's1-1', 90, 20); // waits until the step panel has settled the layout
  await expect(page.getByTestId('step-count')).toHaveText('1 step');
  await expect(page.getByTestId('update-bar')).toHaveCount(0);

  version = 'next-build'; // "deploy" a new version
  await page.evaluate(async () => void (await (await navigator.serviceWorker.getRegistration())!.update()));
  await expect(page.getByTestId('update-bar')).toBeVisible({ timeout: 15_000 });
  // Offered only: the running page still works, is still controlled by the old worker's cache, and the recording is intact.
  await expect(page.getByTestId('step-count')).toHaveText('1 step');
  expect(await page.evaluate(() => caches.keys())).toHaveLength(2);

  await page.getByRole('button', { name: 'Reload to update' }).click();
  await expect(page.getByTestId('rec-indicator')).toBeVisible({ timeout: 15_000 }); // reloaded into the recording
  await expect(page.getByTestId('step-count')).toHaveText('1 step');
  await expect(page.getByTestId('update-bar')).toHaveCount(0);
  await expect.poll(() => page.evaluate(() => caches.keys()), { timeout: 10_000 }).toEqual(['futsal-next-build']);
  expect(foreign).toEqual([]);
});

test('AC-S088 with the network blocked after the first load: a recorded board reloads, plays, and exports a GIF; nothing leaves the origin', async ({ page, context }) => {
  page.on('dialog', (d) => void d.accept());
  const foreign: string[] = [];
  page.on('request', (r) => {
    if (!r.url().startsWith(base) && !r.url().startsWith('blob:') && !r.url().startsWith('data:')) foreign.push(r.url());
  });
  version = null;
  await page.goto(base);
  await expect(page.getByTestId('board')).toBeVisible();
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
    if (!navigator.serviceWorker.controller) await new Promise<void>((r) => navigator.serviceWorker.addEventListener('controllerchange', () => r(), { once: true }));
  });
  await context.setOffline(true);
  await page.reload();
  await expect(page.locator('[data-piece]')).toHaveCount(11);
  await page.getByTestId('record').click();
  await dragBy(page, 's2-1', -90, 0);
  await expect(page.getByTestId('step-count')).toHaveText('1 step');
  await page.getByTestId('stop').click();
  await page.getByTestId('play').click();
  await expect(page.getByRole('slider', { name: 'Playback position' })).toBeVisible();
  await expect.poll(async () => Number(await page.getByRole('slider', { name: 'Playback position' }).inputValue())).toBeGreaterThan(300);
  await page.getByTestId('play-close').click();
  await page.getByTestId('gif-button').click();
  await expect(page.getByTestId('gif-save')).toBeVisible({ timeout: 60_000 });
  await context.setOffline(false);
  expect(foreign).toEqual([]);
});
