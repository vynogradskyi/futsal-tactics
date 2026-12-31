import type { Page } from '@playwright/test';
import { ACCOUNT_CHUNK, expect, freshLinkPath, loginAs, logout, openLinkAs, openTeam, signedInMarker, test } from './fixtures';

/**
 * BUG-002 on the drawer (STORY-150 moved it here from the avatar dropdown): the menu closes when the person presses outside it, on Escape from anywhere,
 * and gives focus back to the menu button. Every case runs in Chromium and WebKit (the project list of the phase 2 config); WebKit is the one that matters
 * most, because Safari does not focus a button that is clicked, so the drawer never had focus to lose. Synthetic people only.
 *
 * What the drawer changes against the old dropdown, and so what these cases say differently: the drawer is MODAL (a scrim, the page behind is inert), so
 * "outside" is the scrim and a press on it is consumed by the close (a piece behind it is not selected); the menu button cannot be pressed a second time
 * while it is open, so the toggle case closes with the close button; Tab stays inside instead of closing it.
 */
const FALCONS = 'Synthetic Falcons';

const avatar = (page: Page) => page.getByTestId('menu-button');
const menu = (page: Page) => page.getByTestId('menu-drawer');

test.use({ viewport: { width: 360, height: 640 } });

/** A press outside the drawer: on the scrim, to the right of it. */
const pressOutside = (page: Page) => page.getByTestId('menu-scrim').click({ position: { x: 350, y: 300 } });

/** Gus (Owls) is invited to Falcons as well, so he is a Player of two teams and the team chip is drawn. Ends on the board. */
async function twoTeamsPlayer(page: Page): Promise<void> {
  await page.goto('/');
  await loginAs(page, 'coachA');
  await openTeam(page, FALCONS);
  await page.getByTestId('invite-create').click();
  const link = await freshLinkPath(page);
  await logout(page);
  await openLinkAs(page, link, 'playerB1');
  await page.getByTestId('join-accept').click();
  await expect(page.getByTestId('view-context')).toBeVisible(); // two views now: the context line (STORY-152; the chip was the sign before)
  await page.getByTestId('back-to-board').click();
  await expect(page.getByTestId('board')).toBeVisible();
}

/** A real mouse click, not `focus()` and Enter. */
async function openByClick(page: Page): Promise<void> {
  await avatar(page).click();
  await expect(avatar(page)).toHaveAttribute('aria-expanded', 'true');
  await expect(menu(page)).toBeVisible();
}

async function expectClosed(page: Page): Promise<void> {
  await expect(avatar(page)).toHaveAttribute('aria-expanded', 'false');
  await expect(menu(page)).toHaveCount(0);
}

test('TC-BUG-002-01 AC1 a press outside the drawer closes it: on the board, and on a library page', async ({ page }) => {
  await twoTeamsPlayer(page);
  await openByClick(page);
  await pressOutside(page);
  await expectClosed(page);
  await expect(avatar(page)).toBeFocused();
  await page.goto('/tactics');
  await expect(page.getByRole('heading', { level: 1, name: 'My tactics' })).toBeVisible();
  await openByClick(page);
  await pressOutside(page);
  await expectClosed(page);
});

test('TC-BUG-002-03 AC3 Escape closes the drawer wherever focus is, and the menu button has focus afterwards', async ({ page }) => {
  await twoTeamsPlayer(page);
  const url = page.url();
  // 2. After a mouse click (in Safari the button is not focused by it).
  await openByClick(page);
  await page.keyboard.press('Escape');
  await expectClosed(page);
  await expect(avatar(page)).toBeFocused();
  // 3. Focus inside an item.
  await openByClick(page);
  await page.keyboard.press('ArrowDown');
  // Moved by STORY-152: this person has two views, so the first item the arrow reaches is the view control at the top of the menu (it was the first link).
  await expect(menu(page).getByTestId('view-control')).toBeFocused();
  await page.keyboard.press('Escape');
  await expectClosed(page);
  await expect(avatar(page)).toBeFocused();
  // 4. A click on a part of the drawer that cannot take focus (its name line): the drawer stays open, Escape then closes it.
  await openByClick(page);
  await menu(page).getByTestId('menu-user').click();
  await expect(menu(page)).toBeVisible();
  await page.keyboard.press('Escape');
  await expectClosed(page);
  await expect(avatar(page)).toBeFocused();
  expect(page.url()).toBe(url);
});

