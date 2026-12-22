import type { Page } from '@playwright/test';
import { boardFraction, dragBy, expect, pageFits, settled, smallTargets, test } from './fixtures';

test.beforeEach(async ({ page }) => {
  page.on('dialog', (d) => void d.accept());
  await page.goto('/');
  await expect(page.getByTestId('board')).toBeVisible();
});

async function sizes(page: Page) {
  await settled(page, 's1-1');
  return page.evaluate(() => {
    const b = document.querySelector('[data-testid="board"]')!.getBoundingClientRect();
    const a = document.querySelector('.board-area')!.getBoundingClientRect();
    return { bw: b.width, bh: b.height, aw: a.width, ah: a.height, bx: b.x, by: b.y, right: b.right };
  });
}
/** The court uses the limiting dimension of its area almost completely: nothing is wasted. */
const fills = (s: { bw: number; bh: number; aw: number; ah: number }, share = 0.9) => Math.max(s.bw / s.aw, s.bh / s.ah) >= share;

test('AC-S005-1 desktop 1280x720 and 1440x900: the court fills its area, no vertical scroll, and with the Positions rail closed it spans 85% of the window', async ({ page }) => {
  for (const [w, h] of [[1280, 720], [1440, 900]] as const) {
    await page.setViewportSize({ width: w, height: h });
    expect(fills(await sizes(page), 0.95)).toBe(true);
    expect((await pageFits(page)).v).toBeLessThanOrEqual(0);
    const rail = page.getByTestId('positions');
    if ((await rail.getAttribute('aria-expanded')) === 'true') await rail.click(); // the rail is open by default from 1280 px (DS R36)
    await expect(rail).toHaveAttribute('aria-expanded', 'false');
    const s = await sizes(page);
    expect(s.bw).toBeGreaterThanOrEqual(w * 0.85);
  }
});

test('AC-S005-1 at 1920x1080 the court grows until the height limit', async ({ page }) => {
  await page.setViewportSize({ width: 1920, height: 1080 });
  const s = await sizes(page);
  expect(fills(s, 0.95)).toBe(true);
  expect(s.bh).toBeGreaterThan(800);
});

for (const [w, h] of [[360, 640], [320, 568], [390, 844], [402, 874]] as const) {
  test(`AC-S005-2 ${w}x${h}: no horizontal scroll and every MVP control is reachable`, async ({ page }) => {
    await page.setViewportSize({ width: w, height: h });
    expect((await pageFits(page)).h).toBeLessThanOrEqual(0);
    for (const id of ['reset', 'positions', 'record', 'open-settings']) await expect(page.getByTestId(id)).toBeInViewport({ ratio: 1 });
    await expect(page.getByRole('radio', { name: 'Full' })).toBeInViewport({ ratio: 1 });
    await expect(page.getByRole('radio', { name: 'Half' })).toBeInViewport({ ratio: 1 });
    expect(fills(await sizes(page), 0.9)).toBe(true);
    await page.getByTestId('record').click();
    await dragBy(page, 's1-1', 60, 20);
    expect((await pageFits(page)).h).toBeLessThanOrEqual(0);
    for (const id of ['stop', 'add-toggle', 'undo', 'open-settings']) await expect(page.getByTestId(id)).toBeInViewport({ ratio: 1 });
  });
}

test('AC-S005-3 phone landscape 844x390: the board uses the full height and the tools are in a right rail', async ({ page }) => {
  await page.setViewportSize({ width: 844, height: 390 });
  const s = await sizes(page);
  expect(s.bh / 390).toBeGreaterThan(0.88);
  const tools = (await page.getByRole('toolbar').boundingBox())!;
  expect(tools.x).toBeGreaterThanOrEqual(s.right - 1);
  expect(tools.x + tools.width).toBeLessThanOrEqual(844.5);
  expect((await pageFits(page)).h).toBeLessThanOrEqual(0);
  await page.getByTestId('record').click();
  await dragBy(page, 's1-1', 60, 20);
  const steps = (await page.getByTestId('step-panel').boundingBox())!;
  expect(steps.y).toBeLessThan(10); // a column beside the board, not a strip under it
  expect(steps.x + steps.width).toBeLessThanOrEqual(tools.x + 1);
});

