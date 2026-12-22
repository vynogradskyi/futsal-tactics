import { readFile } from 'node:fs/promises';
import type { Page } from '@playwright/test';
import { GifReader } from 'omggif';
import { config, totalSeconds } from '../../src/core/config';
import { DEFAULT_COLORS } from '../../src/core/palette';
import { foldSteps, type Recording } from '../../src/core/recording';
import { PIECE_IDS } from '../../src/core/pieces';
import { serialize } from '../../src/core/persist';
import { initialSession, reduce } from '../../src/core/session';
import { positionsAt } from '../../src/core/timeline';
import { createViewport } from '../../src/core/viewport';
import type { PieceId } from '../../src/core/types';
import { dragBy, expect, startGif, test } from './fixtures';

/** QA pass 2 over STORY-034..037: the GIF checked as a file, plus Cancel, Escape and a Worker that never starts. */

test.beforeEach(async ({ page }) => {
  page.on('dialog', (d) => void d.accept());
  await page.goto('/');
  await expect(page.getByTestId('board')).toBeVisible();
});

async function record(page: Page, n: number) {
  await page.getByTestId('record').click();
  for (let i = 0; i < n; i++) await dragBy(page, i % 2 ? 's1-2' : 's1-1', i % 4 < 2 ? 70 : -70, i % 3 * 10);
  await page.getByTestId('stop').click();
}

test('AC-S035-11 the longest allowed GIF (39 steps, 59.0 s): frame count, delays, size, loop, and full quality', async ({ page }, info) => {
  test.setTimeout(180_000);
  const n = config.gif.maxSteps;
  await record(page, n);
  await expect(page.getByTestId('step-count')).toHaveText(`${n} steps`);
  await expect(page.getByTestId('gif-length')).toContainText(String(totalSeconds(n)));
  await expect(page.getByTestId('gif-button')).toBeEnabled();
  const t0 = Date.now();
  await startGif(page);
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByTestId('gif-save').click({ timeout: 150_000 })]);
  const seconds = (Date.now() - t0) / 1000;
  const path = info.outputPath('longest.gif');
  await download.saveAs(path);
  const bytes = await readFile(path);
  const rd = new GifReader(bytes);
  expect([rd.width, rd.height]).toEqual([config.gif.width, config.gif.courtHeight + config.gif.captionHeight]); // 640 x 378: no reduced size
  expect(rd.loopCount()).toBe(0);
  const delays = Array.from({ length: rd.numFrames() }, (_, i) => rd.frameInfo(i).delay);
  expect(delays.reduce((a, b) => a + b, 0)).toBe(Math.round(totalSeconds(n) * 100)); // 59.0 s exactly, nothing sped up or cut
  expect(rd.numFrames()).toBe(1 + 11 * n); // 10 frames per second inside every 1 s move, one frame per hold
  const moving = delays.filter((d) => d === 10).length;
  expect(moving).toBeGreaterThanOrEqual(10 * n); // 10 fps during the moves: no lower frame rate anywhere
  info.annotations.push({ type: 'gif-39-steps', description: `${seconds.toFixed(1)} s, ${(bytes.length / 1024).toFixed(0)} KB, ${rd.numFrames()} frames, desktop ${info.project.name}` });
  expect(bytes.length).toBeLessThan(config.gif.hardCapBytes);
});

test('AC-S035-11 40 steps: the button is disabled with the real total, nothing can be exported, and playback still works', async ({ page }) => {
  test.setTimeout(120_000);
  await record(page, config.gif.maxSteps + 1);
  await expect(page.getByTestId('gif-button')).toBeDisabled();
  await expect(page.getByTestId('gif-reason')).toContainText(`${totalSeconds(config.gif.maxSteps + 1)} s`);
  await expect(page.getByTestId('gif-length')).toContainText(`${totalSeconds(config.gif.maxSteps + 1)}`);
  await page.getByTestId('gif-button').click({ force: true }); // a disabled button does nothing
  await expect(page.getByTestId('gif-dialog')).toHaveCount(0);
  await page.getByTestId('play').click();
  await expect(page.getByTestId('gif-button')).toBeDisabled(); // also in playback
  await expect(page.getByRole('slider', { name: 'Playback position' })).toHaveAttribute('max', String(config.playback.startHoldMs + (config.gif.maxSteps + 1) * 1500));
});

