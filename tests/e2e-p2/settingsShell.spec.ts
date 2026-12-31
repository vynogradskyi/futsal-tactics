import type { Locator, Page } from '@playwright/test';
import { ACCOUNT_CHUNK, dragBy, expect, goInApp, menuGo, openMenu, signIn, signedInMarker, test } from './fixtures';

/**
 * STORY-151, Settings off the board (fake build, synthetic people only): one shell-level panel opened by the menu item and by the gear, the groups per page
 * (design-rules N5), one source for `futsal.settings`, the lock and the Escape stack, and the focus that returns to the real opener.
 */
const settings = (page: Page): Locator => page.getByTestId('settings');
const SETTINGS = 'futsal.settings';
type Fake = { advanceClock(ms: number): void };
const expire = (page: Page): Promise<void> => page.evaluate(() => (window as unknown as { __futsalFake: Fake }).__futsalFake.advanceClock(9 * 3_600_000));
const stored = (page: Page): Promise<Record<string, unknown>> => page.evaluate((k) => JSON.parse(localStorage.getItem(k) ?? '{}') as Record<string, unknown>, SETTINGS);

/** The groups the open panel draws, by the heading of each (a group is absent, never disabled). */
async function groupsOf(page: Page): Promise<string[]> {
  const s = settings(page);
  const names: [string, string][] = [['Colours', 'colors'], ['Labels', 'labels'], ['Board theme', 'theme'], ['Theme', 'theme'], ['Piece style', 'style'], ['Language', 'language']];
  const out: string[] = [];
  for (const [name, key] of names) if ((await s.getByRole('heading', { name, exact: true, level: 3 }).count()) > 0) out.push(key);
  return out;
}

async function openFromMenu(page: Page): Promise<void> {
  await openMenu(page);
  await page.getByTestId('menu-settings').click();
  await expect(settings(page)).toBeVisible();
}

async function saveTactic(page: Page, name: string): Promise<string> {
  await page.getByTestId('record').click();
  await dragBy(page, 's1-1', 80, 20);
  await expect(page.getByTestId('step-count')).toHaveText('1 step');
  await page.getByTestId('stop').click();
  await page.getByTestId('save-button').click();
  const dialog = page.getByRole('dialog', { name: 'Save tactic' });
  await dialog.getByTestId('save-name').fill(name);
  await dialog.getByTestId('save-vis-private').check();
  await dialog.getByTestId('save-submit').click();
  await expect(page.getByTestId('save-done')).toContainText('Saved to');
  const href = await page.getByTestId('save-view').getAttribute('href');
  return href!.replace('/tactics/', '');
}

