import type { Page } from '@playwright/test';
import { dragBy, expect, test } from './fixtures';

/** STORY-028 AC-S028-2 and -3, STORY-026 AC-S026-1: titles generated from the actions. */

test.beforeEach(async ({ page }) => {
  page.on('dialog', (d) => void d.accept());
  await page.goto('/');
  await expect(page.getByTestId('board')).toBeVisible();
});

const title = (page: Page) => page.getByTestId('step-title');
const rowName = (page: Page, n: number) => page.getByTestId('step-list').getByRole('button').nth(n).locator('.step-name');

test('AC-S028-2/3 the generated title names one or two pieces, counts more, follows the actions and never overwrites an edit', async ({ page }) => {
  await page.getByTestId('record').click();
  await dragBy(page, 's1-1', 90, 20);
  await expect(title(page)).toHaveValue(/^Side 1 player \d+ moves$/);
  await expect(rowName(page, 1)).toHaveText(/^Side 1 player \d+ moves$/);
  await page.getByTestId('add-toggle').click();
  await dragBy(page, 's2-1', -90, 20);
  await expect(title(page)).toHaveValue(/^Side 1 player \d+ and Side 2 player \d+ move$/);
  await dragBy(page, 's1-2', 60, 20);
  await expect(title(page)).toHaveValue('3 pieces move');
  await expect(page.getByText('13 of 80')).toBeVisible(); // the counter counts the generated text

  // Typing makes the title the user's; later actions leave it alone.
  await title(page).fill('Overload on the left');
  await dragBy(page, 's1-3', 60, 20);
  await expect(title(page)).toHaveValue('Overload on the left');

});

test('AC-S028-2 Escape in the title field gives a generated title back to the generator', async ({ page }) => {
  await page.getByTestId('record').click();
  await dragBy(page, 's1-1', 90, 20);
  await title(page).click();
  await page.keyboard.type('x');
  await page.keyboard.press('Escape');
  await expect(title(page)).toHaveValue(/^Side 1 player \d+ moves$/);
  await page.getByTestId('add-toggle').click();
  await dragBy(page, 's2-1', -90, 20);
  await expect(title(page)).toHaveValue(/ and /); // still generated, so it followed the new action
});

test('AC-S028-2 a generated title survives a reload as generated', async ({ page }) => {
  await page.getByTestId('record').click();
  await dragBy(page, 's1-1', 90, 20);
  await page.getByTestId('add-toggle').click();
  await dragBy(page, 's2-1', -90, 20);
  await page.reload();
  await expect(title(page)).toHaveValue(/ and /);
});

test('AC-S026-1 splitting a step keeps the typed title on the first part and suggests titles for the rest', async ({ page }) => {
  await page.getByTestId('record').click();
  await dragBy(page, 's1-1', 90, 20);
  await page.getByTestId('add-toggle').click();
  await dragBy(page, 's2-1', -90, 20);
  await title(page).fill('Switch of play');
  await page.getByRole('button', { name: 'Split into single moves' }).click();
  await expect(rowName(page, 1)).toHaveText('Switch of play');
  await expect(rowName(page, 2)).toHaveText(/^Side 2 player \d+ moves$/);
  await page.getByTestId('undo').click();
  await expect(rowName(page, 1)).toHaveText('Switch of play');
  await expect(page.getByTestId('step-count')).toHaveText('1 step');
});
