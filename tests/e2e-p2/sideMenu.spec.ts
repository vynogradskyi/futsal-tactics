import type { Locator, Page } from '@playwright/test';
import { config } from '../../src/core/config';
import { ACCOUNT_CHUNK, clippedIn, dragBy, expect, goInApp, menuGo, openMenu, pageFits, signIn, signedInMarker, smallTargets, test } from './fixtures';

/**
 * STORY-150, the side menu shell (fake build, synthetic people only): the panel and its strip from `menuMinWidth`, the drawer below it, the header
 * button, the items of each person, the stored collapse choice, the board columns beside the Positions panel (right slot since STORY-149), keyboard, texts and the guest.
 * Widths come from `config.layout`, never from numbers written here.
 */
const L = config.layout;
const KEY = 'futsal.menu.expanded';

type Reply = { ok: boolean; value?: Record<string, unknown> & { token?: string; teamIds?: string[] } };
const call = (page: Page, persona: string, route: string, params: Record<string, string> = {}, body: unknown = {}): Promise<Reply> =>
  page.evaluate(([p, r, pa, b]) => (window as unknown as { __futsalFake: { callAs(p: string, r: string, pa: unknown, b: unknown): Promise<Reply> } }).__futsalFake.callAs(p, r, pa, b), [persona, route, params, body] as const);

async function ready(page: Page): Promise<void> {
  await page.goto('/');
  await page.getByTestId('login-button').click();
  await page.waitForFunction(() => Boolean((window as unknown as { __futsalFake?: unknown }).__futsalFake));
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);
}

/** The Admin is a Player of Falcons, signed in, on the board. */
async function adminPlayerOfFalcons(page: Page): Promise<void> {
  await ready(page);
  const falcons = (await call(page, 'coachA', 'session.get')).value!.teamIds![0]!;
  const inv = await call(page, 'coachA', 'invitations.create', { teamId: falcons }, { role: 'player' });
  expect((await call(page, 'admin', 'invitations.accept', {}, { token: inv.value!.token })).ok).toBe(true);
  await signIn(page, 'admin');
}

/** Switch the interface language of a signed-in person (the login dialog is tested in English; the session survives the reload). */
async function inLanguage(page: Page, lang: string): Promise<void> {
  await page.evaluate((l) => localStorage.setItem('futsal.settings', JSON.stringify({ language: l })), lang);
  await page.reload();
  await expect(signedInMarker(page)).toBeVisible();
}

/** Test ids of the items of the menu, in page order (the destinations, then Settings, then Log out). */
const items = (page: Page): Promise<(string | null)[]> => page.getByTestId('side-menu').locator('[data-menu-item]').evaluateAll((els) => els.map((e) => e.getAttribute('data-testid')));
const marked = (page: Page): Promise<string[]> => page.getByTestId('side-menu').locator('[aria-current="page"]').evaluateAll((els) => els.map((e) => e.getAttribute('data-testid') ?? ''));
const lastOf = <T,>(a: readonly T[]): T | undefined => a[a.length - 1];
const chip = (page: Page): Locator => page.getByTestId('view-control');
const mainCol = async (page: Page): Promise<number> => Math.round((await page.locator('.main-col').boundingBox())!.width);
const stored = (page: Page): Promise<string | null> => page.evaluate((k) => localStorage.getItem(k), KEY);
const PLAYER = ['menu-board', 'menu-myTactics', 'menu-teamLibrary', 'menu-team', 'menu-profile'];
const TAIL = ['menu-settings', 'logout'];