test('TC-BUG-002-04 AC4 the close button closes the drawer and it stays closed (the menu button is behind the modal drawer, so it is not pressed twice)', async ({ page }) => {
  await twoTeamsPlayer(page);
  await openByClick(page);
  // Every value the toggle takes from here on is recorded, so a close that is followed by a reopen cannot pass unseen.
  await page.evaluate(() => {
    const w = window as unknown as { __expanded: string[] };
    w.__expanded = [];
    const el = document.querySelector('[data-testid="menu-button"]')!;
    new MutationObserver(() => w.__expanded.push(el.getAttribute('aria-expanded') ?? '')).observe(el, { attributes: true, attributeFilter: ['aria-expanded'] });
  });
  await page.getByTestId('menu-close').click();
  await expectClosed(page);
  // Let every frame and zero-delay timer of the page run (the menu's own deferred callbacks are such timers), then read the record.
  await page.evaluate(() => new Promise<void>((done) => requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(done, 0)))));
  expect(await page.evaluate(() => (window as unknown as { __expanded: string[] }).__expanded)).toEqual(['false']);
  await expect(avatar(page)).toBeFocused();
  await avatar(page).click();
  await expect(avatar(page)).toHaveAttribute('aria-expanded', 'true');
});

test('TC-BUG-002-05 AC5 focus is not lost with the removed drawer, and a press on an action does what it is meant to do: Settings opens', async ({ page }) => {
  await page.goto('/');
  await loginAs(page, 'admin');
  await expect(signedInMarker(page)).toBeVisible();
  // 1. The press that closes the drawer is the scrim's own (modal: it is not passed on to the piece behind), and the page behind is inert while it is open.
  await openByClick(page);
  const piece = page.locator('[data-piece="s1-2"]');
  await expect(page.locator('#root')).toHaveAttribute('inert', '');
  await pressOutside(page);
  await expectClosed(page);
  await expect(piece).toHaveAttribute('aria-pressed', 'false');
  await expect(page.locator('#root')).not.toHaveAttribute('inert', '');
  await piece.click();
  await expect(piece).toHaveAttribute('aria-pressed', 'true');
  // 2. Focus was inside the drawer, the press lands on nothing that takes focus: focus is on the menu button, not on the page.
  await openByClick(page);
  await page.keyboard.press('ArrowDown');
  await expect(menu(page).getByRole('link').first()).toBeFocused();
  await pressOutside(page);
  await expectClosed(page);
  await expect.poll(() => page.evaluate(() => document.activeElement?.getAttribute('data-testid'))).toBe('menu-button');
  // 3. An action item does what it is meant to do: the drawer closes first, then Settings opens.
  await openByClick(page);
  await page.getByTestId('menu-settings').click();
  await expect(page.getByTestId('settings')).toBeVisible();
  await expectClosed(page);
});

test('TC-BUG-002-08 AC3 (extra case, not in the task table at first) Escape belongs to the dialog on top: Settings opened from the drawer is closed by Escape, and Escape is not swallowed', async ({ page }) => {
  await page.goto('/');
  await loginAs(page, 'admin');
  await expect(signedInMarker(page)).toBeVisible();
  await openByClick(page);
  await page.getByTestId('menu-settings').click();
  const settings = page.getByTestId('settings');
  await expect(settings).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(settings).toHaveCount(0);
  // STORY-151 AC 5, 13: focus goes back to the REAL opener, which is the menu button once the drawer had closed (it was the gear before the panel was lifted).
  await expect(page.getByTestId('menu-button')).toBeFocused();
});

test.describe('touch at 360x640', () => {
  test.use({ viewport: { width: 360, height: 640 }, hasTouch: true });

  test('TC-BUG-002-02 AC2 a tap outside the drawer closes it: the scrim over the board, and over a library page; nothing moves and nothing scrolls sideways', async ({ page }) => {
    await twoTeamsPlayer(page);
    const tapOpen = async (): Promise<void> => {
      await avatar(page).tap();
      await expect(avatar(page)).toHaveAttribute('aria-expanded', 'true');
      await expect(menu(page)).toBeVisible();
    };
    // 1. A tap on the scrim over the board (the header has settled: the context line is in it).
    const piece = page.locator('[data-piece="s1-2"]');
    await expect(page.getByTestId('view-context')).toBeVisible();
    await page.evaluate(() => new Promise<void>((r) => requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(r, 300))))); // the layout has settled
    const before = await piece.boundingBox();
    await tapOpen();
    await page.getByTestId('menu-scrim').tap({ position: { x: 350, y: 300 } });
    await expectClosed(page);
    // 2. The piece behind did not move and was not selected by the tap that closed the drawer (modal).
    await expect(piece).toHaveAttribute('aria-pressed', 'false');
    const after = await piece.boundingBox();
    expect(Math.round(after!.x)).toBe(Math.round(before!.x));
    expect(Math.round(after!.y)).toBe(Math.round(before!.y));
    // 3. A library page: a tap on the scrim.
    await page.goto('/tactics');
    await expect(page.getByRole('heading', { level: 1, name: 'My tactics' })).toBeVisible();
    await tapOpen();
    await page.getByTestId('menu-scrim').tap({ position: { x: 350, y: 300 } });
    await expectClosed(page);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
  });
});