test.describe('the panel over the board and over a page (TC-STORY-151-01, AC 1, 2, 5, 6)', () => {
  test('1280x720: the item opens the right panel over the board, the theme shows behind it at once, Escape and an outside press close it, focus goes back to the item; the gear opens the same panel and gets the focus back; the menu is inert behind it', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 720 });
    await page.goto('/');
    await signIn(page, 'playerA1');
    const item = page.getByTestId('menu-settings');
    await item.click();
    await expect(settings(page)).toBeVisible();
    const box = (await settings(page).boundingBox())!;
    expect(Math.round(box.width)).toBe(400);
    expect(Math.round(box.x + box.width)).toBe(1280);
    await expect(page.getByTestId('board')).toBeVisible(); // the board is behind it
    expect(await page.getByTestId('side-menu').evaluate((el) => el.closest('[inert]') !== null)).toBe(true);
    await settings(page).getByRole('radiogroup', { name: 'Board theme' }).getByRole('radio', { name: /Blue/ }).click();
    await expect(page.locator('.app')).toHaveAttribute('data-theme', 'blue'); // the preview is the board itself
    await page.keyboard.press('Escape');
    await expect(settings(page)).toHaveCount(0);
    await expect(item).toBeFocused();
    expect(await page.getByTestId('side-menu').evaluate((el) => el.closest('[inert]') !== null)).toBe(false);
    await item.click();
    await page.locator('.scrim').click({ position: { x: 5, y: 5 } }); // an outside press
    await expect(settings(page)).toHaveCount(0);
    await expect(item).toBeFocused();
    const gear = page.getByTestId('open-settings');
    await gear.click();
    await expect(settings(page)).toBeVisible();
    await expect(page.getByTestId('settings')).toHaveCount(1); // one panel, not two
    await page.keyboard.press('Escape');
    await expect(gear).toBeFocused();
  });

  test('on a library page the item opens the panel over the page and focus returns to the item', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 720 });
    await page.goto('/');
    await signIn(page, 'playerA1');
    await menuGo(page, 'My tactics');
    await expect(page.getByTestId('library-page')).toBeVisible();
    const item = page.getByTestId('menu-settings');
    await item.click();
    await expect(settings(page)).toBeVisible();
    await expect(page.getByTestId('library-page')).toBeVisible();
    expect(await page.getByTestId('side-menu').evaluate((el) => el.closest('[inert]') !== null)).toBe(true);
    await page.keyboard.press('Escape');
    await expect(settings(page)).toHaveCount(0);
    await expect(item).toBeFocused();
  });

  test('360x640: from the drawer the drawer closes first, the panel is a bottom sheet, and focus goes back to the menu button, on the board and on a page', async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 640 });
    await page.goto('/');
    await signIn(page, 'playerA1');
    for (const where of ['board', 'library'] as const) {
      if (where === 'library') await menuGo(page, 'My tactics');
      await page.getByTestId('menu-button').click();
      await expect(page.getByTestId('menu-drawer')).toBeVisible();
      await page.getByTestId('menu-settings').click();
      await expect(page.getByTestId('menu-drawer')).toHaveCount(0);
      await expect(settings(page)).toBeVisible();
      const box = (await settings(page).boundingBox())!;
      expect(Math.abs(box.y + box.height - 640)).toBeLessThan(1);
      expect(Math.round(box.width)).toBe(360);
      await page.keyboard.press('Escape');
      await expect(settings(page)).toHaveCount(0);
      await expect(page.getByTestId('menu-button')).toBeFocused();
    }
  });

  test('the browser Back under an open panel closes it and leaves no panel on the next page', async ({ page }) => {
    await page.goto('/');
    await signIn(page, 'playerA1');
    await menuGo(page, 'My tactics');
    await expect(page.getByTestId('library-page')).toBeVisible();
    await page.getByTestId('menu-settings').click();
    await expect(settings(page)).toBeVisible();
    await page.goBack();
    await expect(page.getByTestId('board')).toBeVisible();
    await expect(settings(page)).toHaveCount(0);
    await expect(page.locator('#root')).not.toHaveAttribute('inert', '');
  });
});

