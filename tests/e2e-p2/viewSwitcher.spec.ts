import type { Browser, Page } from '@playwright/test';
import { ACCOUNT_CHUNK, clippedIn, dragBy, expect, expectNoIds, expectNoViewControl, menuGo, openMenu, openViewSheet, pageFits, signIn, signedInMarker, smallTargets, test } from './fixtures';

/**
 * STORY-143, the role view switcher (fake build, synthetic people only). The world of the fake backend runs in the page, so a test makes people
 * join teams, promote and delete through `__futsalFake.callAs` (the same handlers the screens call) and then uses the real screens.
 * "A second device" is a new browser context that has the same world (sessionStorage) but none of the first device's preferences (localStorage).
 */
const FALCONS = 'Synthetic Falcons';
const OWLS = 'Synthetic Owls';
const LONG = 'W'.repeat(40);

type Reply = { ok: boolean; value?: Record<string, unknown> & { token?: string; id?: string; uid?: string; teamIds?: string[] }; code?: string };
const call = (page: Page, persona: string, route: string, params: Record<string, string> = {}, body: unknown = {}): Promise<Reply> =>
  page.evaluate(([p, r, pa, b]) => (window as unknown as { __futsalFake: { callAs(p: string, r: string, pa: unknown, b: unknown): Promise<Reply> } }).__futsalFake.callAs(p, r, pa, b), [persona, route, params, body] as const);

/** The fake world exists once the account code is loaded: pressing Log in loads it; the dialog is then closed again. */
async function ready(page: Page): Promise<void> {
  await page.goto('/');
  await page.getByTestId('login-button').click();
  await page.waitForFunction(() => Boolean((window as unknown as { __futsalFake?: unknown }).__futsalFake));
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);
}

/** `member` joins `teamId` with `role` on an invitation made by `inviter` (a team admin of that team, or the Admin for a team admin link). */
async function join(page: Page, teamId: string, member: string, role: 'player' | 'teamAdmin' = 'player', inviter = 'coachA'): Promise<void> {
  const inv = await call(page, inviter, 'invitations.create', { teamId }, { role });
  expect(inv.ok, `invitation by ${inviter}`).toBe(true);
  const r = await call(page, member, 'invitations.accept', {}, { token: inv.value!.token });
  expect(r.ok, `${member} joins`).toBe(true);
}
const teamOf = async (page: Page, persona: string): Promise<string> => (await call(page, persona, 'session.get')).value!.teamIds![0]!;

interface Ids { readonly falcons: string; readonly owls: string }
/** The Admin is a Player of Falcons (not of Owls), signed in, on the board. */
async function adminPlayerOfFalcons(page: Page): Promise<Ids> {
  await ready(page);
  const falcons = await teamOf(page, 'coachA');
  const owls = await teamOf(page, 'coachB');
  await join(page, falcons, 'admin');
  await signIn(page, 'admin');
  return { falcons, owls };
}

/** The view control of the menu (STORY-152; it was the chip of the header). Below 1024 px it is in the drawer, so the menu is opened first where the test reads it. */
const chip = (page: Page) => page.getByTestId('view-control');
/** Items were renamed by STORY-150: "Team tactics" is "Team Library", "Teams" is "Team", "Admin" is "Teams management" (the addresses are the same). */
const RENAMED: Record<string, string> = { 'Team tactics': 'Team Library', Teams: 'Team', Admin: 'Teams management' };
const menuLink = (page: Page, name: string) => page.getByTestId('side-menu').getByRole('link', { name: RENAMED[name] ?? name, exact: true });
/** Below 1024 px the drawer is closed again with Escape; from 1024 px the panel stays. */
const closeMenu = async (page: Page): Promise<void> => {
  if (await page.getByTestId('menu-drawer').isVisible()) {
    await page.keyboard.press('Escape');
    await expect(page.getByTestId('menu-drawer')).toHaveCount(0);
  }
};
/** The way back to the Admin view: the menu item (STORY-152 AC 5; before it the way was the sheet of the view chip, which the sheet still has). */
const backToAdmin = async (page: Page): Promise<void> => {
  await openMenu(page);
  await page.getByTestId('view-back-admin').click();
};

/** What this device remembers of the person: the view and the active team, by the keys that hold his opaque id. */
const prefs = (page: Page) =>
  page.evaluate(() => {
    const keys = Object.keys(localStorage);
    const read = (prefix: string) => {
      const k = keys.find((x) => x.startsWith(prefix));
      return k ? { key: k, value: localStorage.getItem(k) } : null;
    };
    return { view: read('futsal.view.'), active: read('futsal.activeTeam.') };
  });

/** Every piece of text a person (or a screen reader) could meet: the page, the live region, the title, the accessible names. */
const everything = (page: Page) =>
  page.evaluate(() => [document.body.innerText, document.title, ...[...document.querySelectorAll('[aria-label]')].map((e) => e.getAttribute('aria-label') ?? ''), document.querySelector('[data-testid="view-live"]')?.textContent ?? ''].join('\n'));

async function enterFalconsFromConsole(page: Page): Promise<void> {
  await menuGo(page, 'Admin');
  await page.locator(`[data-team-name="${FALCONS}"]`).getByTestId('team-enter').click();
  await expect(page).toHaveURL(/\/tactics\/team$/);
  await expect(page.getByTestId('library-page')).toBeVisible();
}

