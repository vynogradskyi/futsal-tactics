import { readFile } from 'node:fs/promises';
import type { Page } from '@playwright/test';
import { GifReader } from 'omggif';
import { dragBy, expect, test } from './fixtures';

test.beforeEach(async ({ page }) => {
  await page.goto('/');
  await expect(page.getByTestId('board')).toBeVisible();
});

const openSettings = (page: Page) => page.getByTestId('open-settings').click();
const ballFill = (page: Page) =>
  page.locator('[data-piece="ball"] circle[fill]:not([fill="none"]):not([fill="transparent"]):not([fill="#000000"])').first().getAttribute('fill');

test('AC-S010-4 the default board has a white ball; Settings states it and shows the Ball check on three boards', async ({ page }) => {
  expect(await ballFill(page)).toBe('#FFFFFF');
  await openSettings(page);
  await expect(page.getByTestId('ball-line')).toContainText('Ball: white.');
  await expect(page.getByTestId('ball-line')).toContainText('chosen automatically');
  // Read-only: there is no control for the ball colour.
  await expect(page.getByTestId('ball-check').locator('[data-ball-check]')).toHaveCount(3);
  for (const theme of ['Wood', 'White', 'Blue']) await expect(page.getByRole('img', { name: new RegExp(`Ball check on the ${theme} board`) })).toBeVisible();
  await expect(page.getByRole('radio', { name: /ball/i })).toHaveCount(0);
});

test('AC-S010-3 the ball is smaller than a player, has no number and is the last piece in the stacking order even after a drag', async ({ page }) => {
  const ball = (await page.locator('[data-piece="ball"]').boundingBox())!;
  const player = (await page.locator('[data-piece="s1-1"]').boundingBox())!;
  expect(ball.width).toBeLessThan(player.width);
  expect(await page.locator('[data-piece="ball"] text').count()).toBe(0);
  await dragBy(page, 's1-1', 60, 20);
  await dragBy(page, 's2-1', -60, 20);
  const ids = await page.locator('[data-piece]').evaluateAll((els) => els.map((e) => e.getAttribute('data-piece')));
  expect(ids[ids.length - 1]).toBe('ball');
});

const swatch = (page: Page, which: 'side1' | 'side2' | 'gk', color: string) => page.locator(`[data-swatches="${which}"] [data-hex="${color}"]`);
const GREEN = '#2E9E4F';
const PURPLE = '#7B4BB7';
const WHITE = '#FFFFFF';
const discFill = (page: Page, id: string) => page.locator(`[data-piece="${id}"] circle[r="20"]`).first().getAttribute('fill');

test('AC-S014-1 a pick colours every piece of that group at once, with a check mark on the chosen swatch', async ({ page }) => {
  await openSettings(page);
  await swatch(page, 'side1', GREEN).click();
  await expect(swatch(page, 'side1', GREEN)).toHaveAttribute('aria-checked', 'true');
  await expect(swatch(page, 'side1', GREEN).locator('.swatch-check')).toBeVisible();
  await swatch(page, 'gk', PURPLE).click();
  for (const id of ['s1-1', 's1-2', 's1-3', 's1-4']) expect(await discFill(page, id)).toBe(GREEN);
  for (const id of ['s2-1', 's2-2', 's2-3', 's2-4']) expect(await discFill(page, id)).toBe('#F2DD40');
  for (const id of ['s1-gk', 's2-gk']) expect(await discFill(page, id)).toBe(PURPLE);
  await swatch(page, 'gk', 'auto').click(); // back to following the board
  expect(await discFill(page, 's1-gk')).toBe('#1166C4');
});

test('AC-S014-2 the other side\'s colour is blocked with a reason', async ({ page }) => {
  await openSettings(page);
  await swatch(page, 'side1', GREEN).click();
  const taken = swatch(page, 'side2', GREEN);
  await expect(taken).toHaveAttribute('aria-disabled', 'true');
  await expect(taken).toHaveAttribute('title', 'Green (used by Side 1)');
  await expect(taken).toHaveAccessibleName('Green (used by Side 1)');
  await taken.click({ force: true });
  await expect(page.getByTestId('toast')).toHaveText('Pick a different colour than the other side.');
  await expect(swatch(page, 'side2', '#F2DD40')).toHaveAttribute('aria-checked', 'true');
});

test('AC-S010-2 a colour that comes close to the ball moves the ball and Settings says so; the board and the Ball check follow', async ({ page }) => {
  await openSettings(page);
  expect(await ballFill(page)).toBe('#FFFFFF');
  await swatch(page, 'side2', WHITE).click();
  await expect(page.getByTestId('ball-shift')).toContainText('The ball changed from white to');
  await expect(page.getByTestId('ball-line')).not.toContainText('Ball: white.');
  const now = await ballFill(page);
  expect(now).not.toBe('#FFFFFF');
  expect(now).not.toBe(await discFill(page, 's2-1'));
});

test('AC-S014-3/4 warnings are advisory: similar colours and low contrast are named, nothing is blocked', async ({ page }) => {
  await openSettings(page);
  await swatch(page, 'side1', '#1166C4').click();
  await swatch(page, 'side2', PURPLE).click();
  await expect(page.getByTestId('warnings-side2')).toContainText('may be hard to tell apart');
  await expect(page.getByTestId('warnings-side1')).toContainText('Close to the goalkeeper colour');
  await expect(swatch(page, 'side2', PURPLE)).toHaveAttribute('aria-checked', 'true'); // chosen all the same
});

