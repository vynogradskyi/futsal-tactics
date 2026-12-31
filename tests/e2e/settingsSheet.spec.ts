import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { LANGS, SHEET, TITLES, titleReport, capPx, courtFill, courtFloor, useLanguage, piecesBelow, rectNow, settledHeight, settledRect, sheetGeometry, smallInSheet } from './settingsSheetHelpers';

/**
 * STORY-153, the Settings sheet on a phone in portrait (design-rules N6), guest board: a short sheet, a peek state, a clear scrim over the board.
 * Numbers come from config. Emulation only (Chromium and WebKit); the real devices are the owner's TC-STORY-153-10.
 */
const sheet = (page: Page) => page.getByTestId('settings');
const collapse = (page: Page) => page.getByTestId('settings-collapse');
const closeBtn = (page: Page) => page.locator('[data-close-settings]');
const root = (page: Page) => page.locator('#root');
const PORTRAIT = [[360, 640], [390, 844], [320, 568], [768, 1024]] as const;

test.beforeEach(async ({ page }) => {
  await page.goto('/');
  await expect(page.getByTestId('board')).toBeVisible();
});

async function open(page: Page, w: number, h: number): Promise<void> {
  await page.setViewportSize({ width: w, height: h });
  await page.getByTestId('open-settings').click();
  await expect(sheet(page)).toBeVisible();
  await settledHeight(page);
}

test.describe('TC-STORY-153-01 the height cap (AC 1)', () => {
  for (const [w, h] of PORTRAIT) {
    test(`${w}x${h}: the sheet is a bottom sheet of at most the cap of config`, async ({ page }) => {
      await open(page, w, h);
      const g = await sheetGeometry(page, 'board');
      expect(g.sheetHeight).toBeLessThanOrEqual(capPx(h) + 0.5);
      expect(g.sheetHeight).toBeGreaterThan(SHEET.settingsSheetPeek);
      expect(Math.abs(g.sheetTop + g.sheetHeight - h)).toBeLessThan(1);
    });
  }

  // AC 1 (reworded, N6 and OQ-3): a partial preview when expanded, the almost whole court in peek, and the court never moves.
  for (const lang of LANGS) for (const [w, h] of PORTRAIT) {
    test(`${lang} ${w}x${h}: the court's top is visible and at least 35% of it is above the sheet; its rectangle never changes; peek covers at most the peek row`, async ({ page }, info) => {
      await useLanguage(page, lang);
      await page.setViewportSize({ width: w, height: h });
      const closed = await settledRect(page, 'board');
      await page.getByTestId('open-settings').click();
      await expect(sheet(page)).toBeVisible();
      await settledHeight(page);
      expect(await rectNow(page, 'board')).toEqual(closed); // 0 px when the sheet opens
      const g = await sheetGeometry(page, 'board');
      expect(g.courtTop).toBeGreaterThanOrEqual(0);
      expect(g.courtTop).toBeLessThan(g.sheetTop);
      const above = (Math.min(g.courtBottom, g.sheetTop) - g.courtTop) / closed.height;
      info.annotations.push({ type: 'court-above-sheet', description: `${lang} ${w}x${h} ${(above * 100).toFixed(1)}%` });
      expect(above).toBeGreaterThanOrEqual(courtFloor(lang, w));
      await collapse(page).click();
      expect(await settledHeight(page)).toBe(SHEET.settingsSheetPeek);
      expect(await rectNow(page, 'board')).toEqual(closed); // 0 px when it collapses
      const p = await sheetGeometry(page, 'board');
      const covered = Math.max(0, p.courtBottom - p.sheetTop);
      expect(covered).toBeLessThanOrEqual(SHEET.settingsSheetPeek);
      info.annotations.push({ type: 'peek-covers', description: `${lang} ${w}x${h} ${Math.round(covered)} px; pieces under the row at the start layout: ${JSON.stringify(await piecesBelow(page, p.sheetTop))}` });
      await collapse(page).click();
      await settledHeight(page);
      expect(await rectNow(page, 'board')).toEqual(closed); // 0 px when it expands
    });
  }
});

