import type { Page } from '@playwright/test';
import { dragBy, expect, pageFits, settled, test } from './fixtures';

test.beforeEach(async ({ page }) => {
  page.on('dialog', (d) => void d.accept());
  await page.goto('/');
  await expect(page.getByTestId('board')).toBeVisible();
});

/** The id of the focused element: its test id, or the piece id. */
const focusId = (page: Page) => page.evaluate(() => {
  const el = document.activeElement as HTMLElement | null;
  return el?.getAttribute('data-testid') ?? (el?.getAttribute('data-piece') ? `piece:${el.getAttribute('data-piece')}` : (el?.getAttribute('aria-label') ?? el?.textContent ?? el?.tagName ?? '').trim());
});
/** Tab until the wanted element has focus (the route a keyboard user takes), with a cap so a trap fails the test. */
async function tabTo(page: Page, id: string, cap = 40): Promise<number> {
  for (let i = 1; i <= cap; i++) {
    await page.keyboard.press('Tab');
    if ((await focusId(page)) === id) return i;
  }
  throw new Error(`could not reach ${id} by Tab in ${cap} presses`);
}

test('AC-S084-1 keyboard only: move a piece, record, stop, play, close playback', async ({ page }) => {
  await tabTo(page, 'piece:s1-2');
  const before = await settled(page, 's1-2');
  await page.keyboard.press('Shift+ArrowRight');
  const after = await settled(page, 's1-2');
  expect(after.x).toBeGreaterThan(before.x + 20);
  await page.locator('body').focus();
  await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
  await tabTo(page, 'record');
  await page.keyboard.press('Enter');
  await expect(page.getByTestId('rec-indicator')).toBeVisible();
  await tabTo(page, 'piece:s2-2');
  await page.keyboard.press('Shift+ArrowLeft');
  await page.keyboard.press('Shift+ArrowLeft');
  await expect(page.getByTestId('step-count')).toHaveText('1 step');
  await tabTo(page, 'stop');
  await page.keyboard.press('Enter');
  await tabTo(page, 'play');
  await page.keyboard.press('Enter');
  await expect(page.getByRole('group', { name: 'Playback controls' })).toBeVisible();
  await tabTo(page, 'play-close');
  await page.keyboard.press('Enter');
  await expect(page.getByTestId('play')).toBeVisible();
});

test('AC-S084-1 the tab order follows the screen: tools, then the board, then the steps', async ({ page }) => {
  await page.getByTestId('record').click();
  await dragBy(page, 's1-1', 60, 20);
  // Sequential focus navigation is document order (no positive tabindex anywhere), so the DOM order is the tab order.
  const order = await page.evaluate(() => {
    const sel = 'button:not([disabled]), input:not([disabled]), textarea:not([disabled]), [tabindex]';
    return [...document.querySelectorAll<HTMLElement>(sel)]
      .filter((el) => el.tabIndex >= 0 && el.getClientRects().length > 0)
      .map((el) => el.getAttribute('data-testid') ?? (el.getAttribute('data-piece') ? `piece:${el.getAttribute('data-piece')}` : el.getAttribute('aria-label') ?? el.textContent ?? ''));
  });
  expect(await page.evaluate(() => [...document.querySelectorAll('[tabindex]')].every((e) => Number(e.getAttribute('tabindex')) <= 0))).toBe(true);
  const at = (id: string) => order.indexOf(id);
  expect(at('reset')).toBeGreaterThanOrEqual(0);
  expect(at('reset')).toBeLessThan(at('positions'));
  expect(at('positions')).toBeLessThan(at('stop'));
  expect(at('stop')).toBeLessThan(at('open-settings'));
  expect(at('open-settings')).toBeLessThan(at('piece:s1-gk'));
  expect(at('piece:ball')).toBeLessThan(at('step-title'));
});

test('AC-S084-1 focus comes back to where it was after a dialog, a sheet or a popover closes; Esc closes them', async ({ page }) => {
  const back = async (trigger: string, open: () => Promise<void>, close: () => Promise<void>) => {
    await page.getByTestId(trigger).focus();
    await open();
    await close();
    await expect(page.getByTestId(trigger), trigger).toBeFocused();
  };
  await back('open-settings', () => page.keyboard.press('Enter'), () => page.keyboard.press('Escape'));
  await back('positions', () => page.keyboard.press('Enter'), () => page.keyboard.press('Escape'));
  await page.getByTestId('record').click();
  await dragBy(page, 's1-1', 60, 20);
  await page.getByTestId('stop').click();
  await back('discard', () => page.keyboard.press('Enter'), () => page.keyboard.press('Escape'));
  await expect(page.getByTestId('step-count')).toHaveText('1 step'); // Escape kept the recording
  await back('record', () => page.keyboard.press('Enter'), () => page.keyboard.press('Escape'));
  const piece = page.locator('[data-piece="s2-3"]');
  await piece.focus();
  await page.keyboard.press('Escape'); // nothing open: focus stays
  await expect(piece).toBeFocused();
});

