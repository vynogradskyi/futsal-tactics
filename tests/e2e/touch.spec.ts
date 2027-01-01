import type { Page } from '@playwright/test';
import { boardFraction, centre, dragBy, expect, pageFits, pointerDrag, settled, smallTargets, test } from './fixtures';

test.beforeEach(async ({ page }) => {
  page.on('dialog', (d) => void d.accept());
  await page.goto('/');
  await expect(page.getByTestId('board')).toBeVisible();
});

const kinds = ['mouse', 'touch', 'pen'] as const;

for (const type of kinds) {
  test(`AC-S116-1 a ${type} drag moves a piece to the pointer (grabbed at its centre), within 1 px`, async ({ page }) => {
    const a = await pointerDrag(page, 's1-1', 60, 25, { type });
    const c = await settled(page, 's1-1');
    expect(Math.abs(c.x - a.end.x)).toBeLessThan(1);
    expect(Math.abs(c.y - a.end.y)).toBeLessThan(1);
  });

  test(`AC-S116-1 ${type}: below the start threshold is a tap that opens the editor, between the thresholds the piece returns`, async ({ page }) => {
    const start = type === 'mouse' ? 4 : 6;
    await pointerDrag(page, 's1-2', start - 1, 0, { type });
    await expect(page.getByTestId('piece-popover')).toBeVisible(); // a tap
    await page.keyboard.press('Escape');
    await page.getByTestId('record').click();
    const before = await settled(page, 's1-2'); // starting a recording re-lays out the board (the step list takes the right slot, STORY-149)
    await pointerDrag(page, 's1-2', start + 1, 0, { type, pointerId: 42 });
    await expect(page.getByTestId('toast')).toContainText('Move too short');
    await expect(page.getByTestId('piece-popover')).toHaveCount(0);
    await expect.poll(async () => Math.hypot((await centre(page, 's1-2')).x - before.x, (await centre(page, 's1-2')).y - before.y)).toBeLessThan(2);
    await expect(page.getByTestId('step-count')).toHaveText('No steps yet');
  });
}

test('AC-S116-1 finger, Pencil and mouse give the same result for the same drag', async ({ page }) => {
  const ends: number[][] = [];
  for (const type of kinds) {
    await pointerDrag(page, 's2-1', -70, 30, { type });
    const f = await boardFraction(page, 's2-1');
    ends.push([f.fx, f.fy]);
    await page.getByTestId('reset').click();
  }
  for (const e of ends) {
    expect(Math.abs(e[0]! - ends[0]![0]!)).toBeLessThan(0.002);
    expect(Math.abs(e[1]! - ends[0]![1]!)).toBeLessThan(0.002);
  }
});

test('AC-S116-2 the court does not scroll, zoom or select; the rest of the page is not locked', async ({ page }) => {
  const style = await page.getByTestId('board').evaluate((el) => {
    const cs = getComputedStyle(el);
    return { touchAction: cs.touchAction, userSelect: cs.userSelect || cs.getPropertyValue('-webkit-user-select'), overscroll: getComputedStyle(document.body).overscrollBehaviorY };
  });
  expect(style.touchAction).toBe('none');
  expect(style.userSelect).toBe('none');
  expect(style.overscroll).toBe('none');
  // Buttons avoid the double-tap zoom, the page itself can still be pinch-zoomed (accessibility).
  expect(await page.getByTestId('record').evaluate((el) => getComputedStyle(el).touchAction)).toBe('manipulation');
  expect(await page.getByTestId('step-count').count()).toBe(0);
  const meta = await page.locator('meta[name="viewport"]').getAttribute('content');
  expect(meta).not.toMatch(/user-scalable\s*=\s*(no|0)|maximum-scale/);
  // Scrolling outside the court still works: the open Settings panel scrolls.
  await page.setViewportSize({ width: 390, height: 500 });
  await page.getByTestId('open-settings').click();
  // STORY-153: on a phone in portrait (this 390 x 500 viewport) the sheet's title row is pinned and the groups scroll in `settings-body`, not in the whole sheet.
  const scrolls = await page.getByTestId('settings-body').evaluate((el) => {
    el.scrollTo(0, 200);
    return { top: el.scrollTop, overflow: getComputedStyle(el).overflowY, touch: getComputedStyle(el).touchAction };
  });
  expect(scrolls.top).toBeGreaterThan(0);
  expect(scrolls.touch).not.toBe('none');
});