test('AC-S005-4 a resize while a pointer is down does not re-lay out the board; the drag finishes', async ({ page }) => {
  const c = await settled(page, 's1-1');
  const before = (await page.getByTestId('board').boundingBox())!;
  await page.mouse.move(c.x, c.y);
  await page.mouse.down();
  await page.mouse.move(c.x + 40, c.y + 10, { steps: 4 });
  await page.setViewportSize({ width: 1280, height: 560 }); // the URL bar collapsing
  await page.waitForTimeout(150);
  const during = (await page.getByTestId('board').boundingBox())!;
  expect(Math.abs(during.width - before.width)).toBeLessThan(1);
  expect(Math.abs(during.height - before.height)).toBeLessThan(1);
  await page.mouse.move(c.x + 80, c.y + 20, { steps: 4 });
  await page.mouse.up();
  await expect.poll(async () => (await page.getByTestId('board').boundingBox())!.height).toBeLessThan(before.height - 20);
  const f = await boardFraction(page, 's1-1');
  expect(f.fx).toBeGreaterThan(0.12); // moved to the right of its start (0.159 + the drag), not returned
});

for (const [w, h] of [[768, 1024], [820, 1180], [834, 1194], [1024, 768], [1180, 820], [1366, 1024], [1024, 1366]] as const) {
  test(`AC-S115-1 iPad ${w}x${h}: the court fills at least 90% of its container, tablet layout, nothing overflows`, async ({ page }) => {
    await page.setViewportSize({ width: w, height: h });
    const s = await sizes(page);
    if (w < 1280) expect(s.bw / s.aw).toBeGreaterThanOrEqual(0.9);
    else expect(fills(s, 0.9)).toBe(true);
    const f = await pageFits(page);
    expect(f.h).toBeLessThanOrEqual(0);
    expect(f.v).toBeLessThanOrEqual(0);
    expect(await smallTargets(page)).toEqual([]);
    await page.getByTestId('record').click();
    await dragBy(page, 's1-1', 60, 20);
    expect(await smallTargets(page)).toEqual([]);
    expect((await pageFits(page)).h).toBeLessThanOrEqual(0);
  });
}

test('AC-S115-2 rotating during a recording with an editor open keeps court, positions, recording and typed text', async ({ page }) => {
  await page.setViewportSize({ width: 820, height: 1180 });
  await page.getByRole('radio', { name: 'Full' }).click();
  await page.getByTestId('record').click();
  await dragBy(page, 's2-1', -90, 30);
  await page.getByTestId('stop').click();
  await page.getByTestId('discard').click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Discard', exact: true }).click();
  await page.getByTestId('record').click();
  await dragBy(page, 's1-2', 70, 40);
  await page.getByTestId('step-title').fill('Rotate');
  const before = await boardFraction(page, 's1-2');
  await page.locator('[data-piece="s2-3"]').focus();
  await page.keyboard.press('Enter'); // the label editor
  await expect(page.getByTestId('piece-popover')).toBeVisible();
  // The editor of a recording is read-only (labels are locked), so type into the step title instead and keep a dialog open: Settings.
  await page.keyboard.press('Escape');
  await page.getByTestId('open-settings').click();
  await page.setViewportSize({ width: 1180, height: 820 });
  await expect(page.getByTestId('settings')).toBeVisible();
  await page.keyboard.press('Escape');
  const after = await boardFraction(page, 's1-2');
  expect(Math.abs(after.fx - before.fx)).toBeLessThan(0.002);
  expect(Math.abs(after.fy - before.fy)).toBeLessThan(0.002);
  await expect(page.getByTestId('rec-indicator')).toBeVisible();
  await expect(page.getByTestId('step-count')).toHaveText('1 step');
  await expect(page.getByTestId('step-title')).toHaveValue('Rotate');
});

