import type { Page } from '@playwright/test';
import { ACCOUNT_CHUNK, expect, freshLinkPath, loginAs, logout, openLinkAs, openTeam, test } from './fixtures';

/**
 * BUG-002: the account menu closes when the person presses outside it, on Escape from anywhere, and gives focus back to the avatar. Every case
 * runs in Chromium and WebKit (the project list of the phase 2 config); WebKit is the one that matters most, because Safari does not focus a
 * button that is clicked, so the menu never had focus to lose. Synthetic people only.
 */
const FALCONS = 'Synthetic Falcons';

const avatar = (page: Page) => page.getByTestId('account-button');
const menu = (page: Page) => page.getByTestId('account-menu');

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
  await expect(page.getByTestId('team-chip')).toBeVisible();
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

test('TC-BUG-002-01 AC1 a mouse click outside the menu closes it: the header, the board, and a library page', async ({ page }) => {
  await twoTeamsPlayer(page);
  await openByClick(page);
  await page.locator('.topbar h1').click(); // an empty part of the header
  await expectClosed(page);
  await openByClick(page);
  await page.getByTestId('board').click({ position: { x: 4, y: 4 } });
  await expectClosed(page);
  await page.goto('/tactics');
  await expect(page.getByRole('heading', { level: 1, name: 'My tactics' })).toBeVisible();
  await openByClick(page);
  await page.getByRole('main').click({ position: { x: 4, y: 4 } });
  await expectClosed(page);
});

test('TC-BUG-002-03 AC3 Escape closes the menu wherever focus is, and the avatar button has focus afterwards', async ({ page }) => {
  await twoTeamsPlayer(page);
  const url = page.url();
  // 2. After a mouse click (in Safari the button is not focused by it).
  await openByClick(page);
  await page.keyboard.press('Escape');
  await expectClosed(page);
  await expect(avatar(page)).toBeFocused();
  // 3. Focus inside an item.
  await openByClick(page);
  await avatar(page).focus();
  await page.keyboard.press('ArrowDown');
  await expect(menu(page).getByRole('link').first()).toBeFocused();
  await page.keyboard.press('Escape');
  await expectClosed(page);
  await expect(avatar(page)).toBeFocused();
  // 4. A click on a part of the menu that cannot take focus (its name line): the menu stays open, Escape then closes it.
  await openByClick(page);
  await menu(page).locator('.p2-menu-name').click();
  await expect(menu(page)).toBeVisible();
  await page.keyboard.press('Escape');
  await expectClosed(page);
  await expect(avatar(page)).toBeFocused();
  expect(page.url()).toBe(url);
});

test('TC-BUG-002-04 AC4 the avatar button toggles: a second click closes the menu and it stays closed', async ({ page }) => {
  await twoTeamsPlayer(page);
  await openByClick(page);
  // Every value the toggle takes from here on is recorded, so a close that is followed by a reopen cannot pass unseen.
  await page.evaluate(() => {
    const w = window as unknown as { __expanded: string[] };
    w.__expanded = [];
    const el = document.querySelector('[data-testid="account-button"]')!;
    new MutationObserver(() => w.__expanded.push(el.getAttribute('aria-expanded') ?? '')).observe(el, { attributes: true, attributeFilter: ['aria-expanded'] });
  });
  await avatar(page).click();
  await expectClosed(page);
  // Let every frame and zero-delay timer of the page run (the menu's own deferred callbacks are such timers), then read the record.
  await page.evaluate(() => new Promise<void>((done) => requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(done, 0)))));
  expect(await page.evaluate(() => (window as unknown as { __expanded: string[] }).__expanded)).toEqual(['false']);
  await avatar(page).click();
  await expect(avatar(page)).toHaveAttribute('aria-expanded', 'true');
});

test('TC-BUG-002-05 AC5 the press that closes the menu is not swallowed, and focus is not lost with the removed list', async ({ page }) => {
  await page.goto('/');
  await loginAs(page, 'admin');
  await expect(avatar(page)).toBeVisible();
  // 1. A press on a piece selects it.
  await openByClick(page);
  const piece = page.locator('[data-piece="s1-2"]');
  await expect(piece).toHaveAttribute('aria-pressed', 'false');
  await piece.click();
  await expectClosed(page);
  await expect(piece).toHaveAttribute('aria-pressed', 'true');
  // 2. Focus was inside the menu, the press lands on nothing that takes focus: focus is on the avatar, not on the page.
  await openByClick(page);
  await avatar(page).focus();
  await page.keyboard.press('ArrowDown');
  await expect(menu(page).getByRole('link').first()).toBeFocused();
  await page.locator('.topbar h1').click();
  await expectClosed(page);
  await expect.poll(() => page.evaluate(() => document.activeElement?.getAttribute('data-testid'))).toBe('account-button');
  // 3. A press on a control that takes focus does what it is meant to do: Settings opens.
  await openByClick(page);
  await page.getByTestId('open-settings').click();
  await expect(page.getByTestId('settings')).toBeVisible();
  await expectClosed(page);
});

test('TC-BUG-002-08 AC3 (extra case, not in the task table at first) Escape belongs to the dialog on top: Settings opened while the menu is open is closed by Escape, and Escape is not swallowed', async ({ page }) => {
  await page.goto('/');
  await loginAs(page, 'admin');
  await expect(avatar(page)).toBeVisible();
  await openByClick(page);
  // Settings is opened without a press: the menu may still be open behind it (focus moving into the dialog closes it in most browsers).
  await page.evaluate(() => document.querySelector<HTMLElement>('[data-testid="open-settings"]')!.click());
  const settings = page.getByTestId('settings');
  await expect(settings).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(settings).toHaveCount(0);
  await expect(page.getByTestId('open-settings')).toBeFocused();
});

