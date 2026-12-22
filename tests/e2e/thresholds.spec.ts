import type { Page } from '@playwright/test';
import { centre, expect, pointerDrag, settled, test } from './fixtures';

/**
 * QA, STORY-003: the move threshold boundary (AC-S003-10) and the stacking order under a drag (AC-S003-8).
 * The expected threshold is computed from the drawn court width at test time, from the numbers in the docs
 * (max of 12 px and 1.5% of the drawn court width), not read from the code under test.
 */

const kinds = ['mouse', 'touch', 'pen'] as const;

/** Drawn court width in px: Full is 4000 of the 4400 cm board width; Half is the whole stretched board. */
async function drawnWidth(page: Page, view: 'full' | 'half'): Promise<number> {
  const b = (await page.getByTestId('board').boundingBox())!;
  return view === 'full' ? (b.width * 4000) / 4400 : b.width;
}

const cases = [
  { view: 'full', size: { width: 700, height: 520 } }, // the 12 px floor
  { view: 'full', size: { width: 1100, height: 700 } },
  { view: 'full', size: { width: 1600, height: 900 } }, // the 1.5% branch
  { view: 'half', size: { width: 900, height: 600 } },
  { view: 'half', size: { width: 1500, height: 900 } },
] as const;

for (const c of cases) {
  test(`AC-S003-10 move threshold boundary on ${c.view} at ${c.size.width}x${c.size.height}: T-1 px returns with "Move too short", T px records one step (mouse, finger, Pencil)`, async ({ page }) => {
    await page.setViewportSize(c.size);
    await page.goto('/');
    await expect(page.getByTestId('board')).toBeVisible();
    if (c.view === 'half') await page.getByTestId('view-half').click();
    await page.getByTestId('record').click();
    const id = 's1-2';
    await settled(page, id);
    const t = Math.max(12, 0.015 * (await drawnWidth(page, c.view)));
    const just = Math.ceil(t); // the smallest whole-pixel drag that is at least T
    for (const type of kinds) {
      const before = await settled(page, id);
      await pointerDrag(page, id, just - 1, 0, { type, pointerId: 50 });
      await expect(page.getByTestId('toast')).toContainText('Move too short');
      await expect(page.getByTestId('piece-popover')).toHaveCount(0);
      await expect(page.getByTestId('step-count')).toHaveText('No steps yet');
      await expect.poll(async () => Math.hypot((await centre(page, id)).x - before.x, (await centre(page, id)).y - before.y)).toBeLessThan(2);
      await pointerDrag(page, id, just, 0, { type, pointerId: 51 });
      await expect(page.getByTestId('step-count')).toHaveText('1 step');
      await page.getByTestId('undo').click();
      await expect(page.getByTestId('step-count')).toHaveText('No steps yet');
    }
  });
}

test('AC-S003-8 the dragged piece is on top and the topmost piece is the one picked; the ball stays above both', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByTestId('board')).toBeVisible();
  const a = await settled(page, 's1-2');
  const b = await settled(page, 's1-3');
  // Drop s1-2 almost exactly onto s1-3.
  await pointerDrag(page, 's1-2', b.x - a.x + 3, b.y - a.y + 2, { type: 'mouse', pointerId: 60 });
  const ids = await page.locator('[data-piece]').evaluateAll((els) => els.map((e) => e.getAttribute('data-piece')));
  expect(ids.indexOf('s1-2')).toBeGreaterThan(ids.indexOf('s1-3'));
  expect(ids[ids.length - 1]).toBe('ball');
  // A press on the shared spot picks the topmost one (s1-2); s1-3 stays.
  const spot = await settled(page, 's1-2');
  const other = await settled(page, 's1-3');
  await page.mouse.move(spot.x, spot.y);
  await page.mouse.down();
  await page.mouse.move(spot.x, spot.y + 60, { steps: 5 });
  await page.mouse.up();
  const after = await settled(page, 's1-3');
  expect(Math.hypot(after.x - other.x, after.y - other.y)).toBeLessThan(1);
  expect((await settled(page, 's1-2')).y).toBeGreaterThan(spot.y + 50);
});