test('AC-S084-1 the label popover closes with Escape and gives the focus back to its piece', async ({ page }) => {
  const piece = page.locator('[data-piece="s2-3"]');
  await piece.focus();
  await page.keyboard.press('Enter');
  await expect(page.getByTestId('piece-popover')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('piece-popover')).toHaveCount(0);
  await expect(piece).toBeFocused();
});

test('AC-S084-1 the GIF dialog gives the focus back to its button', async ({ page }) => {
  await page.getByTestId('record').click();
  await dragBy(page, 's1-1', 60, 20);
  await page.getByTestId('stop').click();
  await page.getByTestId('gif-button').focus();
  await page.keyboard.press('Enter');
  const dialog = page.getByRole('dialog').or(page.getByRole('alertdialog'));
  await expect(dialog.first()).toBeVisible();
  // Let the export finish first: an Escape while the Worker is still fetching the caption font cancels that request, and the guard reports a cancelled request as failed
  // (a flake seen on the unchanged tree). Escape during an export is covered by AC-S037-6 in qaGif.spec.ts.
  await expect(page.getByTestId('gif-save')).toBeVisible({ timeout: 30_000 });
  // The dialog's key listener attaches right after it paints; on a loaded machine the first Escape can come earlier, so press until it closes.
  await expect(async () => {
    await page.keyboard.press('Escape');
    await expect(dialog.first()).toBeHidden({ timeout: 500 });
  }).toPass({ timeout: 15000 });
  await expect(page.getByTestId('gif-button')).toBeFocused({ timeout: 15000 });
});

test('AC-S084 every control and region has an accessible name, in every mode', async ({ page }) => {
  const audit = async (label: string) => {
    for (const el of await page.locator('button, [role="button"], [role="radio"], [role="slider"], input, textarea, [role="dialog"], [role="alertdialog"], nav, [role="group"]:visible, [role="region"]').all()) {
      if (!(await el.isVisible())) continue;
      await expect(el, label).toHaveAccessibleName(/\S/);
    }
  };
  await audit('idle');
  await page.getByTestId('open-settings').click();
  await audit('settings');
  await page.keyboard.press('Escape');
  await page.getByTestId('positions').click();
  await audit('positions');
  await page.keyboard.press('Escape');
  await page.getByTestId('record').click();
  await dragBy(page, 's1-1', 60, 20);
  await audit('recording');
  await page.getByTestId('stop').click();
  await audit('review');
  await page.getByTestId('play').click();
  await audit('playback');
});

test('AC-S084 images are decorative or named: no unnamed svg, the board is a named group', async ({ page }) => {
  await page.getByTestId('open-settings').click();
  const bad = await page.evaluate(() =>
    [...document.querySelectorAll('svg')]
      .filter((s) => !s.closest('[aria-hidden="true"]') && s.getAttribute('aria-hidden') !== 'true')
      .filter((s) => !s.getAttribute('aria-label') && !s.getAttribute('aria-labelledby') && !s.querySelector('title'))
      .map((s) => s.getAttribute('class') ?? s.parentElement?.className ?? 'svg'),
  );
  // Only svg inside a named parent (a button that carries the name) may be unnamed, and those are aria-hidden.
  expect(bad).toEqual([]);
  await expect(page.getByRole('group', { name: /Futsal court, full court/ })).toBeVisible();
});

test('AC-S084-3 colour is never the only signal: recording, sides, goalkeepers, errors', async ({ page }) => {
  await page.getByTestId('record').click();
  await expect(page.getByTestId('rec-indicator')).toHaveText('Recording'); // text, not only the red dot or frame
  await expect(page.getByTestId('stop')).toHaveText('Stop'); // shape and text
  const side = async (id: string) => page.locator(`[data-piece="${id}"] [stroke-dasharray]`).count();
  expect(await side('s1-1')).toBe(0); // Side 1: solid ring
  expect(await side('s2-1')).toBeGreaterThan(0); // Side 2: dashed ring, so the sides differ in greyscale
  expect(await page.locator('[data-piece="s1-gk"] text').allTextContents()).toContain('GK'); // goalkeeper: badge text
  await dragBy(page, 's1-1', 5, 0); // too short: an error is words, not just a colour
  await expect(page.getByTestId('toast')).toContainText('Move too short');
});

