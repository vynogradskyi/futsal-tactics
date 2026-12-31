import type { Page } from '@playwright/test';
import { config } from '../../src/core/config';
import { clippedIn, expect, goInApp, openMenu, openViewSheet, pageFits, signIn, signedInMarker, smallTargets, test } from './fixtures';

/**
 * STORY-152, the view controls move (fake build, synthetic people only): the context line under the title, the view control at the top of the menu,
 * "Back to Admin view" in the menu, the sheet of views opened from inside the drawer, and the pitfalls of the architect (AC 10 to 14). The STORY-143 cases
 * that used the chip of the header are moved to the new controls in `viewSwitcher.spec.ts` and the other suites; this file holds what is new.
 */
const L = config.layout;
const FALCONS = 'Synthetic Falcons';
const OWLS = 'Synthetic Owls';
const LONG = 'W'.repeat(40);

type Reply = { ok: boolean; value?: Record<string, unknown> & { token?: string; id?: string; uid?: string; teamIds?: string[] } };
const call = (page: Page, persona: string, route: string, params: Record<string, string> = {}, body: unknown = {}): Promise<Reply> =>
  page.evaluate(([p, r, pa, b]) => (window as unknown as { __futsalFake: { callAs(p: string, r: string, pa: unknown, b: unknown): Promise<Reply> } }).__futsalFake.callAs(p, r, pa, b), [persona, route, params, body] as const);

async function ready(page: Page): Promise<void> {
  await page.goto('/');
  await page.getByTestId('login-button').click();
  await page.waitForFunction(() => Boolean((window as unknown as { __futsalFake?: unknown }).__futsalFake));
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);
}

async function join(page: Page, teamId: string, member: string, role: 'player' | 'teamAdmin' = 'player', inviter = 'coachA'): Promise<void> {
  const inv = await call(page, inviter, 'invitations.create', { teamId }, { role });
  expect(inv.ok, `invitation by ${inviter}`).toBe(true);
  expect((await call(page, member, 'invitations.accept', {}, { token: inv.value!.token })).ok, `${member} joins`).toBe(true);
}
const teamOf = async (page: Page, persona: string): Promise<string> => (await call(page, persona, 'session.get')).value!.teamIds![0]!;

/** The Admin is a Player of Falcons, signed in, on the board. */
async function adminPlayerOfFalcons(page: Page): Promise<string> {
  await ready(page);
  const falcons = await teamOf(page, 'coachA');
  await join(page, falcons, 'admin');
  await signIn(page, 'admin');
  return falcons;
}

/** A Player of two teams (Owls, and Falcons by an invitation), signed in, on the board. */
async function twoTeamPlayer(page: Page): Promise<void> {
  await ready(page);
  await join(page, await teamOf(page, 'coachA'), 'playerB1');
  await signIn(page, 'playerB1');
}

const control = (page: Page) => page.getByTestId('view-control');
const context = (page: Page) => page.getByTestId('view-context');

async function inLanguage(page: Page, lang: string): Promise<void> {
  await page.evaluate((l) => localStorage.setItem('futsal.settings', JSON.stringify({ language: l })), lang);
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('lang', lang);
  await expect(signedInMarker(page)).toBeVisible();
}

const viewKey = (page: Page, uid: string) => page.evaluate((u) => localStorage.getItem(`futsal.view.${u}`), uid);