test('AC-S116-2 a drag that leaves the court and the page edge is not cancelled, the piece stops at the court margin', async ({ page }) => {
  const a = await pointerDrag(page, 's1-1', -1000, -300, { type: 'touch' });
  expect(a.end.x).toBeLessThan(0);
  const f = await boardFraction(page, 's1-1');
  expect(f.fx).toBeLessThan(0.05); // at the left margin edge, not back at its start (0.16)
});

test('AC-S116-3 a Pencil drag is placed exactly under the tip, a finger drag uses the lift offset (none by default)', async ({ page }) => {
  const pen = await pointerDrag(page, 's1-3', 50, -40, { type: 'pen' });
  const cp = await settled(page, 's1-3');
  expect(Math.hypot(cp.x - pen.end.x, cp.y - pen.end.y)).toBeLessThan(1);
  const touch = await pointerDrag(page, 's2-3', -50, 40, { type: 'touch' });
  const ct = await settled(page, 's2-3');
  expect(Math.hypot(ct.x - touch.end.x, ct.y - (touch.end.y - 0))).toBeLessThan(1); // config.drag.touchLiftOffsetPx = 0
});

test('AC-S116-3 a piece grabbed off-centre keeps the grab offset and does not jump', async ({ page }) => {
  const c = await settled(page, 's1-4');
  await pointerDrag(page, 's1-4', 40, 0, { type: 'touch', from: { x: c.x + 10, y: c.y - 8 } });
  const after = await settled(page, 's1-4');
  expect(Math.abs(after.x - (c.x + 40))).toBeLessThan(1);
  expect(Math.abs(after.y - c.y)).toBeLessThan(1);
});

test('AC-S116 a palm resting next to a Pencil does not cancel the drag and moves nothing', async ({ page }) => {
  const other = await settled(page, 's2-4');
  const start = await settled(page, 's1-1');
  await pointerDrag(page, 's1-1', 60, 20, { type: 'pen', pointerId: 7, release: false });
  // A palm touches another piece mid-drag.
  await page.evaluate(({ x, y }) => {
    document.querySelector('[data-piece="s2-4"]')!.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, composed: true, clientX: x, clientY: y, pointerId: 9, pointerType: 'touch', isPrimary: false, button: 0, buttons: 1 }));
    window.dispatchEvent(new PointerEvent('pointermove', { bubbles: true, clientX: x + 80, clientY: y + 80, pointerId: 9, pointerType: 'touch' }));
    window.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, clientX: x + 80, clientY: y + 80, pointerId: 9, pointerType: 'touch' }));
  }, { x: other.x, y: other.y });
  await page.evaluate(({ x, y }) => window.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, clientX: x, clientY: y, pointerId: 7, pointerType: 'pen' })), { x: start.x + 60, y: start.y + 20 });
  const moved = await settled(page, 's1-1');
  expect(Math.abs(moved.x - (start.x + 60))).toBeLessThan(1);
  const still = await settled(page, 's2-4');
  expect(Math.hypot(still.x - other.x, still.y - other.y)).toBeLessThan(1);
});

test('AC-S116 a second finger cancels a finger drag and the piece returns', async ({ page }) => {
  const start = await settled(page, 's1-1');
  await pointerDrag(page, 's1-1', 60, 20, { type: 'touch', pointerId: 5, release: false });
  await page.evaluate(({ x, y }) => {
    document.querySelector('[data-testid="board"]')!.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, composed: true, clientX: x, clientY: y, pointerId: 6, pointerType: 'touch', isPrimary: false, button: 0, buttons: 1 }));
  }, { x: start.x + 200, y: start.y + 100 });
  await page.evaluate(({ x, y }) => {
    window.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, clientX: x, clientY: y, pointerId: 5, pointerType: 'touch' }));
    window.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, clientX: x, clientY: y, pointerId: 6, pointerType: 'touch' }));
  }, { x: start.x + 60, y: start.y + 20 });
  await expect.poll(async () => Math.hypot((await centre(page, 's1-1')).x - start.x, (await centre(page, 's1-1')).y - start.y)).toBeLessThan(2);
});

/* STORY-117 */

async function states(page: Page): Promise<Array<[string, () => Promise<void>]>> {
  return [
    ['idle', async () => undefined],
    ['label editor', async () => {
      await page.locator('[data-piece="s1-4"]').focus();
      await page.keyboard.press('Enter');
      await expect(page.getByTestId('piece-popover')).toBeVisible();
    }],
    ['recording', async () => {
      await page.keyboard.press('Escape');
      await page.getByTestId('record').click();
      await dragBy(page, 's1-1', 60, 20);
    }],
    ['review', async () => {
      await page.getByTestId('stop').click();
    }],
    ['playback', async () => {
      await page.getByTestId('play').click();
    }],
  ];
}