test.describe('items and the current page (TC-STORY-150-01, 09, 14)', () => {
  for (const persona of ['playerA1', 'coachA']) {
    test(`TC-STORY-150-01 AC1 AC2 ${persona}: the items of a team member, in the table's order, with its labels; one Main landmark; no Public Library, no Admin entry`, async ({ page }) => {
      await page.goto('/');
      await signIn(page, persona);
      expect(await items(page)).toEqual([...PLAYER, ...TAIL]);
      const menu = page.getByTestId('side-menu');
      for (const name of ['Tactic board', 'My tactics', 'Team Library', 'Team', 'Profile']) await expect(menu.getByRole('link', { name, exact: true })).toBeVisible();
      await expect(menu.getByRole('button', { name: 'Settings', exact: true })).toBeVisible();
      await expect(menu.getByRole('button', { name: 'Log out', exact: true })).toBeVisible();
      for (const gone of ['Teams management', 'Public Library', 'Back to Admin view']) await expect(page.getByText(gone, { exact: true })).toHaveCount(0);
      await expect(page.getByRole('navigation', { name: 'Main' })).toHaveCount(1);
      await expect(page.getByTestId('app-nav')).toHaveCount(0); // the phase 1 text navigation is not drawn while the menu is
      // the avatar button and its dropdown are gone for good
      for (const id of ['account-button', 'account-menu']) await expect(page.getByTestId(id)).toHaveCount(0);
    });
  }

  test('TC-STORY-150-14 AC2 a former member has the board and Profile only; an Admin with no team has Teams management and Profile only; nothing reveals a team', async ({ page }) => {
    await page.goto('/');
    await signIn(page, 'former');
    await page.getByTestId('menu-board').click(); // he lands on the Teams page; the board has Settings in the menu
    await expect(page.getByTestId('board')).toBeVisible();
    expect(await items(page)).toEqual(['menu-board', 'menu-profile', ...TAIL]);
    for (const gone of ['Team', 'My tactics', 'Team Library']) await expect(page.getByTestId('side-menu').getByRole('link', { name: gone, exact: true })).toHaveCount(0);
    await goInApp(page, '/teams');
    await expect(page.getByTestId('no-team')).toBeVisible(); // "ask a team admin for an invitation" stays where it was
    expect(await items(page)).toEqual(['menu-board', 'menu-profile', ...TAIL]); // Settings is in the menu on every page since STORY-151 (it was the board only)
    await page.getByTestId('logout').click();
    await signIn(page, 'admin');
    expect(await items(page)).toEqual(['menu-admin', 'menu-profile', ...TAIL]);
    await expect(page.getByTestId('side-menu').getByRole('link', { name: 'Teams management', exact: true })).toBeVisible();
  });

  test('TC-STORY-150-01 AC2 the items follow the view at once when the view changes through the view control (an Admin who is a Player of a team)', async ({ page }) => {
    // Moved by STORY-152: the control is the first item of the menu (it was the chip of the header, "until STORY-152"), and in a team view the menu now carries
    // "Back to Admin view" between Settings and Log out (these two lines asserted its absence).
    await adminPlayerOfFalcons(page);
    await expect(chip(page)).toBeVisible(); // two views: the control is at the top of the menu
    await goInApp(page, '/admin');
    expect(await items(page)).toEqual(['view-control', 'menu-admin', 'menu-profile', ...TAIL]);
    await chip(page).click();
    await page.getByTestId(/^switch-(?!admin|back)/).first().click();
    await expect(page.getByTestId('library-page')).toBeVisible();
    expect(await items(page)).toEqual(['view-control', ...PLAYER, 'menu-settings', 'view-back-admin', 'logout']);
    await expect(page.getByTestId('view-back-admin')).toHaveAccessibleName('Back to Admin view');
    await page.getByTestId('view-back-admin').click();
    await expect(page.getByTestId('admin-page')).toBeVisible();
    expect(await items(page)).toEqual(['view-control', 'menu-admin', 'menu-profile', ...TAIL]);
    await chip(page).click();
    await page.getByTestId(/^switch-(?!admin|back)/).first().click();
    await page.getByTestId('view-control').click();
    await page.getByTestId('switch-back-admin').click(); // the sheet keeps its own way back (STORY-143 AC 3)
    await expect(page.getByTestId('admin-page')).toBeVisible();
    expect(await items(page)).toEqual(['view-control', 'menu-admin', 'menu-profile', ...TAIL]);
  });

  test('TC-STORY-150-01 AC3 AC14 each item opens its address and marks it with a shape, not colour alone; a tactic page and /privacy mark nothing; an address typed shows the menu with the right item', async ({ page }) => {
    await page.goto('/');
    await signIn(page, 'playerA1');
    const where: [string, string, RegExp][] = [
      ['menu-myTactics', 'menu-myTactics', /\/tactics$/],
      ['menu-teamLibrary', 'menu-teamLibrary', /\/tactics\/team$/],
      ['menu-team', 'menu-team', /\/teams\/[\w-]+$/],
      ['menu-profile', 'menu-profile', /\/profile$/],
      ['menu-board', 'menu-board', /\/$/],
    ];
    for (const [id, current, url] of where) {
      await page.getByTestId(id).click();
      await expect(page).toHaveURL(url);
      await expect.poll(() => marked(page)).toEqual([current]);
    }
    // the marker is a bar and a weight, so it does not depend on colour (N1, D4)
    const look = await page.getByTestId('menu-board').evaluate((el) => ({ bar: getComputedStyle(el, '::before').width, content: getComputedStyle(el, '::before').content, weight: Number(getComputedStyle(el).fontWeight) }));
    expect(look.bar).toBe('3px');
    expect(look.content).not.toBe('none');
    expect(look.weight).toBeGreaterThanOrEqual(600);
    expect(await page.getByTestId('menu-myTactics').evaluate((el) => getComputedStyle(el, '::before').content)).toBe('none');
    // a tactic's own page and the privacy page mark nothing; a typed address shows the menu with its item
    await page.goto('/tactics/tac_doesnotexist');
    await expect(page.getByTestId('side-menu')).toBeVisible();
    expect(await marked(page)).toEqual([]);
    await page.goto('/privacy');
    await expect(page.getByTestId('privacy-page')).toBeVisible();
    await expect(page.getByTestId('side-menu')).toBeVisible(); // the privacy page of a signed-in person has the menu
    expect(await marked(page)).toEqual([]);
    await page.goto('/profile');
    await expect.poll(() => marked(page)).toEqual(['menu-profile']);
    await page.goto('/tactics/team');
    await expect.poll(() => marked(page)).toEqual(['menu-teamLibrary']);
  });

  test('TC-STORY-150-10 AC14 the stand-alone privacy page, the invitation page and the login dialog have no menu; the redirects of STORY-143 are unchanged', async ({ page }) => {
    await page.goto('/privacy');
    await expect(page.getByTestId('privacy-page')).toBeVisible();
    for (const id of ['side-menu', 'menu-button']) await expect(page.getByTestId(id)).toHaveCount(0);
    await page.goto('/login'); // a guest: the board with the login dialog over it
    await expect(page.getByTestId('board')).toBeVisible();
    for (const id of ['side-menu', 'menu-button']) await expect(page.getByTestId(id)).toHaveCount(0);
    await page.goto('/');
    await signIn(page, 'playerA1');
    await page.goto('/join#nothing');
    await expect(page.getByTestId('join-page')).toBeVisible();
    for (const id of ['side-menu', 'menu-button']) await expect(page.getByTestId(id)).toHaveCount(0);
  });

  test('TC-STORY-150-09 AC12 no item shows a number, a badge or a summary; the Admin view holds no link to team content (mutations: see the story result)', async ({ page }) => {
    await adminPlayerOfFalcons(page);
    const asText = async () => page.getByTestId('side-menu').evaluate((el) => ({ text: (el as HTMLElement).innerText, html: el.innerHTML }));
    const check = async (view: string) => {
      const { text, html } = await asText();
      expect(text, `${view}: no number in the menu`).not.toMatch(/\d/);
      expect(html, `${view}: no badge, count, dot or live region`).not.toMatch(/badge|data-count|aria-live|class="[^"]*\b(count|dot)\b/);
      // every item is an icon and its label and nothing else
      const parts = await page.getByTestId('side-menu').locator('[data-menu-item]').evaluateAll((els) => els.map((e) => [...e.children].map((c) => c.tagName.toLowerCase() + (c.className ? `.${String(c.getAttribute('class'))}` : ''))));
      for (const p of parts) expect(p.length, `${view}: ${p.join(',')}`).toBeLessThanOrEqual(3);
    };
    await goInApp(page, '/admin');
    await expect(page.getByTestId('admin-page')).toBeVisible();
    await check('Admin view');
    const hrefs = await page.getByTestId('side-menu').locator('a').evaluateAll((els) => els.map((e) => e.getAttribute('href')));
    expect(hrefs).toEqual(['/admin', '/profile']); // no link into a team's content
    await chip(page).click();
    await page.getByTestId(/^switch-(?!admin|back)/).first().click();
    await expect(page.getByTestId('library-page')).toBeVisible();
    await check('team view');
    // The view control itself: the name of the view and nothing more, in both views (STORY-152 AC 7).
    await expect(chip(page)).toHaveAttribute('aria-label', 'View: Synthetic Falcons. Change view');
  });
});