test('TC-STORY-143-01 AC1 AC2 AC3 the Admin enters a team of which he is a member and comes back; only that team has the button', async ({ page }) => {
  await adminPlayerOfFalcons(page);
  await expect(chip(page)).toHaveAttribute('aria-label', 'View: Admin. Change view');
  await menuGo(page, 'Admin');
  const falcons = page.locator(`[data-team-name="${FALCONS}"]`);
  const owls = page.locator(`[data-team-name="${OWLS}"]`);
  await expect(falcons.getByTestId('team-enter')).toHaveAccessibleName(`Enter the team ${FALCONS}`);
  await expect(falcons.getByTestId('team-enter')).toHaveText('Enter the team');
  await expect(owls).toBeVisible();
  await expect(owls.getByTestId('team-enter')).toHaveCount(0);
  await expect(page.getByTestId('team-enter')).toHaveCount(1);

  // 2. Enter: Team tactics of the team, the team is active, the header shows it, the heading has focus.
  await falcons.getByTestId('team-enter').click();
  await expect(page).toHaveURL(/\/tactics\/team$/);
  await expect(page.getByRole('heading', { level: 1, name: 'Team tactics' })).toBeFocused();
  await expect(chip(page)).toHaveAttribute('aria-label', `View: ${FALCONS}. Change view`);
  await expect(chip(page)).toContainText(FALCONS);
  await expect(page.getByTestId('library-team')).toHaveText(`Team: ${FALCONS}`);
  await expect(page.getByTestId('library-empty')).toContainText('Share one of yours from My tactics');
  const saved = await prefs(page);
  expect(saved.view?.value).toMatch(/^team:/);
  expect(saved.active?.value).toBe(saved.view?.value?.replace('team:', ''));

  // 3. The menu of the team view: the team items, no Admin entry, and (STORY-152 AC 5, moved: until then the menu had no way back and this asserted its absence)
  // "Back to Admin view" as an action just before Log out, after Settings.
  await openMenu(page);
  for (const name of ['My tactics', 'Team tactics', 'Teams', 'Profile']) await expect(menuLink(page, name)).toBeVisible();
  await expect(menuLink(page, 'Admin')).toHaveCount(0);
  await expect(page.getByTestId('view-back-admin')).toBeVisible();
  await expect(page.getByTestId('view-back-admin')).toHaveAccessibleName('Back to Admin view');
  expect(await page.getByTestId('side-menu').locator('[data-menu-item]').evaluateAll((els) => els.map((e) => e.getAttribute('data-testid')).slice(-3))).toEqual(['menu-settings', 'view-back-admin', 'logout']);
  await closeMenu(page);

  // The team page is one step from Team tactics.
  await page.getByTestId('library-team-page').click();
  await expect(page.getByTestId('team-page')).toBeVisible();
  await expect(page.getByTestId('my-role')).toHaveText('You: Player');
  await page.goBack();
  await expect(page.getByTestId('library-page')).toBeVisible();

  // 4. Back to Admin view (from the view sheet, STORY-150): the console, "Admin" in the header, the Admin items.
  await backToAdmin(page);
  await expect(page).toHaveURL(/\/admin$/);
  await expect(page.getByTestId('admin-page')).toBeVisible();
  await expect(page.getByTestId('library-page')).toHaveCount(0);
  await expect(chip(page)).toHaveAttribute('aria-label', 'View: Admin. Change view');
  await openMenu(page);
  await expect(menuLink(page, 'Admin')).toBeVisible();
  await expect(menuLink(page, 'Profile')).toBeVisible();
  await expect(page.getByTestId('view-back-admin')).toHaveCount(0);
  await closeMenu(page);

  // The same two moves from the view sheet.
  await falcons.getByTestId('team-enter').click();
  await openViewSheet(page);
  await expect(page.getByTestId('switch-back-admin')).toHaveText('Back to Admin view');
  await page.getByTestId('switch-back-admin').click();
  await expect(page.getByTestId('admin-page')).toBeVisible();
  await expect(chip(page)).toHaveAttribute('aria-label', 'View: Admin. Change view');
  await openViewSheet(page);
  await page.getByRole('radio', { name: new RegExp(FALCONS) }).click();
  await expect(page).toHaveURL(/\/tactics\/team$/);
  await expect(chip(page)).toHaveAttribute('aria-label', `View: ${FALCONS}. Change view`);
  await expectNoIds(page);
});

test('TC-STORY-143-02 AC4 the switcher lists Admin and each team with the role in words, marks the current one in text and switches in one step', async ({ page }) => {
  const { falcons, owls } = await adminPlayerOfFalcons(page);
  // Drawn for Admin plus one team.
  await expect(chip(page)).toBeVisible();
  await join(page, owls, 'admin', 'player', 'coachB');
  const uid = (await call(page, 'admin', 'session.get')).value!.uid!;
  expect((await call(page, 'admin', 'members.promote', { teamId: owls, uid })).ok).toBe(true); // Team admin of Owls (audited self-promotion)
  await page.reload();
  await openViewSheet(page);
  const sheet = page.getByRole('dialog', { name: 'Your views' });
  await expect(sheet).toBeVisible();
  const rows = sheet.getByRole('radio');
  await expect(rows).toHaveCount(3);
  await expect(rows.nth(0)).toContainText('Admin');
  await expect(rows.nth(0)).toContainText('Current'); // text, not colour only
  await expect(rows.nth(0)).toHaveAttribute('aria-checked', 'true');
  await expect(sheet.getByRole('radio', { name: new RegExp(FALCONS) })).toContainText('Player');
  await expect(sheet.getByRole('radio', { name: new RegExp(OWLS) })).toContainText('Team admin');
  await expect(page.getByTestId('team-switcher-count')).toHaveText('2 of 5 teams');
  expect(await smallTargets(page)).toEqual([]);
  // One step each: the pick is the whole action.
  await sheet.getByRole('radio', { name: new RegExp(OWLS) }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page).toHaveURL(/\/tactics\/team$/);
  await expect(chip(page)).toHaveAttribute('aria-label', `View: ${OWLS}. Change view`);
  expect((await prefs(page)).active?.value).toBe(owls);
  await openViewSheet(page);
  const sheet2 = page.getByRole('dialog', { name: 'Your views' });
  await expect(sheet2.getByRole('radio', { name: new RegExp(OWLS) })).toContainText('Current');
  await expect(sheet2.getByRole('radio', { name: new RegExp(OWLS) })).toHaveAttribute('aria-checked', 'true');
  await expect(sheet2.getByRole('radio', { name: /^Admin/ })).toHaveAttribute('aria-checked', 'false');
  await sheet2.getByRole('radio', { name: new RegExp(FALCONS) }).click();
  await expect(chip(page)).toHaveAttribute('aria-label', `View: ${FALCONS}. Change view`);
  expect((await prefs(page)).active?.value).toBe(falcons);
  await openViewSheet(page);
  await page.getByRole('dialog', { name: 'Your views' }).getByRole('radio', { name: /^Admin/ }).click();
  await expect(page.getByTestId('admin-page')).toBeVisible();
  await expect(chip(page)).toHaveAttribute('aria-label', 'View: Admin. Change view');
});

