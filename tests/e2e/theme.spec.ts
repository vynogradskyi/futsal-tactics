import { readFile } from 'node:fs/promises';
import type { Page } from '@playwright/test';
import { GifReader } from 'omggif';
import { THEMES } from '../../src/render/tokens';
import { dragBy, expect, test } from './fixtures';

/** STORY-017: the theme is a per-viewer preference. It is never part of the board or of a tactic. */

const THEME_NAMES = { wood: /Wood/, white: /White/, blue: /Blue/ } as const;

async function pickTheme(page: Page, key: keyof typeof THEME_NAMES) {
  await page.getByTestId('open-settings').click();
  await page.getByRole('radiogroup', { name: 'Board theme' }).getByRole('radio', { name: THEME_NAMES[key] }).click();
  await page.keyboard.press('Escape');
  await expect(page.locator('.app')).toHaveAttribute('data-theme', key);
}

const marginFill = (page: Page) => page.getByTestId('board').locator('rect').first().getAttribute('fill');

const hex = (s: string): [number, number, number] => [1, 3, 5].map((i) => parseInt(s.slice(i, i + 2), 16)) as [number, number, number];

async function gifCornerPixel(page: Page, outPath: string): Promise<[number, number, number]> {
  await page.getByTestId('gif-button').click();
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByTestId('gif-save').click({ timeout: 60_000 })]);
  await download.saveAs(outPath);
  const rd = new GifReader(await readFile(outPath));
  const px = new Uint8Array(rd.width * rd.height * 4);
  rd.decodeAndBlitFrameRGBA(0, px);
  await page.getByTestId('gif-dialog').getByRole('button', { name: 'Close' }).click();
  return [px[0]!, px[1]!, px[2]!];
}

test('AC-S017-1 two viewers with different themes see the same board differently; the theme is in no board data', async ({ browser, baseURL }) => {
  const a = await (await browser.newContext({ baseURL: baseURL! })).newPage();
  await a.goto('/');
  await expect(a.getByTestId('board')).toBeVisible();
  await dragBy(a, 's1-1', 120, 40);
  await expect.poll(() => a.evaluate(() => localStorage.getItem('futsal.board'))).not.toBeNull();
  const board = (await a.evaluate(() => localStorage.getItem('futsal.board')))!;
  expect(board.toLowerCase()).not.toContain('theme'); // the saved board has no theme
  expect(board.toLowerCase()).not.toContain('wood');

  // Viewer B opens the very same board data with another theme.
  const ctxB = await browser.newContext({ baseURL: baseURL! });
  await ctxB.addInitScript(([b]) => { if (localStorage.getItem('futsal.board') === null) localStorage.setItem('futsal.board', b!); }, [board]);
  const b = await ctxB.newPage();
  await b.goto('/');
  await expect(b.getByTestId('board')).toBeVisible();
  await pickTheme(b, 'blue');
  await expect(a.locator('.app')).toHaveAttribute('data-theme', 'wood');

  // Same positions, different look.
  expect(await marginFill(a)).toBe(THEMES.wood.margin);
  expect(await marginFill(b)).toBe(THEMES.blue.margin);
  const share = async (p: Page) => {
    const bb = (await p.getByTestId('board').boundingBox())!;
    const pb = (await p.locator('[data-piece="s1-1"]').boundingBox())!;
    return Math.round(((pb.x + pb.width / 2 - bb.x) / bb.width) * 100);
  };
  expect(await share(b)).toBe(await share(a));
  expect(await b.evaluate(() => localStorage.getItem('futsal.board'))).toBe(board); // choosing a theme did not touch the board
  // The theme lives only in the viewer's own settings.
  expect(await a.evaluate(() => localStorage.getItem('futsal.settings'))).toBeNull();
  expect(await b.evaluate(() => localStorage.getItem('futsal.settings'))).toContain('blue');
  await a.context().close();
  await ctxB.close();
});

test('AC-S017-2 playback uses my theme and the gear stays reachable there; a change applies at once', async ({ page }) => {
  await page.goto('/');
  await page.getByTestId('record').click();
  await dragBy(page, 's1-1', 80, 20);
  await page.getByTestId('stop').click();
  await page.getByTestId('play').click();
  await expect(page.getByTestId('play-caption')).toBeVisible();
  expect(await marginFill(page)).toBe(THEMES.wood.margin);
  await pickTheme(page, 'white');
  expect(await marginFill(page)).toBe(THEMES.white.margin);
  await expect(page.getByTestId('play-caption')).toBeVisible(); // still playing
});

test('AC-S017-3 the GIF uses the current theme of the viewer', async ({ page }, info) => {
  await page.goto('/');
  await page.getByTestId('record').click();
  await dragBy(page, 's1-1', 60, 0);
  await page.getByTestId('stop').click();
  const woodPx = await gifCornerPixel(page, info.outputPath('wood.gif'));
  await pickTheme(page, 'blue');
  const bluePx = await gifCornerPixel(page, info.outputPath('blue.gif'));
  const near = (p: [number, number, number], s: string) => hex(s).every((v, i) => Math.abs(v - p[i]!) <= 6);
  expect(near(woodPx, THEMES.wood.margin) || near(woodPx, THEMES.wood.court)).toBe(true);
  expect(near(bluePx, THEMES.blue.margin) || near(bluePx, THEMES.blue.court)).toBe(true);
});