test.describe('Log out (TC-STORY-150-02)', () => {
  for (const size of [{ width: 1280, height: 720 }, { width: 667, height: 375 }]) {
    test(`AC4 Log out is the last item, at the bottom, reachable by scrolling; it signs out at once to the guest board with no confirmation (${size.width}x${size.height})`, async ({ page }) => {
      await page.setViewportSize(size);
      await page.goto('/');
      await signIn(page, 'playerA1');
      await openMenu(page);
      const list = await items(page);
      expect(list[list.length - 1]).toBe('logout');
      const out = page.getByTestId('logout');
      await out.scrollIntoViewIfNeeded();
      await expect(out).toBeInViewport();
      if (size.width >= L.menuMinWidth) {
        const box = (await out.boundingBox())!;
        expect(box.y + box.height).toBeGreaterThan(size.height - 24); // at the bottom of the column
      }
      await goInApp(page, '/profile');
      await openMenu(page);
      await page.getByTestId('logout').scrollIntoViewIfNeeded();
      await page.getByTestId('logout').click();
      await expect(page.getByTestId('login-button')).toBeVisible();
      expect(new URL(page.url()).pathname).toBe('/');
      for (const id of ['side-menu', 'menu-button', 'menu-drawer']) await expect(page.getByTestId(id)).toHaveCount(0);
      await expect(page.getByRole('alertdialog')).toHaveCount(0);
    });
  }

  test('AC4 the Admin in each view has Log out last', async ({ page }) => {
    await adminPlayerOfFalcons(page);
    await goInApp(page, '/admin');
    expect(lastOf(await items(page))).toBe('logout');
    await chip(page).click();
    await page.getByTestId(/^switch-(?!admin|back)/).first().click();
    await expect(page.getByTestId('library-page')).toBeVisible();
    expect(lastOf(await items(page))).toBe('logout');
  });
});

test.describe('the drawer below menuMinWidth (TC-STORY-150-03)', () => {
  for (const size of [{ width: 360, height: 640 }, { width: 768, height: 1024 }, { width: 667, height: 375 }, { width: 320, height: 568 }]) {
    test(`AC5 the button, the modal drawer, every way to close it, focus back on the button (${size.width}x${size.height})`, async ({ page }) => {
      await page.setViewportSize(size);
      await page.goto('/');
      await signIn(page, 'playerA1');
      const button = page.getByTestId('menu-button');
      await expect(button).toHaveAccessibleName('Open menu');
      await expect(button).toHaveAttribute('aria-expanded', 'false');
      const box = (await button.boundingBox())!;
      expect(box.width).toBeGreaterThanOrEqual(44);
      expect(box.height).toBeGreaterThanOrEqual(44);
      const head = (await page.locator('.topbar').boundingBox())!;
      expect(box.x - head.x).toBeLessThan(16); // the first element of the header, at its left edge (in the short landscape the header is the column on the right)
      expect(box.y - head.y).toBeLessThan(16);
      for (const id of ['side-menu']) await expect(page.getByTestId(id)).toHaveCount(0); // no panel below menuMinWidth
      for (const how of ['button', 'scrim', 'Escape'] as const) {
        await button.click();
        await expect(button).toHaveAttribute('aria-expanded', 'true');
        const drawer = page.getByTestId('menu-drawer');
        await expect(drawer).toBeVisible();
        await expect(button).toHaveAttribute('aria-controls', (await drawer.getAttribute('id'))!);
        await expect(page.locator('#root')).toHaveAttribute('inert', ''); // the page behind
        expect(await page.evaluate(() => document.activeElement?.closest('[data-testid="menu-drawer"]') !== null)).toBe(true); // focus is inside
        expect((await pageFits(page)).h).toBe(0);
        expect(await smallTargets(page)).toEqual([]);
        if (how === 'button') await page.getByTestId('menu-close').click();
        else if (how === 'scrim') await page.getByTestId('menu-scrim').click({ position: { x: size.width - 4, y: Math.min(size.height / 2, 200) } });
        else await page.keyboard.press('Escape');
        await expect(drawer).toHaveCount(0);
        await expect(button).toHaveAttribute('aria-expanded', 'false');
        await expect(button, `closed by ${how}: focus returns to the button`).toBeFocused();
        await expect(page.locator('#root')).not.toHaveAttribute('inert', '');
      }
      // a navigating item closes it; Log out closes it first and then signs out
      await button.click();
      await page.getByTestId('menu-myTactics').click();
      await expect(page.getByTestId('library-page')).toBeVisible();
      await expect(page.getByTestId('menu-drawer')).toHaveCount(0);
      expect(await page.evaluate(() => document.activeElement !== document.body), 'a page change: focus is on the new page (its heading), not lost').toBe(true);
      await page.getByTestId('menu-button').click();
      await page.getByTestId('logout').scrollIntoViewIfNeeded();
      await page.getByTestId('logout').click();
      await expect(page.getByTestId('login-button')).toBeVisible();
      await expect(page.getByTestId('menu-drawer')).toHaveCount(0);
    });
  }

  test('AC5 the drawer is closed on every page load and its state is never stored', async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 640 });
    await page.goto('/');
    await signIn(page, 'playerA1');
    await page.getByTestId('menu-button').click();
    await expect(page.getByTestId('menu-drawer')).toBeVisible();
    await page.reload();
    await expect(page.getByTestId('menu-button')).toBeVisible();
    await expect(page.getByTestId('menu-drawer')).toHaveCount(0);
    expect(await page.evaluate(() => Object.keys(localStorage).filter((k) => /menu|drawer/i.test(k)))).toEqual([]);
  });
});

