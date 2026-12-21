import type { Page } from '@playwright/test';
import { centre, expect, test } from './fixtures';

/** The return animation takes 120 ms (config.drag.returnMs): poll instead of sleeping. */
async function expectBackAt(page: Page, id: string, to: { x: number; y: number }) {
  await expect
    .poll(async () => {
      const c = await centre(page, id);
      return Math.hypot(c.x - to.x, c.y - to.y);
    })
    .toBeLessThan(1);
}

test.beforeEach(async ({ page }) => {
  await page.goto('/');
  await expect(page.getByTestId('board')).toBeVisible();
});

test('AC-S002-1 a fresh board shows 11 pieces and a court with correct proportions', async ({ page }) => {
  await expect(page.locator('[data-piece]')).toHaveCount(11);
  await expect(page.getByRole('button', { name: 'Side 1 goalkeeper 1', exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Side 2 goalkeeper 1', exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Ball', exact: true })).toBeVisible();
  const box = await page.getByTestId('board').boundingBox();
  // Full court incl. 2 m margin all round is 44 x 24 m.
  expect(Math.abs(box!.width / box!.height - 44 / 24)).toBeLessThan(0.02);
});

test('AC-S003-1 dragging a piece past the threshold moves it', async ({ page }) => {
  const before = await centre(page, 's1-1');
  await page.mouse.move(before.x, before.y);
  await page.mouse.down();
  await page.mouse.move(before.x + 40, before.y + 30, { steps: 6 });
  await page.mouse.up();
  const after = await centre(page, 's1-1');
  expect(Math.abs(after.x - (before.x + 40))).toBeLessThan(2);
  expect(Math.abs(after.y - (before.y + 30))).toBeLessThan(2);
});

test('AC-S003-2 a drag shorter than the move threshold returns the piece', async ({ page }) => {
  const before = await centre(page, 's1-1');
  await page.mouse.move(before.x, before.y);
  await page.mouse.down();
  await page.mouse.move(before.x + 8, before.y, { steps: 3 });
  await page.mouse.up();
  await expectBackAt(page, 's1-1', before);
});

test('AC-S003-3 Escape cancels a drag and the piece returns', async ({ page }) => {
  const before = await centre(page, 's2-1');
  await page.mouse.move(before.x, before.y);
  await page.mouse.down();
  await page.mouse.move(before.x - 80, before.y + 20, { steps: 5 });
  await page.keyboard.press('Escape');
  await page.mouse.up();
  await expectBackAt(page, 's2-1', before);
});

test('AC-S003-4 a piece dropped far outside stays inside the court plus margin', async ({ page }) => {
  const c = await centre(page, 's1-1');
  const board = (await page.getByTestId('board').boundingBox())!;
  await page.mouse.move(c.x, c.y);
  await page.mouse.down();
  await page.mouse.move(board.x - 10, board.y + 10, { steps: 8 });
  await page.mouse.up();
  const after = await centre(page, 's1-1');
  expect(after.x).toBeGreaterThanOrEqual(board.x - 1);
  expect(after.y).toBeGreaterThanOrEqual(board.y - 1);
});

test('AC-S015-2 theme is chosen in Settings and survives a reload', async ({ page }) => {
  await page.getByTestId('open-settings').click();
  const blue = page.getByRole('radiogroup', { name: 'Board theme' }).getByRole('radio', { name: /Blue/ }); // the colour rows have a Blue swatch too
  await blue.click();
  await expect(blue).toHaveAttribute('aria-checked', 'true');
  await page.keyboard.press('Escape');
  await expect(page.locator('.app')).toHaveAttribute('data-theme', 'blue');
  await page.reload();
  await expect(page.locator('.app')).toHaveAttribute('data-theme', 'blue');
});
