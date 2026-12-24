import { expect, test as plain } from '@playwright/test';

/**
 * STORY-142 AC1.5, a language chunk that cannot be fetched. No shared guard here on purpose: the failed request of the chunk is the thing being
 * tested (the guard would call it a failed request). The service worker is blocked so the page's own request is the one the route sees, in every browser.
 */
plain.use({ serviceWorkers: 'block' });

plain('AC1.5 a language that was never loaded and cannot be fetched leaves the board as it is and says so', async ({ page, context }) => {
  await page.goto('/');
  await expect(page.getByTestId('board')).toBeVisible();
  await page.getByTestId('open-settings').click();
  await context.route(/\/assets\/ru-[\w-]+\.js$/, (r) => r.abort());
  await page.locator('[data-language="ru"]').click();
  await expect(page.getByTestId('language-note')).toHaveText('Could not load this language. Check your connection.');
  await expect(page.locator('[data-language="en"]')).toHaveAttribute('aria-checked', 'true');
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  expect(await page.evaluate(() => localStorage.getItem('futsal.settings'))).toBeNull(); // nothing was stored for a language that did not load
});