test.describe('the panel, the strip and the stored choice (TC-STORY-150-04)', () => {
  for (const width of [1024, 1180, 1280, 1366, 1440]) {
    test(`AC6 AC7 ${width}px: the default (strip below menuOpenMinWidth, expanded from it), the collapse control, the choice survives reload, Log out and Log in, and is a boolean only`, async ({ page, requests }) => {
      await page.setViewportSize({ width, height: 800 });
      await page.goto('/');
      await signIn(page, 'playerA1');
      const wantExpanded = width >= L.menuOpenMinWidth;
      await expect(page.getByTestId('side-menu')).toHaveAttribute('data-state', wantExpanded ? 'expanded' : 'strip');
      const collapse = page.getByTestId('menu-collapse');
      await expect(collapse).toHaveAttribute('aria-expanded', String(wantExpanded));
      await expect(collapse).toHaveAccessibleName(wantExpanded ? 'Collapse menu' : 'Expand menu');
      await expect(collapse).toHaveAttribute('aria-controls', 'p2-menu');
      expect(await stored(page)).toBeNull(); // nothing is stored until the person chooses
      const w = Math.round((await page.getByTestId('side-menu').boundingBox())!.width);
      expect(w).toBe(wantExpanded ? L.menuWidth : L.menuStripWidth);
      // every item keeps its accessible name in the strip
      for (const name of ['Tactic board', 'My tactics', 'Team Library', 'Team', 'Profile']) await expect(page.getByTestId('side-menu').getByRole('link', { name, exact: true })).toBeVisible();
      // choose the other state; nothing is requested by pressing
      const before = requests.length;
      await collapse.click();
      await expect(page.getByTestId('side-menu')).toHaveAttribute('data-state', wantExpanded ? 'strip' : 'expanded');
      await expect(collapse).toHaveAttribute('aria-expanded', String(!wantExpanded));
      expect(requests.length).toBe(before);
      expect(await stored(page)).toBe(String(!wantExpanded));
      await page.reload();
      await expect(page.getByTestId('side-menu')).toHaveAttribute('data-state', wantExpanded ? 'strip' : 'expanded');
      // Log out and in: still the choice of the device
      await page.getByTestId('logout').click();
      await expect(page.getByTestId('login-button')).toBeVisible();
      await signIn(page, 'playerA2');
      await expect(page.getByTestId('side-menu')).toHaveAttribute('data-state', wantExpanded ? 'strip' : 'expanded');
      // the one key holds a boolean and nothing else; no key of the menu carries an id
      expect(await page.evaluate(() => Object.entries(localStorage).filter(([k]) => /menu/i.test(k)))).toEqual([[KEY, String(!wantExpanded)]]);
    });
  }

  test('AC6 the strip shows the label of an item on hover and on keyboard focus; the label is not the only name', async ({ page, browserName }) => {
    await page.setViewportSize({ width: 1280, height: 720 });
    await page.goto('/');
    await signIn(page, 'playerA1');
    const tip = page.getByTestId('menu-myTactics').locator('.p2-menu-tip');
    await expect(tip).toBeHidden();
    await page.getByTestId('menu-myTactics').hover();
    await expect(tip).toBeVisible();
    await expect(tip).toHaveText('My tactics');
    await page.mouse.move(700, 400);
    await expect(tip).toBeHidden();
    await page.getByTestId('menu-collapse').focus();
    if (browserName === 'webkit') {
      await page.getByTestId('menu-board').focus(); // Safari's Tab skips links unless a system setting is on: the arrow key moves the focus
      await page.keyboard.press('ArrowDown');
    } else {
      await page.keyboard.press('Tab'); // the next focusable is the first item
      await page.keyboard.press('Tab');
    }
    await expect(page.getByTestId('menu-myTactics')).toBeFocused();
    await expect(tip).toBeVisible();
    await expect(tip).toHaveAttribute('aria-hidden', 'true'); // the accessible name is the item's own label
    await expect(page.getByTestId('menu-myTactics')).toHaveAccessibleName('My tactics');
  });

  test('AC7 storage that cannot be written gives the default and nothing fails; the choice lasts until the page is closed', async ({ page }) => {
    await page.addInitScript((k) => {
      const set = Storage.prototype.setItem;
      Storage.prototype.setItem = function (key: string, value: string) {
        if (key === k) throw new DOMException('full', 'QuotaExceededError');
        return set.call(this, key, value);
      };
    }, KEY);
    await page.setViewportSize({ width: 1280, height: 720 });
    await page.goto('/');
    await signIn(page, 'playerA1');
    await expect(page.getByTestId('side-menu')).toHaveAttribute('data-state', 'strip');
    await page.getByTestId('menu-collapse').click(); // the fixture fails the test on a console error or a page error
    await expect(page.getByTestId('side-menu')).toHaveAttribute('data-state', 'expanded');
    expect(await stored(page)).toBeNull();
  });
});