test.describe('the groups follow the page (TC-STORY-151-02, AC 3, 4)', () => {
  test('Player: the board holds every group, the tactic page Language, Theme and Labels, the lists Language and Theme, Team and Profile Language only', async ({ page }) => {
    await page.goto('/');
    await signIn(page, 'playerA1');
    await openFromMenu(page);
    expect(await groupsOf(page)).toEqual(['colors', 'labels', 'theme', 'style', 'language']);
    await expect(settings(page).getByTestId('device-note')).toBeVisible(); // today's whole panel on the board
    await page.keyboard.press('Escape');
    const id = await saveTactic(page, 'Settings page check');
    await menuGo(page, 'My tactics');
    await expect(page.getByTestId('library-page')).toBeVisible();
    await openFromMenu(page);
    expect(await groupsOf(page)).toEqual(['theme', 'language']);
    await page.keyboard.press('Escape');
    await menuGo(page, 'Team Library');
    await expect(page.getByTestId('library-page')).toBeVisible();
    await openFromMenu(page);
    expect(await groupsOf(page)).toEqual(['theme', 'language']);
    await page.keyboard.press('Escape');
    await goInApp(page, `/tactics/${id}`);
    await expect(page.getByTestId('tactic-stage')).toBeVisible();
    await openFromMenu(page);
    expect(await groupsOf(page)).toEqual(['labels', 'theme', 'language']);
    // the tactic's own theme radios stay as they are (AC 4), and the stage behind the panel is the preview
    await settings(page).getByRole('radiogroup', { name: 'Theme' }).getByRole('radio', { name: /Blue/ }).click();
    await expect(page.getByTestId('tactic-stage')).toHaveAttribute('data-theme', 'blue');
    await expect(page.getByTestId('theme-blue')).toBeChecked();
    await page.keyboard.press('Escape');
    await menuGo(page, 'Team');
    await expect(page.getByTestId('team-page')).toBeVisible();
    await openFromMenu(page);
    expect(await groupsOf(page)).toEqual(['language']);
    await page.keyboard.press('Escape');
    await menuGo(page, 'Profile');
    await expect(page.getByTestId('profile-page')).toBeVisible();
    await openFromMenu(page);
    expect(await groupsOf(page)).toEqual(['language']);
    await expect(settings(page).getByRole('heading', { name: 'Settings', level: 2 })).toBeVisible();
    await expect(settings(page).locator('[data-close-settings]')).toBeVisible();
    // absent, never disabled: no theme card, swatch or label mode exists on these pages
    expect(await settings(page).locator('.theme-card, .swatch-btn, .label-mode[data-labels], [data-style]').count()).toBe(0);
  });

  test('Team admin and Admin: the same groups; the Admin console holds Language only', async ({ page }) => {
    await page.goto('/');
    await signIn(page, 'coachA');
    await openFromMenu(page);
    expect(await groupsOf(page)).toEqual(['colors', 'labels', 'theme', 'style', 'language']);
    await page.keyboard.press('Escape');
    await menuGo(page, 'My tactics');
    await openFromMenu(page);
    expect(await groupsOf(page)).toEqual(['theme', 'language']);
    await page.keyboard.press('Escape');
    await page.getByTestId('logout').click();
    await expect(page.getByTestId('login-button')).toBeVisible();
    await signIn(page, 'admin');
    await menuGo(page, 'Teams management');
    await expect(page.getByTestId('admin-page')).toBeVisible();
    await openFromMenu(page);
    expect(await groupsOf(page)).toEqual(['language']);
  });

  test('a former member has Settings on the board and on the Teams page; the panel there holds Language only', async ({ page }) => {
    await page.goto('/');
    await signIn(page, 'former');
    await page.getByTestId('menu-board').click();
    await expect(page.getByTestId('board')).toBeVisible();
    await openFromMenu(page);
    expect(await groupsOf(page)).toEqual(['colors', 'labels', 'theme', 'style', 'language']);
    await page.keyboard.press('Escape');
    await goInApp(page, '/teams');
    await expect(page.getByTestId('no-team')).toBeVisible();
    await openFromMenu(page);
    expect(await groupsOf(page)).toEqual(['language']);
  });

  test('Theme, Language and Labels are per-viewer: a change on a page is not in any saved tactic', async ({ page }) => {
    await page.goto('/');
    await signIn(page, 'playerA1');
    const id = await saveTactic(page, 'Viewer only');
    await goInApp(page, `/tactics/${id}`);
    await expect(page.getByTestId('tactic-stage')).toBeVisible();
    await openFromMenu(page);
    await settings(page).getByRole('radiogroup', { name: 'Theme' }).getByRole('radio', { name: /White/ }).click();
    await settings(page).getByRole('radiogroup', { name: 'Labels' }).getByRole('radio', { name: /None/ }).click();
    expect(await stored(page)).toMatchObject({ theme: 'white', labels: 'none' });
    const world = await page.evaluate(() => sessionStorage.getItem('futsal.fake.world') ?? '');
    const tactic = Object.entries(JSON.parse(world) as Record<string, unknown>).filter(([k]) => /\/tactics\/[^/]+$/.test(k)).map(([, v]) => JSON.stringify(v));
    expect(tactic.length).toBeGreaterThan(0);
    for (const doc of tactic) expect(doc).not.toMatch(/"(theme|labels|language|white|numbersNames)"/);
  });
});

