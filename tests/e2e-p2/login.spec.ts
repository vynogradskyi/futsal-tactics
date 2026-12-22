import { ACCOUNT_CHUNK, expect, loginAs, openLogin, test } from './fixtures';

test('AC-PERF-4 / AC-S040-10 a pure guest fetches no account code, only what phase 1 fetches', async ({ page, requests }) => {
  await page.goto('/');
  await expect(page.getByTestId('board')).toBeVisible();
  await expect(page.getByTestId('login-button')).toBeVisible();
  await page.waitForLoadState('networkidle');
  expect(requests.filter((p) => ACCOUNT_CHUNK.test(p))).toEqual([]);
  // Exactly the phase 1 set: the page, its entry script and stylesheet, fonts, the worker, the service worker and the version file.
  const allowed = /^\/$|^\/assets\/(index|worker|inter-[\w-]+)-[\w-]+\.(js|css|woff2)$|^\/(sw\.js|version\.json|favicon\.ico)$/;
  expect(requests.filter((p) => !allowed.test(p))).toEqual([]);
  // The page loaded no script of Telegram.
  await expect(page.locator('script[src*="telegram"]')).toHaveCount(0);
});

test('AC-S040-1 log in as a person: the account control replaces Log in, the account code is fetched only now', async ({ page, requests }) => {
  await page.goto('/');
  await expect(page.getByTestId('board')).toBeVisible();
  await page.waitForLoadState('networkidle');
  expect(requests.filter((p) => ACCOUNT_CHUNK.test(p))).toEqual([]);
  await loginAs(page, 'playerA1');
  await expect(page.getByTestId('account-button')).toBeVisible();
  await expect(page.getByTestId('login-button')).toHaveCount(0);
  await expect(page).toHaveURL(/\/$/);
  expect(requests.some((p) => ACCOUNT_CHUNK.test(p))).toBe(true);
  await expect(page.getByTestId('account-button')).toHaveAttribute('aria-label', 'Account menu: Eli Player');
});

test('AC-S040-10 the login screen asks for no password, is labelled as local test login and loads no Telegram script', async ({ page }) => {
  await page.goto('/');
  await openLogin(page);
  const dialog = page.getByRole('dialog', { name: 'Log in' });
  await expect(dialog.getByRole('heading', { name: 'Local test login' })).toBeVisible();
  await expect(dialog.locator('input[type="password"]')).toHaveCount(0);
  await expect(page.locator('script[src*="telegram"]')).toHaveCount(0);
  await expect(dialog).toContainText('invented people');
});
