import type { Page } from '@playwright/test';
import { PRESETS } from '../../src/core/presets';
import { boardFraction, dragBy, expect, pointerDrag, test } from './fixtures';
import { animationsDone, columns, L, rectOf, settledCourt, visibleShare } from './positionsHelpers';

/**
 * STORY-149, the Positions panel in the right slot of the GUEST board (design-rules N7; test cases TC-STORY-149-01 to 11, 13). The guest has no side
 * menu, so the board column is the viewport minus the slot (the strip figures of the signed-in person are in tests/e2e-p2/positionsPanel.spec.ts).
 * Every number is read from `config.layout`. Synthetic data only; the guest guard of the fixtures fails on any foreign request.
 */
const btn = (page: Page) => page.getByTestId('positions');
const panel = (page: Page) => page.getByTestId('positions-panel');
const start = async (page: Page, w: number, h: number): Promise<void> => {
  await page.setViewportSize({ width: w, height: h });
  await page.goto('/');
  await expect(page.getByTestId('board')).toBeVisible();
};
const openIfClosed = async (page: Page): Promise<void> => {
  if ((await btn(page).getAttribute('aria-expanded')) !== 'true') await btn(page).click();
  await expect(panel(page)).toBeVisible();
};

test.describe('TC-STORY-149-01 widths: one 300 px slot on the right', () => {
  for (const [w, h] of [[1024, 768], [1100, 700], [1280, 720], [1366, 768], [1440, 900], [1920, 1080]] as const) {
    test(`${w}x${h}: the panel is at the right edge, ${'sideSlotWidth'} wide; the board column is the viewport minus the slot; the court is at least 85% of it`, async ({ page }) => {
      await start(page, w, h);
      await openIfClosed(page);
      await expect.poll(async () => (await columns(page)).col.width).toBe(w - L.sideSlotWidth);
      await settledCourt(page);
      const c = await columns(page);
      expect(c.panel!.width).toBe(L.sideSlotWidth);
      expect(c.panel!.right).toBe(w);
      expect(c.col.right).toBe(c.panel!.x); // nothing between the board column and the slot
      expect(c.court.width / c.col.width).toBeGreaterThanOrEqual(0.85);
      if (w >= L.railOpenMinWidth) expect(c.col.width).toBeGreaterThanOrEqual(724);
      // closed: the board column takes the width back
      await btn(page).click();
      await expect(panel(page)).toHaveCount(0);
      await expect.poll(async () => (await columns(page)).col.width).toBe(w);
    });
  }
});

test.describe('TC-STORY-149-02 the default and the choice', () => {
  test('fresh storage: closed at 1279, open at 1280; the button says so', async ({ page }) => {
    await start(page, L.railOpenMinWidth - 1, 720);
    await expect(panel(page)).toHaveCount(0);
    await expect(btn(page)).toHaveAttribute('aria-expanded', 'false');
    await page.setViewportSize({ width: L.railOpenMinWidth, height: 720 });
    await expect(panel(page)).toBeVisible();
    await expect(btn(page)).toHaveAttribute('aria-expanded', 'true');
  });
  test('a panel the person set is not reopened or closed by a resize across 1280, both ways', async ({ page }) => {
    await start(page, L.railOpenMinWidth - 1, 720);
    await btn(page).click(); // opened by hand below 1280
    await expect(panel(page)).toBeVisible();
    await page.setViewportSize({ width: L.railOpenMinWidth + 100, height: 720 });
    await expect(panel(page)).toBeVisible();
    await btn(page).click(); // closed by hand above 1280
    await expect(panel(page)).toHaveCount(0);
    await page.setViewportSize({ width: L.railOpenMinWidth - 100, height: 720 });
    await expect(panel(page)).toHaveCount(0);
    await page.setViewportSize({ width: L.railOpenMinWidth + 160, height: 720 });
    await expect(panel(page)).toHaveCount(0);
    await expect(btn(page)).toHaveAttribute('aria-expanded', 'false');
  });
});