test('TC-STORY-143-02 AC4 boundary: the Admin with five teams has six entries and "5 of 5 teams"', async ({ page }) => {
  await ready(page);
  const falcons = await teamOf(page, 'coachA');
  const owls = await teamOf(page, 'coachB');
  await join(page, falcons, 'admin');
  await join(page, owls, 'admin', 'player', 'coachB');
  // Three more teams made by the Admin; each gets another person as its team admin, who then invites the Admin as a player.
  for (const [name, boss] of [['Synthetic Lions', 'coachA'], ['Synthetic Bears', 'coachB'], ['Synthetic Hawks', 'playerA1']] as const) {
    const made = await call(page, 'admin', 'teams.create', {}, { name });
    expect(made.ok).toBe(true);
    await join(page, made.value!.id!, boss, 'teamAdmin', 'admin');
    await join(page, made.value!.id!, 'admin', 'player', boss);
  }
  await signIn(page, 'admin');
  await openViewSheet(page);
  const sheet = page.getByRole('dialog', { name: 'Your views' });
  await expect(sheet.getByRole('radio')).toHaveCount(6);
  await expect(page.getByTestId('team-switcher-count')).toHaveText('5 of 5 teams');
  expect(await smallTargets(page)).toEqual([]);
  await sheet.getByRole('radio', { name: /Synthetic Hawks/ }).click();
  await expect(chip(page)).toHaveAttribute('aria-label', 'View: Synthetic Hawks. Change view');
});

test('TC-STORY-143-03 AC5 one view means no switcher: a non-Admin with one team, an Admin with no team; several teams keep the team chip', async ({ page }) => {
  await ready(page);
  // (a) a non-Admin with one team: no chip, the menu as before.
  await signIn(page, 'coachA');
  await expectNoViewControl(page);
  await expect(page.getByTestId('view-live')).toHaveText('');
  await openMenu(page);
  for (const name of ['My tactics', 'Team tactics', 'Teams', 'Profile']) await expect(menuLink(page, name)).toBeVisible();
  await expect(page.getByTestId('side-menu').getByRole('link')).toHaveCount(5); // STORY-150 adds "Tactic board" to the four he had
  await expect(page.getByTestId('view-back-admin')).toHaveCount(0);
  await closeMenu(page);
  await openMenu(page);
  await page.getByTestId('logout').click();
  await expect(page.getByTestId('login-button')).toBeVisible();
  // (b) an Admin with no team: no chip, the Admin items, the pages he had before.
  await signIn(page, 'admin');
  await expectNoViewControl(page);
  await openMenu(page);
  await expect(page.getByTestId('side-menu').getByRole('link')).toHaveCount(2);
  await expect(menuLink(page, 'Admin')).toBeVisible();
  await expect(menuLink(page, 'Profile')).toBeVisible();
  await closeMenu(page);
  await page.goto('/tactics');
  await expect(page.getByTestId('admin-no-access')).toBeVisible(); // one view: nothing is redirected, the page says "no access" as before
  await page.goto('/');
  await openMenu(page);
  await page.getByTestId('logout').click();
  // (c) a non-Admin with several teams: the team chip as before (STORY-053).
  await join(page, await teamOf(page, 'coachA'), 'playerB1');
  await signIn(page, 'playerB1');
  await expect(chip(page)).toHaveAttribute('aria-label', `View: ${OWLS}. Change view`);
  await openViewSheet(page);
  await expect(page.getByRole('dialog', { name: 'Your teams' }).getByRole('radio')).toHaveCount(2);
  await expect(page.getByTestId('switch-admin')).toHaveCount(0);
  await expect(page.getByTestId('switch-back-admin')).toHaveCount(0);
});

/**
 * "Close the browser": a new context keeps the first device's local storage (what a browser keeps) and the world of the fake backend (what the server
 * keeps); "another device": the world only. The fake keeps its world in sessionStorage, so it is copied into the new context's pages.
 */
async function reopen(browser: Browser, page: Page, baseURL: string, keepPreferences: boolean): Promise<Page> {
  const state = keepPreferences ? await page.context().storageState() : { cookies: [], origins: [] };
  const world = await page.evaluate(() => JSON.stringify(Object.fromEntries(Object.entries(sessionStorage))));
  const context = await browser.newContext({ baseURL, storageState: state, viewport: page.viewportSize() ?? { width: 1280, height: 720 } });
  await context.addInitScript((w) => {
    (window as unknown as { __futsalFakeNoNotice?: boolean }).__futsalFakeNoNotice = true;
    if (!sessionStorage.getItem('seeded')) {
      for (const [k, v] of Object.entries(JSON.parse(w) as Record<string, string>)) sessionStorage.setItem(k, v);
      sessionStorage.setItem('seeded', '1');
    }
  }, world);
  const next = await context.newPage();
  await next.goto('/');
  return next;
}

test('TC-STORY-143-04 AC9 AC10 the first view is Admin, then the last view of this device; a non-Admin starts in his active team; nothing leaves the device', async ({ page, browser, baseURL }) => {
  test.setTimeout(90_000);
  await adminPlayerOfFalcons(page);
  // 1. The first login of an Admin on a clean device: the Admin view.
  await expect(chip(page)).toHaveAttribute('aria-label', 'View: Admin. Change view');
  // 2. Enter the team, "close the browser", open it again: the team view.
  await enterFalconsFromConsole(page);
  let device = await reopen(browser, page, baseURL!, true);
  await expect(device.getByTestId('view-control')).toHaveAttribute('aria-label', `View: ${FALCONS}. Change view`);
  // 3. Back to Admin view, close the browser again: the Admin view.
  await backToAdmin(device);
  await expect(device.getByTestId('admin-page')).toBeVisible();
  const saved = await prefs(device);
  expect(saved.view?.value).toBe('admin');
  const again = await reopen(browser, device, baseURL!, true);
  await expect(again.getByTestId('view-control')).toHaveAttribute('aria-label', 'View: Admin. Change view');
  // 5. Another device: nothing of the first device's choice, so the Admin view, even though the first device was in a team view when it left.
  await menuGo(again, 'Admin');
  await again.locator(`[data-team-name="${FALCONS}"]`).getByTestId('team-enter').click();
  const second = await reopen(browser, again, baseURL!, false);
  expect((await prefs(second)).view).toBeNull();
  await second.getByTestId('login-button').click(); // a device with no marker of a session: he logs in there
  // (The copied world still holds the first device's token, so the account code may sign him in at once; either way he is signed in here.)
  const persona = second.getByTestId('persona-admin');
  await expect(persona.or(signedInMarker(second))).toBeVisible();
  if (await persona.isVisible()) await persona.click();
  await expect(signedInMarker(second)).toBeVisible();
  await expect(second.getByTestId('view-control')).toHaveAttribute('aria-label', 'View: Admin. Change view');
  // 6. What is stored: an opaque id in the key, a view token and nothing else; it is in no document of the world, no tactic, no draft and no profile.
  const inFirst = await prefs(again);
  expect(inFirst.view?.key).toMatch(/^futsal\.view\.u_[a-z0-9]+$/);
  expect(inFirst.view?.value).toMatch(/^(admin|team:[\w-]+)$/);
  const keysOnDevice = await again.evaluate(() => Object.keys(localStorage).filter((k) => !k.startsWith('futsal.view.') && !k.startsWith('futsal.activeTeam.')));
  for (const k of keysOnDevice) expect(await again.evaluate((key) => localStorage.getItem(key), k), k).not.toMatch(/team:[\w-]+|"admin"\s*$/);
  const world = await again.evaluate(() => sessionStorage.getItem('futsal.fake.world') ?? '');
  expect(world).not.toContain('futsal.view');
  expect(world).not.toMatch(/"team:[\w-]+"/);
  expect(world).not.toContain(inFirst.view!.key);
  // The pending-intent resume of STORY-041 lands on the same first view: asked for My tactics while signed out, he comes back to the page in the
  // view the device remembers (the team view of Falcons here), and with the Admin view remembered, to the console.
  await openMenu(again);
  await again.getByTestId('logout').click();
  await again.goto('/tactics');
  await again.getByTestId('persona-admin').click();
  await expect(again.getByTestId('library-page')).toBeVisible();
  await expect(again).toHaveURL(/\/tactics$/);
  await backToAdmin(again);
  await expect(again.getByTestId('admin-page')).toBeVisible();
  await openMenu(again);
  await again.getByTestId('logout').click();
  await again.goto('/tactics');
  await again.getByTestId('persona-admin').click();
  await expect(again.getByTestId('admin-page')).toBeVisible();
  await expect(again).toHaveURL(/\/admin$/);
  // 4. A non-Admin: the view of his active team.
  await again.evaluate(() => sessionStorage.setItem('keep', '1'));
  await openMenu(again);
  await again.getByTestId('logout').click();
  await join(again, await teamOf(again, 'coachA'), 'playerB1');
  await again.getByTestId('login-button').click();
  await again.getByTestId('persona-playerB1').click();
  await again.getByTestId('view-control').click();
  await again.getByRole('dialog', { name: 'Your teams' }).getByRole('radio', { name: new RegExp(FALCONS) }).click();
  device = await reopen(browser, again, baseURL!, true);
  await expect(device.getByTestId('view-control')).toHaveAttribute('aria-label', `View: ${FALCONS}. Change view`);
  await openMenu(device);
  await expect(device.getByTestId('side-menu').getByRole('link', { name: 'Team Library', exact: true })).toBeVisible();
  await expect(device.getByTestId('view-back-admin')).toHaveCount(0);
  for (const p of [device, again, second]) await p.context().close();
});