for (const [w, h] of [[820, 1180], [1180, 820], [390, 844], [844, 390]] as const) {
  test(`AC-S117-1 ${w}x${h}: every control is at least 44 px in idle, editor, recording, review and playback`, async ({ page }) => {
    await page.setViewportSize({ width: w, height: h });
    for (const [name, enter] of await states(page)) {
      await enter();
      const small = await smallTargets(page);
      expect(small, name).toEqual([]);
      expect((await pageFits(page)).h, name).toBeLessThanOrEqual(0);
    }
  });
}

test('AC-S117-1 Settings, Positions, confirm and the GIF dialog also keep 44 px targets', async ({ page }) => {
  await page.setViewportSize({ width: 820, height: 1180 });
  await page.getByTestId('open-settings').click();
  expect(await smallTargets(page)).toEqual([]);
  await page.keyboard.press('Escape');
  await page.getByTestId('positions').click();
  expect(await smallTargets(page)).toEqual([]);
  await page.keyboard.press('Escape');
  await page.getByTestId('record').click();
  await dragBy(page, 's1-1', 60, 20);
  await page.getByTestId('stop').click();
  await page.getByTestId('discard').click();
  expect(await smallTargets(page)).toEqual([]);
});

test('AC-S117-1 piece hit areas are at least 44 px, the ball too', async ({ page }) => {
  for (const [w, h] of [[390, 844], [820, 1180], [1280, 720]] as const) {
    await page.setViewportSize({ width: w, height: h });
    await settled(page, 'ball');
    const sizes = await page.evaluate(() => [...document.querySelectorAll('[data-piece]')].map((g) => ({ id: g.getAttribute('data-piece'), d: g.firstElementChild!.getBoundingClientRect().width })));
    for (const s of sizes) expect(s.d, `${s.id} at ${w}`).toBeGreaterThanOrEqual(43.5);
  }
});

test('AC-S117-1 nothing is hover-only: every explanatory title is also shown by tapping the control', async ({ page }) => {
  const check = async (name: string) => {
    const els = await page.locator('[title]:visible').all();
    for (const el of els) {
      const title = (await el.getAttribute('title'))!;
      if (title === (await el.getAttribute('aria-label'))) continue; // a name, not an explanation
      await el.click({ force: true });
      await expect(page.getByTestId('toast'), `${name}: ${title}`).toHaveText(title);
    }
    return els.length;
  };
  await page.getByTestId('record').click();
  expect(await check('recording')).toBeGreaterThan(0); // Reset, Positions, Full and Half say why they are off
  await dragBy(page, 's1-1', 60, 20);
  expect(await check('recording with a step')).toBeGreaterThan(0);
  await page.getByTestId('stop').click();
  await page.getByTestId('play').click();
  expect(await check('playback')).toBeGreaterThan(0);
});

test('AC-S117-1 hover styles exist only under (hover: hover)', async ({ page }) => {
  const bad = await page.evaluate(() => {
    const out: string[] = [];
    const walk = (rules: CSSRuleList, inHover: boolean) => {
      for (const r of Array.from(rules)) {
        if (r instanceof CSSMediaRule) walk(r.cssRules, inHover || /hover:\s*hover/.test(r.conditionText));
        else if (r instanceof CSSStyleRule && r.selectorText.includes(':hover') && !inHover) out.push(r.selectorText);
      }
    };
    for (const sheet of Array.from(document.styleSheets)) walk(sheet.cssRules, false);
    return out;
  });
  expect(bad).toEqual([]);
});