test.describe('TC-STORY-149-04 Record keeps the panel; the first step swaps the step list in with 0 px court change', () => {
  for (const [w, h] of [[1024, 768], [1100, 700], [1279, 720], [1280, 720], [1440, 900], [1440, 450]] as const) {
    test(`${w}x${h}: Record leaves the court as it is; the first step puts the step list in the same place and width`, async ({ page }) => {
      await start(page, w, h);
      await openIfClosed(page);
      const idle = await settledCourt(page);
      const col0 = (await columns(page)).col;
      const slot0 = (await columns(page)).panel!;
      await page.getByTestId('record').click();
      await expect(page.getByTestId('rec-indicator')).toBeVisible();
      await expect(panel(page)).toBeVisible(); // the panel stays
      await expect(page.getByTestId('step-panel')).toHaveCount(0);
      const before = await settledCourt(page);
      expect(before).toEqual(idle); // Record: 0 px in x, y, width and height (the toolbar's second row is reserved at 1024 to 1279)
      expect((await columns(page)).col).toEqual(col0);
      await dragBy(page, 's1-1', 80, 20);
      await expect(page.getByTestId('step-count')).toHaveText('1 step');
      await expect(page.getByTestId('step-panel')).toBeVisible();
      await expect(panel(page)).toHaveCount(0);
      const after = await settledCourt(page);
      expect(after).toEqual(before); // the first step: identical to the pixel
      const c = await columns(page);
      expect({ x: c.col.x, width: c.col.width }).toEqual({ x: col0.x, width: col0.width });
      expect(c.steps!.x).toBe(slot0.x);
      expect(c.steps!.width).toBe(L.sideSlotWidth);
      expect(c.steps!.right).toBe(slot0.right);
      // the button says why it is closed now (as before this story)
      await expect(btn(page)).toHaveAttribute('aria-disabled', 'true');
      expect(((await btn(page).getAttribute('title')) ?? '').length).toBeGreaterThan(0);
      await expect(btn(page)).toHaveAttribute('aria-expanded', 'false');
    });
  }

  test('one announcement: the step message, and nothing else is said for the swap', async ({ page }) => {
    await start(page, 1280, 720);
    await page.getByTestId('record').click();
    await dragBy(page, 's1-1', 80, 20);
    await expect(page.getByTestId('move-announcement')).toHaveText(/Step 1/);
    // the swap said nothing of its own: of all the live regions only the step announcement has text
    const spoken = await page.locator('[aria-live]').evaluateAll((els) => els.map((e) => (e.textContent ?? '').trim()).filter(Boolean));
    expect(spoken.length).toBe(1);
  });

  test('focus: moved to the step list heading only if it was inside the panel; otherwise left alone', async ({ page }) => {
    await start(page, 1280, 720);
    await page.getByTestId('record').click();
    // run 1: focus is on a piece, outside the panel: the swap leaves it alone
    await page.locator('[data-piece="s1-2"]').focus();
    await pointerDrag(page, 's1-1', 80, 20, { type: 'mouse' });
    await expect(page.getByTestId('step-count')).toHaveText('1 step');
    await expect(page.locator('#steps-title')).not.toBeFocused();
    expect(await page.evaluate(() => document.activeElement?.getAttribute('data-piece'))).toBe('s1-2');
    // run 2: focus is on the panel's heading (a pointer drag sent as events does not move it): the step list's heading takes it
    await page.getByTestId('undo').click();
    await expect(page.getByTestId('step-count')).toHaveText('No steps yet');
    await expect(panel(page)).toBeVisible();
    await page.locator('#positions-title').focus();
    await expect(page.locator('#positions-title')).toBeFocused();
    await pointerDrag(page, 's1-1', 80, 20, { type: 'mouse' });
    await expect(page.getByTestId('step-count')).toHaveText('1 step');
    await expect(page.locator('#steps-title')).toBeFocused();
  });

  test('the documented exception: panel closed, no steps, Record opens the slot at 300 px with the "No steps yet" note', async ({ page }) => {
    await start(page, 1280, 720);
    await btn(page).click(); // close the default-open panel
    await expect(panel(page)).toHaveCount(0);
    await expect.poll(async () => (await columns(page)).col.width).toBe(1280);
    await page.getByTestId('record').click();
    await expect(page.getByTestId('steps-empty')).toBeVisible();
    await expect.poll(async () => (await columns(page)).col.width).toBe(1280 - L.sideSlotWidth);
    expect((await columns(page)).steps!.width).toBe(L.sideSlotWidth);
  });

  test('leaving the recording returns the panel to the person\'s own choice', async ({ page }) => {
    await start(page, 1280, 720);
    await page.getByTestId('record').click();
    await dragBy(page, 's1-1', 80, 20);
    await page.getByTestId('stop').click();
    await expect(panel(page)).toHaveCount(0); // review: closed
    await page.getByTestId('discard').click();
    await page.getByRole('button', { name: 'Discard', exact: true }).click();
    await expect(panel(page)).toBeVisible();
    await expect(btn(page)).toHaveAttribute('aria-expanded', 'true');
  });
});