test('TC-STORY-143-05 AC10 a stored view that is no longer valid falls back without an error and without a team name', async ({ page }) => {
  const { falcons } = await adminPlayerOfFalcons(page);
  const uid = (await call(page, 'admin', 'session.get')).value!.uid!;
  const store = (token: string) => page.evaluate(([u, t]) => localStorage.setItem(`futsal.view.${u}`, t!), [uid, token] as const);
  const login = async () => {
    await page.getByTestId('login-button').click();
    await page.getByTestId('persona-admin').click();
    await expect(signedInMarker(page)).toBeVisible();
  };
  const logoutNow = async () => {
    await openMenu(page);
    await page.getByTestId('logout').click();
    await expect(page.getByTestId('login-button')).toBeVisible();
  };
  const settled = async () => {
    // Every case below ends with one view or none: the lists are loaded and nothing is to be switched.
    await expect(page.getByTestId('teams-settled')).toBeAttached();
  };
  // Control: the stored team is valid, so the team view opens.
  await logoutNow();
  await store(`team:${falcons}`);
  await login();
  await expect(chip(page)).toHaveAttribute('aria-label', `View: ${FALCONS}. Change view`);
  await logoutNow();

  // (a) the person was removed from the team.
  expect((await call(page, 'coachA', 'members.remove', { teamId: falcons, uid })).ok).toBe(true);
  await store(`team:${falcons}`);
  await login();
  await settled();
  await expect(page.getByTestId('view-control')).toHaveCount(0);
  expect(await everything(page)).not.toContain(FALCONS);
  expect((await prefs(page)).view?.value).not.toBe(`team:${falcons}`);
  await logoutNow();

  // (b) the team was deleted.
  await join(page, falcons, 'admin');
  await store(`team:${falcons}`);
  expect((await call(page, 'admin', 'teams.delete', { teamId: falcons }, { confirmName: FALCONS })).ok).toBe(true);
  await login();
  await settled();
  await expect(page.getByTestId('view-control')).toHaveCount(0);
  expect(await everything(page)).not.toContain(FALCONS);
  expect((await prefs(page)).view?.value).not.toBe(`team:${falcons}`);
  await expect(page.getByTestId('view-live')).toHaveText('');
  await logoutNow();

  // (c) a person who is not Admin: a view he cannot have (Admin) is ignored; his view is his active team's.
  await store('admin');
  await signIn(page, 'coachB');
  await settled();
  expect(await everything(page)).not.toContain('Back to Admin view');
  await openMenu(page);
  await expect(menuLink(page, 'My tactics')).toBeVisible();
  await expect(menuLink(page, 'Admin')).toHaveCount(0);
});

