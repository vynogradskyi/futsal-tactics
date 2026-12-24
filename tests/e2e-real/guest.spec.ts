import { expect, test as plain } from '@playwright/test';
import { test as guarded } from '../e2e/fixtures';

/**
 * Guard for a REAL build (docs/09 section 7): a guest makes ZERO backend requests (metric M4, AC-PERF-4) and the CSP reports nothing.
 * The guarded fixture fails on any request outside the site's own origin, any failed request, console error or page error.
 */
const CSP_HOOK = () => {
  (window as unknown as { __csp: string[] }).__csp = [];
  document.addEventListener('securitypolicyviolation', (e) => (window as unknown as { __csp: string[] }).__csp.push(`${e.violatedDirective} ${e.blockedURI} ${e.sourceFile}:${e.lineNumber}`));
};

guarded('a pure guest: only same-origin phase 1 requests, no account chunk, no Telegram script, no CSP violation', async ({ page }) => {
  const paths: string[] = [];
  page.on('request', (r) => {
    const u = new URL(r.url());
    if (u.protocol.startsWith('http')) paths.push(u.pathname);
  });
  await page.addInitScript(CSP_HOOK);
  await page.goto('/');
  await expect(page.getByTestId('board')).toBeVisible();
  await expect(page.getByTestId('login-button')).toBeVisible();
  await page.waitForLoadState('networkidle');
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => undefined));
  await page.waitForLoadState('networkidle');
  const allowed = /^\/$|^\/assets\/(index|worker|inter-[\w-]+)-[\w-]+\.(js|css|woff2)$|^\/(sw\.js|version\.json|favicon\.ico)$/;
  expect(paths.filter((p) => !allowed.test(p))).toEqual([]);
  await expect(page.locator('script[src*="telegram"]')).toHaveCount(0);
  expect(await page.evaluate(() => (window as unknown as { __csp: string[] }).__csp)).toEqual([]);
});

/**
 * A stand-in for telegram.org/js/telegram-widget.js (automated tests never contact Telegram). It is served from the telegram.org origin
 * through a route, so the CSP still judges it as a script of that origin. It records the calls of `Telegram.Login.auth` and answers with
 * `window.__tgAnswer` (false = the person closed the window).
 */
const STUB = `window.__tgCalls = [];
window.Telegram = { Login: { auth: function (options, cb) { window.__tgCalls.push(options); cb(window.__tgAnswer); } } };`;
const calls = (page: import('@playwright/test').Page) => page.evaluate(() => (window as unknown as { __tgCalls: unknown[] }).__tgCalls);
const EXPECT_ID = Number(process.env['EXPECT_BOT_ID'] ?? '1234567890');

// Choosing Log in is the user's choice: now the account code and the Telegram script may load (from telegram.org, no iframe). Still no
// call to the API, to Firestore or to Firebase Auth (nobody has logged in), and no CSP violation, no eval error.
plain('Log in draws our own button, loads the script under the CSP and clicking it calls Telegram.Login.auth', async ({ page }) => {
  const foreign: string[] = [];
  const errors: string[] = [];
  const base = new URL(process.env['REAL_BASE_URL'] as string).origin;
  page.on('request', (r) => {
    const u = new URL(r.url());
    if (u.protocol.startsWith('http') && u.origin !== base) foreign.push(u.origin);
  });
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  page.on('pageerror', (e) => errors.push(e.message));
  await page.route('https://telegram.org/js/telegram-widget.js*', (route) => route.fulfill({ contentType: 'application/javascript', body: STUB }));
  await page.addInitScript(CSP_HOOK);
  await page.addInitScript(() => ((window as unknown as { __tgAnswer: unknown }).__tgAnswer = false));
  await page.goto('/');
  expect(await page.locator('script[src*="telegram"]').count()).toBe(0); // nothing before the dialog opens
  await page.getByTestId('login-button').click();
  await expect(page.getByRole('dialog', { name: 'Log in' })).toBeVisible();
  const button = page.getByTestId('telegram-login');
  await expect(button).toBeEnabled();
  await expect(page.locator('script[src*="telegram"]')).toHaveCount(1);
  await expect(page.locator('iframe')).toHaveCount(0);
  expect(await page.locator('script[src*="telegram"]').evaluate((el) => el.getAttributeNames().sort())).toEqual(['async', 'src']);
  await button.click();
  expect(await calls(page)).toEqual([{ bot_id: EXPECT_ID, lang: 'en' }]);
  // the window was closed: a neutral sentence, the dialog stays, nothing is logged
  await expect(page.getByTestId('telegram-status')).toContainText('window was closed');
  await expect(page.getByRole('dialog', { name: 'Log in' })).toBeVisible();
  await page.waitForLoadState('networkidle');
  expect([...new Set(foreign)].filter((o) => o !== 'https://telegram.org')).toEqual([]);
  expect(await page.evaluate(() => (window as unknown as { __csp: string[] }).__csp)).toEqual([]);
  expect(errors.filter((e) => !/net::ERR/.test(e))).toEqual([]);
});

plain('when the Telegram script cannot be loaded the dialog says so and offers a retry', async ({ page }) => {
  let fail = true;
  await page.route('https://telegram.org/js/telegram-widget.js*', (route) =>
    fail ? route.abort('failed') : route.fulfill({ contentType: 'application/javascript', body: STUB }),
  );
  await page.addInitScript(() => ((window as unknown as { __tgAnswer: unknown }).__tgAnswer = false));
  await page.goto('/');
  await page.getByTestId('login-button').click();
  await expect(page.getByTestId('telegram-status')).toContainText('could not be reached');
  fail = false;
  await page.getByTestId('telegram-retry').click();
  await expect(page.getByTestId('telegram-login')).toBeEnabled();
});
