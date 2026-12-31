import type { Page } from '@playwright/test';
import { boardFraction, dragBy, expect, loginAs, openLogin, test, signedInMarker, openMenu, menuGo } from './fixtures';

const boardJson = (page: Page) => page.evaluate(() => localStorage.getItem('futsal.board'));

async function record(page: Page): Promise<void> {
  await page.getByTestId('record').click();
  await dragBy(page, 's1-1', 80, 20);
  await expect(page.getByTestId('step-count')).toHaveText('1 step');
}

test('AC-S041-1 the board, the recording and the view come back unchanged after login and after a reload', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByTestId('board')).toBeVisible();
  await record(page);
  const stored = await boardJson(page);
  const at = await boardFraction(page, 's1-1');
  await loginAs(page, 'playerA1');
  await expect(signedInMarker(page)).toBeVisible();
  expect(await boardJson(page)).toBe(stored);
  await expect(page.getByTestId('step-count')).toHaveText('1 step');
  await expect(page.getByTestId('rec-indicator')).toBeVisible();
  const after = await boardFraction(page, 's1-1');
  expect(Math.abs(after.fx - at.fx)).toBeLessThan(0.002); // the strip gives half-pixel rounding: an explicit tolerance of 0.2% of the board
  expect(Math.abs(after.fy - at.fy)).toBeLessThan(0.002); // the strip gives half-pixel rounding: an explicit tolerance of 0.2% of the board

  await page.reload();
  await expect(signedInMarker(page)).toBeVisible(); // AC-S042-2: the session survives a reload
  expect(await boardJson(page)).toBe(stored);
  await expect(page.getByTestId('step-count')).toHaveText('1 step');
  await expect(page.getByTestId('rec-indicator')).toBeVisible();
});

test('AC-S041-2 closing the login screen leaves the guest board untouched and writes no session', async ({ page }) => {
  await page.goto('/');
  await record(page);
  const stored = await boardJson(page);
  await openLogin(page);
  await page.getByTestId('login-close').click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page.getByTestId('login-button')).toBeFocused();
  expect(await boardJson(page)).toBe(stored);
  expect(await page.evaluate(() => [localStorage.getItem('futsal.session'), sessionStorage.getItem('futsal.pending'), sessionStorage.getItem('futsal.fake.token')])).toEqual([null, null, null]);
  await expect(page.getByTestId('step-count')).toHaveText('1 step');
});

test('AC-S041-1 Escape closes the login screen like Close', async ({ page }) => {
  await page.goto('/');
  await openLogin(page);
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page.getByTestId('login-button')).toBeFocused();
});

test('AC-S042-1 logout shows the guest board again, keeps it, and a protected page is no longer reachable', async ({ page }) => {
  await page.goto('/');
  await record(page);
  const stored = await boardJson(page);
  await loginAs(page, 'coachA');
  await menuGo(page, 'Profile');
  await expect(page.getByTestId('profile-page')).toBeVisible();
  await page.getByTestId('profile-logout').click();
  await expect(page).toHaveURL(/\/$/);
  await expect(page.getByTestId('login-button')).toBeVisible();
  await expect(signedInMarker(page)).toHaveCount(0);
  expect(await boardJson(page)).toBe(stored);
  await expect(page.getByTestId('step-count')).toHaveText('1 step');
  await page.goBack();
  // Logout replaced the profile entry with the board, so Back cannot return to the profile: the board with its Log in button, and no profile page.
  await expect(page).toHaveURL(/\/$/);
  await expect(page.getByTestId('login-button')).toBeVisible();
  await expect(page.getByTestId('profile-page')).toHaveCount(0);
  // Typing the address of a protected page asks for login and shows nothing of the page.
  await page.goto('/profile');
  await expect(page.getByRole('dialog', { name: 'Log in' })).toBeVisible();
  await expect(page.getByTestId('profile-page')).toHaveCount(0);
});

