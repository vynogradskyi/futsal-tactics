import { readFile } from 'node:fs/promises';
import type { Page } from '@playwright/test';
import { GifReader } from 'omggif';
import { boardFraction, dragBy, expect, settled, test } from './fixtures';

test.beforeEach(async ({ page }) => {
  await page.goto('/');
  await expect(page.getByTestId('board')).toBeVisible();
});

const toHalf = async (page: Page) => {
  await page.getByTestId('view-half').click();
  await expect(page.getByTestId('board')).toHaveAttribute('data-view', 'half');
};

test('AC-S006-1/4 Half has the goal at the top, fills the board and is marked schematic; Full is not stretched', async ({ page }) => {
  const full = (await page.getByTestId('board').boundingBox())!;
  expect(Math.abs(full.width / full.height - 44 / 24)).toBeLessThan(0.02); // true to scale
  await expect(page.getByTestId('schematic')).toHaveCount(0);
  await toHalf(page);
  await expect(page.getByTestId('schematic')).toHaveText('Schematic, not to scale');
  const half = (await page.getByTestId('board').boundingBox())!;
  // Stretched to the area (about 2:1 on this desktop), capped at 2.2:1.
  expect(half.width / half.height).toBeGreaterThan(1.5);
  expect(half.width / half.height).toBeLessThanOrEqual(2.2 + 0.05);
  expect(half.width).toBeGreaterThan(full.width * 0.9);
  // Goal at the top: the attacked goalkeeper (Side 2) stands above Side 1's, which stands near the middle.
  const gk = await boardFraction(page, 's2-gk');
  expect(gk.fy).toBeLessThan(0.2);
  expect(Math.abs(gk.fx - 0.5)).toBeLessThan(0.05);
  // No text names a distance on the half court (AC-S006-3).
  const text = await page.locator('.app').innerText();
  expect(text).not.toMatch(/\b\d+(\.\d+)?\s?(m|metres|meters|cm)\b/i);
});

test('AC-S006-5 pieces and the ball stay circles at every board shape in Half', async ({ page }) => {
  await toHalf(page);
  for (const [w, h] of [[1280, 720], [844, 390], [390, 844], [820, 1180], [1920, 1080]] as const) {
    await page.setViewportSize({ width: w, height: h });
    await expect(page.getByTestId('board')).toBeVisible();
    for (const id of ['s1-1', 's2-1', 'ball']) {
      await expect
        .poll(async () => {
          const b = (await page.locator(`[data-piece="${id}"]`).boundingBox())!;
          return Math.abs(b.width - b.height);
        }, { message: `${id} at ${w}x${h}` })
        .toBeLessThan(0.6);
    }
  }
});

test('AC-S006-6 the switch is on the board, works on a phone, and is disabled with a reason while recording', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(page.getByTestId('view-switch')).toBeVisible();
  await toHalf(page);
  await page.getByTestId('view-full').click();
  await expect(page.getByTestId('board')).toHaveAttribute('data-view', 'full');
  await page.getByTestId('record').click();
  await expect(page.getByTestId('view-half')).toHaveAttribute('aria-disabled', 'true');
  await expect(page.getByTestId('view-half')).toHaveAttribute('title', /recording/);
  await page.getByTestId('view-half').click({ force: true }); // aria-disabled: Playwright would wait forever without force
  await expect(page.getByTestId('board')).toHaveAttribute('data-view', 'full');
  await expect(page.getByTestId('toast')).toContainText('cannot be switched');
});

test('AC-S006-6 arrow keys move between Full and Half', async ({ page }) => {
  await page.getByTestId('view-full').focus();
  await page.keyboard.press('ArrowRight');
  await expect(page.getByTestId('board')).toHaveAttribute('data-view', 'half');
  await expect(page.getByTestId('view-half')).toBeFocused();
});

test('AC-S006-7 a Half recording exports a GIF in the one 640 x 320 court frame with the goal at the top', async ({ page }, info) => {
  page.on('dialog', (d) => void d.accept());
  await toHalf(page);
  await page.getByTestId('record').click();
  await dragBy(page, 's1-1', 60, 40);
  await page.getByTestId('stop').click();
  await page.getByTestId('gif-button').click();
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByTestId('gif-save').click({ timeout: 60_000 })]);
  const path = info.outputPath('half.gif');
  await download.saveAs(path);
  const rd = new GifReader(await readFile(path));
  expect([rd.width, rd.height]).toEqual([640, 378]);
  const canvas = new Uint8Array(640 * 378 * 4);
  rd.decodeAndBlitFrameRGBA(0, canvas);
  // The attacked goalkeeper (blue, canonical 3900,1000) is at the top centre: x = 320, y = 37 on the 640 x 320 frame; sample beside the number.
  const px = (x: number, y: number) => [canvas[(y * 640 + x) * 4]!, canvas[(y * 640 + x) * 4 + 1]!, canvas[(y * 640 + x) * 4 + 2]!];
  const [r, g, b] = px(311, 40);
  expect(b).toBeGreaterThan(150);
  expect(r).toBeLessThan(80);
  expect(g).toBeLessThan(150);
});

test('AC-S006-3 the spoken move announcement in Half names no distance in metres; Full still does', async ({ page }) => {
  const say = page.getByTestId('move-announcement');
  await page.locator('[data-piece="s1-1"]').focus();
  await page.keyboard.press('ArrowRight');
  await expect(say).toContainText(/ moved to \d+\.\d m/); // Full is true to scale: a position in metres is correct there
  await toHalf(page);
  await settled(page, 's1-1');
  await page.locator('[data-piece="s1-1"]').focus();
  await page.keyboard.press('ArrowLeft');
  await expect(say).toContainText(/Side 1 player \d+ moved/);
  expect(await say.innerText()).not.toMatch(/\b\d+(\.\d+)?\s?(m|metres|meters|cm)\b/i);
  // Nothing else that is read aloud or shown on hover in Half names a distance either.
  const names = await page.locator('.app [aria-label], .app [title]').evaluateAll((els) => els.map((e) => `${e.getAttribute('aria-label') ?? ''} ${e.getAttribute('title') ?? ''}`));
  expect(names.filter((s) => /\b\d+(\.\d+)?\s?(m|metres|meters|cm)\b/i.test(s))).toEqual([]);
});