for (const [w, h, name] of [[820, 1180, 'portrait'], [1180, 820, 'landscape'], [390, 844, 'phone']] as const) {
  test(`AC-S117-2 safe-area insets in ${name}: no control is covered or clipped`, async ({ page }) => {
    await page.setViewportSize({ width: w, height: h });
    await page.addStyleTag({ content: ':root { --safe-top: 24px; --safe-right: 30px; --safe-bottom: 34px; --safe-left: 30px; }' });
    const inside = async (label: string) => {
      const bad = await page.evaluate(({ W, H }) => {
        const out: string[] = [];
        const sel = 'button, input, textarea, [role="radio"], [role="slider"], [data-testid="board"], .toast, .snackbar';
        for (const el of document.querySelectorAll<HTMLElement>(sel)) {
          if (el.closest('[inert]') && !el.closest('.settings,.positions-overlay')) continue;
          const r = el.getBoundingClientRect();
          if (r.width === 0 || r.height === 0 || getComputedStyle(el).visibility === 'hidden') continue;
          // a scrollable dialog may have content below its fold; only what is on screen must clear the insets
          if (r.bottom > H + 1 || r.top < -1) continue;
          if (r.left < 30 - 1 || r.right > W - 30 + 1) out.push(`${el.tagName} ${(el.getAttribute('aria-label') ?? el.textContent ?? '').trim().slice(0, 20)} x ${Math.round(r.left)}..${Math.round(r.right)}`);
        }
        return out;
      }, { W: w, H: h });
      expect(bad, label).toEqual([]);
    };
    await settled(page, 's1-1');
    await inside('idle');
    expect((await page.getByTestId('open-settings').boundingBox())!.y).toBeGreaterThanOrEqual(24);
    // The bottom of the page keeps the home-indicator inset.
    await page.getByTestId('record').click();
    await dragBy(page, 's1-1', 60, 20);
    const panel = (await page.getByTestId('step-panel').boundingBox())!;
    expect(h - (panel.y + panel.height)).toBeGreaterThanOrEqual(34 - 1);
    await inside('recording');
    await page.getByTestId('open-settings').click();
    // STORY-153: below 1024 in portrait the groups scroll inside `settings-body` (the title row is pinned); the landscape panel still scrolls as a whole.
    const s = page.getByTestId(w < 1024 && h > w ? 'settings-body' : 'settings');
    await s.evaluate((el) => el.scrollTo(0, el.scrollHeight));
    const last = (await page.getByTestId('device-note').boundingBox())!;
    expect(h - (last.y + last.height)).toBeGreaterThanOrEqual(34 - 1);
    await inside('settings');
  });
}

/* STORY-118: a fake visual viewport stands in for the keyboard, because headless browsers have none */

async function fakeKeyboard(page: Page) {
  await page.addInitScript(() => {
    const target = new EventTarget();
    const vv = Object.assign(target, { height: window.innerHeight, width: window.innerWidth, offsetTop: 0, offsetLeft: 0, scale: 1, pageTop: 0, pageLeft: 0 });
    Object.defineProperty(window, 'visualViewport', { value: vv, configurable: true });
    (window as unknown as { __kb: (h: number) => void }).__kb = (h) => {
      vv.height = window.innerHeight - h;
      vv.dispatchEvent(new Event('resize'));
    };
  });
  await page.reload();
  await expect(page.getByTestId('board')).toBeVisible();
}
const keyboard = (page: Page, h: number) => page.evaluate((x) => (window as unknown as { __kb: (h: number) => void }).__kb(x), h);

test('AC-S118-1 label editor on a phone: it docks above the keyboard, stays visible, and the layout comes back', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await fakeKeyboard(page);
  const before = await boardFraction(page, 's1-1');
  await page.locator('[data-piece="s1-3"]').focus();
  await page.keyboard.press('Enter');
  const input = page.getByTestId('piece-number');
  await expect(input).toBeFocused();
  await keyboard(page, 330);
  await expect.poll(() => page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--kb'))).toBe('330px');
  const pop = (await page.getByTestId('piece-popover').boundingBox())!;
  expect(pop.y + pop.height).toBeLessThanOrEqual(844 - 330 + 1);
  expect(pop.y).toBeGreaterThanOrEqual(0);
  const f = (await input.boundingBox())!;
  expect(f.y + f.height).toBeLessThanOrEqual(844 - 330);
  expect((await page.getByTestId('board').boundingBox())!.height).toBeGreaterThan(100); // the court stays usable
  await page.keyboard.press('Escape');
  await keyboard(page, 0);
  await expect.poll(() => page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--kb'))).toBe('0px');
  await expect.poll(async () => (await boardFraction(page, 's1-1')).fx).toBeCloseTo(before.fx, 2);
  expect((await boardFraction(page, 's1-1')).fy).toBeCloseTo(before.fy, 2);
});

test('AC-S118-1 on a tablet the label editor leaves the piece and docks above the keyboard too', async ({ page }) => {
  await page.setViewportSize({ width: 820, height: 1180 });
  await fakeKeyboard(page);
  await page.locator('[data-piece="s2-gk"]').focus();
  await page.keyboard.press('Enter');
  await keyboard(page, 420);
  await expect.poll(async () => (await page.getByTestId('piece-popover').boundingBox())!.y + (await page.getByTestId('piece-popover').boundingBox())!.height).toBeLessThanOrEqual(1180 - 420 + 1);
  await keyboard(page, 0);
  await expect.poll(async () => (await page.getByTestId('piece-popover').boundingBox())!.y).toBeLessThan(1180 - 420 - 10);
});

test('AC-S118-1 a step description stays above the keyboard; a small viewport shrink (URL bar) is not a keyboard', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await fakeKeyboard(page);
  await page.getByTestId('record').click();
  await dragBy(page, 's1-1', 60, 20);
  await page.getByTestId('sheet-handle').click();
  const area = page.getByTestId('step-description');
  await area.focus();
  await keyboard(page, 60); // a URL bar is not a keyboard
  expect(await page.evaluate(() => document.documentElement.dataset['keyboard'])).toBeUndefined();
  await keyboard(page, 340);
  await expect.poll(() => page.evaluate(() => document.documentElement.dataset['keyboard'])).toBe('open');
  await expect.poll(async () => { const b = (await area.boundingBox())!; return b.y + b.height; }).toBeLessThanOrEqual(844 - 340 + 1);
  await keyboard(page, 0);
  expect(await page.evaluate(() => document.documentElement.dataset['keyboard'])).toBeUndefined();
});