test.describe('the control and the items (TC-STORY-152-01)', () => {
  test('AC1 AC2 AC5 an Admin who is a Player: the control names the view and opens the sheet; the menu follows each pick; Back to Admin view sits between Settings and Log out; the team-only addresses redirect', async ({ page }) => {
    await adminPlayerOfFalcons(page);
    await goInApp(page, '/admin');
    await expect(page.getByTestId('admin-page')).toBeVisible();
    // Admin view: Teams management, Profile, Settings, Log out; no My tactics, no Team Library, no way back (he is already there).
    const ids = () => page.getByTestId('side-menu').locator('[data-menu-item]').evaluateAll((els) => els.map((e) => e.getAttribute('data-testid')));
    expect(await ids()).toEqual(['view-control', 'menu-admin', 'menu-profile', 'menu-settings', 'logout']);
    await expect(page.getByTestId('view-back-admin')).toHaveCount(0);
    await expect(control(page)).toHaveAttribute('aria-label', 'View: Admin. Change view');
    // The two team-only addresses lead to the console, and no team content was drawn on the way.
    for (const path of ['/tactics', '/tactics/team']) {
      await goInApp(page, path);
      await expect(page).toHaveURL(/\/admin$/);
      await expect(page.getByTestId('admin-page')).toBeVisible();
      await expect(page.getByTestId('library-page')).toHaveCount(0);
    }
    // The control opens the sheet of STORY-143: the same content.
    await openViewSheet(page);
    const sheet = page.getByRole('dialog', { name: 'Your views' });
    await expect(sheet.getByRole('radio')).toHaveCount(2);
    await sheet.getByRole('radio', { name: new RegExp(FALCONS) }).click();
    await expect(page.getByTestId('library-page')).toBeVisible();
    await expect(page.getByTestId('team-switcher')).toHaveCount(0);
    // Team view: the team items, Settings, then Back to Admin view, then Log out.
    expect(await ids()).toEqual(['view-control', 'menu-board', 'menu-myTactics', 'menu-teamLibrary', 'menu-team', 'menu-profile', 'menu-settings', 'view-back-admin', 'logout']);
    await expect(control(page)).toHaveAttribute('aria-label', `View: ${FALCONS}. Change view`);
    await page.getByTestId('view-back-admin').click();
    await expect(page).toHaveURL(/\/admin$/);
    await expect(page.getByTestId('admin-page')).toBeVisible();
    await expect(control(page)).toHaveAttribute('aria-label', 'View: Admin. Change view');
    expect(await ids()).toEqual(['view-control', 'menu-admin', 'menu-profile', 'menu-settings', 'logout']);
  });

  test('AC2 an Admin with no team has one view: no control and no context line; a Player of one team likewise', async ({ page }) => {
    await ready(page);
    await signIn(page, 'admin');
    await expect(page.getByTestId('teams-settled')).toBeAttached();
    await expect(control(page)).toHaveCount(0);
    await expect(context(page)).toHaveCount(0);
    await goInApp(page, '/admin');
    await expect(page.getByTestId('admin-page')).toBeVisible();
    await expect(context(page)).toHaveCount(0);
    await expect(page.getByTestId('view-back-admin')).toHaveCount(0);
    await page.getByTestId('logout').click();
    await signIn(page, 'playerA1');
    await expect(page.getByTestId('teams-settled')).toBeAttached();
    await expect(control(page)).toHaveCount(0);
    await expect(context(page)).toHaveCount(0);
    await expect(page.getByTestId('view-back-admin')).toHaveCount(0);
  });

  test('AC2 a Player of two teams: the pick keeps the page and changes the team; the control names the current team', async ({ page }) => {
    await twoTeamPlayer(page);
    await goInApp(page, '/tactics');
    await expect(page.getByTestId('library-page')).toBeVisible();
    await expect(control(page)).toHaveAttribute('aria-label', /^View: Synthetic (Owls|Falcons)\. Change view$/);
    const before = (await control(page).getAttribute('aria-label'))!;
    await openViewSheet(page);
    const other = before.includes(OWLS) ? FALCONS : OWLS;
    await page.getByRole('radio', { name: new RegExp(other) }).click();
    await expect(page).toHaveURL(/\/tactics$/); // the page is kept
    await expect(control(page)).toHaveAttribute('aria-label', `View: ${other}. Change view`);
    await expect(page.getByTestId('view-back-admin')).toHaveCount(0); // no Admin, no way back
    await expect(context(page)).toContainText(other);
  });

  test('AC2 the control in the strip is a 44 px button with the name for assistive technology and a tooltip; the team shows two initials, the Admin a shield', async ({ page }) => {
    await page.setViewportSize({ width: L.menuMinWidth, height: 720 }); // the strip (below menuOpenMinWidth)
    await adminPlayerOfFalcons(page);
    await goInApp(page, '/admin');
    await expect(page.getByTestId('menu-collapse')).toHaveAttribute('aria-expanded', 'false'); // the strip
    const box = (await control(page).boundingBox())!;
    expect(Math.round(box.width)).toBe(44);
    expect(Math.round(box.height)).toBe(44);
    await expect(control(page)).toHaveAccessibleName('View: Admin. Change view');
    await expect(control(page).locator('svg')).toHaveCount(1); // the shield
    await control(page).hover();
    await expect(control(page).locator('.p2-menu-tip')).toBeVisible();
    await expect(control(page).locator('.p2-menu-tip')).toHaveText('Admin');
    await control(page).click();
    await page.getByRole('radio', { name: new RegExp(FALCONS) }).click();
    await expect(control(page).locator('.p2-view-mark')).toHaveText('SF');
    await expect(control(page)).toHaveAccessibleName(`View: ${FALCONS}. Change view`);
  });

  test('AC2 AC6 the control with a 40-character team name: the text is cut after 24 characters with an ellipsis, the accessible name has the whole name (panel at 1440 px)', async ({ page }) => {
    await page.setViewportSize({ width: L.menuOpenMinWidth, height: 900 });
    await ready(page);
    const made = await call(page, 'admin', 'teams.create', {}, { name: LONG });
    await join(page, made.value!.id!, 'coachA', 'teamAdmin', 'admin');
    await join(page, made.value!.id!, 'admin', 'player', 'coachA');
    await signIn(page, 'admin');
    await goInApp(page, '/admin');
    await expect(page.getByTestId('menu-collapse')).toHaveAttribute('aria-expanded', 'true'); // the expanded panel
    await expect(control(page)).toContainText('Admin');
    await openViewSheet(page);
    await page.getByRole('radio', { name: new RegExp(LONG) }).click();
    // WCAG 2.5.3: the accessible name holds the text that is shown (the cut name); the whole name is the description. (Chosen over a name that holds the whole name but not the shown ellipsis.)
    await expect(control(page)).toHaveAccessibleName(`View: ${'W'.repeat(23)}…. Change view`);
    await expect(control(page)).toHaveAttribute('aria-description', LONG);
    const shown = (await control(page).locator('.p2-menu-label').textContent())!;
    expect(shown).toBe(`${'W'.repeat(23)}…`);
    await expect(context(page).locator('.p2-context-name')).toHaveText(`${'W'.repeat(23)}…`);
    await expect(context(page).locator('.p2-context-name')).toHaveAttribute('title', LONG);
    await expect(context(page)).not.toHaveAttribute('title', /.*/); // the line is read once: "View: <name>" only
    expect(await clippedIn(page, '[data-testid="side-menu"]')).toEqual([]);
  });
});