test('TC-BUG-002-06 AC6 the keyboard flows: Enter opens, the arrow keys walk the items, Tab stays inside, an item click navigates, Log out signs out', async ({ page }) => {
  // The walk also lives in a11y.spec.ts ("AC-S084-1 the menu works from the keyboard"); this case adds the item click and Log out.
  await page.goto('/');
  await loginAs(page, 'playerA1');
  await avatar(page).focus();
  await page.keyboard.press('Enter');
  await expect(avatar(page)).toHaveAttribute('aria-expanded', 'true');
  for (const name of ['Tactic board', 'My tactics', 'Team Library', 'Team', 'Profile']) {
    await page.keyboard.press('ArrowDown');
    await expect(menu(page).getByRole('link', { name, exact: true })).toBeFocused();
  }
  await page.keyboard.press('ArrowDown');
  await expect(page.getByTestId('menu-settings')).toBeFocused();
  await page.keyboard.press('ArrowDown');
  await expect(page.getByTestId('logout')).toBeFocused();
  await page.keyboard.press('ArrowUp');
  await expect(page.getByTestId('menu-settings')).toBeFocused();
  await page.keyboard.press('Escape');
  await expectClosed(page);
  await expect(avatar(page)).toBeFocused();
  await page.keyboard.press('Enter');
  for (let i = 0; i < 12; i++) await page.keyboard.press('Tab'); // round the drawer: it is modal, focus never leaves it
  await expect(menu(page)).toBeVisible();
  // An item click navigates and the drawer is closed.
  await menu(page).getByRole('link', { name: 'Profile', exact: true }).click();
  await expect(page.getByTestId('profile-page')).toBeVisible();
  await expectClosed(page);
  // Log out signs out and returns to the board with a login button.
  await openByClick(page);
  await page.getByTestId('logout').click();
  await expect(page.getByTestId('login-button')).toBeVisible();
  await expect(page).toHaveURL(/\/$/);
});

test('TC-BUG-002-07 AC7 the sheet of views and Settings close by scrim and Escape and return focus to the view control (or the menu button when it was opened from the drawer) and the gear; the drawer is closed first', async ({ page }) => {
  // Moved by STORY-152: the control that opens the sheet is in the menu now (the chip of the header is gone). From 1024 px it is in the panel or the strip and
  // focus returns to it; below it, it is in the drawer, which closes first, and focus returns to the menu button (AC 12).
  await twoTeamsPlayer(page);
  const control = page.getByTestId('view-control');
  const gear = page.getByTestId('open-settings');
  for (const size of [{ width: 1280, height: 720 }, { width: 360, height: 640 }]) {
    await page.setViewportSize(size);
    const drawer = size.width < 1024;
    // 1. The sheet: scrim, then Escape.
    for (const how of ['scrim', 'Escape'] as const) {
      if (drawer) {
        await openByClick(page);
        await control.click();
        await expectClosed(page); // the drawer closed first
      } else await control.click();
      const sheet = page.getByTestId('team-switcher');
      await expect(sheet).toBeVisible();
      await expect(page.locator('#root')).toHaveAttribute('inert', '');
      if (how === 'scrim') await page.locator('.scrim').click({ position: { x: 4, y: 4 } });
      else await page.keyboard.press('Escape');
      await expect(sheet).toHaveCount(0);
      await expect(page.locator('#root'), `${size.width}px, ${how}: the page is live again`).not.toHaveAttribute('inert', '');
      await expect(drawer ? avatar(page) : control, `${size.width}px, ${how}: focus returns to the opener`).toBeFocused();
    }
    // 2. Settings: scrim, then Escape; focus is on the gear.
    for (const how of ['scrim', 'Escape'] as const) {
      await gear.click();
      const settings = page.getByTestId('settings');
      await expect(settings).toBeVisible();
      if (how === 'scrim') await page.locator('.scrim').click({ position: { x: 4, y: 4 } });
      else await page.keyboard.press('Escape');
      await expect(settings).toHaveCount(0);
      await expect(gear, `${size.width}px, ${how}: focus returns to the gear`).toBeFocused();
    }
  }
});

test('TC-BUG-002-07 AC8 part 4: a guest has no side menu and no backend request; the Log in button is as before', async ({ page, requests }) => {
  await page.goto('/');
  await expect(page.getByTestId('board')).toBeVisible();
  await expect(page.getByTestId('login-button')).toBeVisible();
  for (const id of ['menu-button', 'side-menu', 'menu-drawer', 'account-button', 'account-menu', 'view-control']) await expect(page.getByTestId(id)).toHaveCount(0);
  await page.getByTestId('board').click({ position: { x: 4, y: 4 } });
  await page.keyboard.press('Escape');
  expect(requests.filter((path) => ACCOUNT_CHUNK.test(path))).toEqual([]);
  expect(requests.filter((path) => /\/(api|v1|__\/)/.test(path))).toEqual([]);
});