/** BUG-001: the keyboard opens at a time nobody knows: before the focus, right after it, or long after any timer. The field must end above it every time. */
for (const [w, h, kb] of [[390, 844, 340], [820, 1180, 420], [1180, 820, 380]] as const) {
  for (const [name, delayMs] of [['at once', 0], ['700 ms after the focus', 700], ['1.5 s after the focus', 1500]] as const) {
    test(`AC-S118-1 BUG-001 ${w}x${h}: a step description is above the keyboard when it opens ${name}`, async ({ page }) => {
      await page.setViewportSize({ width: w, height: h });
      await fakeKeyboard(page);
      await page.getByTestId('record').click();
      await dragBy(page, 's1-1', 60, 20);
      if (w < 600) await page.getByTestId('sheet-handle').click();
      const area = page.getByTestId('step-description');
      await area.focus();
      await page.waitForTimeout(250); // the sheet and the court settle before the "before" measure
      const boardBefore = await page.getByTestId('board').boundingBox();
      const topBefore = await page.evaluate(() => [document.scrollingElement?.scrollTop, document.querySelector('.app')?.scrollTop, document.querySelector('.workspace')?.scrollTop]);
      if (delayMs > 0) await page.waitForTimeout(delayMs); // no timer in the app may be what saves this
      await keyboard(page, kb);
      await expect.poll(() => page.evaluate(() => document.documentElement.dataset['keyboard'])).toBe('open');
      await expect.poll(async () => { const b = (await area.boundingBox())!; return b.y + b.height; }, { message: 'the field ends above the keyboard' }).toBeLessThanOrEqual(h - kb + 1);
      expect((await area.boundingBox())!.y, 'and is not pushed above the top of the screen').toBeGreaterThanOrEqual(0);
      await keyboard(page, 0);
      await expect.poll(() => page.evaluate(() => document.documentElement.dataset['keyboard'])).toBeUndefined();
      // Closing the keyboard puts the layout back without a jump: the court where it was, and no page or workspace left scrolled.
      await expect.poll(async () => { const b = (await page.getByTestId('board').boundingBox())!; return Math.abs(b.y - boardBefore!.y) + Math.abs(b.height - boardBefore!.height) + Math.abs(b.x - boardBefore!.x); }).toBeLessThanOrEqual(2);
      expect(await page.evaluate(() => [document.scrollingElement?.scrollTop, document.querySelector('.app')?.scrollTop, document.querySelector('.workspace')?.scrollTop])).toEqual(topBefore);
    });
  }
}

test('AC-S118-1 pinch zoom (visual viewport scale above 1) is never taken for a keyboard', async ({ page }) => {
  await page.addInitScript(() => {
    const vv = Object.assign(new EventTarget(), { height: 400, width: 200, offsetTop: 0, offsetLeft: 0, scale: 2 });
    Object.defineProperty(window, 'visualViewport', { value: vv, configurable: true });
  });
  await page.reload();
  expect(await page.evaluate(() => document.documentElement.dataset['keyboard'])).toBeUndefined();
});