test.describe('RU and UK at 360x640 (TC-STORY-151-03, AC 7)', () => {
  for (const [lang, title] of [['ru', 'Настройки'], ['uk', 'Налаштування']] as const) {
    test(`${lang}: the panel on the board and on a page has its words, fits the screen and does not scroll sideways`, async ({ page }) => {
      await page.setViewportSize({ width: 360, height: 640 });
      await page.goto('/');
      await signIn(page, 'playerA1');
      await page.evaluate(([k, l]) => localStorage.setItem(k!, JSON.stringify({ language: l })), [SETTINGS, lang] as const);
      await page.reload();
      await expect(signedInMarker(page)).toBeVisible();
      for (const where of ['board', 'library'] as const) {
        if (where === 'library') await goInApp(page, '/tactics');
        if (where === 'library') await expect(page.getByTestId('library-page')).toBeVisible();
        await openMenu(page);
        await page.getByTestId('menu-settings').click();
        await expect(settings(page).getByRole('heading', { name: title, level: 2 })).toBeVisible();
        const box = (await settings(page).boundingBox())!;
        expect(box.x).toBeGreaterThanOrEqual(-0.5);
        expect(box.x + box.width).toBeLessThanOrEqual(360.5);
        expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
        // no text of the panel is clipped sideways
        const clipped = await settings(page).evaluate((el) => [...el.querySelectorAll<HTMLElement>('h2, h3, h4, p, button span, .btn')].filter((n) => n.scrollWidth > n.clientWidth + 1).map((n) => n.textContent));
        expect(clipped).toEqual([]);
        const english = await settings(page).innerText();
        expect(english).not.toMatch(/Board theme|Colours|Piece style|Settings/);
        await page.keyboard.press('Escape');
        await expect(settings(page)).toHaveCount(0);
      }
    });
  }
});