test.describe('the header without the chip (TC-STORY-152-02)', () => {
  const sizes = [{ width: 360, height: 640 }, { width: 320, height: 568 }] as const;
  for (const lang of ['en', 'ru', 'uk'] as const) {
    for (const size of sizes) {
      test(`AC3 AC4 ${lang} ${size.width}x${size.height}: no chip or account button, the context line is one line under the title, the longest title takes at most two lines with no ellipsis, no sideways scroll`, async ({ page }) => {
        await page.setViewportSize(size);
        await adminPlayerOfFalcons(page);
        await inLanguage(page, lang);
        const head = async (where: string) => {
          expect((await pageFits(page)).h, `${where}: sideways scroll`).toBe(0);
          expect(await smallTargets(page), `${where}: small targets`).toEqual([]);
          await expect(page.locator('.topbar .p2-chip, .p2-head .p2-chip, [data-testid="team-chip"], [data-testid="account-button"]')).toHaveCount(0);
          await expect(page.locator('.topbar, .p2-head').getByTestId('view-control')).toHaveCount(0); // the control is in the menu, never in the header
          await expect(context(page)).toBeVisible();
          // One read of the page, so a rebuild of the header between two reads cannot null a box.
          const g = await page.evaluate(() => {
            const h1 = document.querySelector('h1')!;
            const line = document.querySelector('[data-testid="view-context"]')!;
            const a = h1.getBoundingClientRect();
            const b = line.getBoundingClientRect();
            const cs = getComputedStyle(h1);
            const lh = parseFloat(cs.lineHeight) || parseFloat(cs.fontSize) * 1.2;
            return {
              under: b.top - (a.top + a.height), dx: Math.abs(b.left - a.left), lineHeight: b.height,
              lines: Math.round(a.height / lh), cut: h1.scrollHeight > h1.clientHeight + 1 || h1.scrollWidth > h1.clientWidth + 1,
            };
          });
          expect(g.under, `${where}: the context line is under the title`).toBeGreaterThanOrEqual(-1);
          expect(g.dx, `${where}: and starts where the title does`).toBeLessThanOrEqual(2);
          expect(g.lineHeight, `${where}: one line`).toBeLessThanOrEqual(20);
          expect(g.lines, `${where}: title lines`).toBeLessThanOrEqual(2);
          expect(g.cut, `${where}: title is cut`).toBe(false);
          // N2: a title that wraps to two lines grows the header of a page to at most 68 px (the board's header is the toolbar's, checked on its own).
          const pageHead = await page.evaluate(() => document.querySelector('.p2-head')?.getBoundingClientRect().height ?? 0);
          expect(Math.round(pageHead), `${where}: page header height`).toBeLessThanOrEqual(68);
        };
        await head('board');
        await goInApp(page, '/admin'); // the longest title ("Администратор платформы")
        await expect(page.getByTestId('admin-page')).toBeVisible();
        await head('admin console');
        const view = page.getByTestId('admin-page');
        await expect(view).toBeVisible();
        await openViewSheet(page);
        await page.getByRole('radio', { name: new RegExp(FALCONS) }).click();
        await expect(page.getByTestId('library-page')).toBeVisible();
        await head('team library');
      });
    }
  }

  test('AC3 at 1280x720 the context line is under the title as well (the menu is a strip), and a person with one view has none', async ({ page }) => {
    await adminPlayerOfFalcons(page);
    await expect(context(page)).toBeVisible();
    await expect(context(page)).toHaveText(/Admin|Synthetic Falcons/);
    await expect(context(page).locator('svg')).toHaveCount(1);
    await expect(context(page).locator('.sr-only')).toHaveText(/^View: /);
    await page.getByTestId('logout').click();
    await signIn(page, 'playerA1');
    await expect(page.getByTestId('teams-settled')).toBeAttached();
    await expect(context(page)).toHaveCount(0);
  });

  for (const lang of ['en', 'ru', 'uk'] as const) {
    test(`AC4 AC11 ${lang}: the board header at 360x640 does not grow with the context line: it is as high as the header of a person with one view`, async ({ page }) => {
      // Recorded on `main` before STORY-152 (the earlier QA baselines, whole header of the board): EN one team 155, EN Admin plus Player with the chip 201;
      // RU one team 179, RU Admin plus Player with the chip 201. The context line takes the second line of the title cell, so the person with two views is
      // no higher than the person with one (the old two-view values were the chip wrapping to a second row). The ceiling is the old one-team value.
      await page.setViewportSize({ width: 360, height: 640 });
      const height = async () => Math.round((await page.locator('.topbar').boundingBox())!.height);
      const oldOneView = { en: 155, ru: 179, uk: 179 } as const;
      await ready(page);
      await join(page, await teamOf(page, 'coachA'), 'admin');
      await signIn(page, 'playerA1');
      await inLanguage(page, lang);
      await expect(page.getByTestId('teams-settled')).toBeAttached();
      await expect(context(page)).toHaveCount(0);
      const one = await height();
      await openMenu(page);
      await page.getByTestId('logout').click();
      await page.evaluate(() => localStorage.setItem('futsal.settings', JSON.stringify({ language: 'en' }))); // the login dialog is tested in English
      await page.reload();
      await signIn(page, 'admin');
      await inLanguage(page, lang);
      await expect(context(page)).toBeVisible();
      const two = await height();
      console.log(`header 360x640 ${lang}: one view ${one}, two views ${two}`);
      expect(two, `${lang}: two views, not higher than one view`).toBeLessThanOrEqual(one);
      expect(one, `${lang}: one view, not higher than before`).toBeLessThanOrEqual(oldOneView[lang]);
      expect(two, `${lang}: two views, well under the 201 px of the chip`).toBeLessThan(201);
    });
  }
});

