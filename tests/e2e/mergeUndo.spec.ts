import type { Page } from '@playwright/test';
import { dragBy, expect, test } from './fixtures';

/** STORY-025 AC-S025-2 (the merge Undo names what was dropped) and AC-S025-3 (the refusal names the piece). */

test.beforeEach(async ({ page }) => {
  page.on('dialog', (d) => void d.accept());
  await page.goto('/');
  await expect(page.getByTestId('board')).toBeVisible();
});

const rows = (page: Page) => page.getByTestId('step-list').getByRole('button');

test('AC-S025-2 a merge shows an Undo that names the dropped title and description, and Undo brings the step back', async ({ page }) => {
  await page.getByTestId('record').click();
  await dragBy(page, 's1-1', 90, 20);
  await dragBy(page, 's2-1', -90, 20);
  await page.getByTestId('step-title').fill('Late run');
  await page.getByTestId('step-description').fill('Cover the far post.');
  await page.getByRole('button', { name: 'Merge with previous' }).click();
  const bar = page.getByTestId('merge-snackbar');
  await expect(bar).toContainText('Steps merged. Dropped title: "\u2068Late run\u2069". Dropped description: "\u2068Cover the far post.\u2069"');
  await expect(page.getByTestId('step-count')).toHaveText('1 step');
  await page.getByTestId('merge-undo').click();
  await expect(page.getByTestId('step-count')).toHaveText('2 steps');
  await expect(rows(page).nth(2)).toContainText('Late run');
  await expect(bar).toHaveCount(0);
});

test('AC-S025-2 a merge without texts says only that the steps merged; the offer goes with the next change', async ({ page }) => {
  await page.getByTestId('record').click();
  await dragBy(page, 's1-1', 90, 20);
  await dragBy(page, 's2-1', -90, 20);
  await page.getByRole('button', { name: 'Merge with previous' }).click();
  await expect(page.getByTestId('merge-snackbar')).toHaveText(/^Steps merged\.\s*Undo$/);
  await page.getByTestId('step-title').fill('Mine');
  await expect(page.getByTestId('merge-snackbar')).toHaveCount(0);
});

test('AC-S025-3 the refusal names the piece that moves in both steps and changes nothing', async ({ page }) => {
  await page.getByTestId('record').click();
  await dragBy(page, 's1-1', 90, 20);
  await dragBy(page, 's1-1', 0, 60);
  await page.getByRole('button', { name: 'Merge with previous' }).click();
  await expect(page.getByTestId('toast')).toHaveText(/^Cannot merge: \u2068Side 1 player \d+\u2069 moves in both steps, and the middle position would be lost\./);
  await expect(page.getByTestId('step-count')).toHaveText('2 steps');
  await expect(page.getByTestId('merge-snackbar')).toHaveCount(0);
});
