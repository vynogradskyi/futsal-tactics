import { readFile } from 'node:fs/promises';
import type { Page } from '@playwright/test';
import { GifReader } from 'omggif';
import { dragBy, expect, test } from './fixtures';

/**
 * STORY-119 (GIF on iPad Safari): everything that can be checked in WebKit and Chromium emulation on a desktop.
 * It is NOT the device verdict: memory limits, speed and the Files or Photos save sheet of the Tier-1 iPad are the owner's
 * device checks (sdlc/backlog.md, STORY-119 and STORY-122).
 */
// The app's own service worker would answer the stubbed Worker script from its cache and hide the route.
test.use({ serviceWorkers: 'block' });

test.beforeEach(async ({ page }) => {
  await page.goto('/');
  await expect(page.getByTestId('board')).toBeVisible();
});

async function record(page: Page, n: number) {
  await page.getByTestId('record').click();
  for (let i = 0; i < n; i++) await dragBy(page, 's1-1', i % 2 === 0 ? 60 : -60, 0);
  await page.getByTestId('stop').click();
}

const exportOnce = async (page: Page): Promise<number> => {
  const t0 = Date.now();
  await page.getByTestId('gif-button').click();
  await expect(page.getByTestId('gif-save')).toBeVisible({ timeout: 60_000 });
  return (Date.now() - t0) / 1000;
};
const closeDialog = (page: Page) => page.getByTestId('gif-dialog').getByRole('button', { name: 'Close' }).click();

test('AC-S119-1 ten consecutive 30-step exports finish without a reload, every Worker is released, the file is saved', async ({ page }, info) => {
  test.setTimeout(240_000);
  let created = 0;
  let closed = 0;
  page.on('worker', (w) => {
    created++;
    w.on('close', () => closed++);
  });
  await record(page, 30);
  const seconds: number[] = [];
  for (let i = 0; i < 10; i++) {
    seconds.push(await exportOnce(page));
    if (i < 9) await closeDialog(page);
  }
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByTestId('gif-save').click()]);
  const path = info.outputPath('ten.gif');
  await download.saveAs(path);
  const bytes = await readFile(path);
  expect(bytes.subarray(0, 6).toString('latin1')).toBe('GIF89a');
  info.annotations.push({ type: 'ten-exports', description: `${seconds.map((s) => s.toFixed(1)).join(' ')} s, ${(bytes.length / 1024).toFixed(0)} KB, desktop ${info.project.name}` });
  for (const s of seconds) expect(s).toBeLessThan(20); // the STORY-034 time
  expect(Math.max(...seconds)).toBeLessThan(Math.min(...seconds) * 4 + 2); // no slowdown from run to run (no leak)
  expect(created).toBe(10);
  await expect.poll(() => closed).toBeGreaterThanOrEqual(9); // each finished Worker is terminated; the last may still be closing
});

test('AC-S119-2 the longest allowed GIF (39 steps, 59 s) completes inside the byte caps with the exact length', async ({ page }, info) => {
  test.setTimeout(240_000);
  await record(page, 39);
  const seconds = await exportOnce(page);
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByTestId('gif-save').click()]);
  const path = info.outputPath('max.gif');
  await download.saveAs(path);
  const bytes = await readFile(path);
  const rd = new GifReader(bytes);
  const total = Array.from({ length: rd.numFrames() }, (_, i) => rd.frameInfo(i).delay).reduce((a, b) => a + b, 0);
  expect(total).toBe(5900);
  expect(bytes.length).toBeLessThan(8 * 1024 * 1024);
  info.annotations.push({ type: 'gif-39-steps', description: `${seconds.toFixed(1)} s, ${(bytes.length / 1024).toFixed(0)} KB, ${rd.numFrames()} frames, desktop ${info.project.name}` });
  expect(seconds).toBeLessThan(40);
});

test('AC-S119-3 Chromium heap on the page stays flat over ten exports (the Worker holds the frames, the page only the file)', async ({ page, browserName }) => {
  test.skip(browserName !== 'chromium', 'CDP heap metrics exist only in Chromium; WebKit has no equivalent here');
  test.setTimeout(240_000);
  const cdp = await page.context().newCDPSession(page);
  const heap = async (): Promise<number> => {
    await cdp.send('HeapProfiler.collectGarbage');
    const { metrics } = await cdp.send('Performance.getMetrics');
    return metrics.find((m) => m.name === 'JSHeapUsedSize')!.value;
  };
  await cdp.send('Performance.enable');
  await record(page, 30);
  await exportOnce(page);
  await closeDialog(page);
  const before = await heap();
  for (let i = 0; i < 9; i++) {
    await exportOnce(page);
    await closeDialog(page);
  }
  const after = await heap();
  expect(after - before).toBeLessThan(15 * 1024 * 1024);
});