test.describe('TC-STORY-149-05 Settings is an overlay: the slot and the court do not move', () => {
  for (const [w, h] of [[1280, 720], [1024, 768]] as const) {
    test(`${w}x${h}: with the slot open, Settings covers the slot first; the court's visible share is at least 85%`, async ({ page }) => {
      await start(page, w, h);
      await openIfClosed(page);
      const court = await settledCourt(page);
      const slot = (await columns(page)).panel!;
      await page.getByTestId('open-settings').click();
      const settings = page.getByTestId('settings');
      await expect(settings).toBeVisible();
      expect(await settledCourt(page)).toEqual(court); // 0 px
      expect((await rectOf(page, '[data-testid="positions-panel"]'))).toEqual(slot);
      const s = (await rectOf(page, '[data-testid="settings"]'))!;
      expect(s.width).toBe(400);
      expect(s.x).toBeLessThanOrEqual(slot.x); // the 400 px panel covers the 300 px slot first, then the last 100 px of the board column
      expect(slot.x - s.x).toBe(100);
      expect(visibleShare(court, s.x)).toBeGreaterThanOrEqual(0.85);
    });
  }
});

test.describe('TC-STORY-149-06 below 1024: a right drawer (600 to 1023 and phones in landscape), a bottom sheet up to 599 in portrait', () => {
  for (const [w, h] of [[768, 1024], [667, 375], [844, 390]] as const) {
    test(`${w}x${h}: a right drawer of at most ${'positionsDrawerWidth'}, full height; apply closes it, Undo restores`, async ({ page }) => {
      await start(page, w, h);
      const before = await boardFraction(page, 's1-1');
      await btn(page).click();
      const dlg = page.getByRole('dialog', { name: 'Positions' });
      await expect(dlg).toBeVisible();
      await expect(dlg).toHaveAttribute('aria-modal', 'true');
      await expect(page.getByTestId('positions-close')).toBeFocused();
      await animationsDone(page);
      await expect.poll(async () => (await rectOf(page, '[data-testid="positions-panel"]'))!.width).toBe(Math.min(L.positionsDrawerWidth, Math.round((w * L.positionsDrawerMaxVw) / 100)));
      const r = (await rectOf(page, '[data-testid="positions-panel"]'))!;
      expect(r.right).toBe(w);
      expect(r.y).toBe(0);
      expect(r.height).toBe(h);
      if (w >= 600) expect(r.width).toBe(L.positionsDrawerWidth);
      await page.getByTestId('preset-startAttack').click();
      await expect(dlg).toHaveCount(0);
      await expect(page.getByTestId('preset-snackbar')).toBeVisible();
      expect(await boardFraction(page, 's1-1')).not.toEqual(before);
      await page.getByTestId('preset-undo').click();
      await expect.poll(async () => Math.abs((await boardFraction(page, 's1-1')).fx - before.fx)).toBeLessThan(0.001);
    });
  }
  for (const [w, h] of [[360, 640], [390, 844], [320, 568]] as const) {
    test(`${w}x${h}: the bottom sheet over the full width, at most 80% of the height`, async ({ page }) => {
      await start(page, w, h);
      await btn(page).click();
      await animationsDone(page);
      const r = (await rectOf(page, '[data-testid="positions-panel"]'))!;
      expect(r.x).toBe(0);
      expect(r.width).toBe(w);
      expect(Math.round(r.bottom)).toBe(h);
      expect(r.height).toBeLessThanOrEqual(h * 0.8 + 1);
      await page.keyboard.press('Escape');
      await expect(panel(page)).toHaveCount(0);
      await expect(btn(page)).toBeFocused();
    });
  }
  test('the drawer slides in 150 ms and does not under reduced motion', async ({ page }) => {
    await start(page, 768, 1024);
    await btn(page).click();
    const anim = () => page.evaluate(() => { const cs = getComputedStyle(document.querySelector('[data-testid="positions-panel"]')!); return { name: cs.animationName, duration: cs.animationDuration }; });
    expect(await anim()).toEqual({ name: 'positions-in', duration: '0.15s' });
    await page.keyboard.press('Escape');
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await btn(page).click();
    expect((await anim()).name).toBe('none');
  });
});