test('TC-STORY-143-06 AC7 AC8 AC16 the Admin view shows no team content and its two team-only addresses lead to the console', async ({ page }) => {
  await ready(page);
  const falcons = await teamOf(page, 'coachA');
  const owls = await teamOf(page, 'coachB');
  await join(page, falcons, 'admin');
  // Content in both teams: a shared tactic and a draft each (made by the team admins on the board).
  const save = async (persona: string, name: string, visibility: 'private' | 'team') => {
    await signIn(page, persona);
    if ((await page.getByTestId('discard').count()) > 0) {
      // The board of the person before keeps its finished recording; a new board is made first.
      await page.getByTestId('discard').click();
      await page.getByRole('alertdialog').getByRole('button', { name: 'Discard', exact: true }).click();
    }
    await page.getByTestId('record').click();
    await dragBy(page, 's1-1', 80, 20);
    await expect(page.getByTestId('step-count')).toHaveText('1 step');
    await page.getByTestId('stop').click();
    await page.getByTestId('save-button').click();
    const dialog = page.getByRole('dialog', { name: 'Save tactic' });
    await dialog.getByTestId('save-name').fill(name);
    await dialog.getByTestId(visibility === 'private' ? 'save-vis-private' : 'save-vis-team').check();
    await dialog.getByTestId('save-submit').click();
    await expect(page.getByTestId('save-done')).toContainText('Saved to');
    await openMenu(page);
    await page.getByTestId('logout').click();
    await expect(page.getByTestId('login-button')).toBeVisible();
    await page.goto('/');
  };
  await save('coachA', 'Falcons corner', 'team');
  await save('coachA', 'Falcons draft', 'private');
  await save('coachB', 'Owls press', 'team');
  await save('coachB', 'Owls draft', 'private');
  await signIn(page, 'admin');
  const sawLibrary = () => page.evaluate(() => (window as unknown as { __sawLibrary?: boolean }).__sawLibrary === true);
  await page.addInitScript(() => {
    const flag = () => {
      if (document.querySelector('[data-testid="library-page"], [data-testid="tactic-stage"]')) (window as unknown as { __sawLibrary?: boolean }).__sawLibrary = true;
    };
    new MutationObserver(flag).observe(document, { subtree: true, childList: true });
  });

  // 1-2. The whole console and the menu in the Admin view: no content, no count of it, no link to it.
  await menuGo(page, 'Admin');
  await expect(page.getByTestId('admin-page')).toBeVisible();
  await expect(page.getByTestId('admin-teams')).toBeVisible();
  const text = await page.getByTestId('admin-page').innerText();
  // (The banner names the words "tactics, drafts or comments" to say that the Admin cannot see them; what must not appear is any of the content or a count.)
  for (const title of ['Falcons corner', 'Falcons draft', 'Owls press', 'Owls draft']) expect(text, title).not.toContain(title);
  expect(text).not.toMatch(/\d+\s+(tactics?|drafts?|comments?|photos?|stickers?|roster)/i);
  expect(await page.locator('main a[href^="/tactics"], main a[href*="/tactics/"]').count()).toBe(0);
  await expect(page.getByTestId('team-enter')).toHaveCount(1); // only Falcons
  await openMenu(page);
  await expect(menuLink(page, 'My tactics')).toHaveCount(0);
  await expect(menuLink(page, 'Team tactics')).toHaveCount(0);
  await closeMenu(page);
  // 3. A team he is not a member of: the team page address gives the "no access" modal (AC 8), not a redirect.
  await page.goto(`/teams/${owls}`);
  await expect(page.getByTestId('admin-no-access')).toBeVisible();
  await expect(page).toHaveURL(new RegExp(`/teams/${owls}$`));
  // 4. The two addresses in the Admin view: typed, reloaded and by the in-app history; they end in the console.
  for (const path of ['/tactics', '/tactics/team']) {
    await page.goto(path);
    await expect(page.getByTestId('admin-page')).toBeVisible();
    await expect(page).toHaveURL(/\/admin$/);
    await expect(page.getByTestId('library-page')).toHaveCount(0);
    expect(await sawLibrary(), `${path}: no flash of the page`).toBe(false);
    await page.reload();
    await expect(page.getByTestId('admin-page')).toBeVisible();
  }
  // 5. In the team view both open; after the way back they are redirected again.
  await page.locator(`[data-team-name="${FALCONS}"]`).getByTestId('team-enter').click();
  await expect(page.getByTestId('library-page')).toBeVisible();
  await expect(page.getByTestId('library-list')).toBeVisible();
  for (const [path, title] of [['/tactics', 'My tactics'], ['/tactics/team', 'Team tactics']] as const) {
    await page.goto(path);
    await expect(page.getByRole('heading', { level: 1, name: title })).toBeVisible();
    await expect(page).toHaveURL(new RegExp(`${path}$`));
  }
  await page.goto('/tactics/team');
  await expect(page.locator('main')).toContainText('Falcons corner');
  await expect(page.locator('main')).not.toContainText('Owls press');
  await backToAdmin(page);
  await expect(page.getByTestId('admin-page')).toBeVisible();
  for (const path of ['/tactics', '/tactics/team']) {
    await page.goto(path);
    await expect(page.getByTestId('admin-page')).toBeVisible();
    await expect(page).toHaveURL(/\/admin$/);
  }
  // A tactic opened by its own address is not part of the redirect (AC 16 names the two pages only): it opens by the member's right, and the view
  // follows the content: no page of the Admin view shows team content, so the header and the menu say "Falcons" (decision recorded in the task).
  const mine = (await call(page, 'admin', 'tactics.list', { teamId: falcons })).value as unknown as { id: string; title: string }[] | undefined;
  const corner = mine?.find((t) => t.title === 'Falcons corner');
  expect(corner).toBeTruthy();
  await expect(chip(page)).toHaveAttribute('aria-label', 'View: Admin. Change view');
  await page.goto(`/tactics/${corner!.id}`);
  await expect(page.getByTestId('tactic-stage')).toBeVisible();
  await expect(chip(page)).toHaveAttribute('aria-label', `View: ${FALCONS}. Change view`);
  // (The team admins who made the content were signed in on this device too, so the Admin's own key is read.)
  const adminUid = (await call(page, 'admin', 'session.get')).value!.uid!;
  expect(await page.evaluate((u) => localStorage.getItem(`futsal.view.${u}`), adminUid)).toBe(`team:${falcons}`);
  await openMenu(page);
  await expect(menuLink(page, 'Team tactics')).toBeVisible();
  await expect(menuLink(page, 'Admin')).toHaveCount(0);
  await expect(page.getByTestId('view-back-admin')).toBeVisible(); // STORY-152 AC 5 (moved: it asserted the absence until the way back was in the menu)
  await closeMenu(page);
  // The sheet keeps its own way back (STORY-143 AC 3, unchanged).
  await openViewSheet(page);
  await expect(page.getByTestId('switch-back-admin')).toBeVisible();
  await page.keyboard.press('Escape');
  await expectNoIds(page);
});