test('AC-S042-3 after logout no team data is left in local storage, session storage or the caches of this browser', async ({ page }) => {
  await page.goto('/');
  await loginAs(page, 'coachA');
  await menuGo(page, 'Teams');
  await expect(page.getByTestId('teams-page')).toContainText('Synthetic Falcons');
  await page.getByTestId('back-to-board').click();
  await openMenu(page);
  await page.getByTestId('logout').click();
  await expect(page.getByTestId('login-button')).toBeVisible();
  const markers = ['Synthetic Falcons', 'Synthetic Owls', 'Casey', 'Eli Player'];
  const scanBrowser = (page2: Page, withWorld: boolean) => page2.evaluate(async ([needles, includeWorld]) => {
    const found: string[] = [];
    const scan = (where: string, key: string, value: string | null) => {
      // The fake backend is the SERVER of this build, not a client cache: its one key is outside the scan (docs/08, fake adapters).
      if (key === 'futsal.fake.world' && !includeWorld) return;
      for (const n of needles) if (key.includes(n) || (value ?? '').includes(n)) found.push(`${where}:${key}:${n}`);
    };
    for (const [name, store] of [['local', localStorage], ['session', sessionStorage]] as const) {
      for (let i = 0; i < store.length; i++) scan(name, store.key(i)!, store.getItem(store.key(i)!));
    }
    for (const c of await caches.keys()) {
      scan('cache', c, null);
      for (const r of await (await caches.open(c)).keys()) scan('cache', r.url, null);
    }
    for (const db of (await indexedDB.databases?.()) ?? []) scan('idb', db.name ?? '', null);
    return found;
  }, [markers, withWorld] as const);
  expect(await scanBrowser(page, false)).toEqual([]);
  // Control: the same scan does see the names when the fake server's own key is included, so a clean result means something.
  expect((await scanBrowser(page, true)).length).toBeGreaterThan(0);
  expect(await page.evaluate(() => [localStorage.getItem('futsal.session'), sessionStorage.getItem('futsal.fake.token'), sessionStorage.getItem('futsal.pending')])).toEqual([null, null, null]);
  expect(await page.locator('body').innerText()).not.toContain('Synthetic');
});

test('AC-S042-2 a reload keeps the session; a new login after logout works', async ({ page }) => {
  await page.goto('/');
  await loginAs(page, 'playerB1');
  await expect(signedInMarker(page)).toBeVisible();
  await page.reload();
  await expect(page.getByTestId('menu-user')).toContainText('Gus Player');
  await openMenu(page);
  await page.getByTestId('logout').click();
  await page.reload();
  await expect(page.getByTestId('login-button')).toBeVisible();
  await loginAs(page, 'playerA2');
  await expect(page.getByTestId('menu-user')).toContainText('Fran Player');
});

test('AC-S042-1 a protected page opened as a guest asks for login and returns to that page afterwards', async ({ page }) => {
  await page.goto('/teams');
  await expect(page.getByRole('dialog', { name: 'Log in' })).toBeVisible();
  await page.getByTestId('persona-playerA1').click();
  await expect(page).toHaveURL(/\/teams$/);
  await expect(page.getByTestId('teams-page')).toContainText('Synthetic Falcons');
});

// The service worker would answer a chunk request itself, out of reach of `page.route`.
test.describe('account code that cannot be loaded', () => {
test.use({ serviceWorkers: 'block' });
test('a returning person whose account code cannot be loaded sees a visible alert with a Retry button, not a plain Log in', async ({ page }) => {
  // A returning person: the session marker of an earlier login is there, so the account code is fetched at start. A fresh context has an
  // empty cache, so the route sees the request in every engine; a script that fails to evaluate rejects the dynamic import.
  await page.addInitScript(() => localStorage.setItem('futsal.session', '1'));
  await page.route(/\/assets\/boot-[\w-]+\.js$/, (route) => route.fulfill({ status: 200, contentType: 'text/javascript', body: 'export default (;' }));
  await page.goto('/');
  const alert = page.getByTestId('account-load-failed');
  await expect(page.getByRole('alert').filter({ hasText: 'Could not load your account' })).toBeVisible();
  await expect(alert.getByTestId('account-retry')).toBeEnabled();
  // The board is still there and Log in is still offered next to the message.
  await expect(page.getByTestId('board')).toBeVisible();
  await expect(page.getByTestId('login-button')).toBeVisible();
});
});

test('the side menu is in its slots of the board after every trip to a full page and back', async ({ page }) => {
  await page.goto('/');
  await loginAs(page, 'coachA');
  for (let i = 0; i < 3; i++) {
    await menuGo(page, 'Teams');
    await expect(page.getByTestId('teams-page')).toBeVisible();
    await page.getByTestId('back-to-board').click();
    await expect(signedInMarker(page)).toBeVisible();
    expect(await page.evaluate(() => [...document.querySelectorAll('.menu-slot')].length === 1 && [...document.querySelectorAll('.menu-slot')].every((n) => n.isConnected && n.querySelector('[data-testid="menu-user"]') !== null))).toBe(true);
  }
});