test('AC-S119-4 where file sharing exists (iPadOS) the dialog offers Share with a real GIF file and keeps the Save link', async ({ page }) => {
  // The page's own navigator is given the iOS share API before the app starts (emulation of Safari on iPadOS; no hook in the app).
  await page.addInitScript(() => {
    const w = window as unknown as { shared: { name: string; type: string; size: number }[]; shareError: string | null };
    w.shared = [];
    w.shareError = null;
    Object.defineProperty(navigator, 'canShare', { configurable: true, value: (d: { files?: File[] }) => (d.files?.length ?? 0) > 0 });
    Object.defineProperty(navigator, 'share', {
      configurable: true,
      value: async (d: { files: File[] }) => {
        if (w.shareError) throw new DOMException('x', w.shareError);
        for (const f of d.files) w.shared.push({ name: f.name, type: f.type, size: f.size });
      },
    });
  });
  await page.reload();
  await record(page, 2);
  await page.getByTestId('gif-button').click();
  const save = page.getByTestId('gif-save');
  await expect(save).toBeVisible({ timeout: 60_000 });
  // The anchor path (Save to Files): a blob URL and a generic file name.
  await expect(save).toHaveAttribute('download', 'tactic.gif');
  expect(await save.getAttribute('href')).toMatch(/^blob:/);
  const share = page.getByRole('button', { name: 'Share or save to Photos' });
  await share.click();
  await expect.poll(() => page.evaluate(() => (window as unknown as { shared: unknown[] }).shared.length)).toBe(1);
  const shared = await page.evaluate(() => (window as unknown as { shared: { name: string; type: string; size: number }[] }).shared[0]!);
  expect(shared.name).toBe('tactic.gif');
  expect(shared.type).toBe('image/gif');
  expect(shared.size).toBeGreaterThan(1000);
  await expect(page.getByTestId('gif-share-failed')).toHaveCount(0);
  // The user closes the share sheet (AbortError): no message. A real failure: a clear message, Save stays.
  await page.evaluate(() => { (window as unknown as { shareError: string }).shareError = 'AbortError'; });
  await share.click();
  await expect(page.getByTestId('gif-share-failed')).toHaveCount(0);
  await page.evaluate(() => { (window as unknown as { shareError: string }).shareError = 'NotAllowedError'; });
  await share.click();
  await expect(page.getByTestId('gif-share-failed')).toHaveText('Sharing did not work on this device. Use Save GIF instead.');
  await expect(save).toBeVisible();
});

test('AC-S119-5 without file sharing (desktop) only the Save link is offered', async ({ page }) => {
  await page.addInitScript(() => Object.defineProperty(navigator, 'canShare', { configurable: true, value: undefined }));
  await page.reload();
  await record(page, 2);
  await page.getByTestId('gif-button').click();
  await expect(page.getByTestId('gif-save')).toBeVisible({ timeout: 60_000 });
  await expect(page.getByRole('button', { name: 'Share or save to Photos' })).toHaveCount(0);
});

test('AC-S119-6 a Worker that never starts does not hang: the main-thread path finishes and the page stays responsive', async ({ page }, info) => {
  test.setTimeout(120_000);
  await page.route('**/assets/worker-*.js', (r) => r.fulfill({ status: 200, contentType: 'text/javascript', body: '/* a Worker that never says ready */' }));
  await record(page, 12);
  await page.evaluate(() => {
    const w = window as unknown as { maxGap: number };
    w.maxGap = 0;
    let last = performance.now();
    const tick = () => {
      const now = performance.now();
      w.maxGap = Math.max(w.maxGap, now - last);
      last = now;
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });
  const seconds = await exportOnce(page);
  const maxGap = await page.evaluate(() => (window as unknown as { maxGap: number }).maxGap);
  info.annotations.push({ type: 'main-thread-fallback', description: `${seconds.toFixed(1)} s, longest frame gap ${maxGap.toFixed(0)} ms, desktop ${info.project.name}` });
  expect(maxGap).toBeLessThan(500); // the progress dialog keeps painting; frames are sliced one per task
});

test('AC-S119-7 a failed export shows a clear message and a retry, and the board keeps working', async ({ page }) => {
  await page.route('**/assets/worker-*.js', (r) =>
    r.fulfill({ status: 200, contentType: 'text/javascript', body: "postMessage({type:'ready'}); onmessage = () => postMessage({type:'failed', reason:'error'});" }),
  );
  await record(page, 2);
  await page.getByTestId('gif-button').click();
  await expect(page.getByTestId('gif-dialog').getByRole('alert')).toHaveText('Could not create the GIF on this device. Try a shorter recording.');
  await page.getByTestId('gif-dialog').getByRole('button', { name: 'Close' }).click();
  await expect(page.getByTestId('gif-dialog')).toHaveCount(0);
  await expect(page.getByTestId('play')).toBeVisible();
});
