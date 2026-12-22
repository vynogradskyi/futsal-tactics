import type { Locator, Page } from '@playwright/test';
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

/** Log out through the account menu; returns when the Log in button is back on the board. */
export async function logout(page: Page): Promise<void> {
  await page.getByTestId('account-button').click();
  await page.getByTestId('logout').click();
  await expect(page.getByTestId('login-button')).toBeVisible();
}

/** Open a page of the account menu (Teams, Admin, Profile). */
export async function menuGo(page: Page, name: 'Teams' | 'Admin' | 'Profile'): Promise<void> {
  await page.getByTestId('account-button').click();
  await page.getByRole('link', { name, exact: true }).click();
}

/** Open one of my teams from the Teams page by its name. */
export async function openTeam(page: Page, name: string): Promise<void> {
  await menuGo(page, 'Teams');
  await page.getByTestId('teams-page').getByRole('link', { name: new RegExp(name) }).click();
  await expect(page.getByTestId('team-page')).toBeVisible();
}

/** The `/join#<token>` path of the link that was just made (read from the "ready to send" block, shown once). */
export async function freshLinkPath(page: Page, within?: Locator): Promise<string> {
  const value = await (within ?? page).getByTestId('fresh-link-url').inputValue();
  const u = new URL(value);
  return u.pathname + u.hash;
}

/** Open an invitation link as a person who is logged out and log in as `persona` (a person with an account keeps it; a stranger gets one by the link). */
export async function openLinkAs(page: Page, link: string, persona: string): Promise<void> {
  await page.goto(link);
  await page.getByTestId('join-login').click();
  await page.getByTestId(`persona-${persona}`).click();
  await expect(page.getByTestId('join-accept')).toBeVisible();
}

/** The synthetic Telegram ids (910000001...) and any opaque user id (`u_` plus random characters) must never be in the page, in any attribute either. */
export async function expectNoIds(page: Page): Promise<void> {
  const { html, text } = await page.evaluate(() => ({ html: document.body.innerHTML, text: document.body.innerText }));
  for (const where of [html, text]) {
    expect(where).not.toMatch(/9100000\d\d/);
    expect(where).not.toMatch(/\bu_[a-z0-9]{12,}/);
  }
  expect(text).not.toMatch(/@\w{4,}/);
}

/** Team id of a team in the Admin console, from the card's test id. */
export async function adminTeamId(page: Page, name: string): Promise<string> {
  const id = await page.locator(`[data-team-name="${name}"]`).getAttribute('data-testid');
  return id!.replace('admin-team-', '');
}

/** `loginAs` and wait until the session is there (the account button of the signed-in person), so the next step cannot cut the login short. */
export async function signIn(page: Page, persona: string): Promise<void> {
  await loginAs(page, persona);
  await expect(page.getByTestId('account-button')).toBeVisible();
}
