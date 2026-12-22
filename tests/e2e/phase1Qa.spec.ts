import { readFile } from 'node:fs/promises';
import type { Page } from '@playwright/test';
import { boardFraction, dragBy, expect, settled, test } from './fixtures';
import { THEMES } from '../../src/render/tokens';

/** QA pass over STORY-011, 015, 016 and 017: acceptance criteria that had no test yet. */

const NAMES = { wood: /Wood/, white: /White/, blue: /Blue/ } as const;
async function pickTheme(page: Page, key: keyof typeof NAMES) {
  await page.getByTestId('open-settings').click();
  await page.getByRole('radiogroup', { name: 'Board theme' }).getByRole('radio', { name: NAMES[key] }).click();
  await page.keyboard.press('Escape');
  await expect(page.locator('.app')).toHaveAttribute('data-theme', key);
}

test('AC-S015-1 a first visit shows Wood and the board has no picture or third-party branding', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByTestId('board')).toBeVisible();
  await expect(page.locator('.app')).toHaveAttribute('data-theme', 'wood');
  expect(await page.getByTestId('board').locator('image, foreignObject').count()).toBe(0);
  expect(await page.locator('img').count()).toBe(0);
  expect(await page.evaluate(() => localStorage.getItem('futsal.settings'))).toBeNull(); // nothing chosen yet, so nothing stored
  await expect(page.getByTestId('board').locator('rect').first()).toHaveAttribute('fill', THEMES.wood.margin);
});

test('AC-S016-3 on every theme the goalkeeper is told apart by a badge and an extra ring, not by colour alone', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByTestId('board')).toBeVisible();
  for (const key of ['wood', 'white', 'blue'] as const) {
    await pickTheme(page, key);
    for (const [gk, field] of [['s1-gk', 's1-1'], ['s2-gk', 's2-1']] as const) {
      await expect(page.locator(`[data-piece="${gk}"]`)).toContainText('GK');
      await expect(page.locator(`[data-piece="${field}"]`)).not.toContainText('GK');
      const rings = (id: string) => page.locator(`[data-piece="${id}"] circle`).count();
      expect(await rings(gk)).toBeGreaterThan(await rings(field));
    }
  }
});

for (const key of ['wood', 'white', 'blue'] as const) {
  test(`AC-S016-4 a GIF of 30 steps on ${key} is within the size budget`, async ({ page }, info) => {
    test.setTimeout(120_000);
    await page.goto('/');
    await expect(page.getByTestId('board')).toBeVisible();
    await pickTheme(page, key);
    await page.getByTestId('record').click();
    for (let i = 0; i < 30; i++) await dragBy(page, 's1-1', i % 2 === 0 ? 60 : -60, 0);
    await page.getByTestId('stop').click();
    await page.getByTestId('gif-button').click();
    const [download] = await Promise.all([page.waitForEvent('download'), page.getByTestId('gif-save').click({ timeout: 100_000 })]);
    const path = info.outputPath(`${key}.gif`);
    await download.saveAs(path);
    const size = (await readFile(path)).length;
    info.annotations.push({ type: `gif-${key}`, description: `${(size / 1024).toFixed(0)} KB` });
    expect(size, `${key} GIF under the 3 MB target`).toBeLessThan(3 * 1024 * 1024);
  });
}

test('AC-S017-6 the Positions thumbnails are drawn in the viewer\'s theme and follow a change at once (OQ-B3)', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByTestId('board')).toBeVisible();
  const thumbFill = () => page.locator('.preset-thumb > rect').first().getAttribute('fill');
  expect(await thumbFill()).toBe(THEMES.wood.margin);
  await pickTheme(page, 'blue');
  expect(await thumbFill()).toBe(THEMES.blue.margin);
  await pickTheme(page, 'white');
  expect(await thumbFill()).toBe(THEMES.white.margin);
});

test('AC-S017-5 a theme change during playback keeps the position, the steps and the data', async ({ page }) => {
  await page.goto('/');
  await page.getByTestId('record').click();
  await dragBy(page, 's1-1', 100, 40);
  await dragBy(page, 's2-1', -80, 30);
  await page.getByTestId('stop').click();
  const stored = await page.evaluate(() => localStorage.getItem('futsal.board'));
  await page.getByTestId('play').click();
  await page.getByTestId('play-toggle').click(); // pause
  const slider = page.getByRole('slider', { name: 'Playback position' });
  await slider.fill('2500');
  const value = await slider.inputValue();
  const before = await boardFraction(page, 's1-1');
  const stepsBefore = await page.getByTestId('step-list').innerText();
  await pickTheme(page, 'blue');
  await expect(slider).toHaveValue(value);
  const after = await boardFraction(page, 's1-1');
  expect(Math.abs(after.fx - before.fx)).toBeLessThan(0.002);
  expect(Math.abs(after.fy - before.fy)).toBeLessThan(0.002);
  expect(await page.getByTestId('step-list').innerText()).toBe(stepsBefore);
  expect(await page.evaluate(() => localStorage.getItem('futsal.board'))).toBe(stored);
});

test('AC-S011-4 two tabs: the last writer wins, nothing is corrupted and nothing throws', async ({ context }) => {
  const problems: string[] = [];
  const a = await context.newPage();
  const b = await context.newPage();
  for (const p of [a, b]) {
    p.on('pageerror', (e) => problems.push(e.message));
    p.on('console', (m) => { if (m.type() === 'error') problems.push(m.text()); });
    await p.goto('/');
    await expect(p.getByTestId('board')).toBeVisible();
  }
  await dragBy(a, 's1-1', 120, 40);
  await dragBy(b, 's2-1', -100, 30); // tab B never saw A's move
  await a.bringToFront();
  await dragBy(a, 's1-2', 60, 60); // A writes last
  const raw = await a.evaluate(() => localStorage.getItem('futsal.board'));
  expect(() => JSON.parse(raw!)).not.toThrow();
  const c = await context.newPage();
  c.on('pageerror', (e) => problems.push(e.message));
  await c.goto('/');
  await expect(c.locator('[data-piece]')).toHaveCount(11);
  // The tab that wrote last is what a new tab opens with (A moved s1-2; B's state had it at the start).
  const fa = await boardFraction(a, 's1-2');
  const fc = await boardFraction(c, 's1-2');
  expect(Math.abs(fa.fx - fc.fx)).toBeLessThan(0.002);
  expect(Math.abs(fa.fy - fc.fy)).toBeLessThan(0.002);
  await settled(c, 's1-1');
  expect(problems).toEqual([]);
});
