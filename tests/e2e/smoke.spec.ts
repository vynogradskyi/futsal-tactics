import { expect, test } from './fixtures';

test('AC-S094 the app loads and makes no foreign request, console error or failed request', async ({ page }) => {
  await page.goto('/');
  await expect(page).toHaveTitle('Futsal Tactics Board');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
});
