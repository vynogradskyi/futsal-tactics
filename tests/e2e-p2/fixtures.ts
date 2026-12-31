import type { Locator, Page } from '@playwright/test';
import { expect, test as guarded } from '../e2e/fixtures';

/**
 * The same guard as the phase 1 suite (a request outside the app's origin, a failed request, a console error or a page error fails the
 * test; metric M4, AC-PERF-4) plus a record of every same-origin request the browser (and its service worker) made, so a test can say
 * what was fetched and when. The fake build has no backend: the whole "server" runs in the page.
 */
export const test = guarded.extend<{ requests: string[]; privacyNotice: boolean }>({
  /**
   * The first-login privacy notice (STORY-079) covers the screen of a person who has not acknowledged it, which every spec that logs in a NEW person would
   * trip over. By default the fake backend answers "acknowledged" (the init script sets a switch that only the fake build reads, `getPrivacyAck`); the
   * privacy spec turns the notice on with `test.use({ privacyNotice: true })`.
   */
  privacyNotice: [false, { option: true }],
  context: async ({ context, privacyNotice }, use) => {
    if (!privacyNotice) await context.addInitScript(() => void ((window as unknown as { __futsalFakeNoNotice?: boolean }).__futsalFakeNoNotice = true));
    await use(context);
  },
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
export { boardFraction, clippedIn, dragBy, pageFits, settled, smallTargets } from '../e2e/fixtures';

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

/**
 * The mark of a signed-in person: the top block of the side menu (the panel, from 1024 px) or the menu button (the drawer, below it). STORY-150 replaced the
 * avatar button of the account menu; exactly one of the two is in the page at a time, so the locator is strict-mode safe.
 */
export const signedInMarker = (page: Page): Locator => page.getByTestId('menu-user').or(page.getByTestId('menu-button'));

/** Makes the side menu reachable: below 1024 px the menu button opens the drawer; from 1024 px the panel is already there. Returns the menu. */
export async function openMenu(page: Page): Promise<Locator> {
  await expect(signedInMarker(page)).toBeVisible(); // the session is restored and the menu is drawn: the button is not looked for before it exists
  const button = page.getByTestId('menu-button');
  if (await button.isVisible()) {
    if ((await button.getAttribute('aria-expanded')) !== 'true') await button.click();
    await expect(page.getByTestId('menu-drawer')).toBeVisible();
  }
  const menu = page.getByTestId('side-menu');
  await expect(menu).toBeVisible();
  return menu;
}

/** Go to an address the way a link in the page does (history, no reload): for pages the menu does not list (`/teams`, the list a person with no team lands on). */
export async function goInApp(page: Page, path: string): Promise<void> {
  await page.evaluate((p) => {
    window.history.pushState({}, '', p);
    window.dispatchEvent(new PopStateEvent('popstate'));
  }, path);
}

/** Log out through the side menu; returns when the Log in button is back on the board. */
export async function logout(page: Page): Promise<void> {
  await openMenu(page);
  await page.getByTestId('logout').click();
  await expect(page.getByTestId('login-button')).toBeVisible();
}

const MENU_ITEM: Record<string, string> = {
  'My tactics': 'menu-myTactics',
  'Team tactics': 'menu-teamLibrary',
  'Team Library': 'menu-teamLibrary',
  Team: 'menu-team',
  Admin: 'menu-admin',
  'Teams management': 'menu-admin',
  Profile: 'menu-profile',
  'Tactic board': 'menu-board',
  Settings: 'menu-settings',
};

/** Open a destination of the side menu by its label (the old labels "Team tactics" and "Admin" are accepted: they are the same items, renamed). "Teams" is the Teams list page, which is no longer an item: it is opened by address. */
export async function menuGo(page: Page, name: string): Promise<void> {
  if (name === 'Teams') {
    await expect(signedInMarker(page)).toBeVisible();
    return goInApp(page, '/teams');
  }
  const id = MENU_ITEM[name];
  if (!id) throw new Error(`no menu item ${name}`);
  await openMenu(page);
  await page.getByTestId(id).click();
}

/** Open one of my teams from the Teams page by its name. */
export async function openTeam(page: Page, name: string): Promise<void> {
  await menuGo(page, 'Teams');
  await page.getByTestId('teams-page').getByRole('link', { name: new RegExp(name) }).click();
  // The loading skeleton has its own test id, and the role pill only exists once the team has loaded.
  await expect(page.getByTestId('team-page')).toBeVisible();
  await expect(page.getByTestId('my-role')).toBeVisible();
}

/** Wait until the account area has loaded the person's teams (the "settled" marker of the view host), so an absence assertion cannot pass before the data is in. */
export async function teamsSettled(page: Page): Promise<void> {
  await expect(page.getByTestId('teams-settled')).toBeAttached();
}

/**
 * The view control and the context line are absent (a person with one view), checked after the teams have loaded. The control is in the menu, so the
 * menu is opened first where there is one (below 1024 px it is the drawer: a closed drawer would make the absence trivially true).
 */
export async function expectNoViewControl(page: Page): Promise<void> {
  await teamsSettled(page);
  if ((await page.getByTestId('menu-user').or(page.getByTestId('menu-button')).count()) > 0) await openMenu(page);
  await expect(page.getByTestId('view-control')).toHaveCount(0);
  await expect(page.getByTestId('view-context')).toHaveCount(0);
}

/** Opens the sheet of views from the view control in the menu (the drawer first, below 1024 px: the drawer then closes and the sheet takes over). */
export async function openViewSheet(page: Page): Promise<void> {
  await openMenu(page);
  await page.getByTestId('view-control').click();
  await expect(page.getByTestId('team-switcher')).toBeVisible();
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

/** `loginAs` and wait until the session is there (the mark of the signed-in person), so the next step cannot cut the login short. */
export async function signIn(page: Page, persona: string): Promise<void> {
  await loginAs(page, persona);
  await expect(signedInMarker(page)).toBeVisible();
}
