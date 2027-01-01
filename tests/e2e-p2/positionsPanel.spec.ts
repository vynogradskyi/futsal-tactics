import type { Page } from '@playwright/test';
import { dragBy, expect, goInApp, signIn, test } from './fixtures';
import { columns, L, rectOf, settledCourt, visibleShare } from '../e2e/positionsHelpers';

/**
 * STORY-149, the Positions panel in the right slot of a SIGNED-IN person (fake build, synthetic people only): the board columns beside the menu's strip or
 * panel (design-rules N7 a), the menu's give-way rule, Record with the menu, Settings over the slot, the Admin and a person with a team. The guest side is
 * tests/e2e/positionsPanel.spec.ts. Widths come from `config.layout`.
 */
const KEY = 'futsal.menu.expanded';
const btn = (page: Page) => page.getByTestId('positions');
const panel = (page: Page) => page.getByTestId('positions-panel');
const menu = (page: Page) => page.getByTestId('side-menu');

async function enter(page: Page, w: number, h: number, persona = 'playerA1', expanded?: boolean): Promise<void> {
  await page.setViewportSize({ width: w, height: h });
  await page.goto('/');
  if (expanded !== undefined) await page.evaluate(([k, v]) => localStorage.setItem(k!, v!), [KEY, String(expanded)]);
  await signIn(page, persona);
  if (expanded !== undefined) {
    await page.reload();
    await expect(menu(page)).toBeVisible();
  }
}
const open = async (page: Page): Promise<void> => {
  if ((await btn(page).getAttribute('aria-expanded')) !== 'true') await btn(page).click();
  await expect(panel(page)).toBeVisible();
};

test.describe('TC-STORY-149-01 the board column beside the menu', () => {
  // [viewport width, height, the menu's choice, the menu as shown while the slot is open, the board column with the slot open, with it closed]
  const rows = [
    [1024, 768, false, 'strip', 668, 968],
    [1100, 700, false, 'strip', 744, 1044],
    [1280, 720, false, 'strip', 924, 1224],
    [1280, 720, true, 'expanded', 748, 1048],
    [1366, 768, false, 'strip', 1010, 1310],
    [1366, 768, true, 'expanded', 834, 1134],
    [1440, 900, true, 'expanded', 908, 1208],
    [1920, 1080, true, 'expanded', 1388, 1688],
  ] as const;
  for (const [w, h, choice, shown, withSlot, closed] of rows) {
    test(`${w}x${h} menu ${choice ? 'expanded' : 'strip'} by choice: ${withSlot} with the panel open, ${closed} closed; the court is at least 85% of it`, async ({ page }) => {
      expect(withSlot).toBe(w - (shown === 'strip' ? L.menuStripWidth : L.menuWidth) - L.sideSlotWidth); // the table of N7 is the arithmetic of config
      await enter(page, w, h, 'playerA1', choice);
      await open(page);
      await expect(menu(page)).toHaveAttribute('data-state', shown);
      await expect.poll(async () => (await columns(page)).col.width).toBe(withSlot);
      await settledCourt(page);
      const c = await columns(page);
      expect(c.panel!.width).toBe(L.sideSlotWidth);
      expect(c.panel!.right).toBe(w);
      expect(c.court.width / c.col.width).toBeGreaterThanOrEqual(0.85);
      if (w >= L.railOpenMinWidth) expect(c.col.width).toBeGreaterThanOrEqual(724);
      const m = (await rectOf(page, '[data-testid="side-menu"]'))!;
      expect(m.x).toBe(0); // the left holds only the menu
      expect(c.col.x).toBeGreaterThanOrEqual(m.right);
      await btn(page).click();
      await expect(panel(page)).toHaveCount(0);
      await expect.poll(async () => (await columns(page)).col.width).toBe(closed);
    });
  }
});

test.describe('TC-STORY-149-03 the menu and the slot', () => {
  test('1280 with the menu expanded by choice: the panel opens, the menu stays expanded (748)', async ({ page }) => {
    await enter(page, 1280, 720, 'playerA1', true);
    await btn(page).click(); // the default-open panel is closed by this press, so press again
    if (!(await panel(page).count())) await btn(page).click();
    await expect(panel(page)).toBeVisible();
    await expect(menu(page)).toHaveAttribute('data-state', 'expanded');
    await expect.poll(async () => (await columns(page)).col.width).toBe(1280 - L.menuWidth - L.sideSlotWidth);
  });
  test('1100 with the stored choice expanded: the slot sends the menu to the strip, closing it brings the menu back; Expand with the slot open closes the slot', async ({ page }) => {
    await enter(page, 1100, 800, 'playerA1', true);
    await expect(menu(page)).toHaveAttribute('data-state', 'expanded');
    await btn(page).click();
    await expect(panel(page)).toBeVisible();
    await expect(menu(page)).toHaveAttribute('data-state', 'strip');
    expect(await page.evaluate((k) => localStorage.getItem(k), KEY)).toBe('true'); // the choice is not rewritten
    await btn(page).click();
    await expect(panel(page)).toHaveCount(0);
    await expect(menu(page)).toHaveAttribute('data-state', 'expanded');
    await btn(page).click();
    await expect(menu(page)).toHaveAttribute('data-state', 'strip');
    await page.getByTestId('menu-collapse').focus();
    await page.keyboard.press('Enter');
    await expect(panel(page)).toHaveCount(0);
    await expect(menu(page)).toHaveAttribute('data-state', 'expanded');
    await expect(page.getByTestId('menu-collapse')).toBeFocused();
  });
});