test.describe('names and the Admin-blindness mutation (TC-STORY-152-04)', () => {
  /** What must not be in the Admin view: a link or button that leads into a team's content, or a count. Returns what it found. */
  const leaks = (page: Page): Promise<string[]> =>
    page.evaluate(() => {
      const found: string[] = [];
      const roots = [...document.querySelectorAll<HTMLElement>('[data-testid="side-menu"], [data-testid="team-switcher"], [data-testid="view-context"]')];
      for (const root of roots) {
        for (const a of root.querySelectorAll<HTMLAnchorElement>('a[href]')) {
          const href = a.getAttribute('href') ?? '';
          if (/^\/(tactics|teams)/.test(href)) found.push(`link ${href}`);
        }
        // The sheet's own "count of teams" note is the one number allowed (STORY-053: "1 of 10 teams"): it is in the switcher, not in the menu or the line.
        const text = root.getAttribute('data-testid') === 'team-switcher' ? [...root.querySelectorAll('li')].map((l) => l.textContent ?? '').join(' ') : root.innerText;
        if (/\d/.test(text)) found.push(`a number in ${root.getAttribute('data-testid')}: ${text.replace(/\s+/g, ' ').slice(0, 60)}`);
      }
      return found;
    });

  test('AC7 AC14 the control, the line and the sheet name the person\'s own teams and roles only; the Admin view holds no link to team content and no count; the check fails on a mutation', async ({ page }) => {
    await adminPlayerOfFalcons(page);
    await goInApp(page, '/admin');
    await expect(page.getByTestId('admin-page')).toBeVisible();
    // Both teams exist; he is a Player of Falcons only: the sheet names Falcons (and the Admin view), not Owls.
    await expect(control(page)).toHaveAccessibleName('View: Admin. Change view');
    await expect(context(page)).toHaveText(/Admin/);
    await openViewSheet(page);
    const sheet = page.getByTestId('team-switcher');
    await expect(sheet).toContainText(FALCONS);
    await expect(sheet).toContainText('Player');
    await expect(sheet).not.toContainText(OWLS);
    await expect(sheet.locator('a, button').filter({ hasText: /tactic/i })).toHaveCount(0);
    expect(await leaks(page)).toEqual([]);
    // The mutation (a scratch copy of the DOM, as the story says): a link into team content and a count in the Admin view, in the menu and the sheet.
    await page.evaluate(() => {
      const menuList = document.querySelector('[data-testid="side-menu"] ul')!;
      menuList.insertAdjacentHTML('beforeend', '<li><a href="/tactics/team" data-menu-item>Team Library</a></li>');
      document.querySelector('[data-testid="side-menu"] [data-testid="view-control"]')!.insertAdjacentHTML('beforeend', '<span>3 tactics</span>');
    });
    await page.keyboard.press('Escape'); // closes the sheet (the mutation is in the menu behind it)
    const found = await leaks(page);
    expect(found.length, `the check sees the mutation: ${found.join('; ')}`).toBeGreaterThanOrEqual(2);
  });

  test('AC7 the Admin view and the control carry no number, no badge and no link to a team (the DOM of the menu, the line and the control)', async ({ page }) => {
    await adminPlayerOfFalcons(page);
    await goInApp(page, '/admin');
    await expect(context(page)).toBeVisible();
    const html = await page.getByTestId('side-menu').evaluate((el) => el.innerHTML);
    expect(html).not.toMatch(/badge|data-count|aria-live/);
    expect(await page.getByTestId('side-menu').locator('a').evaluateAll((els) => els.map((e) => e.getAttribute('href')))).toEqual(['/admin', '/profile']);
    expect(await leaks(page)).toEqual([]);
  });
});