test.describe('recording, the Positions panel and the columns (TC-STORY-150-05, 11; moved to the right slot by STORY-149)', () => {
  const record = async (page: Page): Promise<void> => {
    await page.getByTestId('record').click();
    await expect(page.getByTestId('rec-indicator')).toBeVisible();
  };
  const choose = async (page: Page, expanded: boolean): Promise<void> => {
    await page.evaluate(([k, v]) => localStorage.setItem(k!, v!), [KEY, String(expanded)]);
    await page.reload();
    await expect(page.getByTestId('side-menu')).toBeVisible();
  };

  for (const width of [1100, 1366, 1440]) {
    test(`AC8 ${width}px: an expanded panel collapses while recording and returns to the choice; from menuOpenMinWidth it does not move`, async ({ page }) => {
      await page.setViewportSize({ width, height: 800 });
      await page.goto('/');
      await signIn(page, 'playerA1');
      await choose(page, true);
      await expect(page.getByTestId('side-menu')).toHaveAttribute('data-state', 'expanded');
      await record(page);
      const during = width >= L.menuOpenMinWidth ? 'expanded' : 'strip';
      await expect(page.getByTestId('side-menu')).toHaveAttribute('data-state', during);
      await dragBy(page, 's1-1', 60, 20);
      await expect(page.getByTestId('step-count')).toHaveText('1 step');
      await page.getByTestId('stop').click();
      await expect(page.getByTestId('rec-indicator')).toHaveCount(0);
      await expect(page.getByTestId('side-menu')).toHaveAttribute('data-state', 'expanded');
      expect(await stored(page)).toBe('true'); // the board never rewrote the choice
      // during a recording below menuOpenMinWidth the control cannot expand the strip (it says why)
      if (width < L.menuOpenMinWidth) {
        await page.getByTestId('discard').click();
        await page.getByRole('alertdialog').getByRole('button', { name: 'Discard', exact: true }).click();
        await record(page);
        await expect(page.getByTestId('menu-collapse')).toHaveAttribute('aria-disabled', 'true');
        await expect(page.getByTestId('menu-collapse')).toHaveAccessibleDescription('The menu stays narrow while you record.');
        await page.getByTestId('menu-collapse').click({ force: true }); // aria-disabled: Playwright would wait for it for ever
        await expect(page.getByTestId('side-menu')).toHaveAttribute('data-state', 'strip');
        expect(await stored(page)).toBe('true');
      }
    });
  }

  test('AC8 a recording survives a round trip through My tactics (no more is lost than before the menu)', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 720 });
    await page.goto('/');
    await signIn(page, 'playerA1');
    await record(page);
    await dragBy(page, 's1-1', 80, 20);
    await expect(page.getByTestId('step-count')).toHaveText('1 step');
    await page.getByTestId('menu-myTactics').click();
    await expect(page.getByTestId('library-page')).toBeVisible();
    await page.getByTestId('menu-board').click();
    await expect(page.getByTestId('board')).toBeVisible();
    await expect(page.getByTestId('step-count')).toHaveText('1 step');
    await expect(page.getByTestId('rec-indicator')).toBeVisible();
  });

  test('AC15 the board column: 924 at 1280 with the strip and the Positions panel, 748 with the menu expanded, 908 at 1440, 668 at 1024 with the panel open (slot 300, STORY-149)', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 720 });
    await page.goto('/');
    await signIn(page, 'playerA1');
    await expect(page.getByTestId('positions-panel')).toBeVisible(); // open by default from railOpenMinWidth, on the right
    await expect.poll(() => mainCol(page)).toBe(1280 - L.menuStripWidth - L.sideSlotWidth); // 924
    await page.getByTestId('menu-collapse').click();
    await expect(page.getByTestId('side-menu')).toHaveAttribute('data-state', 'expanded');
    await expect.poll(() => mainCol(page)).toBe(1280 - L.menuWidth - L.sideSlotWidth); // 748
    await page.setViewportSize({ width: 1440, height: 900 });
    await choose(page, true);
    await expect.poll(() => mainCol(page)).toBe(1440 - L.menuWidth - L.sideSlotWidth); // 908
    await page.setViewportSize({ width: 1024, height: 768 });
    await choose(page, false);
    await expect(page.getByTestId('positions-panel')).toHaveCount(0);
    await expect.poll(() => mainCol(page)).toBe(1024 - L.menuStripWidth); // the panel is closed: the strip only
    await page.getByTestId('positions').click();
    await expect(page.getByTestId('positions-panel')).toBeVisible();
    expect(Math.round((await page.getByTestId('positions-panel').boundingBox())!.width)).toBe(L.sideSlotWidth); // 300
    await expect.poll(() => mainCol(page)).toBe(1024 - L.menuStripWidth - L.sideSlotWidth); // 668: accepted, OQ-2, PD-42 (was 724 with the rail on the left)
    // the panel's content fits its width: no sideways scroll inside it
    expect(await page.getByTestId('positions-panel').evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
  });

  test('AC8 AC15 at 1024 the strip stays during a recording and the board column is 668 px (accepted exception to 724, owner OQ-2)', async ({ page }) => {
    await page.setViewportSize({ width: 1024, height: 768 });
    await page.goto('/');
    await signIn(page, 'playerA1');
    await record(page);
    await expect(page.getByTestId('side-menu')).toHaveAttribute('data-state', 'strip');
    await expect.poll(() => mainCol(page)).toBe(1024 - L.menuStripWidth - L.sideSlotWidth); // 668
  });

  test('AC15 N7 at 1100 with the menu expanded: Positions takes the menu to the strip and the panel opens at 300; closing the panel brings the menu back; Expand with the panel open closes the panel', async ({ page }) => {
    await page.setViewportSize({ width: 1100, height: 800 });
    await page.goto('/');
    await signIn(page, 'playerA1');
    await choose(page, true);
    const menu = page.getByTestId('side-menu');
    const panelEl = page.getByTestId('positions-panel');
    await expect(menu).toHaveAttribute('data-state', 'expanded');
    await page.getByTestId('positions').click();
    await expect(panelEl).toBeVisible();
    await expect(menu).toHaveAttribute('data-state', 'strip');
    expect(Math.round((await panelEl.boundingBox())!.width)).toBe(L.sideSlotWidth);
    expect(await stored(page)).toBe('true'); // the choice was not changed
    await expect.poll(() => mainCol(page)).toBe(1100 - L.menuStripWidth - L.sideSlotWidth); // 744: the strip on the left, the slot on the right (N7)
    await page.getByTestId('positions').click(); // close the panel
    await expect(panelEl).toHaveCount(0);
    await expect(menu).toHaveAttribute('data-state', 'expanded');
    // the other way: the panel open beside the strip, then Expand: the last action wins and the panel gives way
    await page.getByTestId('positions').click();
    await expect(menu).toHaveAttribute('data-state', 'strip');
    await page.getByTestId('menu-collapse').focus(); // (Safari does not focus a button on a click)
    await page.keyboard.press('Enter');
    await expect(panelEl).toHaveCount(0);
    await expect(menu).toHaveAttribute('data-state', 'expanded');
    await expect(page.getByTestId('menu-collapse')).toBeFocused(); // focus stays on the control that was pressed
  });

  test('AC15 AC16 the step list and the 400 px Settings panel are not covered by the menu; the menu is inert behind Settings', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 720 });
    await page.goto('/');
    await signIn(page, 'playerA1');
    await record(page);
    await dragBy(page, 's1-1', 80, 20);
    const menuBox = (await page.getByTestId('side-menu').boundingBox())!;
    const steps = (await page.locator('.steps').boundingBox())!;
    expect(steps.x).toBeGreaterThanOrEqual(menuBox.x + menuBox.width);
    await page.getByTestId('menu-settings').click();
    const settings = page.getByTestId('settings');
    await expect(settings).toBeVisible();
    expect(Math.round((await settings.boundingBox())!.width)).toBe(400);
    expect((await settings.boundingBox())!.x).toBeGreaterThanOrEqual(menuBox.x + menuBox.width);
    expect(await page.getByTestId('side-menu').evaluate((el) => el.closest('[inert]') !== null)).toBe(true);
    await page.keyboard.press('Escape');
    await expect(settings).toHaveCount(0);
    expect(await page.getByTestId('side-menu').evaluate((el) => el.closest('[inert]') !== null)).toBe(false);
  });

  test('AC15 below menuMinWidth the menu drawer and the Positions drawer are never open together; Escape closes the top one and focus returns to its opener', async ({ page }) => {
    await page.setViewportSize({ width: 768, height: 1024 });
    await page.goto('/');
    await signIn(page, 'playerA1');
    // Positions open: the menu button is behind its modal, so the drawer cannot open
    await page.getByTestId('positions').click();
    await expect(page.getByTestId('positions-panel')).toBeVisible();
    expect(await page.getByTestId('menu-button').evaluate((el) => el.closest('[inert]') !== null)).toBe(true);
    await page.keyboard.press('Escape');
    await expect(page.getByTestId('positions-panel')).toHaveCount(0);
    await expect(page.getByTestId('positions')).toBeFocused();
    // the menu drawer open: Positions is behind it
    await page.getByTestId('menu-button').click();
    await expect(page.getByTestId('menu-drawer')).toBeVisible();
    expect(await page.getByTestId('positions').evaluate((el) => el.closest('[inert]') !== null)).toBe(true);
    await expect(page.getByTestId('positions-panel')).toHaveCount(0);
    await page.keyboard.press('Escape');
    await expect(page.getByTestId('menu-button')).toBeFocused();
  });
});

