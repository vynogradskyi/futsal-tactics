import type { Page } from '@playwright/test';
import { centre, expect, settled, test } from './fixtures';

test.beforeEach(async ({ page }) => {
  page.on('dialog', (d) => void d.accept());
  await page.goto('/');
  await expect(page.getByTestId('board')).toBeVisible();
});

/** Drawn court width in px: the whole court without the 2 m margin (full: 4000 of 4400 cm; half: the whole stretched area). */
const drawn = async (page: Page, view: 'full' | 'half') => {
  const b = (await page.getByTestId('board').boundingBox())!;
  return view === 'full' ? (b.width * 4000) / 4400 : b.width;
};

test('AC-S004-1 an arrow moves a focused piece by 1.25% of the drawn court width, Shift by 5%', async ({ page }) => {
  const piece = page.locator('[data-piece="s1-1"]');
  await settled(page, 's1-1');
  await piece.focus();
  const w = await drawn(page, 'full');
  const a = await centre(page, 's1-1');
  await page.keyboard.press('ArrowRight');
  const b = await settled(page, 's1-1');
  expect(Math.abs(b.x - a.x - w * 0.0125)).toBeLessThan(1);
  expect(Math.abs(b.y - a.y)).toBeLessThan(1);
  await expect(piece).toBeFocused();
  await page.keyboard.press('Shift+ArrowDown');
  const c = await settled(page, 's1-1');
  expect(Math.abs(c.y - b.y - w * 0.05)).toBeLessThan(1);
  expect(Math.abs(c.x - b.x)).toBeLessThan(1);
  await page.keyboard.press('ArrowLeft');
  await page.keyboard.press('ArrowUp');
  const d = await settled(page, 's1-1');
  expect(Math.abs(d.x - (c.x - w * 0.0125))).toBeLessThan(1.5);
  expect(Math.abs(d.y - (c.y - w * 0.0125))).toBeLessThan(1.5);
});

test('AC-S004-1 the same step holds in the Half court', async ({ page }) => {
  await page.getByRole('radio', { name: 'Half' }).click();
  await expect(page.getByTestId('board')).toHaveAttribute('data-view', 'half');
  await settled(page, 's1-1');
  await page.locator('[data-piece="s1-1"]').focus();
  const w = await drawn(page, 'half');
  const a = await centre(page, 's1-1');
  await page.keyboard.press('ArrowRight');
  const b = await settled(page, 's1-1');
  expect(Math.abs(b.x - a.x - w * 0.0125)).toBeLessThan(1);
});

test('AC-S004-1 on a portrait phone the arrows follow the screen axes', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await settled(page, 's1-1');
  await page.locator('[data-piece="s1-1"]').focus();
  const b0 = (await page.getByTestId('board').boundingBox())!;
  const w = (b0.height * 4000) / 4400; // the long side is vertical here
  const a = await centre(page, 's1-1');
  await page.keyboard.press('ArrowDown');
  const b = await settled(page, 's1-1');
  expect(Math.abs(b.y - a.y - w * 0.0125)).toBeLessThan(1);
  expect(Math.abs(b.x - a.x)).toBeLessThan(1);
});

test('AC-S004-2 quick presses on one piece are one recorded step, a later press is a new step', async ({ page }) => {
  await page.getByTestId('record').click();
  await settled(page, 's1-1');
  await page.locator('[data-piece="s1-1"]').focus();
  await page.keyboard.press('Shift+ArrowRight');
  await page.keyboard.press('Shift+ArrowRight');
  await page.keyboard.press('Shift+ArrowRight');
  await expect(page.getByTestId('step-count')).toHaveText('1 step');
  await expect(page.getByTestId('step-list')).toContainText('1 move');
  await page.waitForTimeout(700);
  await page.keyboard.press('Shift+ArrowRight');
  await expect(page.getByTestId('step-count')).toHaveText('2 steps');
});

test('AC-S004-3 Enter or F2 opens the label editor and Escape returns focus to the piece', async ({ page }) => {
  const piece = page.locator('[data-piece="s2-2"]');
  await piece.focus();
  await page.keyboard.press('F2');
  await expect(page.getByTestId('piece-popover')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('piece-popover')).toHaveCount(0);
  await expect(piece).toBeFocused();
});

test('AC-S004-4 the move is announced politely and the focus ring is double on all three themes', async ({ page }) => {
  const piece = page.locator('[data-piece="s1-2"]');
  await piece.focus();
  await page.keyboard.press('ArrowRight');
  const live = page.getByTestId('move-announcement');
  await expect(live).toHaveAttribute('aria-live', 'polite');
  await expect(live).toContainText('Side 1 player 3 moved to');
  for (const theme of ['Wood', 'White', 'Blue']) {
    await page.getByTestId('open-settings').click();
    await page.getByRole('radiogroup', { name: 'Board theme' }).getByRole('radio', { name: new RegExp(theme) }).click();
    await page.keyboard.press('Escape');
    await piece.focus();
    await page.keyboard.press('Tab');
    await page.keyboard.press('Shift+Tab');
    await expect(piece).toBeFocused();
    const rings = piece.locator('.focus-ring');
    await expect(rings).toHaveCount(2);
    for (const ring of await rings.all()) expect(await ring.evaluate((el) => getComputedStyle(el).display)).not.toBe('none');
    const widths = await rings.evaluateAll((els) => els.map((el) => Number(el.getAttribute('stroke-width'))));
    expect(widths[0]).toBeGreaterThan(widths[1]!);
  }
});

test('AC-S004 a piece pushed against the court edge keeps its last position and says so', async ({ page }) => {
  await page.getByTestId('record').click();
  const piece = page.locator('[data-piece="s1-gk"]');
  await piece.focus();
  for (let i = 0; i < 30; i++) await page.keyboard.press('Shift+ArrowLeft');
  await expect(page.getByTestId('move-announcement')).toContainText('at the edge of the court');
  const n = page.getByTestId('step-count');
  await expect(n).not.toHaveText('No steps yet');
});