test('AC-S115-2 rotating keeps an open label editor and its typed text, and a paused playback time', async ({ page }) => {
  await page.setViewportSize({ width: 820, height: 1180 });
  await page.locator('[data-piece="s1-3"]').focus();
  await page.keyboard.press('Enter');
  const number = page.getByTestId('piece-number');
  await number.fill('77');
  await page.setViewportSize({ width: 1180, height: 820 });
  await expect(page.getByTestId('piece-popover')).toBeVisible();
  await expect(number).toHaveValue('77');
  await page.keyboard.press('Escape');
  await page.getByTestId('record').click();
  await dragBy(page, 's1-1', 90, 20);
  await dragBy(page, 's2-1', -90, 20);
  await page.getByTestId('stop').click();
  await page.getByTestId('play').click();
  await page.getByRole('button', { name: 'Pause' }).click();
  await page.getByRole('button', { name: 'Next step' }).click();
  const slider = page.getByRole('slider', { name: 'Playback position' });
  const t = await slider.inputValue();
  await page.setViewportSize({ width: 820, height: 1180 });
  await expect(page.getByTestId('play-caption-title')).toHaveText(/^Side 1 player \d+ moves$/);
  expect(await slider.inputValue()).toBe(t);
});

for (const w of [320, 375, 438, 507, 678]) {
  test(`AC-S115-3 Split View or Slide Over at ${w} px: no horizontal scroll, nothing clipped, targets of 44 px`, async ({ page }) => {
    await page.setViewportSize({ width: w, height: 1024 });
    expect((await pageFits(page)).h).toBeLessThanOrEqual(0);
    expect(await smallTargets(page)).toEqual([]);
    await page.getByTestId('record').click();
    await dragBy(page, 's1-1', 40, 20);
    await page.getByTestId('stop').click();
    expect((await pageFits(page)).h).toBeLessThanOrEqual(0);
    expect(await smallTargets(page)).toEqual([]);
    for (const id of ['record', 'undo', 'play', 'discard', 'open-settings']) {
      const b = await page.getByTestId(id).boundingBox();
      if (b) {
        expect(b.x).toBeGreaterThanOrEqual(-0.5);
        expect(b.x + b.width).toBeLessThanOrEqual(w + 0.5);
      }
    }
  });
}

for (const [w, h] of [[360, 640], [402, 874]] as const) {
  test(`AC-S133-1 ${w}x${h}: the step panel is a bottom sheet with a 112 px peek that opens to 60% of the height`, async ({ page }) => {
    await page.setViewportSize({ width: w, height: h });
    await page.getByTestId('record').click();
    await dragBy(page, 's1-1', 30, 40);
    const panel = page.getByTestId('step-panel');
    const handle = page.getByTestId('sheet-handle');
    await expect(handle).toHaveAttribute('aria-expanded', 'false');
    await expect.poll(async () => Math.round((await panel.boundingBox())!.height)).toBe(112);
    const area = (await page.locator('.board-area').boundingBox())!;
    expect(area.y + area.height).toBeLessThanOrEqual((await panel.boundingBox())!.y + 1); // the board is never under the sheet
    await handle.click();
    await expect(handle).toHaveAttribute('aria-expanded', 'true');
    if (h >= 800) {
      await expect.poll(async () => Math.round((await panel.boundingBox())!.height)).toBe(Math.round(h * 0.6));
    } else {
      // A short phone (QA pass 3, owner note in STORY-133): the header takes a third of 640 px, so 60% would leave a 34 px court. The sheet gives way and keeps the court usable (see the test below).
      await expect.poll(async () => Math.round((await panel.boundingBox())!.height)).toBeGreaterThan(200);
      expect((await panel.boundingBox())!.height).toBeLessThan(Math.round(h * 0.6));
    }
    await expect(handle).toHaveAccessibleName('Hide steps');
    await expect(panel).toHaveAccessibleName('Steps');
    await page.keyboard.press('Escape');
    await expect(handle).toHaveAttribute('aria-expanded', 'false');
    await expect.poll(async () => Math.round((await panel.boundingBox())!.height)).toBe(112);
    expect((await pageFits(page)).h).toBeLessThanOrEqual(0);
  });
}