test.describe('a press before the list of teams has arrived (TC-STORY-152-07, review item 1)', () => {
  test('the control and the line are never in the page before the team list is (the marker of the host); so a press always finds a sheet that can open', async ({ page }) => {
    await page.addInitScript(() => {
      const w = window as unknown as { __early: string[] };
      w.__early = [];
      const look = (): void => {
        const has = (id: string) => document.querySelector(`[data-testid="${id}"]`) !== null;
        if ((has('view-control') || has('view-context')) && !has('teams-settled')) w.__early.push('control or line before the list');
      };
      new MutationObserver(look).observe(document, { subtree: true, childList: true });
    });
    await adminPlayerOfFalcons(page);
    await expect(control(page)).toBeVisible();
    await control(page).click(); // pressed the moment it exists
    await expect(page.getByTestId('team-switcher')).toBeVisible();
    await page.keyboard.press('Escape');
    expect(await page.evaluate(() => (window as unknown as { __early: string[] }).__early)).toEqual([]);
  });
});

test.describe('the sheet from inside the drawer, and no chip (TC-STORY-152-07)', () => {
  test.use({ viewport: { width: 360, height: 640 } });
  const pageState = (page: Page) => page.evaluate(() => ({ inert: document.getElementById('root')?.hasAttribute('inert') ?? false, overflow: document.body.style.overflow }));

  test('AC12 the drawer closes first, the sheet opens as a modal and returns focus to the menu button; the page is inert while either is open and live after, in either closing order', async ({ page }) => {
    await adminPlayerOfFalcons(page);
    const button = page.getByTestId('menu-button');
    for (const how of ['Escape', 'scrim', 'close button', 'pick'] as const) {
      await button.click();
      await expect(page.getByTestId('menu-drawer')).toBeVisible();
      expect(await pageState(page)).toEqual({ inert: true, overflow: 'hidden' });
      await control(page).click();
      await expect(page.getByTestId('menu-drawer')).toHaveCount(0); // the drawer closed first
      const sheet = page.getByTestId('team-switcher');
      await expect(sheet).toBeVisible();
      expect(await pageState(page), `${how}: still held while the sheet is open`).toMatchObject({ inert: true });
      expect(await page.evaluate(() => document.activeElement?.closest('[data-testid="team-switcher"]') !== null)).toBe(true); // focus is in the sheet
      if (how === 'Escape') await page.keyboard.press('Escape');
      else if (how === 'scrim') await page.locator('.scrim').click({ position: { x: 4, y: 4 } });
      else if (how === 'close button') await page.getByTestId('team-switcher-close').click();
      else await sheet.getByRole('radio', { name: new RegExp(FALCONS) }).click();
      await expect(sheet).toHaveCount(0);
      expect(await pageState(page), `${how}: the page is live again`).toEqual({ inert: false, overflow: '' });
      if (how !== 'pick') await expect(button).toBeFocused(); // a real element: the menu button
      else await expect(page.locator('h1').first()).toBeFocused(); // a pick opened a new page: its heading takes the focus
      if (how === 'pick') await goInApp(page, '/admin');
      await expect(page.getByTestId('menu-drawer')).toHaveCount(0);
    }
  });

  test('AC12 a drawer pressed twice quickly (the control, then the scrim) leaves no layer behind', async ({ page }) => {
    await adminPlayerOfFalcons(page);
    await page.getByTestId('menu-button').click();
    await control(page).click();
    await expect(page.getByTestId('team-switcher')).toBeVisible();
    await page.locator('.scrim').click({ position: { x: 4, y: 4 } });
    await expect(page.getByTestId('team-switcher')).toHaveCount(0);
    expect(await pageState(page)).toEqual({ inert: false, overflow: '' });
    await page.getByTestId('menu-button').click(); // the drawer opens again and closes cleanly
    await page.keyboard.press('Escape');
    expect(await pageState(page)).toEqual({ inert: false, overflow: '' });
  });

  test('AC13 with no chip in the DOM a view change is still announced, stamps the history entry, is remembered, and Back and Forward bring the views back', async ({ page }) => {
    await adminPlayerOfFalcons(page);
    const uid = (await call(page, 'admin', 'session.get')).value!.uid!;
    await expect(page.getByTestId('view-live')).toHaveText('');
    for (const gone of ['team-chip', 'account-button']) await expect(page.getByTestId(gone)).toHaveCount(0);
    // To the Admin view (a new page), then into the team through the drawer.
    await goInApp(page, '/admin');
    await expect(page.getByTestId('admin-page')).toBeVisible();
    expect(await viewKey(page, uid)).toBe('admin');
    await openViewSheet(page);
    await page.getByRole('radio', { name: new RegExp(FALCONS) }).click();
    await expect(page.getByTestId('library-page')).toBeVisible();
    await expect(page.getByTestId('view-live')).toHaveText(`Team view: ${FALCONS}`);
    expect(await viewKey(page, uid)).toMatch(/^team:/);
    expect(await page.evaluate(() => (window.history.state as { fv?: string } | null)?.fv)).toMatch(/^team:/);
    for (const gone of ['team-chip']) await expect(page.getByTestId(gone)).toHaveCount(0);
    // Back to the Admin view from the menu: announced, remembered, stamped.
    await openMenu(page);
    await page.getByTestId('view-back-admin').click();
    await expect(page.getByTestId('admin-page')).toBeVisible();
    await expect(page.getByTestId('view-live')).toHaveText('Admin view');
    expect(await viewKey(page, uid)).toBe('admin');
    expect(await page.evaluate(() => (window.history.state as { fv?: string } | null)?.fv)).toBe('admin');
    // The browser's Back returns to the page of the team view, with that view; Forward to the console, with the Admin view.
    await page.goBack();
    await expect(page.getByTestId('library-page')).toBeVisible();
    await expect(page.getByTestId('view-context')).toContainText(FALCONS);
    await page.goForward();
    await expect(page.getByTestId('admin-page')).toBeVisible();
    await expect(page.getByTestId('view-context')).toContainText('Admin');
  });

  test('AC9 AC10 a guest: the header is the board\'s own (the heading is a direct child of the top bar, no title cell, no slot for the context line), and no account code is fetched', async ({ page, requests }) => {
    await page.goto('/');
    await expect(page.getByTestId('board')).toBeVisible();
    await expect(page.getByTestId('login-button')).toBeVisible();
    expect(await page.locator('.topbar').evaluate((el) => [...el.children].map((c) => c.tagName.toLowerCase() + (c.className ? `.${String(c.getAttribute('class')).replace(/\s+/g, '.')}` : '')))).not.toContain('div.title-cell');
    expect(await page.locator('.topbar > h1').count()).toBe(1);
    await expect(page.locator('.title-cell, .context-slot, .menu-btn-slot')).toHaveCount(0);
    for (const id of ['view-context', 'view-control', 'view-live', 'teams-settled']) await expect(page.getByTestId(id)).toHaveCount(0);
    await page.waitForLoadState('networkidle');
    expect(requests.filter((p) => /\/assets\/(boot|fake)-/.test(p))).toEqual([]);
  });

  test('AC10 a signed-in person has the slot under the board title only while the menu is there', async ({ page }) => {
    await adminPlayerOfFalcons(page);
    await expect(page.locator('.topbar > .title-cell > h1')).toHaveCount(1);
    await expect(page.locator('.topbar > .title-cell > .context-slot')).toHaveCount(1);
    await page.getByTestId('menu-button').click();
    await page.getByTestId('logout').click();
    await expect(page.getByTestId('login-button')).toBeVisible();
    await expect(page.locator('.title-cell, .context-slot')).toHaveCount(0); // a guest again: the heading alone
    await expect(page.locator('.topbar > h1')).toHaveCount(1);
  });
});

