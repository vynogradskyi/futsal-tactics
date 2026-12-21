import type { Page } from '@playwright/test';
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