test.describe('keyboard, targets, motion (TC-STORY-150-06)', () => {
  test('AC9 the panel: Tab reaches the collapse control and every item in page order; the arrows, Home and End walk; Enter and Space activate', async ({ page, browserName }) => {
    await page.setViewportSize({ width: 1280, height: 720 });
    await page.goto('/');
    await signIn(page, 'playerA1');
    await page.getByTestId('menu-collapse').focus();
    const order = ['menu-collapse', ...PLAYER, ...TAIL];
    for (const id of browserName === 'webkit' ? [] : order.slice(1)) { // Safari's Tab skips links unless a system setting is on: the walk is Chromium's
      await page.keyboard.press('Tab');
      await expect(page.getByTestId(id)).toBeFocused();
    }
    await page.getByTestId('menu-board').focus();
    await page.keyboard.press('ArrowDown');
    await expect(page.getByTestId('menu-myTactics')).toBeFocused();
    await page.keyboard.press('End');
    await expect(page.getByTestId('logout')).toBeFocused();
    await page.keyboard.press('Home');
    await expect(page.getByTestId('menu-board')).toBeFocused();
    await page.keyboard.press('ArrowUp'); // stays on the first
    await expect(page.getByTestId('menu-board')).toBeFocused();
    await page.getByTestId('menu-myTactics').focus();
    await page.keyboard.press('Enter');
    await expect(page.getByTestId('library-page')).toBeVisible();
    await page.getByTestId('menu-profile').focus();
    await page.keyboard.press('Space');
    await expect(page.getByTestId('profile-page')).toBeVisible();
    await page.getByTestId('menu-collapse').focus();
    await page.keyboard.press('Space');
    await expect(page.getByTestId('side-menu')).toHaveAttribute('data-state', 'expanded');
  });

  test('AC9 targets are 44 px in the strip and in the panel; no clipped label; the focus ring shows on every theme', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 720 });
    await page.goto('/');
    await signIn(page, 'playerA1');
    expect(await smallTargets(page)).toEqual([]); // the strip
    await page.getByTestId('menu-collapse').click();
    await expect.poll(() => smallTargets(page)).toEqual([]); // the panel (after its 150 ms width change)
    expect(await clippedIn(page, '[data-testid="side-menu"]')).toEqual([]);
    for (const theme of ['wood', 'white', 'blue']) {
      await page.evaluate((t) => localStorage.setItem('futsal.settings', JSON.stringify({ theme: t })), theme);
      await page.reload();
      await expect(page.locator('.app')).toHaveAttribute('data-theme', theme);
      await page.getByTestId('menu-myTactics').focus();
      await page.keyboard.press('ArrowDown');
      await page.keyboard.press('ArrowUp');
      const shadow = await page.getByTestId('menu-myTactics').evaluate((el) => getComputedStyle(el).boxShadow);
      expect(shadow, `${theme}: a focus ring`).not.toBe('none');
    }
  });

  test('AC9 reduced motion: no width animation; 200% zoom (a 640 px wide window): the drawer lists every label unclipped', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.setViewportSize({ width: 1280, height: 720 });
    await page.goto('/');
    await signIn(page, 'playerA1');
    expect(await page.getByTestId('side-menu').evaluate((el) => getComputedStyle(el).transitionDuration)).toMatch(/^0s(, 0s)*$/);
    await page.getByTestId('menu-collapse').click();
    await expect(page.getByTestId('side-menu')).toHaveAttribute('data-state', 'expanded');
    expect(Math.round((await page.getByTestId('side-menu').boundingBox())!.width)).toBe(L.menuWidth); // at once
    await page.setViewportSize({ width: 640, height: 360 });
    await page.getByTestId('menu-button').click();
    expect(await clippedIn(page, '[data-testid="menu-drawer"]')).toEqual([]);
    await page.getByTestId('logout').scrollIntoViewIfNeeded();
    await expect(page.getByTestId('logout')).toBeInViewport();
  });
});