test.describe('one source for the settings, the lock, the Escape stack, the real opener (TC-STORY-151-06, AC 10 to 13)', () => {
  test('AC10 the language chosen on a library page survives a theme chosen on the board, and a theme chosen first survives a language chosen later; reload keeps both', async ({ page }) => {
    await page.goto('/');
    await signIn(page, 'playerA1');
    // order 1: language on /tactics, then the board, then the theme
    await menuGo(page, 'My tactics');
    await expect(page.getByTestId('library-page')).toBeVisible();
    await openFromMenu(page);
    await settings(page).getByRole('radio', { name: 'Русский' }).click();
    await expect(settings(page).getByRole('heading', { name: 'Настройки', level: 2 })).toBeVisible();
    await page.keyboard.press('Escape');
    await page.getByTestId('menu-board').click();
    await expect(page.getByTestId('board')).toBeVisible();
    await page.getByTestId('open-settings').click();
    await settings(page).getByRole('radiogroup', { name: 'Тема доски' }).getByRole('radio', { name: /Син/ }).click();
    await page.keyboard.press('Escape');
    expect(await stored(page)).toMatchObject({ language: 'ru', theme: 'blue' });
    await page.reload();
    await expect(page.locator('.app')).toHaveAttribute('data-theme', 'blue');
    await expect(page.getByTestId('open-settings')).toHaveAttribute('aria-label', 'Открыть настройки');
    // order 2: the theme on the board first, the language on a page later, with no reload between
    await page.getByTestId('open-settings').click();
    await settings(page).getByRole('radiogroup', { name: 'Тема доски' }).getByRole('radio', { name: /Бел/ }).click();
    await page.keyboard.press('Escape');
    await goInApp(page, '/profile');
    await expect(page.getByTestId('profile-page')).toBeVisible();
    await openFromMenu(page);
    await settings(page).getByRole('radio', { name: 'English' }).click();
    await page.keyboard.press('Escape');
    await page.getByTestId('menu-board').click();
    await expect(page.locator('.app')).toHaveAttribute('data-theme', 'white');
    expect(await stored(page)).toMatchObject({ language: 'en', theme: 'white' });
  });

  test('AC12 the board stays locked and the page inert while the panel is open, also from the menu; both are released at close', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 720 });
    await page.goto('/');
    await signIn(page, 'playerA1');
    await page.getByTestId('record').click();
    await openFromMenu(page);
    await expect(page.locator('#root')).toHaveAttribute('inert', '');
    await expect(page.locator('.app .workspace')).toHaveAttribute('inert', '');
    expect(await settings(page).evaluate((el) => el.closest('#root') === null)).toBe(true); // drawn outside the inert subtree
    await expect(page.getByTestId('colors-locked')).toBeVisible(); // colours cannot change while a recording exists
    await page.keyboard.press('Escape');
    await expect(page.locator('#root')).not.toHaveAttribute('inert', '');
    await expect(page.locator('.app .workspace')).not.toHaveAttribute('inert', '');
    await dragBy(page, 's1-1', 80, 20); // the board takes a move again
    await expect(page.getByTestId('step-count')).toHaveText('1 step');
  });

  test('AC12 a dialog opened over Settings closes first on Escape, then Settings; the page stays inert until the last layer is gone', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 720 });
    await page.goto('/');
    await signIn(page, 'coachA');
    await openFromMenu(page);
    await expire(page);
    await expect(page.getByTestId('session-expired')).toBeVisible();
    await page.getByTestId('session-expired-signin').click();
    const login = page.getByRole('dialog', { name: 'Log in' });
    await expect(login).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(login).toHaveCount(0);
    await expect(settings(page)).toBeVisible(); // Settings is still there
    await expect(page.locator('#root')).toHaveAttribute('inert', '');
    await page.keyboard.press('Escape');
    await expect(settings(page)).toHaveCount(0);
    await expect(page.locator('#root')).not.toHaveAttribute('inert', '');
  });

  test('AC13 focus returns to the real opener in the three cases: the item, the gear, and the menu button after the drawer', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 720 });
    await page.goto('/');
    await signIn(page, 'playerA1');
    const opened = async (): Promise<void> => expect(settings(page)).toBeVisible();
    const closed = async (): Promise<void> => {
      await page.keyboard.press('Escape');
      await expect(settings(page)).toHaveCount(0);
    };
    await page.getByTestId('menu-settings').click();
    await opened();
    await closed();
    await expect(page.getByTestId('menu-settings')).toBeFocused();
    await page.getByTestId('open-settings').click();
    await opened();
    await closed();
    await expect(page.getByTestId('open-settings')).toBeFocused();
    await page.setViewportSize({ width: 768, height: 1024 });
    await page.getByTestId('menu-button').click();
    await page.getByTestId('menu-settings').click();
    await opened();
    await closed();
    await expect(page.getByTestId('menu-button')).toBeFocused();
    // and from the gear again, after the drawer: the gear is its own opener
    await page.getByTestId('open-settings').click();
    await opened();
    await closed();
    await expect(page.getByTestId('open-settings')).toBeFocused();
  });

  test('AC11 no board-only group or action off the board: the colours exist on the board only, and a colour chosen from the menu\'s panel reaches the board', async ({ page }) => {
    await page.goto('/');
    await signIn(page, 'playerA1');
    await openFromMenu(page);
    const before = await page.locator('[data-piece="s1-1"]').first().innerHTML();
    await settings(page).getByRole('radiogroup').filter({ has: page.locator('.swatch-btn') }).first().locator('.swatch-btn:not([aria-disabled="true"])').nth(2).click();
    await expect(page.locator('[data-piece="s1-1"]').first()).not.toHaveJSProperty('innerHTML', before);
    await page.keyboard.press('Escape');
    await menuGo(page, 'My tactics');
    await openFromMenu(page);
    expect(await settings(page).locator('.swatch-btn, [data-testid^="warnings-"], [data-testid="ball-line"]').count()).toBe(0);
  });
});