test.describe('TC-STORY-153-02 the preview behind the sheet (AC 2)', () => {
  test('360x640: a theme change repaints the court at once, the scrim is fully transparent with no blur and still catches an outside press', async ({ page }) => {
    await open(page, 360, 640);
    const wood = await courtFill(page);
    const scrim = await page.getByTestId('settings-scrim').evaluate((el) => ({ bg: getComputedStyle(el).backgroundColor, filter: getComputedStyle(el).backdropFilter, events: getComputedStyle(el).pointerEvents }));
    expect(scrim.bg).toBe('rgba(0, 0, 0, 0)');
    expect([undefined, '', 'none']).toContain(scrim.filter);
    expect(scrim.events).not.toBe('none');
    const seen = new Set<string>([wood]);
    let prev = wood;
    for (const theme of ['blue', 'white', 'wood'] as const) {
      await sheet(page).locator(`[data-theme="${theme}"]`).click();
      await expect.poll(() => courtFill(page)).not.toBe(prev); // the next paint, no Save
      prev = await courtFill(page);
      seen.add(prev);
      expect(await page.getByTestId('settings-scrim').evaluate((el) => getComputedStyle(el).backgroundColor)).toBe('rgba(0, 0, 0, 0)');
    }
    expect(prev).toBe(wood);
    expect(seen.size).toBe(3); // Wood, Blue and White painted three different courts
    // a side colour changes a piece at once, behind the sheet (a piece of side 1)
    const pieceFill = (): Promise<string | null> => page.locator('[data-piece="s1-2"] circle[r="20"]').first().getAttribute('fill');
    const first = await pieceFill();
    await sheet(page).locator('[data-swatches="side1"] [data-hex="#1166C4"]').click();
    await expect.poll(pieceFill).toBe('#1166C4');
    expect(first).not.toBe('#1166C4');
    // an outside press (above the sheet) closes it when expanded
    await page.mouse.click(30, 100);
    await expect(sheet(page)).toHaveCount(0);
  });
});