test('AC-S133-1 with the sheet open the board shrinks above it and a piece can still be dragged, never under the sheet', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByTestId('record').click();
  await dragBy(page, 's1-1', 30, 40);
  await page.getByTestId('sheet-handle').click();
  await expect(page.getByTestId('sheet-handle')).toHaveAttribute('aria-expanded', 'true');
  await dragBy(page, 's2-1', -20, 30);
  await expect(page.getByTestId('step-count')).toHaveText('2 steps');
  const sheetTop = (await page.getByTestId('step-panel').boundingBox())!.y;
  const board = (await page.getByTestId('board').boundingBox())!;
  expect(board.y + board.height).toBeLessThanOrEqual(sheetTop + 1);
  for (const id of ['s1-1', 's2-1', 'ball']) {
    const b = (await page.locator(`[data-piece="${id}"]`).boundingBox())!;
    expect(b.y + b.height).toBeLessThanOrEqual(sheetTop + 1);
  }
});

/** "The board stays usable": on a short phone the header already takes about a third of the screen, so a 60% sheet must give way to a court a thumb can still use. */
// (At 320 px the header alone is about 270 px tall, a STORY-005 matter, so the narrowest case asks for less.)
for (const [w, h, minW, minH] of [[360, 640, 270, 125], [375, 667, 270, 125], [320, 568, 220, 120]] as const) {
  test(`AC-S133-1 ${w}x${h}: with the sheet open the court stays usable (at least ${minW} x ${minH} px) and a piece can be dragged`, async ({ page }) => {
    await page.setViewportSize({ width: w, height: h });
    await page.getByTestId('record').click();
    await dragBy(page, 's1-1', 20, 30);
    await page.getByTestId('sheet-handle').click();
    await expect(page.getByTestId('sheet-handle')).toHaveAttribute('aria-expanded', 'true');
    await expect.poll(async () => (await page.getByTestId('board').boundingBox())!.width).toBeGreaterThanOrEqual(minW);
    expect((await page.getByTestId('board').boundingBox())!.height).toBeGreaterThanOrEqual(minH);
    const sheet = (await page.getByTestId('step-panel').boundingBox())!;
    expect(sheet.height).toBeGreaterThanOrEqual(112);
    expect(sheet.y + sheet.height).toBeLessThanOrEqual(h + 1);
    const before = await boardFraction(page, 's2-1');
    await dragBy(page, 's2-1', -30, 10);
    await expect(page.getByTestId('step-count')).toHaveText('2 steps');
    const after = await boardFraction(page, 's2-1');
    expect(Math.hypot(after.fx - before.fx, after.fy - before.fy)).toBeGreaterThan(0.03);
    expect((await pageFits(page)).h).toBeLessThanOrEqual(0);
  });
}

test('AC-S133-1 320 px: the sheet has no horizontal scroll and a 44 px handle', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await page.getByTestId('record').click();
  await dragBy(page, 's1-1', 20, 40);
  await page.getByTestId('sheet-handle').click();
  expect((await pageFits(page)).h).toBeLessThanOrEqual(0);
  expect(await smallTargets(page)).toEqual([]);
});

test.describe('reduced motion', () => {
  test.use({ reducedMotion: 'reduce' });
  test('AC-S133-1 the sheet opens and closes without animation', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.getByTestId('record').click();
    await dragBy(page, 's1-1', 30, 40);
    const dur = await page.getByTestId('step-panel').evaluate((el) => getComputedStyle(el).transitionProperty);
    expect(dur).toBe('none');
  });
});
