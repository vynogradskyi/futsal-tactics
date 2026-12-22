import { ACCOUNT_CHUNK, expect, loginAs, openLogin, test } from './fixtures';

test('AC-PERF-4 / AC-S040-10 a pure guest fetches no account code, only what phase 1 fetches', async ({ page, requests }) => {
  await page.goto('/');
  await expect(page.getByTestId('board')).toBeVisible();
  await expect(page.getByTestId('login-button')).toBeVisible();
  await page.waitForLoadState('networkidle');
  // The service worker installs its precache after the first load: wait for it to be active and for its cache to hold entries, so a
  // fetch of an account chunk by the install step could not be missed by the assertions below.
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => undefined));
  await expect
    .poll(() => page.evaluate(async () => {
      const keys = await caches.keys();
      const sizes = await Promise.all(keys.map(async (k) => (await (await caches.open(k)).keys()).length));
      return keys.some((k) => k.startsWith('futsal-')) && sizes.some((n) => n > 0);
    }))
    .toBe(true);
  await page.waitForLoadState('networkidle');
  expect(requests.filter((p) => ACCOUNT_CHUNK.test(p))).toEqual([]);
  // The precache holds no account chunk either.
  expect(await page.evaluate(async () => (await Promise.all((await caches.keys()).map(async (k) => (await (await caches.open(k)).keys()).map((r) => new URL(r.url).pathname)))).flat())).not.toContainEqual(expect.stringMatching(/\/assets\/(boot|fake)-/));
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
