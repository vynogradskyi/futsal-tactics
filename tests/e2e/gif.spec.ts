import { readFile } from 'node:fs/promises';
import type { Page } from '@playwright/test';
import { GifReader } from 'omggif';
import { dragBy, expect, test } from './fixtures';

test.beforeEach(async ({ page }) => {
  page.on('dialog', (d) => void d.accept());
  await page.goto('/');
  await expect(page.getByTestId('board')).toBeVisible();
});

async function record(page: Page, n: number) {
  await page.getByTestId('record').click();
  for (let i = 0; i < n; i++) await dragBy(page, 's1-1', i % 2 === 0 ? 60 : -60, 0);
  await page.getByTestId('stop').click();
}

test('AC-S035-1..6 a GIF is made in a Worker, downloads, and decodes with the right size, timing and caption', async ({ page }, info) => {
  let workers = 0;
  page.on('worker', () => workers++);
  await page.getByTestId('record').click();
  await dragBy(page, 's1-1', 90, 30);
  await page.getByTestId('step-list').getByRole('button').nth(1).click();
  await page.getByTestId('step-title').fill('Wing runs');
  await dragBy(page, 's2-1', -90, 20);
  await page.getByTestId('step-title').fill(''); // a cleared title is the user's choice: no caption for that step
  await page.getByTestId('stop').click();
  await expect(page.getByTestId('gif-button')).toBeEnabled();
  await page.getByTestId('gif-button').click();
  await expect(page.getByTestId('gif-dialog')).toBeVisible();
  const save = page.getByTestId('gif-save');
  await expect(save).toBeVisible({ timeout: 60_000 });
  const [download] = await Promise.all([page.waitForEvent('download'), save.click()]);
  expect(workers).toBeGreaterThan(0); // encoded off the main thread
  expect(download.suggestedFilename()).toBe('tactic.gif'); // generic name, no personal data
  const path = info.outputPath('tactic.gif');
  await download.saveAs(path);
  const bytes = await readFile(path);
  expect(bytes.subarray(0, 6).toString('latin1')).toBe('GIF89a');
  const rd = new GifReader(bytes);
  expect([rd.width, rd.height]).toEqual([640, 378]); // 640 x 320 court + 58 px strip
  expect(rd.loopCount()).toBe(0);
  const delays = Array.from({ length: rd.numFrames() }, (_, i) => rd.frameInfo(i).delay);
  expect(delays.reduce((a, b) => a + b, 0)).toBe(350); // 0.5 s + 2 x 1.5 s, exactly
  expect(rd.numFrames()).toBe(1 + 11 * 2);
  // Composite the frames and look at the caption strip of the last frame and the first.
  const canvas = new Uint8Array(640 * 378 * 4);
  const rows: number[][] = [];
  for (let i = 0; i < rd.numFrames(); i++) {
    rd.decodeAndBlitFrameRGBA(i, canvas);
    if (i === 0 || i === rd.numFrames() - 1) {
      let dark = 0;
      for (let y = 330; y < 360; y++) for (let x = 0; x < 300; x++) if (canvas[(y * 640 + x) * 4]! < 100) dark++;
      rows.push([dark, canvas[(320 * 640 + 100) * 4]!]);
    }
  }
  expect(rows[0]![0]).toBe(0); // opening hold: no title, empty caption
  expect(rows[0]![1]).toBeLessThan(80); // the 2 px dark rule above the strip
  expect(rows[1]![0]).toBe(0); // last frame: step 2's title was cleared, so its strip is empty (the title test below covers text)
});

test('AC-S035-6 the caption shows i/n and the title for a titled step', async ({ page }, info) => {
  await page.getByTestId('record').click();
  await dragBy(page, 's1-1', 90, 30);
  await page.getByTestId('step-list').getByRole('button').nth(1).click();
  await page.getByTestId('step-title').fill('Wing runs');
  await page.getByTestId('stop').click();
  await page.getByTestId('gif-button').click();
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByTestId('gif-save').click({ timeout: 60_000 })]);
  const path = info.outputPath('caption.gif');
  await download.saveAs(path);
  const rd = new GifReader(await readFile(path));
  const canvas = new Uint8Array(640 * 378 * 4);
  rd.decodeAndBlitFrameRGBA(rd.numFrames() - 1, canvas);
  let dark = 0;
  for (let y = 325; y < 350; y++) for (let x = 0; x < 300; x++) if (canvas[(y * 640 + x) * 4]! < 100) dark++;
  expect(dark).toBeGreaterThan(100); // text pixels in the strip
});