test.describe('TC-STORY-153-03 scroll inside the sheet (AC 3)', () => {
  for (const [w, h] of [[360, 640], [320, 568]] as const) {
    test(`${w}x${h}: the title row stays, the groups scroll inside, no sideways scroll, every target is at least 44 x 44`, async ({ page }) => {
      await open(page, w, h);
      const body = page.getByTestId('settings-body');
      expect(await body.evaluate((el) => el.scrollHeight > el.clientHeight)).toBe(true);
      const top = await sheetGeometry(page, 'board');
      await body.evaluate((el) => el.scrollTo(0, el.scrollHeight));
      await expect(page.getByTestId('device-note')).toBeInViewport();
      const end = await sheetGeometry(page, 'board');
      expect(end.bodyScroll).toBeGreaterThan(0);
      expect(end.headTop).toBe(top.headTop);
      expect(end.sheetTop).toBe(top.sheetTop);
      await body.evaluate((el) => el.scrollTo(0, 0));
      expect((await sheetGeometry(page, 'board')).bodyScroll).toBe(0);
      expect(await body.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
      expect(await sheet(page).evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
      expect(await body.locator('h3').allTextContents()).toEqual(['Colours', 'Labels', 'Board theme', 'Piece style', 'Language', 'This device']); // none dropped, the order of the panel
      expect(await smallInSheet(page)).toEqual([]);
    });
  }
});

test.describe('TC-STORY-153-04 peek and expand (AC 4)', () => {
  test('360x640: collapse to the peek row, the court takes a press, the sheet stays; expand; an outside press closes only when expanded; it opens expanded again', async ({ page }) => {
    await open(page, 360, 640);
    await expect(collapse(page)).toHaveAttribute('aria-expanded', 'true');
    await expect(collapse(page)).toHaveText(/Collapse/);
    const expanded = await settledHeight(page);
    await page.getByTestId('settings-body').evaluate((el) => el.scrollTo(0, 120));
    await collapse(page).click();
    await expect(collapse(page)).toHaveAttribute('aria-expanded', 'false');
    await expect(collapse(page)).toHaveText(/Expand/);
    expect(await settledHeight(page)).toBe(SHEET.settingsSheetPeek);
    const box = (await collapse(page).boundingBox())!;
    expect(box.width).toBeGreaterThanOrEqual(43.5);
    expect(box.height).toBeGreaterThanOrEqual(43.5);
    await expect(root(page)).not.toHaveAttribute('inert', ''); // the page behind is live in peek
    const where = (): Promise<number[]> => page.evaluate(() => { const r = document.querySelector('[data-piece="s1-2"]')!.getBoundingClientRect(); return [r.x, r.y, r.width, r.height]; });
    const before = await where();
    const cx = before[0]! + before[2]! / 2;
    const cy = before[1]! + before[3]! / 2;
    expect(cy).toBeLessThan(640 - SHEET.settingsSheetPeek);
    await page.mouse.move(cx, cy);
    await page.mouse.down();
    await page.mouse.move(cx + 30, cy + 20, { steps: 5 });
    await page.mouse.up();
    const after = await where();
    expect(Math.hypot(after[0]! - before[0]!, after[1]! - before[1]!)).toBeGreaterThan(10); // the piece moved: the press was not swallowed by the scrim
    await expect(sheet(page)).toBeVisible();
    await page.mouse.click(30, 200); // an outside press does not close in peek
    await expect(sheet(page)).toBeVisible();
    await collapse(page).click();
    await expect(collapse(page)).toHaveAttribute('aria-expanded', 'true');
    expect(await settledHeight(page)).toBe(expanded);
    await expect(root(page)).toHaveAttribute('inert', ''); // expanded: modal again
    expect((await sheetGeometry(page, 'board')).bodyScroll).toBe(120); // the scroll position is kept across collapse and expand
    await page.mouse.click(30, 100); // expanded: an outside press above the sheet closes it
    await expect(sheet(page)).toHaveCount(0);
    await expect(root(page)).not.toHaveAttribute('inert', '');
    await page.getByTestId('open-settings').click();
    await expect(collapse(page)).toHaveAttribute('aria-expanded', 'true'); // closed and reopened: expanded again
    expect(await settledHeight(page)).toBe(expanded);
  });

  test('the close button and Escape close from peek, and a reload does not remember peek', async ({ page }) => {
    await open(page, 360, 640);
    await collapse(page).click();
    await settledHeight(page);
    await closeBtn(page).click();
    await expect(sheet(page)).toHaveCount(0);
    await expect(root(page)).not.toHaveAttribute('inert', '');
    await page.getByTestId('open-settings').click();
    await collapse(page).click();
    await settledHeight(page);
    await page.keyboard.press('Escape');
    await expect(sheet(page)).toHaveCount(0);
    await expect(page.getByTestId('open-settings')).toBeFocused();
    await expect(root(page)).not.toHaveAttribute('inert', '');
    await page.getByTestId('open-settings').click();
    await collapse(page).click();
    await page.reload();
    await page.getByTestId('open-settings').click();
    await expect(collapse(page)).toHaveAttribute('aria-expanded', 'true');
    expect(await page.evaluate(() => JSON.stringify(localStorage) + location.href)).not.toMatch(/peek|collapse/i);
  });
});

test.describe('TC-STORY-153-05 keyboard and reduced motion (AC 5)', () => {
  test('360x640: Enter on the gear, focus on the title row, Collapse in the ring, Space and Enter toggle with the focus kept, Escape closes from both states', async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 640 });
    const gear = page.getByTestId('open-settings');
    await gear.focus();
    await page.keyboard.press('Enter');
    await expect(sheet(page)).toBeVisible();
    await expect(closeBtn(page)).toBeFocused(); // the title row, as in STORY-151
    // the stated ring: Collapse, Close, then the groups (Shift+Tab from Close reaches Collapse)
    await page.keyboard.press('Shift+Tab');
    await expect(collapse(page)).toBeFocused();
    await page.keyboard.press('Space');
    await expect(collapse(page)).toHaveAttribute('aria-expanded', 'false');
    await expect(collapse(page)).toBeFocused();
    await page.keyboard.press('Tab'); // peek over the board: Collapse, then Close; the sheet is not modal (aria-modal false), so the next Tab leaves it for the court
    await expect(closeBtn(page)).toBeFocused();
    await expect(sheet(page)).toHaveAttribute('aria-modal', 'false');
    await page.keyboard.press('Tab');
    expect(await page.evaluate(() => !document.querySelector('[data-testid="settings"]')!.contains(document.activeElement))).toBe(true);
    await page.keyboard.press('Escape'); // Escape still closes from the board
    await expect(sheet(page)).toHaveCount(0);
    await gear.click();
    await expect(collapse(page)).toHaveAttribute('aria-expanded', 'true'); // reopened expanded
    await collapse(page).click();
    await expect(collapse(page)).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(collapse(page)).toHaveAttribute('aria-expanded', 'true');
    await expect(collapse(page)).toBeFocused();
    await page.keyboard.press('Tab'); // expanded: Close, then the first group
    await expect(closeBtn(page)).toBeFocused();
    await page.keyboard.press('Tab');
    expect(await page.evaluate(() => !!document.activeElement?.closest('[data-testid="settings-body"]'))).toBe(true);
    await page.keyboard.press('Escape');
    await expect(sheet(page)).toHaveCount(0);
    await expect(gear).toBeFocused();
    await gear.click();
    await collapse(page).click();
    await page.keyboard.press('Escape');
    await expect(sheet(page)).toHaveCount(0);
    await expect(gear).toBeFocused();
  });

  test('the accessibility tree: a button named Collapse (expanded true), then Expand (expanded false), and no group in the reading order in peek', async ({ page }) => {
    await open(page, 360, 640);
    await expect(sheet(page).getByRole('button', { name: 'Collapse', expanded: true })).toBeVisible();
    await collapse(page).click();
    await expect(sheet(page).getByRole('button', { name: 'Expand', expanded: false })).toBeVisible();
    await expect(sheet(page).getByRole('radio')).toHaveCount(0);
  });

  test('reduced motion: the height changes with no transition', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await open(page, 360, 640);
    expect(await sheet(page).evaluate((el) => getComputedStyle(el).transitionDuration)).toMatch(/^0s(, 0s)*$/);
    await collapse(page).click();
    expect(await sheet(page).evaluate((el) => el.getBoundingClientRect().height)).toBe(SHEET.settingsSheetPeek); // at once, no wait
  });
});