test.describe('TC-STORY-149-07 the pressed state is drawn by shape', () => {
  test('1280: a tint and a 3 px bar while the panel is open, neither when closed; aria-expanded and aria-controls follow; no aria-haspopup', async ({ page }) => {
    await start(page, 1280, 720);
    const look = () => btn(page).evaluate((el) => ({ bg: getComputedStyle(el).backgroundColor, bar: getComputedStyle(el, '::after').content, barH: getComputedStyle(el, '::after').height }));
    const open = await look();
    expect(open.bar).toBe('""');
    expect(open.barH).toBe('3px');
    await expect(btn(page)).toHaveAttribute('aria-expanded', 'true');
    await expect(btn(page)).toHaveAttribute('aria-controls', 'positions-panel');
    expect(await btn(page).getAttribute('aria-haspopup')).toBeNull();
    await btn(page).click();
    const closed = await look();
    expect(closed.bar).toBe('none');
    expect(closed.bg).not.toBe(open.bg);
    await expect(btn(page)).toHaveAttribute('aria-expanded', 'false');
    expect(await btn(page).getAttribute('aria-controls')).toBeNull();
  });
  test('768: aria-haspopup="dialog", aria-expanded true while the drawer is open', async ({ page }) => {
    await start(page, 768, 1024);
    await expect(btn(page)).toHaveAttribute('aria-haspopup', 'dialog');
    await expect(btn(page)).toHaveAttribute('aria-expanded', 'false');
    await btn(page).click();
    await expect(btn(page)).toHaveAttribute('aria-expanded', 'true');
    await expect(btn(page)).toHaveAttribute('aria-controls', 'positions-panel');
  });
  test('the 140 px landscape toolbar column shows the button as a full-width row like the others', async ({ page }) => {
    await start(page, 844, 390);
    const w = async (id: string) => (await rectOf(page, `[data-testid="${id}"]`))!.width;
    expect(await w('positions')).toBe(await w('reset'));
    expect(await w('positions')).toBeGreaterThan(100);
  });
});

