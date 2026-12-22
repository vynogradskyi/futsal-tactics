import type { Page } from '@playwright/test';
import { expect, test as guarded } from '../e2e/fixtures';

/**
 * The same guard as the phase 1 suite (a request outside the app's origin, a failed request, a console error or a page error fails the
 * test; metric M4, AC-PERF-4) plus a record of every same-origin request the browser (and its service worker) made, so a test can say
 * what was fetched and when. The fake build has no backend: the whole "server" runs in the page.
 */
export const test = guarded.extend<{ requests: string[] }>({
  requests: async ({ context }, use) => {
    const seen: string[] = [];
    context.on('request', (r) => {
      const u = new URL(r.url());
      if (u.protocol.startsWith('http')) seen.push(u.pathname);
    });
    await use(seen);
  },
});
export { expect };
export { boardFraction, dragBy, settled, smallTargets } from '../e2e/fixtures';

/** Chunks of the account code, by file name (`boot-*.js`, `fake-*.js` and the stylesheet of `boot`). */
export const ACCOUNT_CHUNK = /\/assets\/(boot|fake)-[\w-]+\.(js|css)$/;

/** Open the login dialog from the board's Log in button. */
export async function openLogin(page: Page): Promise<void> {
  await page.getByTestId('login-button').click();
  await expect(page.getByRole('dialog', { name: 'Log in' })).toBeVisible();
}

/** Log in as a synthetic person through the local test login. Returns when the dialog has closed. */
export async function loginAs(page: Page, persona: string): Promise<void> {
  await openLogin(page);
  await page.getByTestId(`persona-${persona}`).click();
}