test.describe('touch at 360x640', () => {
  test.use({ viewport: { width: 360, height: 640 }, hasTouch: true });

  test('TC-BUG-002-02 AC2 a tap outside the menu closes it: the board, a piece, and a library page; nothing moves and nothing scrolls sideways', async ({ page }) => {
    await twoTeamsPlayer(page);
    const tapOpen = async (): Promise<void> => {
      await avatar(page).tap();
      await expect(avatar(page)).toHaveAttribute('aria-expanded', 'true');
      await expect(menu(page)).toBeVisible();
    };
    // 1. A tap on an empty part of the board.
    await tapOpen();
    await page.getByTestId('board').tap({ position: { x: 4, y: 4 } });
    await expectClosed(page);
    // 2. A tap directly on a piece: the menu closes and the tap is not swallowed (the piece is selected), and the piece did not move.
    const piece = page.locator('[data-piece="s1-2"]');
    const before = await piece.boundingBox();
    await tapOpen();
    await piece.tap();
    await expectClosed(page);
    await expect(piece).toHaveAttribute('aria-pressed', 'true');
    const after = await piece.boundingBox();
    expect(Math.round(after!.x)).toBe(Math.round(before!.x));
    expect(Math.round(after!.y)).toBe(Math.round(before!.y));
    // 3. A library page: a tap on the page body.
    await page.goto('/tactics');
    await expect(page.getByRole('heading', { level: 1, name: 'My tactics' })).toBeVisible();
    await tapOpen();
    await page.getByRole('main').tap({ position: { x: 4, y: 4 } });
    await expectClosed(page);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
  });
});

test('TC-BUG-002-06 AC6 the keyboard flows are unchanged: Enter opens, the arrow keys walk the items, Tab out closes, an item click navigates, Log out signs out', async ({ page }) => {
  // The full sequence also lives in a11y.spec.ts ("AC-S084-1 the account menu works from the keyboard"), which is not changed; this case adds the
  // item click and Log out, and runs the walk again so the two are asserted together.
  await page.goto('/');
  await loginAs(page, 'playerA1');
  await avatar(page).focus();
  await page.keyboard.press('Enter');
  await expect(avatar(page)).toHaveAttribute('aria-expanded', 'true');
  for (const name of ['My tactics', 'Team tactics', 'Teams', 'Profile']) {
    await page.keyboard.press('ArrowDown');
    await expect(menu(page).getByRole('link', { name, exact: true })).toBeFocused();
  }
  await page.keyboard.press('ArrowDown');
  await expect(page.getByTestId('logout')).toBeFocused();
  await page.keyboard.press('ArrowUp');
  await expect(menu(page).getByRole('link', { name: 'Profile', exact: true })).toBeFocused();
  await page.keyboard.press('Escape');
  await expectClosed(page);
  await expect(avatar(page)).toBeFocused();
  await page.keyboard.press('Enter');
  for (let i = 0; i < 8; i++) await page.keyboard.press('Tab'); // through the menu and out of it
  await expectClosed(page);
  // An item click navigates and the menu is closed.
  await openByClick(page);
  await menu(page).getByRole('link', { name: 'Profile', exact: true }).click();
  await expect(page.getByTestId('profile-page')).toBeVisible();
  await expectClosed(page);
  // Log out signs out and returns to the board with a login button.
  await openByClick(page);
  await page.getByTestId('logout').click();
  await expect(page.getByTestId('login-button')).toBeVisible();
  await expect(page).toHaveURL(/\/$/);
});

test('TC-BUG-002-07 AC7 the team sheet and Settings close by scrim and Escape and return focus to the chip and the gear; the menu is closed first', async ({ page }) => {
  await twoTeamsPlayer(page);
  const chip = page.getByTestId('team-chip');
  const gear = page.getByTestId('open-settings');
  for (const size of [{ width: 1280, height: 720 }, { width: 360, height: 640 }]) {
    await page.setViewportSize(size);
    // 1. The sheet: scrim, then Escape. In Chromium focus reaches the chip a moment after a scrim press, so it is waited for, not read at once.
    for (const how of ['scrim', 'Escape'] as const) {
      await chip.click();
      const sheet = page.getByTestId('team-switcher');
      await expect(sheet).toBeVisible();
      if (how === 'scrim') await page.locator('.scrim').click({ position: { x: 4, y: 4 } });
      else await page.keyboard.press('Escape');
      await expect(sheet).toHaveCount(0);
      await expect(chip, `${size.width}px, ${how}: focus returns to the chip, not the avatar`).toBeFocused();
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
    // 3. The menu open with a mouse click, then the chip: only the sheet is open, and after it closes the menu is not drawn.
    await openByClick(page);
    await chip.click();
    await expect(page.getByTestId('team-switcher')).toBeVisible();
    await expectClosed(page);
    await page.keyboard.press('Escape');
    await expect(page.getByTestId('team-switcher')).toHaveCount(0);
    await expectClosed(page);
    await expect(chip).toBeFocused();
  }
});

test('TC-BUG-002-07 AC8 part 4: a guest has no account menu and no backend request; the Log in button is as before', async ({ page, requests }) => {
  await page.goto('/');
  await expect(page.getByTestId('board')).toBeVisible();
  await expect(page.getByTestId('login-button')).toBeVisible();
  for (const id of ['account-button', 'account-menu', 'team-chip']) await expect(page.getByTestId(id)).toHaveCount(0);
  await page.getByTestId('board').click({ position: { x: 4, y: 4 } });
  await page.keyboard.press('Escape');
  expect(requests.filter((path) => ACCOUNT_CHUNK.test(path))).toEqual([]);
  expect(requests.filter((path) => /\/(api|v1|__\/)/.test(path))).toEqual([]);
});