test.describe('TC-STORY-149-08 the six cards', () => {
  const widths: readonly (readonly [number, number, number])[] = [[1280, 720, L.sideSlotWidth], [768, 1024, L.positionsDrawerWidth], [360, 640, 360]];
  for (const [w, h, container] of widths) {
    test(`${w}x${h}: six cards in the existing order, 2 columns with an 8 px gap, at least 44 px high, with the court word`, async ({ page }) => {
      await start(page, w, h);
      if (w < 1024) await btn(page).click();
      else await openIfClosed(page);
      const cards = page.getByTestId('preset-list').getByRole('button');
      await expect(cards).toHaveCount(6);
      const rects = await page.getByTestId('preset-list').locator('.preset-card').evaluateAll((els) => els.map((e) => { const r = e.getBoundingClientRect(); return { x: r.x, y: r.y, width: r.width, height: r.height, id: e.getAttribute('data-testid') }; }));
      expect(rects.map((r) => r.id)).toEqual(PRESETS.map((p) => `preset-${p.id}`));
      expect(new Set(rects.map((r) => Math.round(r.x))).size).toBe(2);
      const gap = rects[1]!.x - (rects[0]!.x + rects[0]!.width);
      expect(gap).toBe(8);
      // the container is the slot (300), the drawer (320) or the sheet (the viewport, 360): minus 2 x 12 px padding minus the 8 px gap, over two. The story names 132, 142 and 162: two pixels less than the
      // arithmetic of its own padding gives (134, 144, 164); the cards are within that two (decision recorded in the result block).
      const want = (container - (container === L.sideSlotWidth ? 1 : 0) - 24 - 8) / 2;
      for (const r of rects) {
        expect(Math.abs(r.width - want)).toBeLessThanOrEqual(1);
        expect(r.width).toBeGreaterThanOrEqual(container === L.sideSlotWidth ? 132 : container === L.positionsDrawerWidth ? 142 : 162);
        expect(r.height).toBeGreaterThanOrEqual(44);
      }
      for (const p of PRESETS) await expect(page.getByTestId(`preset-${p.id}`)).toContainText(p.view === 'half' ? 'Half court' : 'Full court');
    });
  }
  test('a blocked card keeps its name, idea, court word and reason at 4.5:1 or better (AC 10)', async ({ page }) => {
    await start(page, 1280, 720);
    await page.getByTestId('record').click();
    const card = page.getByTestId('preset-corner');
    await expect(card).toHaveAttribute('aria-disabled', 'true');
    const ratios = await card.evaluate((el) => {
      const parse = (c: string): number[] => (c.match(/[\d.]+/g) ?? []).map(Number).slice(0, 3);
      const lin = (v: number): number => { const x = v / 255; return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; };
      const lum = (c: number[]): number => 0.2126 * lin(c[0]!) + 0.7152 * lin(c[1]!) + 0.0722 * lin(c[2]!);
      // the colour the user sees: the element's own colour and background, each composited through every ancestor's opacity up to the card
      const seen = (node: Element, prop: 'color' | 'backgroundColor', under: number[]): number[] => {
        const cs = getComputedStyle(node);
        const c = parse(cs[prop]);
        const a = cs[prop].match(/rgba\(.*,\s*([\d.]+)\)/) ? Number(cs[prop].match(/,\s*([\d.]+)\)/)![1]) : 1;
        let op = 1;
        for (let n: Element | null = node; n && n !== el.parentElement; n = n.parentElement) op *= Number(getComputedStyle(n).opacity);
        const base = a === 0 ? under : c.map((v, i) => v * a + under[i]! * (1 - a));
        return base.map((v, i) => v * op + under[i]! * (1 - op));
      };
      const out: Record<string, number> = {};
      for (const [k, sel, bgFrom] of [['name', '.preset-name', 'card'], ['idea', '.preset-idea', 'card'], ['pill', '.preset-pill', 'pill'], ['reason', '.preset-reason', 'card']] as const) {
        const n = el.querySelector(sel)!;
        const cardBg = seen(el, 'backgroundColor', [255, 255, 255]);
        const bg = bgFrom === 'pill' ? seen(n, 'backgroundColor', cardBg) : cardBg;
        const fg = seen(n, 'color', bg);
        const [l1, l2] = [lum(fg), lum(bg)];
        out[k] = (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
      }
      return out;
    });
    for (const [k, v] of Object.entries(ratios)) expect(v, `${k} on a blocked card`).toBeGreaterThanOrEqual(4.5);
  });
  test('the other court is blocked with a reason while recording with no step: aria-disabled and aria-describedby', async ({ page }) => {
    await start(page, 1280, 720);
    await page.getByTestId('record').click();
    const corner = page.getByTestId('preset-corner');
    await expect(corner).toHaveAttribute('aria-disabled', 'true');
    const id = await corner.getAttribute('aria-describedby');
    expect(id).toBeTruthy();
    await expect(page.locator(`#${id}`)).toHaveText('Stop recording to use');
    await expect(page.getByTestId('preset-startAttack')).not.toHaveAttribute('aria-disabled', 'true');
  });
  // Corner and Out follow the Left/Right choice and the other four do not: unit test (positionsPanel.test.ts) and the STORY-112 cases of presets.spec.ts, which pass unchanged.
});