test.describe('rotation (review item 4)', () => {
  test('turning to landscape with Collapse focused sends the focus to Close, and the sheet is expanded when it comes back', async ({ page }) => {
    await open(page, 360, 640);
    await collapse(page).click();
    await expect(collapse(page)).toBeFocused();
    await settledHeight(page);
    await page.setViewportSize({ width: 640, height: 360 });
    await expect(collapse(page)).toHaveCount(0);
    await expect(closeBtn(page)).toBeFocused(); // not the body
    await expect(root(page)).toHaveAttribute('inert', ''); // the landscape panel is modal as before
    await page.setViewportSize({ width: 360, height: 640 });
    await expect(collapse(page)).toHaveAttribute('aria-expanded', 'true'); // peek was forgotten
    expect(await settledHeight(page)).toBeGreaterThan(SHEET.settingsSheetPeek);
    await expect(root(page)).toHaveAttribute('inert', '');
  });
});

test.describe('TC-STORY-153-06 wide screens and landscape stay as before (AC 6)', () => {
  for (const [w, h] of [[1024, 768], [1280, 720], [1440, 900]] as const) {
    test(`${w}x${h}: the right panel is 400 px wide, no handle row, no Collapse, the scrim dims as before`, async ({ page }) => {
      await page.setViewportSize({ width: w, height: h });
      await page.getByTestId('open-settings').click();
      const box = (await sheet(page).boundingBox())!;
      expect(Math.round(box.width)).toBe(400);
      expect(Math.round(box.x + box.width)).toBe(w);
      await expect(collapse(page)).toHaveCount(0);
      expect(await sheet(page).getAttribute('data-sheet')).toBeNull();
      expect(await page.getByTestId('settings-scrim').evaluate((el) => getComputedStyle(el).backgroundColor)).not.toBe('rgba(0, 0, 0, 0)');
    });
  }

  for (const [w, h] of [[667, 375], [844, 390]] as const) {
    test(`${w}x${h} landscape: no Collapse, the panel is unchanged; the coverage of the court is recorded as a finding`, async ({ page }, info) => {
      await page.setViewportSize({ width: w, height: h });
      await page.getByTestId('open-settings').click();
      await expect(collapse(page)).toHaveCount(0);
      const m = await page.evaluate(() => {
        const s = document.querySelector('[data-testid="settings"]')!.getBoundingClientRect();
        const c = document.querySelector('[data-testid="board"]')!.getBoundingClientRect();
        return { sheetTop: Math.round(s.top), sheetLeft: Math.round(s.left), sheetHeight: Math.round(s.height), courtLeft: Math.round(c.left), courtRight: Math.round(c.right), courtVisibleWidth: Math.round(Math.max(0, Math.min(c.right, s.left) - c.left)), courtWidth: Math.round(c.width) };
      });
      info.annotations.push({ type: 'landscape-finding', description: `${w}x${h} ${JSON.stringify(m)} covered=${m.courtRight > m.sheetLeft}` });
      expect(m.sheetHeight).toBe(h);
    });
  }
});