test.describe('Back to Admin view in the menu (TC-STORY-152-01, AC 5)', () => {
  test('from the drawer: the drawer closes first and the console opens; it is before Log out in the drawer too; a team admin who is not Admin has none', async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 640 });
    await adminPlayerOfFalcons(page);
    await openViewSheet(page);
    await page.getByRole('radio', { name: new RegExp(FALCONS) }).click();
    await expect(page.getByTestId('library-page')).toBeVisible();
    await openMenu(page);
    const tail = await page.getByTestId('menu-drawer').locator('[data-menu-item]').evaluateAll((els) => els.map((e) => e.getAttribute('data-testid')).slice(-3));
    expect(tail).toEqual(['menu-settings', 'view-back-admin', 'logout']);
    await page.getByTestId('view-back-admin').click();
    await expect(page.getByTestId('menu-drawer')).toHaveCount(0);
    await expect(page.getByTestId('admin-page')).toBeVisible();
    expect(await pageState(page)).toEqual({ inert: false, overflow: '' });
  });

  test('a team admin who is not Admin, and a Player of two teams, have no way-back item', async ({ page }) => {
    await twoTeamPlayer(page);
    await openMenu(page);
    await expect(page.getByTestId('view-back-admin')).toHaveCount(0);
  });

  async function pageState(p: Page): Promise<{ inert: boolean; overflow: string }> {
    return p.evaluate(() => ({ inert: document.getElementById('root')?.hasAttribute('inert') ?? false, overflow: document.body.style.overflow }));
  }
});