test('TC-STORY-151-05 a guest: the gear opens the same panel with every group, nothing new is drawn, and the account code is not fetched', async ({ page, requests }) => {
  await page.goto('/');
  await expect(page.getByTestId('board')).toBeVisible();
  await expect(page.getByTestId('menu-settings')).toHaveCount(0); // a guest has no menu
  await page.getByTestId('open-settings').click();
  await expect(settings(page)).toBeVisible();
  expect(await groupsOf(page)).toEqual(['colors', 'labels', 'theme', 'style', 'language']);
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('open-settings')).toBeFocused();
  expect(requests.filter((u) => ACCOUNT_CHUNK.test(u))).toEqual([]);
});

test.describe('the ring and the scroll lock of the panel (review round)', () => {
  test('Tab reaches the privacy link, the last control of the panel, and wraps to the close button; Shift+Tab from the close button goes back to the link', async ({ page }) => {
    await page.goto('/');
    await page.getByTestId('open-settings').click();
    await expect(settings(page)).toBeVisible();
    const link = page.getByTestId('settings-privacy');
    await link.focus();
    await page.keyboard.press('Tab');
    await expect(page.locator('[data-close-settings]')).toBeFocused();
    await page.keyboard.press('Shift+Tab');
    await expect(link).toBeFocused();
  });

  test('Tab alone walks to the link (Chromium: WebKit automation skips links in the Tab order)', async ({ page, browserName }) => {
    test.skip(browserName === 'webkit', 'Safari does not Tab to links by default');
    await page.goto('/');
    await page.getByTestId('open-settings').click();
    await expect(settings(page)).toBeVisible();
    for (let i = 0; i < 40; i++) {
      if (await page.getByTestId('settings-privacy').evaluate((el) => el === document.activeElement)) return;
      await page.keyboard.press('Tab');
    }
    throw new Error('Tab never reached the privacy link');
  });

  test('360x640: the page behind a long library page does not scroll while the panel is open, and the scroll comes back at close', async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 640 });
    await page.goto('/');
    await signIn(page, 'playerA1');
    await menuGo(page, 'My tactics');
    await expect(page.getByTestId('library-page')).toBeVisible();
    await page.evaluate(() => {
      const spacer = document.createElement('div');
      spacer.style.height = '3000px';
      document.querySelector('.p2-main')!.append(spacer);
    });
    const scroller = (): Promise<number> => page.evaluate(() => document.scrollingElement!.scrollTop);
    const before = await page.evaluate(() => document.body.style.overflow);
    await openFromMenu(page);
    expect(await page.evaluate(() => document.body.style.overflow)).toBe('hidden');
    await page.mouse.move(60, 200);
    await page.mouse.wheel(0, 500); // a wheel does not move the page (the computed overflow above is the real proof: this harness's document may not wheel-scroll at all)
    await page.waitForTimeout(300);
    expect(await scroller()).toBe(0);
    await page.keyboard.press('Escape');
    await expect(settings(page)).toHaveCount(0);
    expect(await page.evaluate(() => document.body.style.overflow)).toBe(before);
    expect(await page.evaluate(() => getComputedStyle(document.body).overflow)).not.toBe('hidden'); // the page is free to scroll again
  });

  test('on the board the panel locks the scroll and gives back the value it found (counted with the lock of the drawer)', async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 640 });
    await page.goto('/');
    await signIn(page, 'playerA1');
    const before = await page.evaluate(() => document.body.style.overflow);
    await page.getByTestId('open-settings').click();
    await expect(settings(page)).toBeVisible();
    expect(await page.evaluate(() => document.body.style.overflow)).toBe('hidden');
    await page.keyboard.press('Escape');
    await expect(settings(page)).toHaveCount(0);
    expect(await page.evaluate(() => document.body.style.overflow)).toBe(before);
  });
});