test('TC-STORY-143-07 AC6 the team view keeps the rights of the role; the switcher has no promotion shortcut; the self-promotion is still confirmed and audited', async ({ page }) => {
  const { falcons } = await adminPlayerOfFalcons(page);
  await enterFalconsFromConsole(page);
  await page.getByTestId('library-team-page').click();
  await expect(page.getByTestId('my-role')).toHaveText('You: Player');
  await expect(page.getByTestId('invite-panel')).toHaveCount(0);
  await expect(page.getByRole('button', { name: /Make .* team admin|promote|Make myself/i })).toHaveCount(0);
  await openViewSheet(page);
  await expect(page.getByRole('dialog', { name: 'Your views' }).getByRole('button', { name: /team admin|promote|Make myself/i })).toHaveCount(0);
  await page.keyboard.press('Escape');
  await openMenu(page);
  await expect(page.getByTestId('side-menu').getByText(/promote|make myself/i)).toHaveCount(0);
  await closeMenu(page);
  await backToAdmin(page);
  // The one way to promote himself is the console's own control, with its confirmation notice.
  await page.getByRole('button', { name: `Manage ${FALCONS}` }).click();
  await page.getByRole('button', { name: 'Make myself team admin' }).click();
  const notice = page.getByRole('dialog', { name: `Make yourself team admin of ${FALCONS}?` });
  await expect(notice).toContainText('This bypasses the Admin');
  await notice.getByTestId('self-promote-dialog-confirm').click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  // After it the team-admin controls appear in the team view.
  await page.locator(`[data-team-name="${FALCONS}"]`).getByTestId('team-enter').click();
  await page.getByTestId('library-team-page').click();
  await expect(page.getByTestId('my-role')).toHaveText('You: Team admin');
  await expect(page.getByTestId('invite-panel')).toBeVisible();
  // The audit is visible to the team admin of the team.
  const audit = await call(page, 'coachA', 'audit.list', { teamId: falcons });
  expect(audit.ok).toBe(true);
  expect(JSON.stringify(audit.value)).toMatch(/"op":"promote"[^}]*"selfPromotion":true/);
  // ...and the team admin's own screen names who did it, when and in which team.
  await openMenu(page);
  await page.getByTestId('logout').click();
  await signIn(page, 'coachA');
  await page.goto(`/teams/${falcons}`);
  await expect(page.getByTestId('promotion-history').getByTestId('audit-row')).toHaveCount(1);
  await expect(page.getByTestId('promotion-history')).toContainText('Avery Admin made themselves team admin');
});

for (const lang of ['en', 'ru', 'uk'] as const) {
  for (const [width, height] of [[360, 640], [390, 844], [768, 1024], [1280, 720]] as const) {
    test(`TC-STORY-143-08 TC-STORY-143-09 AC12 AC13 ${lang} ${width}px: header, sheet, console card and team view fit with a 40-character team name; 44 px targets; bottom sheet on a phone`, async ({ page }) => {
      test.skip(lang !== 'en' && width !== 360 && width !== 1280, 'RU and UK are checked at the narrowest and the widest layout');
      await page.setViewportSize({ width, height });
      await ready(page);
      const made = await call(page, 'admin', 'teams.create', {}, { name: LONG });
      expect(made.ok).toBe(true);
      await join(page, made.value!.id!, 'coachA', 'teamAdmin', 'admin');
      await join(page, made.value!.id!, 'admin', 'player', 'coachA');
      await signIn(page, 'admin');
      if (lang !== 'en') {
        await page.evaluate((l) => localStorage.setItem('futsal.settings', JSON.stringify({ language: l })), lang);
        await page.goto('/');
        await expect(page.locator('html')).toHaveAttribute('lang', lang);
        await expect(signedInMarker(page)).toBeVisible();
      }
      const fits = async (what: string) => {
        expect((await pageFits(page)).h, `${what}: sideways scroll`).toBeLessThanOrEqual(0);
        expect(await smallTargets(page), `${what}: small targets`).toEqual([]);
      };
      await fits('board header');
      await openViewSheet(page);
      const sheet = page.locator('[data-testid="team-switcher"]');
      await expect(sheet).toBeVisible();
      await fits('sheet');
      expect(await clippedIn(page, '[data-testid="team-switcher"]'), 'sheet text').toEqual([]);
      const box = (await sheet.boundingBox())!;
      if (width <= 599) {
        expect(Math.round(box.y + box.height), 'bottom sheet touches the bottom edge').toBeGreaterThanOrEqual(height - 2);
        expect(Math.round(box.width)).toBeGreaterThanOrEqual(width - 2);
      }
      await page.keyboard.press('Escape');
      if (lang === 'en') await menuGo(page, 'Admin');
      else await page.goto('/admin');
      await expect(page.getByTestId('admin-page')).toBeVisible();
      await fits('console');
      const card = page.locator(`[data-team-name="${LONG}"]`);
      expect(await clippedIn(page, `[data-team-name="${LONG}"]`), 'card text').toEqual([]);
      // Reachable by keyboard and not clipped.
      const enter = card.getByTestId('team-enter');
      for (let i = 0; i < 60; i++) {
        if (await enter.evaluate((e) => e === document.activeElement)) break;
        await page.keyboard.press('Tab');
      }
      await expect(enter).toBeFocused();
      const eb = (await enter.boundingBox())!;
      expect(eb.x).toBeGreaterThanOrEqual(0);
      expect(eb.x + eb.width).toBeLessThanOrEqual(width);
      expect(eb.height).toBeGreaterThanOrEqual(43.5);
      await page.keyboard.press('Enter');
      await expect(page.getByTestId('library-page')).toBeVisible();
      await fits('team view');
      await openMenu(page);
      await fits('team view menu');
    });
  }
}

test('TC-STORY-143-09 AC13 the view texts are in English, Russian and Ukrainian, and the words are the agreed ones', async ({ page }) => {
  const words: Record<string, { enter: string; back: string; chip: string; announce: string }> = {
    ru: { enter: 'Войти в команду', back: 'Назад в режим администратора', chip: 'Режим: Администратор. Сменить режим', announce: 'Режим команды: Synthetic Falcons' },
    uk: { enter: 'Увійти до команди', back: 'Назад у режим адміністратора', chip: 'Режим: Адміністратор. Змінити режим', announce: 'Режим команди: Synthetic Falcons' },
  };
  await adminPlayerOfFalcons(page);
  for (const lang of ['ru', 'uk'] as const) {
    await page.evaluate((l) => localStorage.setItem('futsal.settings', JSON.stringify({ language: l })), lang);
    await page.goto('/admin');
    await expect(page.locator('html')).toHaveAttribute('lang', lang);
    await expect(page.getByTestId('view-control')).toHaveAttribute('aria-label', words[lang]!.chip);
    await expect(page.getByTestId('team-enter')).toHaveText(words[lang]!.enter);
    await page.getByTestId('team-enter').click();
    await expect(page.getByTestId('view-live')).toHaveText(words[lang]!.announce);
    await openViewSheet(page);
    await expect(page.getByTestId('switch-back-admin')).toHaveText(words[lang]!.back);
    await page.getByTestId('switch-back-admin').click();
    await expect(page.getByTestId('admin-page')).toBeVisible();
  }
});