test('AC-S118-1 hardware keyboard: Enter confirms and Escape cancels in the label editor and in the step fields', async ({ page }) => {
  await page.locator('[data-piece="s1-3"]').focus();
  await page.keyboard.press('Enter');
  await page.getByTestId('piece-number').fill('9');
  await page.keyboard.press('Enter');
  await expect(page.locator('[data-piece="s1-3"]')).toHaveAccessibleName('Side 1 player 9');
  await page.locator('[data-piece="s1-3"]').focus();
  await page.keyboard.press('Enter');
  await page.getByTestId('piece-number').fill('4');
  await page.keyboard.press('Escape');
  await expect(page.locator('[data-piece="s1-3"]')).toHaveAccessibleName('Side 1 player 9');
  await page.getByTestId('record').click();
  await dragBy(page, 's1-1', 60, 20);
  const title = page.getByTestId('step-title');
  await title.fill('First');
  await page.keyboard.press('Enter');
  await expect(title).not.toBeFocused();
  await expect(title).toHaveValue('First');
  await title.focus();
  await title.fill('Changed');
  await page.keyboard.press('Escape');
  await expect(title).toHaveValue('First');
  const description = page.getByTestId('step-description');
  await description.focus();
  await description.fill('Line one');
  await page.keyboard.press('Control+Enter');
  await expect(description).not.toBeFocused();
  await expect(description).toHaveValue('Line one');
  await description.focus();
  await description.fill('Other');
  await page.keyboard.press('Escape');
  await expect(description).toHaveValue('Line one');
});

test('AC-S118-1 fields are 16 px or larger, so Safari does not zoom in on focus', async ({ page }) => {
  await page.getByTestId('record').click();
  await dragBy(page, 's1-1', 60, 20);
  for (const sel of ['[data-testid="step-title"]', '[data-testid="step-description"]']) {
    expect(await page.locator(sel).evaluate((el) => parseFloat(getComputedStyle(el).fontSize))).toBeGreaterThanOrEqual(16);
  }
  await page.getByTestId('stop').click();
  await page.getByTestId('discard').click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Discard', exact: true }).click();
  await page.locator('[data-piece="s1-3"]').focus();
  await page.keyboard.press('Enter');
  expect(await page.getByTestId('piece-number').evaluate((el) => parseFloat(getComputedStyle(el).fontSize))).toBeGreaterThanOrEqual(16);
});

/* STORY-120 */

test.describe('storage quota', () => {
  test('AC-S120-1 a quota error says once that unsaved work may be cleared, and the app keeps working', async ({ page }) => {
    await page.addInitScript(() => {
      const real = Storage.prototype.setItem;
      Storage.prototype.setItem = function (k: string, v: string) {
        if (k === 'futsal.board') throw new DOMException('The quota has been exceeded.', 'QuotaExceededError');
        return real.call(this, k, v);
      };
    });
    await page.reload();
    const toast = page.getByTestId('toast');
    await expect(toast).toContainText('no room left');
    await expect(toast).toContainText('unsaved work may be cleared');
    const before = await settled(page, 's1-1');
    await dragBy(page, 's1-1', 60, 20); // the board keeps working
    const after = await settled(page, 's1-1');
    expect(Math.hypot(after.x - before.x, after.y - before.y)).toBeGreaterThan(40);
    await page.getByTestId('record').click();
    await dragBy(page, 's2-1', -60, 20);
    await expect(page.getByTestId('step-count')).toHaveText('1 step');
    await toast.waitFor({ state: 'detached', timeout: 6000 });
    await dragBy(page, 's2-2', -60, 20);
    await expect(page.getByTestId('step-count')).toHaveText('2 steps');
    await expect(page.getByTestId('toast')).toHaveCount(0); // said once, then quiet
  });

  test('AC-S120-1 settings that cannot be stored still apply for the session', async ({ page }) => {
    await page.addInitScript(() => {
      Storage.prototype.setItem = () => {
        throw new DOMException('full', 'QuotaExceededError');
      };
    });
    await page.reload();
    await page.getByTestId('open-settings').click();
    await page.getByRole('radiogroup', { name: 'Board theme' }).getByRole('radio', { name: /Blue/ }).click();
    await page.keyboard.press('Escape');
    await expect(page.locator('.app')).toHaveAttribute('data-theme', 'blue');
  });

  test('AC-S120 the device note tells guests the browser can clear their board', async ({ page }) => {
    await page.getByTestId('open-settings').click();
    await expect(page.getByTestId('device-note')).toContainText('can clear them');
  });
});