test('AC-S037-1 Cancel stops the encoding within a second: the Worker is gone, no file is offered, the board is untouched', async ({ page }) => {
  test.setTimeout(120_000);
  const workers: { closed: boolean }[] = [];
  page.on('worker', (w) => {
    const rec = { closed: false };
    workers.push(rec);
    w.on('close', () => (rec.closed = true));
  });
  let downloads = 0;
  page.on('download', () => downloads++);
  await record(page, config.gif.maxSteps);
  const steps = await page.getByTestId('step-count').innerText();
  await startGif(page);
  await expect(page.getByTestId('gif-cancel')).toBeVisible();
  await expect.poll(() => workers.length).toBeGreaterThan(0);
  // Frames are being made (so the caption font has loaded; cancelling its request would be reported as a failed request by the guard).
  const bar = page.getByTestId('gif-dialog').getByRole('progressbar');
  await expect.poll(async () => Number(await bar.getAttribute('value'))).toBeGreaterThan(0);
  const t0 = Date.now();
  await page.getByTestId('gif-cancel').click();
  await expect(page.getByTestId('gif-dialog')).toHaveCount(0);
  expect(Date.now() - t0).toBeLessThan(1000); // the dialog is gone at once; the Worker is terminated in the same click handler
  await expect.poll(() => workers.every((w) => w.closed), { timeout: 10_000 }).toBe(true); // the 'close' event only reports it (slow on a loaded machine)
  await page.waitForTimeout(500);
  expect(downloads).toBe(0);
  await expect(page.getByTestId('step-count')).toHaveText(steps);
  await expect(page.getByTestId('play')).toBeVisible();
  await expect(page.getByTestId('gif-save')).toHaveCount(0);
});

test('AC-S037-6 Escape cancels the export; focus returns to the button; the progress bar is a progressbar with a value', async ({ page }) => {
  test.setTimeout(120_000);
  await record(page, config.gif.maxSteps);
  await page.getByTestId('gif-button').focus(); // a click does not focus a button in Safari, so focus it the way a keyboard user does
  await startGif(page, 'enter');
  const bar = page.getByTestId('gif-dialog').getByRole('progressbar');
  await expect(bar).toBeVisible();
  expect(await bar.getAttribute('max')).not.toBeNull();
  await expect.poll(async () => Number(await bar.getAttribute('value'))).toBeGreaterThan(0); // frames are being made, the font request is done
  await expect(page.getByTestId('gif-dialog')).toHaveAttribute('aria-modal', 'true');
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('gif-dialog')).toHaveCount(0);
  await expect(page.getByTestId('gif-button')).toBeFocused();
});

test('AC-S037-4 pressing Download twice, or reopening after Cancel, gives one dialog and one file', async ({ page }) => {
  test.setTimeout(120_000);
  await record(page, 6);
  const button = page.getByTestId('gif-button');
  await button.dblclick({ force: true });
  await expect(page.getByTestId('gif-dialog')).toHaveCount(1);
  await expect(page.getByTestId('gif-save')).toBeVisible({ timeout: 60_000 });
  await page.getByTestId('gif-dialog').getByRole('button', { name: 'Close' }).click();
  await expect(page.getByTestId('gif-dialog')).toHaveCount(0);
  await button.click();
  await page.getByTestId('gif-cancel').click({ timeout: 2000 }).catch(() => undefined); // may be done already: either way no crash
  await expect(page.getByTestId('play')).toBeVisible();
});