test.describe('texts (TC-STORY-150-07)', () => {
  for (const lang of ['ru', 'uk'] as const) {
    for (const size of [{ width: 360, height: 640 }, { width: 1280, height: 720 }]) {
      test(`AC10 ${lang} ${size.width}px: the menu is in the language, its longest label wraps and does not clip, nothing scrolls sideways`, async ({ page }) => {
        await page.setViewportSize(size);
        await page.goto('/');
        await signIn(page, 'admin');
        await inLanguage(page, lang);
        await openMenu(page);
        if (size.width >= L.menuMinWidth) await page.getByTestId('menu-collapse').click(); // expanded: the labels are drawn
        const label = await page.getByTestId('menu-admin').innerText();
        expect(label).not.toBe('Teams management');
        expect(label).toMatch(lang === 'ru' ? /Управление командами/ : /Керування командами/);
        expect(await page.getByTestId('logout').innerText()).toMatch(lang === 'ru' ? /Выйти/ : /Вийти/);
        expect(await clippedIn(page, '[data-testid="side-menu"]')).toEqual([]);
        expect((await pageFits(page)).h).toBe(0);
        await expect(page.getByRole('navigation').first()).toBeVisible();
      });
    }
  }
});

test.describe('the header at 360 px (TC-STORY-150-10)', () => {
  for (const lang of ['en', 'ru', 'uk'] as const) {
    test(`AC13 ${lang}: the menu button is first, the chip, the offline chip and the recording indicator fit, no sideways scroll, no clipped text, no target under 44 px`, async ({ page, context }) => {
      await page.setViewportSize({ width: 360, height: 640 });
      await adminPlayerOfFalcons(page);
      await inLanguage(page, lang);
      await page.getByTestId('record').click();
      await expect(page.getByTestId('rec-indicator')).toBeVisible();
      await context.setOffline(true);
      await expect(page.locator('.topbar').getByRole('status').first()).toBeAttached();
      expect((await pageFits(page)).h).toBe(0);
      expect(await clippedIn(page, '.topbar')).toEqual([]);
      expect(await smallTargets(page)).toEqual([]);
      const button = (await page.getByTestId('menu-button').boundingBox())!;
      const title = (await page.locator('.topbar h1').boundingBox())!;
      expect(button.x).toBeLessThan(title.x); // the button comes before the title
      const gear = (await page.getByTestId('open-settings').boundingBox())!;
      expect(gear.x + gear.width).toBeGreaterThan(360 - 16); // the gear is at the right edge
      await context.setOffline(false);
    });
  }
});

test.describe('the guest and requests (TC-STORY-150-08)', () => {
  test('AC11 a guest has no menu, no button, no account chunk and zero backend requests', async ({ page, requests }) => {
    await page.goto('/');
    await expect(page.getByTestId('board')).toBeVisible();
    await expect(page.getByTestId('login-button')).toBeVisible();
    await expect(page.getByTestId('app-nav')).toBeVisible(); // the phase 1 navigation is as it was
    for (const id of ['side-menu', 'menu-button', 'menu-drawer', 'menu-slot']) await expect(page.getByTestId(id)).toHaveCount(0);
    await expect(page.locator('.menu-slot, .menu-btn-slot')).toHaveCount(0);
    await page.waitForLoadState('networkidle');
    expect(requests.filter((p) => ACCOUNT_CHUNK.test(p))).toEqual([]);
  });

  test('AC11 signed in, opening, closing and collapsing the menu makes no request of its own', async ({ page, requests }) => {
    await page.goto('/');
    await signIn(page, 'playerA1');
    await page.waitForLoadState('networkidle');
    const before = [...requests];
    await page.getByTestId('menu-collapse').click();
    await page.getByTestId('menu-collapse').click();
    await page.setViewportSize({ width: 360, height: 640 });
    await page.getByTestId('menu-button').click();
    await page.keyboard.press('Escape');
    await page.waitForTimeout(300);
    expect(requests).toEqual(before);
  });
});

test('TC-STORY-150-13 the menu is not drawn for a person while the session is loading, and a person with the menu never gets a second Main landmark on a full page', async ({ page }) => {
  await page.goto('/');
  await signIn(page, 'playerA1');
  for (const path of ['/tactics', '/tactics/team', '/profile']) {
    await goInApp(page, path);
    await expect(page.getByRole('navigation', { name: 'Main' })).toHaveCount(1);
    await expect(page.getByRole('main')).toHaveCount(1);
  }
  await menuGo(page, 'Tactic board');
  await expect(page.getByTestId('board')).toBeVisible();
  await expect(signedInMarker(page)).toBeVisible();
  await expect(page.getByRole('navigation', { name: 'Main' })).toHaveCount(1);
});

