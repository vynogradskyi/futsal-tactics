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

// Choosing Log in is the user's choice: now the account code, the Telegram widget script and its frame may load. Still no call to
// the API, to Firestore or to Firebase Auth (nobody has logged in), and no CSP violation.
plain('Log in opens the widget under the CSP and still makes no backend call', async ({ page }) => {
  const foreign: string[] = [];
  const base = new URL(process.env['REAL_BASE_URL'] as string).origin;
  page.on('request', (r) => {
    const u = new URL(r.url());
    if (u.protocol.startsWith('http') && u.origin !== base) foreign.push(u.origin);
  });
  await page.addInitScript(CSP_HOOK);
  await page.goto('/');
  await page.getByTestId('login-button').click();
  await expect(page.getByRole('dialog', { name: 'Log in' })).toBeVisible();
  await page.waitForLoadState('networkidle');
  await page.waitForTimeout(1500);
  const origins = [...new Set(foreign)];
  expect(origins.filter((o) => !/^https:\/\/(telegram\.org|oauth\.telegram\.org)$/.test(o))).toEqual([]);
  expect(await page.evaluate(() => (window as unknown as { __csp: string[] }).__csp)).toEqual([]);
});