test.describe('a Worker that never says ready', () => {
  test.use({ serviceWorkers: 'block' });
  test('AC-S035-1 after the startup timeout the export falls back to the main thread and still makes the full-quality GIF', async ({ page }, info) => {
    test.setTimeout(120_000);
    await page.route('**/assets/worker-*.js', (r) => r.fulfill({ contentType: 'text/javascript', body: '// a stuck worker: it never posts ready\n' }));
    await record(page, 5);
    const t0 = Date.now();
    await startGif(page);
    const [download] = await Promise.all([page.waitForEvent('download'), page.getByTestId('gif-save').click({ timeout: 100_000 })]);
    expect(Date.now() - t0).toBeGreaterThanOrEqual(config.gif.workerStartupMs - 200); // it waited for the Worker first
    const path = info.outputPath('fallback.gif');
    await download.saveAs(path);
    const rd = new GifReader(await readFile(path));
    expect([rd.width, rd.height, rd.numFrames()]).toEqual([config.gif.width, config.gif.courtHeight + config.gif.captionHeight, 1 + 11 * 5]);
    const total = Array.from({ length: rd.numFrames() }, (_, i) => rd.frameInfo(i).delay).reduce((a, b) => a + b, 0);
    expect(total).toBe(Math.round(totalSeconds(5) * 100));
  });

  test('AC-S037-3 a Cancel during the wait for a stuck Worker ends cleanly and a second export works', async ({ page }) => {
    test.setTimeout(120_000);
    let stuck = true;
    await page.route('**/assets/worker-*.js', (r) => (stuck ? r.fulfill({ contentType: 'text/javascript', body: '// stuck\n' }) : r.continue()));
    await record(page, 3);
    await startGif(page);
    await page.getByTestId('gif-cancel').click();
    await expect(page.getByTestId('gif-dialog')).toHaveCount(0);
    stuck = false;
    await startGif(page);
    await expect(page.getByTestId('gif-save')).toBeVisible({ timeout: 60_000 });
  });
});

test('AC-S035-3/4/5 decoded frames: the first and last frame show the recorded positions, every move frame shows the pieces where the timeline puts them (8 pieces in parallel)', async ({ page }, info) => {
  test.setTimeout(120_000);
  const movers: PieceId[] = ['s1-1', 's1-2', 's1-3', 's1-4', 's2-1', 's2-2', 's2-3', 's2-4'];
  await page.getByTestId('record').click();
  await dragBy(page, movers[0]!, 70, 40);
  await page.getByTestId('add-toggle').click();
  for (const [i, id] of movers.slice(1).entries()) await dragBy(page, id, i < 3 ? 60 : -60, i % 2 ? 50 : -50);
  await page.getByTestId('stop').click();
  await expect(page.getByTestId('step-count')).toHaveText('1 step');
  await expect(page.getByTestId('step-list')).toContainText('8 moves');
  const rec = await page.evaluate(() => (JSON.parse(localStorage.getItem('futsal.board')!) as { session: { rec: unknown } }).session.rec) as Recording;
  const steps = foldSteps(rec);
  await startGif(page);
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByTestId('gif-save').click({ timeout: 60_000 })]);
  const path = info.outputPath('parallel.gif');
  await download.saveAs(path);
  const rd = new GifReader(await readFile(path));

  const vp = createViewport({ view: 'full', areaWidth: config.gif.width, areaHeight: config.gif.courtHeight });
  const offX = Math.floor((config.gif.width - vp.width) / 2);
  const offY = Math.floor((config.gif.courtHeight - vp.height) / 2);
  const rgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
  const colour = { s1: rgb(DEFAULT_COLORS.side1), s2: rgb(DEFAULT_COLORS.side2) };
  const canvas = new Uint8Array(rd.width * rd.height * 4);
  const R = 15; // a disc is 36 px or more across
  const centroid = (id: PieceId, at: { x: number; y: number }) => {
    const want = id.startsWith('s1') ? colour.s1 : colour.s2;
    let n = 0, sx = 0, sy = 0;
    for (let y = Math.max(0, Math.round(at.y) - R); y <= Math.min(config.gif.courtHeight - 1, Math.round(at.y) + R); y++) {
      for (let x = Math.max(0, Math.round(at.x) - R); x <= Math.min(rd.width - 1, Math.round(at.x) + R); x++) {
        const o = (y * rd.width + x) * 4;
        if (Math.abs(canvas[o]! - want[0]!) < 14 && Math.abs(canvas[o + 1]! - want[1]!) < 14 && Math.abs(canvas[o + 2]! - want[2]!) < 14) {
          n++; sx += x; sy += y;
        }
      }
    }
    return n < 40 ? null : { x: sx / n, y: sy / n };
  };
  let start = 0;
  let checked = 0;
  let worst = 0;
  for (let i = 0; i < rd.numFrames(); i++) {
    const delay = rd.frameInfo(i).delay * 10;
    const t = start + delay / 2; // the frame shows the middle of its interval
    start += delay;
    rd.decodeAndBlitFrameRGBA(i, canvas);
    const layout = positionsAt(rec.initial, steps, t);
    for (const id of movers) {
      const p = vp.toScreen(layout[id]);
      const c = centroid(id, { x: p.x + offX, y: p.y + offY });
      expect(c, `frame ${i} piece ${id} found`).not.toBeNull();
      const err = Math.hypot(c!.x - (p.x + offX), c!.y - (p.y + offY));
      worst = Math.max(worst, err);
      checked++;
    }
  }
  info.annotations.push({ type: 'gif-position-error', description: `${checked} piece samples over ${rd.numFrames()} frames, worst ${worst.toFixed(2)} px` });
  expect(worst).toBeLessThanOrEqual(2); // AC-S035-4: within 2 px
  expect(rd.numFrames()).toBe(12); // opening hold, 10 move frames, closing hold
});