test('AC-S014-4 low contrast with the viewed board is advisory text that names the other boards', async ({ page }) => {
  await openSettings(page);
  await swatch(page, 'side2', WHITE).click();
  await page.locator('.theme-card[data-theme="white"]').click();
  await expect(page.getByTestId('warnings-side2')).toContainText('Hard to see on the White board.');
  await page.locator('.theme-card[data-theme="wood"]').click();
  await expect(page.getByTestId('warnings-side2')).not.toContainText('Hard to see on the White board.');
  await expect(page.getByTestId('warnings-side2')).toContainText('Also low contrast on: White');
});

test('AC-S014-6 colours apply without reload, reach the Positions thumbnails, survive Reset and a reload', async ({ page }) => {
  await swatchFlow(page);
  await expect(page.locator('.preset-thumb circle[fill="#2E9E4F"]').first()).toBeAttached(); // the panel is open at 1280 px
  await page.getByTestId('reset').click();
  expect(await discFill(page, 's1-1')).toBe(GREEN);
  await page.reload();
  await expect(page.getByTestId('board')).toBeVisible();
  expect(await discFill(page, 's1-1')).toBe(GREEN);
});

async function swatchFlow(page: Page) {
  await openSettings(page);
  await swatch(page, 'side1', GREEN).click();
  expect(await discFill(page, 's1-1')).toBe(GREEN); // behind the open dialog, no reload
  await page.keyboard.press('Escape');
}

test('AC-S014 keyboard: arrows move through a swatch row and skip the colour the other side uses', async ({ page }) => {
  await openSettings(page);
  await swatch(page, 'side1', '#1166C4').click();
  await swatch(page, 'side1', '#1166C4').focus();
  await page.keyboard.press('ArrowRight'); // green
  await expect(swatch(page, 'side1', GREEN)).toBeFocused();
  await expect(swatch(page, 'side1', GREEN)).toHaveAttribute('aria-checked', 'true');
  await swatch(page, 'side1', '#F28C28').focus(); // orange; the next one is white
  await swatch(page, 'side1', '#F28C28').click();
  await swatch(page, 'side2', WHITE).click();
  await swatch(page, 'side1', '#F28C28').focus();
  await page.keyboard.press('ArrowRight'); // white is taken: skip to black
  await expect(swatch(page, 'side1', '#1A1A1A')).toBeFocused();
});

test('AC-S021-1 colours are locked while recording with a hint; theme and labels stay changeable; Stop unlocks', async ({ page }) => {
  await page.getByTestId('record').click();
  await openSettings(page);
  await expect(page.getByTestId('colors-locked')).toContainText('Colours are locked while there is a recording');
  for (const which of ['side1', 'side2', 'gk'] as const) {
    await expect(page.locator(`[data-swatches="${which}"] [role="radio"]`).first()).toHaveAttribute('aria-disabled', 'true');
    await expect(page.locator(`[data-swatches="${which}"] [aria-checked="true"]`)).toHaveAttribute('title', 'Colours are locked while there is a recording.');
  }
  await swatch(page, 'side1', GREEN).click({ force: true });
  await expect(page.getByTestId('toast')).toHaveText('Colours are locked while there is a recording.');
  expect(await discFill(page, 's1-1')).toBe('#C93A36');
  await page.keyboard.press('ArrowRight'); // no keyboard route around the lock
  await page.locator('[data-swatches="side1"] [aria-checked="true"]').focus();
  await page.keyboard.press('ArrowRight');
  expect(await discFill(page, 's1-1')).toBe('#C93A36');
  // The viewer-only settings still work.
  await page.locator('.theme-card[data-theme="blue"]').click();
  await expect(page.locator('.app')).toHaveAttribute('data-theme', 'blue');
  await page.getByRole('radio', { name: 'None', exact: true }).click();
  await page.keyboard.press('Escape');
  await dragBy(page, 's1-1', 60, 20);
  await page.getByTestId('stop').click();
  await openSettings(page);
  await expect(page.getByTestId('colors-locked')).toHaveCount(0);
  await swatch(page, 'side1', GREEN).click();
  expect(await discFill(page, 's1-1')).toBe(GREEN);
});

test('AC-S014-6 the GIF uses the chosen colours of the board', async ({ page }, info) => {
  await openSettings(page);
  await swatch(page, 'side1', GREEN).click();
  await page.keyboard.press('Escape');
  await page.getByTestId('record').click();
  await dragBy(page, 's2-1', -60, 20);
  await page.getByTestId('stop').click();
  await page.getByTestId('gif-button').click();
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByTestId('gif-save').click({ timeout: 60_000 })]);
  const path = info.outputPath('green.gif');
  await download.saveAs(path);
  const rd = new GifReader(await readFile(path));
  const canvas = new Uint8Array(640 * 378 * 4);
  rd.decodeAndBlitFrameRGBA(0, canvas);
  // Side 1's piece 4 starts at canonical (1100, 1480): about (200, 224) in the 640 x 320 court area. Count green pixels in the disc box.
  let green = 0;
  for (let y = 206; y < 242; y++) {
    for (let x = 182; x < 218; x++) {
      const i = (y * 640 + x) * 4;
      if (canvas[i + 1]! > canvas[i]! + 40 && canvas[i + 1]! > canvas[i + 2]! + 40) green++;
    }
  }
  expect(green).toBeGreaterThan(200);
});