test('TC-STORY-143-10 AC14 AC15 a guest has no view control and no backend request; a view change does not touch the theme', async ({ page, requests }) => {
  await page.goto('/');
  await expect(page.getByTestId('board')).toBeVisible();
  await expect(page.getByTestId('login-button')).toBeVisible();
  for (const id of ['view-control', 'view-live', 'teams-settled', 'view-back-admin', 'team-enter']) await expect(page.getByTestId(id)).toHaveCount(0);
  expect(await page.evaluate(() => (window as unknown as { __futsalFake?: unknown }).__futsalFake)).toBeUndefined(); // no account code, so no backend client at all
  expect(requests.filter((p) => ACCOUNT_CHUNK.test(p))).toEqual([]);

  // Signed in: the theme is a viewer preference; the switch changes none of it and the switcher itself asks the backend for nothing.
  await adminPlayerOfFalcons(page);
  await page.evaluate(() => localStorage.setItem('futsal.settings', JSON.stringify({ theme: 'blue' })));
  await page.reload();
  await expect(page.locator('.app')).toHaveAttribute('data-theme', 'blue');
  const settings = await page.evaluate(() => localStorage.getItem('futsal.settings'));
  const count = () => page.evaluate(() => (window as unknown as { __futsalFake: { requestCount(): number } }).__futsalFake.requestCount());
  await page.waitForFunction(() => (window as unknown as { __futsalFake?: unknown }).__futsalFake);
  await expect(chip(page)).toBeVisible();
  const before = await count();
  await openViewSheet(page); // opening and closing the sheet reads what is loaded
  await expect(page.getByRole('dialog', { name: 'Your views' })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  expect(await count()).toBe(before);
  await openViewSheet(page);
  await page.getByRole('radio', { name: new RegExp(FALCONS) }).click();
  await expect(page.getByTestId('library-page')).toBeVisible();
  await page.getByTestId('back-to-board').click();
  await expect(page.locator('.app')).toHaveAttribute('data-theme', 'blue');
  expect(await page.evaluate(() => localStorage.getItem('futsal.settings'))).toBe(settings);

  // A person who is not Admin changes his team on the board: nothing is asked of the backend by the switch itself (the lists it reads are loaded).
  await openMenu(page);
  await page.getByTestId('logout').click();
  await join(page, await teamOf(page, 'coachA'), 'playerB1');
  await signIn(page, 'playerB1');
  await expect(chip(page)).toBeVisible();
  // The login has loaded its lists when two samples of the request counter, taken apart, are the same.
  let prev = -1;
  await expect
    .poll(async () => {
      const now = await count();
      const same = now === prev;
      prev = now;
      return same;
    }, { intervals: [150, 150, 150, 150], timeout: 10_000 })
    .toBe(true);
  const quiet = prev;
  await openViewSheet(page);
  await page.getByRole('radio', { name: new RegExp(FALCONS) }).click();
  await expect(chip(page)).toHaveAttribute('aria-label', `View: ${FALCONS}. Change view`);
  expect(await count()).toBe(quiet);
  expect(await page.evaluate(() => localStorage.getItem('futsal.settings'))).toBe(settings);
});

test('TC-STORY-143-11 AC11 the browser Back brings back the page, its view and the stored choice; an unavailable team falls back to the default', async ({ page }) => {
  const { falcons, owls } = await adminPlayerOfFalcons(page);
  await join(page, owls, 'admin', 'player', 'coachB');
  const live = page.getByTestId('view-live');
  const viewOf = async () => (await prefs(page)).view?.value;
  // 1. Admin to the team and back: nothing of the old view stays, the heading has focus, the live region says the view.
  await menuGo(page, 'Admin');
  await expect(page.getByRole('heading', { level: 1, name: 'Admin' })).toBeFocused();
  await page.locator(`[data-team-name="${FALCONS}"]`).getByTestId('team-enter').click();
  await expect(page.getByTestId('library-page')).toBeVisible();
  await expect(page.getByTestId('admin-page')).toHaveCount(0);
  await expect(page.getByRole('heading', { level: 1, name: 'Team tactics' })).toBeFocused();
  await expect(live).toHaveText(`Team view: ${FALCONS}`);
  await backToAdmin(page);
  await expect(page.getByTestId('admin-page')).toBeVisible();
  await expect(page.getByTestId('library-page')).toHaveCount(0);
  await expect(page.getByRole('heading', { level: 1, name: 'Admin' })).toBeFocused();
  await expect(live).toHaveText('Admin view');
  expect(await viewOf()).toBe('admin');
  // 2. Back: the team page opens, its view is the current one and the stored one, and it survives a reload.
  await page.goBack();
  await expect(page.getByTestId('library-page')).toBeVisible();
  await expect(chip(page)).toHaveAttribute('aria-label', `View: ${FALCONS}. Change view`);
  expect(await viewOf()).toBe(`team:${falcons}`);
  await openMenu(page);
  await expect(menuLink(page, 'Team tactics')).toBeVisible();
  await closeMenu(page);
  await page.reload();
  await expect(page.getByTestId('library-page')).toBeVisible();
  await expect(chip(page)).toHaveAttribute('aria-label', `View: ${FALCONS}. Change view`);
  await page.goBack();
  await expect(page.getByTestId('admin-page')).toBeVisible();
  await expect(chip(page)).toHaveAttribute('aria-label', 'View: Admin. Change view');
  expect(await viewOf()).toBe('admin');
  await page.goForward();
  await expect(page.getByTestId('library-page')).toBeVisible();
  expect(await viewOf()).toBe(`team:${falcons}`);

  // 3. A history entry in the view of Owls; Owls is deleted; Back to that entry: the default view, no error, no name of Owls anywhere.
  await openViewSheet(page);
  await page.getByRole('radio', { name: new RegExp(OWLS) }).click();
  await expect(chip(page)).toHaveAttribute('aria-label', `View: ${OWLS}. Change view`);
  await openMenu(page);
  await menuLink(page, 'Profile').click();
  await expect(page.getByTestId('profile-page')).toBeVisible();
  expect((await call(page, 'admin', 'teams.delete', { teamId: owls }, { confirmName: OWLS })).ok).toBe(true);
  // The deletion has reached this page when its header no longer names Owls (the view it stood in is not his any more).
  await expect(chip(page)).toHaveAttribute('aria-label', 'View: Admin. Change view');
  await page.goBack();
  await expect(page.getByTestId('admin-page')).toBeVisible(); // the entry was the Owls team tactics: no such team, so the Admin default, and the address is not available in it
  await expect(chip(page)).toHaveAttribute('aria-label', 'View: Admin. Change view');
  await expect(live).toHaveText('Admin view');
  expect(await everything(page)).not.toContain(OWLS);
  expect(await viewOf()).toBe('admin'); // the stale value is not kept as current
});

test('TC-STORY-143-11 AC11 part 4: a non-Admin whose view of the history entry is lost lands in the view of his active team', async ({ page }) => {
  await ready(page);
  const falcons = await teamOf(page, 'coachA');
  const owls = await teamOf(page, 'coachB');
  await join(page, falcons, 'playerB1');
  await signIn(page, 'playerB1');
  await expect(chip(page)).toHaveAttribute('aria-label', `View: ${OWLS}. Change view`);
  await openMenu(page);
  await menuLink(page, 'Team tactics').click();
  await expect(page.getByTestId('library-page')).toBeVisible();
  await openViewSheet(page);
  await page.getByRole('radio', { name: new RegExp(FALCONS) }).click();
  await expect(chip(page)).toHaveAttribute('aria-label', `View: ${FALCONS}. Change view`);
  await openMenu(page);
  await menuLink(page, 'Profile').click();
  await expect(page.getByTestId('profile-page')).toBeVisible();
  const uid = (await call(page, 'playerB1', 'session.get')).value!.uid!;
  expect((await call(page, 'coachA', 'members.remove', { teamId: falcons, uid })).ok).toBe(true);
  // The removal has reached this page when he has one team left and so no switcher.
  await expect(page.getByTestId('teams-settled')).toBeAttached();
  await expect(chip(page)).toHaveCount(0);
  await page.goBack();
  await expect(page.getByTestId('library-page')).toBeVisible();
  await expect(page.getByTestId('library-team')).toHaveText(`Team: ${OWLS}`);
  expect(await everything(page)).not.toContain(FALCONS);
  expect((await prefs(page)).view?.value).toBe(`team:${owls}`);
});

test('TC-STORY-143-11 AC11 pressing the view that is already open changes nothing: no new entry, and Back after the Admin view returns to the team page', async ({ page }) => {
  const { falcons } = await adminPlayerOfFalcons(page);
  await enterFalconsFromConsole(page);
  const stamp = () => page.evaluate(() => (window.history.state as { fv?: string } | null)?.fv ?? null);
  await expect.poll(stamp).toBe(`team:${falcons}`);
  const before = await page.evaluate(() => window.history.length);
  const url = page.url();
  // 1. The current view in the sheet: the sheet closes, the page, the entry and its stamp stay as they were.
  await openViewSheet(page);
  await page.getByRole('radio', { name: new RegExp(FALCONS) }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(chip(page)).toBeFocused(); // nothing moved, so focus is back where it was pressed
  expect(page.url()).toBe(url);
  expect(await page.evaluate(() => window.history.length)).toBe(before);
  expect(await stamp()).toBe(`team:${falcons}`);
  // 2. To the Admin view and Back: the team page of the team view, not a wrong entry.
  await backToAdmin(page);
  await expect(page.getByTestId('admin-page')).toBeVisible();
  await expect(chip(page)).toHaveAttribute('aria-label', 'View: Admin. Change view');
  await page.goBack();
  await expect(page.getByTestId('library-page')).toBeVisible();
  await expect(page).toHaveURL(/\/tactics\/team$/);
  await expect(chip(page)).toHaveAttribute('aria-label', `View: ${FALCONS}. Change view`);
  expect((await prefs(page)).view?.value).toBe(`team:${falcons}`);
  // 3. The same from the Admin view: its own entry again does not stack a copy.
  await backToAdmin(page);
  await expect(page.getByTestId('admin-page')).toBeVisible();
  const inAdmin = await page.evaluate(() => window.history.length);
  await openViewSheet(page);
  await page.getByTestId('switch-admin').click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  expect(await page.evaluate(() => window.history.length)).toBe(inAdmin);
  expect(await stamp()).toBe('admin');
});

test('TC-STORY-143-11 AC10 the header chip does not disappear while a switch rebuilds the page, and focus does not fall to the account control', async ({ page }) => {
  await adminPlayerOfFalcons(page);
  await menuGo(page, 'Admin');
  await expect(chip(page)).toBeVisible();
  // Every change of the header from here on is looked at: the chip must be there each time.
  await page.evaluate(() => {
    const w = window as unknown as { __chipGone: number; __focusOnAccount: number };
    w.__chipGone = 0;
    w.__focusOnAccount = 0;
    new MutationObserver(() => {
      if (!document.querySelector('[data-testid="view-control"]')) w.__chipGone += 1;
      if (document.activeElement?.matches('[data-account-control]')) w.__focusOnAccount += 1;
    }).observe(document.body, { subtree: true, childList: true, attributes: true });
  });
  await page.locator(`[data-team-name="${FALCONS}"]`).getByTestId('team-enter').click();
  await expect(page.getByRole('heading', { level: 1, name: 'Team tactics' })).toBeFocused();
  await expect(page.getByTestId('library-list').or(page.getByTestId('library-empty'))).toBeVisible();
  await openViewSheet(page);
  await page.getByTestId('switch-admin').click();
  await expect(page.getByRole('heading', { level: 1, name: 'Admin' })).toBeFocused();
  await expect(page.getByTestId('admin-teams')).toBeVisible();
  const seen = await page.evaluate(() => ({ gone: (window as unknown as { __chipGone: number }).__chipGone, onAccount: (window as unknown as { __focusOnAccount: number }).__focusOnAccount }));
  expect(seen.gone).toBe(0);
  expect(seen.onAccount).toBe(0);
});

test('TC-STORY-143-04 AC9 logout keeps the view and the active team for the next login; deleting the account removes both from this device', async ({ page }) => {
  await ready(page);
  const falcons = await teamOf(page, 'coachA');
  await join(page, falcons, 'playerB1');
  await signIn(page, 'playerB1');
  await openViewSheet(page);
  await page.getByRole('radio', { name: new RegExp(FALCONS) }).click();
  await expect(chip(page)).toHaveAttribute('aria-label', `View: ${FALCONS}. Change view`);
  await expect.poll(async () => (await prefs(page)).view?.value).toBe(`team:${falcons}`);
  expect((await prefs(page)).active?.value).toBe(falcons);
  // Logout: the choice stays for the next login on this device (AC 9).
  await openMenu(page);
  await page.getByTestId('logout').click();
  await expect(page.getByTestId('login-button')).toBeVisible();
  const kept = await prefs(page);
  expect(kept.view?.value).toBe(`team:${falcons}`);
  expect(kept.active?.value).toBe(falcons);
  await signIn(page, 'playerB1');
  await expect(chip(page)).toHaveAttribute('aria-label', `View: ${FALCONS}. Change view`);
  // Deleting the account: nothing of it is left under its id.
  await menuGo(page, 'Profile');
  await page.getByTestId('delete-account-open').click();
  await page.getByLabel('Type DELETE in capital Latin letters to confirm').fill('DELETE');
  await page.getByTestId('delete-account-confirm').click();
  await expect(page.getByTestId('account-deleted')).toBeVisible();
  const left = await prefs(page);
  expect(left.view).toBeNull();
  expect(left.active).toBeNull();
});