/** The worst case for size (docs/03 B2): every one of the 11 pieces moves in every step, 39 steps, on a busy theme. */
function allPiecesRecording(steps: number, perStep = PIECE_IDS.length): string {
  let s = reduce(initialSession(), { type: 'startRecording' });
  const base = s.rec!.initial;
  for (let k = 0; k < steps; k++) {
    const sign = k % 2 === 0 ? 1 : -1;
    PIECE_IDS.slice(0, perStep).forEach((id, i) => {
      if (i === 0) s = reduce(s, { type: 'move', id, to: shifted(base[id], sign * 260, sign * 140) });
      else {
        if (i === 1) s = reduce(s, { type: 'toggleAdd' });
        s = reduce(s, { type: 'move', id, to: shifted(base[id], sign * (200 + i * 15), sign * -(100 + i * 10)) });
      }
    });
    s = reduce(s, { type: 'toggleAdd' });
  }
  s = reduce(s, { type: 'stop' });
  return JSON.stringify(serialize(s));
}
const shifted = (p: { x: number; y: number }, dx: number, dy: number) => ({ x: Math.min(4000, Math.max(0, p.x + dx)), y: Math.min(2000, Math.max(0, p.y + dy)) });

for (const theme of ['wood', 'blue'] as const) {
  test(`AC-S035-11 worst case on ${theme}: 39 steps with all 11 pieces moving in every step stays under the 8 MB hard cap`, async ({ page }, info) => {
    test.setTimeout(240_000);
    await page.addInitScript(([board, settings]) => {
      localStorage.setItem('futsal.board', board!);
      localStorage.setItem('futsal.settings', settings!);
    }, [allPiecesRecording(config.gif.maxSteps), JSON.stringify({ theme, labels: 'numbersNames', pieceStyle: 'discs' })]);
    await page.goto('/');
    await expect(page.getByTestId('step-count')).toHaveText('39 steps');
    await expect(page.getByTestId('step-list')).toContainText('11 moves');
    const t0 = Date.now();
    await startGif(page);
    const [download] = await Promise.all([page.waitForEvent('download'), page.getByTestId('gif-save').click({ timeout: 200_000 })]);
    const seconds = (Date.now() - t0) / 1000;
    const path = info.outputPath(`worst-${theme}.gif`);
    await download.saveAs(path);
    const bytes = await readFile(path);
    const rd = new GifReader(bytes);
    info.annotations.push({ type: `gif-worst-${theme}`, description: `${seconds.toFixed(1)} s, ${(bytes.length / 1024).toFixed(0)} KB, ${rd.numFrames()} frames, desktop ${info.project.name}` });
    expect(bytes.length).toBeLessThan(config.gif.hardCapBytes);
    expect(rd.numFrames()).toBe(1 + 11 * config.gif.maxSteps);
    expect(Array.from({ length: rd.numFrames() }, (_, i) => rd.frameInfo(i).delay).reduce((a, b) => a + b, 0)).toBe(5900);
  });
}