test('AC-S084-4 piece names are spoken in full, with a name and a selected state', async ({ page }) => {
  await expect(page.locator('[data-piece="s1-gk"]')).toHaveAccessibleName('Side 1 goalkeeper 1');
  await expect(page.locator('[data-piece="s2-3"]')).toHaveAccessibleName('Side 2 player 4');
  await expect(page.locator('[data-piece="ball"]')).toHaveAccessibleName('Ball');
  await page.locator('[data-piece="s1-2"]').focus();
  await page.keyboard.press('Enter');
  await page.getByTestId('piece-number').fill('10');
  await page.getByTestId('piece-name').fill('Ana');
  await page.keyboard.press('Enter');
  await expect(page.locator('[data-piece="s1-2"]')).toHaveAccessibleName('Side 1 player 10, Ana');
});

test('AC-S084-4 announcements are not chatty during a drag, and say what a recording did', async ({ page }) => {
  await page.getByTestId('record').click();
  await page.evaluate(() => {
    const w = window as unknown as { __mut: number };
    w.__mut = 0;
    new MutationObserver((list) => (w.__mut += list.length)).observe(document.body, { subtree: true, childList: true, characterData: true, attributes: false });
  });
  const c = await settled(page, 's1-1');
  await page.mouse.move(c.x, c.y);
  await page.mouse.down();
  const live = page.getByTestId('move-announcement');
  const before = await live.textContent();
  await page.mouse.move(c.x + 30, c.y + 10, { steps: 5 });
  await page.mouse.move(c.x + 80, c.y + 20, { steps: 5 });
  expect(await live.textContent()).toBe(before); // nothing is said while the piece is being dragged
  await page.mouse.up();
  await expect(live).toHaveText('Step 1 recorded.');
  await page.getByTestId('add-toggle').click();
  await dragBy(page, 's2-1', -70, 20);
  await expect(live).toHaveText('Move added to step 1.');
  await page.getByTestId('add-toggle').click();
  await dragBy(page, 's2-2', -70, 20);
  await expect(live).toHaveText('Step 2 recorded.');
  await page.getByRole('button', { name: 'Merge with previous' }).click();
  await expect(live).toHaveText('Steps merged. 1 step now.');
  await page.getByRole('button', { name: 'Split into single moves' }).click();
  await expect(live).toHaveText('Step split. 3 steps now.');
  await page.getByTestId('undo').click();
  await expect(live).toContainText('Last change undone.');
});

test('AC-S084-5 the page declares its language and text fields follow the text direction', async ({ page }) => {
  expect(await page.evaluate(() => document.documentElement.lang)).toBe('en');
  await page.getByTestId('record').click();
  await dragBy(page, 's1-1', 60, 20);
  await expect(page.getByTestId('step-title')).toHaveAttribute('dir', 'auto');
  await expect(page.getByTestId('step-description')).toHaveAttribute('dir', 'auto');
});

for (const [w, h] of [[1280, 720], [390, 844]] as const) {
  test(`AC-S084-5 200% text size at ${w}x${h}: nothing scrolls sideways and the main tools stay reachable`, async ({ page }) => {
    await page.setViewportSize({ width: w, height: h });
    await page.addStyleTag({ content: 'html { font-size: 200%; }' });
    await page.waitForTimeout(150);
    expect((await pageFits(page)).h).toBeLessThanOrEqual(0);
    for (const id of ['record', 'open-settings']) await expect(page.getByTestId(id)).toBeInViewport();
  });
}

for (const w of [360, 320]) {
  test(`AC-S085-1 text 40% longer (letter spacing as a stand-in) at ${w} px: no sideways scroll and no button text spills out`, async ({ page }) => {
    await page.setViewportSize({ width: w, height: 700 });
    await page.addStyleTag({ content: '* { letter-spacing: 0.2em !important; }' });
    await page.getByTestId('record').click();
    await dragBy(page, 's1-1', 40, 20);
    await page.getByTestId('stop').click();
    for (const open of [async () => undefined, async () => { await page.getByTestId('open-settings').click(); }]) {
      await open();
      expect((await pageFits(page)).h).toBeLessThanOrEqual(0);
      const spill = await page.evaluate(() =>
        [...document.querySelectorAll<HTMLElement>('button, .count, .note, .warn, h2, h3')]
          .filter((e) => !e.closest('.step-name') && e.getBoundingClientRect().width > 2)
          .filter((e) => e.scrollWidth > e.clientWidth + 1)
          .map((e) => `${e.tagName} ${(e.textContent ?? '').trim().slice(0, 20)}`),
      );
      expect(spill, `${w}`).toEqual([]);
    }
  });
}