test.describe('TC-STORY-149-09 the team slot is empty and has no size', () => {
  test('it exists below the grid, with no height, text, heading or border; the built-in section has no heading either', async ({ page }) => {
    await start(page, 1280, 720);
    const slot = page.locator('[data-slot="team-positions"]');
    await expect(slot).toHaveCount(1);
    expect(await slot.evaluate((el) => ({ h: el.getBoundingClientRect().height, text: el.textContent, kids: el.children.length, border: getComputedStyle(el).borderTopWidth }))).toEqual({ h: 0, text: '', kids: 0, border: '0px' });
    await expect(panel(page).locator('h3')).toHaveCount(0);
    expect(await panel(page).locator('h2').count()).toBe(1);
  });
});

test.describe('TC-STORY-149-10 keyboard and names', () => {
  test('1280: Enter on Positions opens it and focus is on the heading; Tab: Collapse, one radio stop, six cards; Escape closes and returns focus', async ({ page }) => {
    await start(page, 1280, 720);
    await btn(page).click(); // close the default
    await expect(panel(page)).toHaveCount(0);
    await btn(page).focus();
    await page.keyboard.press('Enter');
    await expect(panel(page)).toBeVisible();
    await expect(page.locator('#positions-title')).toBeFocused();
    await page.keyboard.press('Tab');
    await expect(page.getByTestId('positions-close')).toBeFocused();
    await page.keyboard.press('Tab');
    await expect(page.locator('[data-mirror="left"]')).toBeFocused();
    await page.keyboard.press('Tab'); // the second radio is not a tab stop: the next one is the first card
    await expect(page.getByTestId(`preset-${PRESETS[0]!.id}`)).toBeFocused();
    for (const p of PRESETS.slice(1)) {
      await page.keyboard.press('Tab');
      await expect(page.getByTestId(`preset-${p.id}`)).toBeFocused();
    }
    await page.keyboard.press('Escape');
    await expect(panel(page)).toHaveCount(0);
    await expect(btn(page)).toBeFocused();
  });
  test('by pointer, and by the default open state, focus is not moved', async ({ page }) => {
    await start(page, 1280, 720);
    await expect(panel(page)).toBeVisible();
    expect(await page.evaluate(() => document.activeElement?.id ?? '')).not.toBe('positions-title');
    await btn(page).click();
    await btn(page).click();
    await expect(panel(page)).toBeVisible();
    await expect(page.locator('#positions-title')).not.toBeFocused();
  });
  test('Collapse closes the panel and focus returns to the Positions button; the arrow keys move the radio', async ({ page }) => {
    await start(page, 1280, 720);
    await page.locator('[data-mirror="left"]').focus();
    await page.keyboard.press('ArrowRight');
    await expect(page.locator('[data-mirror="right"]')).toHaveAttribute('aria-checked', 'true');
    await expect(page.locator('[data-mirror="right"]')).toBeFocused();
    await page.getByTestId('positions-close').click();
    await expect(panel(page)).toHaveCount(0);
    await expect(btn(page)).toBeFocused();
  });
  test('roles and names: a complementary region named Positions; the heading; the button controls it', async ({ page }) => {
    await start(page, 1280, 720);
    const region = page.getByRole('complementary', { name: 'Positions' });
    await expect(region).toHaveCount(1);
    expect(await region.evaluate((el) => ({ id: el.id, order: [...document.querySelectorAll('.workspace > *')].map((n) => n.className.split(' ')[0]) }))).toEqual({ id: 'positions-panel', order: ['main-col', 'positions'] });
    await expect(region.getByRole('heading', { name: 'Positions', level: 2 })).toHaveCount(1);
    await expect(btn(page)).toHaveAttribute('aria-controls', 'positions-panel');
  });
  test('the focus ring shows on Wood, White and Blue', async ({ page }) => {
    for (const theme of ['wood', 'white', 'blue']) {
      await start(page, 1280, 720);
      await page.evaluate((t) => localStorage.setItem('futsal.settings', JSON.stringify({ theme: t })), theme);
      await page.reload();
      await expect(page.locator('.app')).toHaveAttribute('data-theme', theme);
      await page.getByTestId(`preset-${PRESETS[0]!.id}`).focus();
      await page.keyboard.press('Shift+Tab');
      await page.keyboard.press('Tab');
      expect(await page.getByTestId(`preset-${PRESETS[0]!.id}`).evaluate((el) => getComputedStyle(el).boxShadow)).not.toBe('none');
    }
  });
  test('the drawer traps focus and the page behind it is inert (768)', async ({ page }) => {
    await start(page, 768, 1024);
    await btn(page).click();
    await expect(page.getByTestId('positions-close')).toBeFocused();
    expect(await page.locator('.topbar').evaluate((el) => el.hasAttribute('inert'))).toBe(true);
    for (let i = 0; i < 14; i++) await page.keyboard.press('Tab');
    expect(await page.evaluate(() => !!document.activeElement?.closest('[role="dialog"]'))).toBe(true);
  });
  test('200% zoom at 1024 (512 CSS px): the drawer rule applies and works', async ({ page }) => {
    await start(page, 512, 384);
    await btn(page).click();
    await animationsDone(page);
    const r = (await rectOf(page, '[data-testid="positions-panel"]'))!;
    expect(r.right).toBe(512);
    expect(Math.abs(r.width - Math.min(L.positionsDrawerWidth, (512 * L.positionsDrawerMaxVw) / 100))).toBeLessThanOrEqual(1); // about 317 px: 62 vw of 512
    await page.getByTestId('preset-startAttack').click();
    await expect(panel(page)).toHaveCount(0);
  });
});