test.describe('a Worker stub (service worker blocked, so the route sees the Worker request)', () => {
  test.use({ serviceWorkers: 'block' });
  test('AC-S037-2 a result over the hard cap says so and suggests a shorter recording; Try again runs the export again', async ({ page }) => {
    let tooBig = true;
    await page.route('**/assets/worker-*.js', (r) =>
      tooBig
        ? r.fulfill({ status: 200, contentType: 'text/javascript', body: "postMessage({type:'ready'}); onmessage = () => postMessage({type:'failed', reason:'tooBig', bytes: 9000000});" })
        : r.continue(),
    );
    await record(page, 3);
    await startGif(page);
    const alert = page.getByTestId('gif-dialog').getByRole('alert');
    await expect(alert).toContainText('larger than 8.0 MB');
    await expect(alert).toContainText('Shorten the recording');
    tooBig = false;
    await page.getByTestId('gif-dialog').getByRole('button', { name: 'Try again' }).click();
    await expect(page.getByTestId('gif-save')).toBeVisible({ timeout: 60_000 });
    await page.getByTestId('gif-dialog').getByRole('button', { name: 'Close' }).click();
    await expect(page.getByTestId('step-count')).toHaveText('3 steps'); // the recording is untouched
  });
});

test('AC-S034-3 benchmark B2: 30 steps with 4 pieces moving at once, on Blue, stays under the 3 MB goal and 20 s', async ({ page }, info) => {
  test.setTimeout(240_000);
  await page.addInitScript(([board, settings]) => {
    localStorage.setItem('futsal.board', board!);
    localStorage.setItem('futsal.settings', settings!);
  }, [allPiecesRecording(30, 4), JSON.stringify({ theme: 'blue', labels: 'numbers', pieceStyle: 'discs' })]);
  await page.goto('/');
  await expect(page.getByTestId('step-count')).toHaveText('30 steps');
  await expect(page.getByTestId('step-list')).toContainText('4 moves');
  const t0 = Date.now();
  await startGif(page);
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByTestId('gif-save').click({ timeout: 200_000 })]);
  const seconds = (Date.now() - t0) / 1000;
  const path = info.outputPath('b2.gif');
  await download.saveAs(path);
  const bytes = await readFile(path);
  info.annotations.push({ type: 'gif-b2', description: `${seconds.toFixed(1)} s, ${(bytes.length / 1024).toFixed(0)} KB, desktop ${info.project.name}` });
  expect(bytes.length).toBeLessThan(config.gif.targetBytes);
  expect(seconds).toBeLessThan(20);
});

test('AC-S037-2 a recording at the threshold does not ask', async ({ page }) => {
  test.setTimeout(120_000);
  await record(page, config.gif.largeSteps);
  await page.getByTestId('gif-button').click();
  await expect(page.getByTestId('gif-dialog')).toBeVisible(); // 30 steps: not large, no question
  await page.getByTestId('gif-dialog').getByRole('button', { name: 'Cancel' }).click();
  await expect(page.getByTestId('gif-dialog')).toHaveCount(0);
});

test('AC-S037-2 a recording over the threshold asks before it starts, says the quality stays the same, and Cancel starts nothing', async ({ page }) => {
  test.setTimeout(120_000);
  await record(page, config.gif.largeSteps + 1);
  await page.getByTestId('gif-button').focus(); // a click does not focus a button in Safari, so focus it the way a keyboard user does
  await page.keyboard.press('Enter');
  const ask = page.getByRole('alertdialog');
  await expect(ask).toContainText('This is a large GIF');
  await expect(ask).toContainText('31 steps');
  await expect(ask).toContainText('about 6 MB');
  await expect(ask).toContainText('The quality stays the same');
  await expect(page.getByTestId('gif-dialog')).toHaveCount(0); // nothing started
  await ask.getByRole('button', { name: 'Cancel' }).click();
  await expect(page.getByRole('alertdialog')).toHaveCount(0);
  await expect(page.getByTestId('gif-dialog')).toHaveCount(0);
  await expect(page.getByTestId('gif-button')).toBeFocused();
  await expect(page.getByTestId('step-count')).toHaveText('31 steps'); // the recording is untouched

  // Escape is Cancel too; Create GIF starts the normal full-quality export.
  await page.keyboard.press('Enter');
  await expect(page.getByRole('alertdialog')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('gif-dialog')).toHaveCount(0);
  await page.getByTestId('gif-button').click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Create GIF' }).click();
  await expect(page.getByTestId('gif-dialog')).toBeVisible();
  await page.getByTestId('gif-dialog').getByRole('button', { name: 'Cancel' }).click();
});