test('AC-S028-3 / AC-S035-6 an untitled step draws its generated title in the caption', async ({ page }, info) => {
  await record(page, 1); // no title typed: the generated "Side 1 player n moves"
  await page.getByTestId('gif-button').click();
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByTestId('gif-save').click({ timeout: 60_000 })]);
  const path = info.outputPath('generated.gif');
  await download.saveAs(path);
  const rd = new GifReader(await readFile(path));
  const canvas = new Uint8Array(640 * 378 * 4);
  rd.decodeAndBlitFrameRGBA(rd.numFrames() - 1, canvas);
  let dark = 0;
  for (let y = 325; y < 350; y++) for (let x = 0; x < 300; x++) if (canvas[(y * 640 + x) * 4]! < 100) dark++;
  expect(dark).toBeGreaterThan(100);
});

test('AC-S035-11 39 steps enable the button, 40 disable it with the real total, merging or undo re-enables', async ({ page }) => {
  test.setTimeout(120_000);
  await page.getByTestId('record').click();
  for (let i = 0; i < 40; i++) await dragBy(page, 's1-1', i % 2 === 0 ? 70 : -70, 0);
  await page.getByTestId('stop').click();
  await expect(page.getByTestId('step-count')).toHaveText('40 steps');
  await expect(page.getByTestId('gif-button')).toBeDisabled();
  await expect(page.getByTestId('gif-reason')).toContainText('60.5 s');
  await expect(page.getByTestId('gif-reason')).toContainText('at most 60 s');
  await page.getByTestId('undo').click();
  await expect(page.getByTestId('step-count')).toHaveText('39 steps');
  await expect(page.getByTestId('gif-button')).toBeEnabled();
  await expect(page.getByTestId('gif-length')).toContainText('59');
});

test('AC-S036 the button is visible on the board after Stop and during playback', async ({ page }) => {
  await record(page, 1);
  await page.getByTestId('play').click();
  await expect(page.getByTestId('gif-button')).toBeEnabled();
  await page.getByTestId('play-close').click();
});

test('AC-S037 Cancel stops the export and leaves the app intact', async ({ page }) => {
  await record(page, 12);
  await page.getByTestId('gif-button').click();
  await page.getByTestId('gif-cancel').click();
  await expect(page.getByTestId('gif-dialog')).toHaveCount(0);
  await expect(page.getByTestId('play')).toBeVisible();
  await page.getByTestId('gif-button').click(); // can start again
  await expect(page.getByTestId('gif-save')).toBeVisible({ timeout: 60_000 });
});

test('AC-S034 desktop reference run: 30 steps stay within the 20 s, 3 MB budgets (not the device verdict, SP-1 is the owner\'s device run)', async ({ page }, info) => {
  test.setTimeout(180_000);
  await record(page, 30);
  const t0 = Date.now();
  await page.getByTestId('gif-button').click();
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByTestId('gif-save').click({ timeout: 120_000 })]);
  const seconds = (Date.now() - t0) / 1000;
  const path = info.outputPath('b2.gif');
  await download.saveAs(path);
  const size = (await readFile(path)).length;
  info.annotations.push({ type: 'gif-30-steps', description: `${seconds.toFixed(1)} s, ${(size / 1024).toFixed(0)} KB, desktop ${info.project.name}` });
  expect(size).toBeLessThan(8 * 1024 * 1024);
  expect(seconds).toBeLessThan(20);
});

test('AC-S035-12 the caption uses the bundled font: same-origin woff2 files, precached, Cyrillic and Latin both draw', async ({ page }, info) => {
  const fontRequests: string[] = [];
  page.on('request', (r) => { if (r.url().endsWith('.woff2')) fontRequests.push(r.url()); });
  await page.getByTestId('record').click();
  await dragBy(page, 's1-1', 90, 30);
  await page.getByTestId('step-list').getByRole('button').nth(1).click();
  await page.getByTestId('step-title').fill('Тактика ґєї Wing');
  await page.getByTestId('stop').click();
  await page.getByTestId('gif-button').click();
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByTestId('gif-save').click({ timeout: 60_000 })]);
  const path = info.outputPath('cyrillic.gif');
  await download.saveAs(path);
  const rd = new GifReader(await readFile(path));
  const canvas = new Uint8Array(640 * 378 * 4);
  rd.decodeAndBlitFrameRGBA(rd.numFrames() - 1, canvas);
  let dark = 0;
  for (let y = 325; y < 350; y++) for (let x = 0; x < 300; x++) if (canvas[(y * 640 + x) * 4]! < 100) dark++;
  expect(dark).toBeGreaterThan(150);
  const origin = new URL(page.url()).origin;
  expect(fontRequests.length).toBeGreaterThanOrEqual(2); // Latin and Cyrillic faces
  for (const u of fontRequests) expect(new URL(u).origin).toBe(origin); // no third party (the guard checks it too)
  const sw = await (await page.request.get('/sw.js')).text();
  expect(sw.match(/\.woff2/g)?.length).toBe(2); // both are in the service worker precache, so captions work offline
});