test.describe('TC-STORY-149-11 Russian and Ukrainian wrap, nothing is clipped', () => {
  for (const lang of ['ru', 'uk'] as const) {
    for (const [w, h] of [[320, 568], [360, 640], [1280, 720]] as const) {
      test(`${lang} ${w}x${h}: no sideways scroll, names and ideas whole, cards at least 44 px`, async ({ page }) => {
        await page.setViewportSize({ width: w, height: h });
        await page.addInitScript((l) => localStorage.setItem('futsal.settings', JSON.stringify({ language: l })), lang);
        await page.goto('/');
        await expect(page.getByTestId('board')).toBeVisible();
        if (w < 1024) await btn(page).click();
        await expect(panel(page)).toBeVisible();
        await expect(page.locator('html')).toHaveAttribute('lang', lang);
        const r = await page.getByTestId('positions-panel').evaluate((el) => {
          const scroll = el.querySelector('.positions-scroll')!;
          const texts = [...el.querySelectorAll<HTMLElement>('.preset-name, .preset-idea')].map((n) => ({ clipped: n.scrollHeight > n.clientHeight + 1 || n.scrollWidth > n.clientWidth + 1, text: n.textContent }));
          return { sideways: scroll.scrollWidth > scroll.clientWidth, outer: el.scrollWidth > el.clientWidth, clipped: texts.filter((x) => x.clipped), cards: [...el.querySelectorAll('.preset-card')].map((c) => c.getBoundingClientRect().height) };
        });
        expect(r.sideways).toBe(false);
        expect(r.outer).toBe(false);
        expect(r.clipped).toEqual([]);
        for (const h of r.cards) expect(h).toBeGreaterThanOrEqual(44);
        const text = await page.getByTestId('preset-list').innerText();
        expect(text).not.toMatch(/Corner|Defence|Attack/); // the names are translated
      });
    }
  }
});

test.describe('TC-STORY-149-13 the guest makes no request', () => {
  test('open, apply, undo, collapse: no request at all after the board has loaded', async ({ page }) => {
    await start(page, 1280, 720);
    await expect(panel(page)).toBeVisible();
    await page.waitForLoadState('networkidle');
    const seen: string[] = [];
    page.on('request', (r) => seen.push(r.url()));
    await page.getByTestId('preset-startAttack').click();
    await page.getByTestId('preset-undo').click();
    await page.getByTestId('positions-close').click();
    await btn(page).click();
    await expect(panel(page)).toBeVisible();
    expect(seen).toEqual([]);
    const keys = await page.evaluate(() => Object.keys(localStorage).sort());
    expect(keys.every((k) => k === 'futsal.board' || k === 'futsal.settings')).toBe(true); // no new storage key
  });
});