test.describe('the drawer in detail (review A1, A2, N1 to N5)', () => {
  test.use({ viewport: { width: 360, height: 640 } });
  const expire = (page: Page): Promise<void> => page.evaluate(() => (window as unknown as { __futsalFake: { advanceClock(ms: number): void } }).__futsalFake.advanceClock(9 * 3_600_000));

  test('A1 A2 the expiry banner: its Sign in is in the drawer\'s Tab ring both ways, and the login dialog opened from it keeps the page inert after the drawer has gone', async ({ page }) => {
    await page.goto('/');
    await signIn(page, 'playerA1');
    await page.getByTestId('menu-button').click();
    await expect(page.getByTestId('menu-drawer')).toBeVisible();
    await expire(page);
    await expect(page.getByTestId('session-expired')).toBeVisible();
    // Tab from the last control of the drawer reaches the banner, Shift+Tab from the first control reaches it backwards
    const signin = page.getByTestId('session-expired-signin');
    await page.getByTestId('logout').focus();
    await page.keyboard.press('Tab');
    await expect(signin).toBeFocused();
    await page.keyboard.press('Tab');
    await expect(page.getByTestId('menu-close')).toBeFocused();
    await page.keyboard.press('Shift+Tab');
    await expect(signin).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(page.getByTestId('login-dialog')).toBeVisible();
    await expect(page.getByTestId('menu-drawer')).toHaveCount(0); // the drawer went when the page changed
    await expect(page.locator('#root')).toHaveAttribute('inert', ''); // the dialog still holds the page
    await page.keyboard.press('Escape');
    await expect(page.getByTestId('login-dialog')).toHaveCount(0);
    await expect(page.locator('#root')).not.toHaveAttribute('inert', '');
  });

  test('N1 the drawer has no collapse control, so it carries no hint about it, even during a recording', async ({ page }) => {
    await page.goto('/');
    await signIn(page, 'playerA1');
    await page.getByTestId('record').click();
    await expect(page.getByTestId('rec-indicator')).toBeVisible();
    await page.getByTestId('menu-button').click();
    await expect(page.getByTestId('menu-drawer')).toBeVisible();
    await expect(page.getByTestId('menu-collapse')).toHaveCount(0);
    await expect(page.getByTestId('menu-drawer').getByText('The menu stays narrow while you record.')).toHaveCount(0);
  });

  test('N2 N3 an item for the page that is open closes the drawer, brings focus back to the button and adds no history entry', async ({ page }) => {
    await page.goto('/');
    await signIn(page, 'playerA1');
    await page.getByTestId('menu-button').click();
    await page.getByTestId('menu-myTactics').click();
    await expect(page.getByTestId('library-page')).toBeVisible();
    const length = await page.evaluate(() => history.length);
    await page.getByTestId('menu-button').click();
    await page.getByTestId('menu-myTactics').click(); // the page that is open
    await expect(page.getByTestId('menu-drawer')).toHaveCount(0);
    await expect(page.getByTestId('menu-button')).toBeFocused();
    expect(await page.evaluate(() => history.length)).toBe(length);
    await page.goBack();
    await expect(page.getByTestId('board')).toBeVisible(); // one Back leaves the library
  });

  test('N2 Settings from the drawer: the drawer closes, Settings opens and its close brings focus to a control of the header', async ({ page }) => {
    await page.goto('/');
    await signIn(page, 'playerA1');
    await page.getByTestId('menu-button').click();
    await page.getByTestId('menu-settings').click();
    await expect(page.getByTestId('menu-drawer')).toHaveCount(0);
    await expect(page.getByRole('dialog', { name: /settings/i })).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog', { name: /settings/i })).toHaveCount(0);
    expect(await page.evaluate(() => document.activeElement?.closest('.topbar') !== null)).toBe(true);
  });

  test('N4 the page behind the drawer does not scroll, and the scroll comes back when it closes', async ({ page }) => {
    await page.goto('/');
    await signIn(page, 'playerA1');
    await goInApp(page, '/profile');
    await expect(page.getByTestId('profile-page')).toBeVisible();
    const overflow = (): Promise<string> => page.evaluate(() => document.body.style.overflow);
    const before = await overflow();
    await page.getByTestId('menu-button').click();
    expect(await overflow()).toBe('hidden');
    await page.keyboard.press('Escape');
    await expect(page.getByTestId('menu-drawer')).toHaveCount(0);
    expect(await overflow()).toBe(before);
  });

  test('a press on the scrim closes the drawer and reaches nothing under it', async ({ page }) => {
    await page.goto('/');
    await signIn(page, 'playerA1');
    await page.evaluate(() => ((window as unknown as { __hits: string[] }).__hits = []));
    // the element of the page under the pointer (before the drawer opens) gets listeners of its own; then the drawer opens and the scrim is pressed there
    const X = 350;
    const Y = 300;
    await page.evaluate(([x, y]) => {
      const w = window as unknown as { __hits: string[] };
      const target = document.elementFromPoint(x!, y!);
      if (!target || target === document.documentElement || target === document.body) throw new Error('nothing of the page at the pointer');
      w.__hits.length = 0;
      for (const type of ['pointerdown', 'pointerup', 'click', 'mousedown', 'touchstart']) target.addEventListener(type, () => w.__hits.push(type));
    }, [X, Y] as const);
    await page.getByTestId('menu-button').click();
    await expect(page.getByTestId('menu-drawer')).toBeVisible();
    await page.mouse.click(X, Y);
    await expect(page.getByTestId('menu-drawer')).toHaveCount(0);
    expect(await page.evaluate(() => (window as unknown as { __hits: string[] }).__hits)).toEqual([]);
  });
});

test.describe('the strip (review N5, N8)', () => {
  test('N5 Escape hides the label of an item without moving the focus or the pointer', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 720 });
    await page.goto('/');
    await signIn(page, 'playerA1');
    const item = page.getByTestId('menu-myTactics');
    const tip = item.locator('.p2-menu-tip');
    await item.hover();
    await expect(tip).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(tip).toBeHidden();
    await page.mouse.move(700, 400);
    await item.hover();
    await expect(tip).toBeVisible(); // it is back when the pointer comes again
  });

  test('N5 a short desktop window (1280x380): the strip scrolls, every item can be reached, and its label is not clipped', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 380 });
    await page.goto('/');
    await signIn(page, 'playerA1');
    const scroll = page.locator('.p2-menu-scroll');
    expect(await scroll.evaluate((el) => el.scrollHeight > el.clientHeight)).toBe(true);
    const last = page.getByTestId('menu-settings');
    await last.scrollIntoViewIfNeeded();
    await last.hover();
    const tip = last.locator('.p2-menu-tip');
    await expect(tip).toBeVisible();
    const t = (await tip.boundingBox())!;
    const l = (await last.boundingBox())!;
    expect(t.x).toBeGreaterThanOrEqual(l.x + l.width); // beside the strip, not clipped by it
    expect(t.y).toBeGreaterThanOrEqual(0);
    expect(t.y + t.height).toBeLessThanOrEqual(380);
    await expect(page.getByTestId('logout')).toBeVisible(); // Log out stays at the foot
  });

  test('N8 the save message starts after the panel, strip or expanded, so Log out is never under it', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 720 });
    await page.goto('/');
    await signIn(page, 'playerA1');
    await expect(page.locator('html')).toHaveAttribute('data-menu-panel', 'strip');
    await page.getByTestId('menu-collapse').click();
    await expect(page.locator('html')).toHaveAttribute('data-menu-panel', 'expanded');
    await page.setViewportSize({ width: 360, height: 640 });
    await expect(page.locator('html')).not.toHaveAttribute('data-menu-panel', /.*/);
  });
});