test.describe('TC-STORY-153-11 the title never breaks inside a word (AC 11), guest board', () => {
  for (const lang of LANGS) for (const [w, h] of [[320, 568], [360, 640]] as const) {
    test(`${lang} ${w}x${h}: one line, whole text, no cut, Collapse and Close 44 x 44 in the row, also in peek`, async ({ page }) => {
      await useLanguage(page, lang);
      await open(page, w, h);
      for (const state of ['expanded', 'peek'] as const) {
        if (state === 'peek') {
          await collapse(page).click();
          await settledHeight(page);
        }
        const r = await titleReport(page);
        expect(r.lines, `${state}: the title is on one line`).toBe(1);
        expect(r.cut, `${state}: the title is not cut`).toBe(false);
        expect(r.text).toBe(TITLES[lang]);
        expect(r.targetsOk).toBe(true);
        expect(r.rowHeight).toBe(SHEET.settingsSheetPeek);
        await expect(sheet(page)).toHaveAccessibleName(TITLES[lang]);
      }
    });
  }
});

test.describe('TC-STORY-153-09 the guest is unchanged (AC 9)', () => {
  test('360x640 and 1280x720: opening, collapsing and closing the sheet makes no request beyond the same origin (the guard fails the test on any other)', async ({ page }) => {
    const origins = new Set<string>();
    page.on('request', (r) => void origins.add(new URL(r.url()).origin));
    for (const [w, h] of [[360, 640], [1280, 720]] as const) {
      await page.setViewportSize({ width: w, height: h });
      await page.getByTestId('open-settings').click();
      if (w === 360) await collapse(page).click();
      await page.keyboard.press('Escape');
      await expect(sheet(page)).toHaveCount(0);
    }
    expect(origins.size).toBeLessThanOrEqual(1);
  });
});