test.describe('TC-STORY-149-04 Record with the menu: 0 px', () => {
  for (const [w, h] of [[1024, 768], [1100, 700], [1279, 720], [1280, 720], [1440, 900]] as const) {
    test(`${w}x${h}: Record and the first step leave the court and the board column exactly as they were`, async ({ page }) => {
      await enter(page, w, h);
      await open(page);
      const idle = await settledCourt(page);
      const col = (await columns(page)).col;
      await page.getByTestId('record').click();
      await expect(page.getByTestId('rec-indicator')).toBeVisible();
      await expect(panel(page)).toBeVisible();
      const before = await settledCourt(page);
      expect(before).toEqual(idle); // Record: 0 px (the toolbar's second row is reserved at 1024 to 1279)
      expect((await columns(page)).col).toEqual(col);
      await dragBy(page, 's1-1', 80, 20);
      await expect(page.getByTestId('step-count')).toHaveText('1 step');
      await expect(page.getByTestId('step-panel')).toBeVisible();
      expect(await settledCourt(page)).toEqual(before);
      const c = await columns(page);
      expect(c.col).toEqual(col);
      expect(c.steps!.width).toBe(L.sideSlotWidth);
      await expect(btn(page)).toHaveAttribute('aria-disabled', 'true');
    });
  }
  test('1024 panel closed, no steps, Record: the slot opens at 300 px (the documented exception; the strip stays)', async ({ page }) => {
    await enter(page, 1024, 768);
    await expect(panel(page)).toHaveCount(0);
    await expect.poll(async () => (await columns(page)).col.width).toBe(1024 - L.menuStripWidth);
    await page.getByTestId('record').click();
    await expect(page.getByTestId('steps-empty')).toBeVisible();
    await expect.poll(async () => (await columns(page)).col.width).toBe(1024 - L.menuStripWidth - L.sideSlotWidth);
    await expect(menu(page)).toHaveAttribute('data-state', 'strip');
  });
});

test.describe('TC-STORY-149-05 Settings over the slot, with the strip', () => {
  for (const [w, h, visible] of [[1280, 720, 824], [1024, 768, 568]] as const) {
    test(`${w}x${h}: the visible board column is ${visible}; the slot and the court do not move; the court's visible share is at least 85%`, async ({ page }) => {
      await enter(page, w, h);
      await open(page);
      const court = await settledCourt(page);
      const slot = (await columns(page)).panel!;
      const col = (await columns(page)).col;
      await page.getByTestId('menu-settings').click();
      await expect(page.getByTestId('settings')).toBeVisible();
      expect(await settledCourt(page)).toEqual(court);
      expect(await rectOf(page, '[data-testid="positions-panel"]')).toEqual(slot);
      const s = (await rectOf(page, '[data-testid="settings"]'))!;
      expect(s.width).toBe(400);
      expect(s.right).toBe(w);
      expect(s.x).toBe(slot.x - (400 - L.sideSlotWidth)); // covers the slot first, then the last 100 px of the board column
      expect(s.x - col.x).toBe(visible);
      expect(visibleShare(court, s.x)).toBeGreaterThanOrEqual(0.85);
      expect(await page.evaluate(() => document.querySelector('[data-testid="side-menu"]')!.closest('[inert]') !== null)).toBe(true);
    });
  }
});

test.describe('TC-STORY-149-13 and 14 no team section, no request; the accepted 668', () => {
  test('1024x768 with the slot open the board column is exactly 668 (accepted, OQ-2, PD-42) and the court is at least 85% of it', async ({ page }) => {
    await enter(page, 1024, 768);
    await open(page);
    await expect.poll(async () => (await columns(page)).col.width).toBe(668); // accepted, OQ-2, PD-42
    await settledCourt(page);
    const c = await columns(page);
    expect(c.col.width).toBe(1024 - L.menuStripWidth - L.sideSlotWidth);
    expect(c.court.width / c.col.width).toBeGreaterThanOrEqual(0.85);
  });
  for (const persona of ['playerA1', 'former']) {
    test(`${persona}: the same six cards and an empty team slot; opening, applying and undoing make no request`, async ({ page, requests }) => {
      await enter(page, 1280, 720, persona);
      await page.getByTestId('menu-board').click().catch(() => undefined);
      await expect(page.getByTestId('board')).toBeVisible();
      await open(page);
      await expect(page.getByTestId('preset-list').getByRole('button')).toHaveCount(6);
      const slot = page.locator('[data-slot="team-positions"]');
      expect(await slot.evaluate((el) => ({ h: el.getBoundingClientRect().height, kids: el.children.length, text: el.textContent }))).toEqual({ h: 0, kids: 0, text: '' });
      await page.waitForLoadState('networkidle');
      const n = requests.length;
      await page.getByTestId('preset-startAttack').click();
      await page.getByTestId('preset-undo').click();
      await page.getByTestId('positions-close').click();
      await btn(page).click();
      await expect(panel(page)).toBeVisible();
      expect(requests.length).toBe(n);
    });
  }
  test('the Admin: the same six cards and an empty team slot, no request (Admin blindness: nothing of any team is read or drawn)', async ({ page, requests }) => {
    await enter(page, 1280, 720, 'admin');
    await goInApp(page, '/');
    await expect(page.getByTestId('board')).toBeVisible();
    await open(page);
    await expect(page.getByTestId('preset-list').getByRole('button')).toHaveCount(6);
    expect(await page.locator('[data-slot="team-positions"]').evaluate((el) => ({ h: el.getBoundingClientRect().height, kids: el.children.length }))).toEqual({ h: 0, kids: 0 });
    await page.waitForLoadState('networkidle');
    const n = requests.length;
    await page.getByTestId('preset-startAttack').click();
    await page.getByTestId('preset-undo').click();
    expect(requests.length).toBe(n);
  });
});
