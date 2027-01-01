import type { Page } from '@playwright/test';
import { boardFraction, centre, dragBy, expect, test } from './fixtures';

test.beforeEach(async ({ page }) => {
  await page.goto('/');
  await expect(page.getByTestId('board')).toBeVisible();
});

const count = (page: Page) => page.getByTestId('step-count');

test('AC-S022-7 outside recording a drag records nothing and shows no step panel', async ({ page }) => {
  await dragBy(page, 's1-1', 60, 20);
  await expect(page.getByTestId('step-list')).toHaveCount(0);
  await expect(page.getByTestId('rec-indicator')).toHaveCount(0);
});

test('AC-S022-1/2 Record shows four cues; each drag appends a step', async ({ page }) => {
  await page.getByTestId('record').click();
  await expect(page.getByTestId('rec-indicator')).toBeVisible(); // dot and word
  await expect(page.getByTestId('stop')).toBeVisible(); // button shape
  await expect(page.locator('.frame.recording')).toHaveCount(1); // frame
  await dragBy(page, 's1-1', 80, 20);
  await expect(count(page)).toHaveText('1 step');
  await dragBy(page, 's2-1', -80, 20);
  await expect(count(page)).toHaveText('2 steps');
});

test('AC-S022-3 a drag under the move threshold creates no step and says so', async ({ page }) => {
  await page.getByTestId('record').click();
  await dragBy(page, 's1-1', 8, 0);
  await expect(count(page)).toHaveText('No steps yet');
  await expect(page.getByTestId('toast')).toContainText('Move too short');
});

test('AC-S022-5 Stop with zero steps asks for a move and recording continues', async ({ page }) => {
  await page.getByTestId('record').click();
  await page.getByTestId('stop').click();
  await expect(page.getByTestId('toast')).toHaveText('Make at least one move.');
  await expect(page.getByTestId('stop')).toBeVisible();
});

test('AC-S024-2/7 add mode puts several drags into one step and resets on Stop', async ({ page }) => {
  await page.getByTestId('record').click();
  await expect(page.getByTestId('add-toggle')).toHaveAttribute('aria-pressed', 'false');
  await dragBy(page, 's1-1', 80, 20);
  await page.getByTestId('add-toggle').click();
  await expect(page.getByTestId('add-toggle')).toHaveAttribute('aria-pressed', 'true');
  await dragBy(page, 's2-1', -80, 20);
  await expect(count(page)).toHaveText('1 step');
  await expect(page.getByTestId('step-list')).toContainText('2 moves');
  await page.getByTestId('stop').click();
  await page.getByTestId('record').click(); // a finished recording exists: confirm first
  await page.getByRole('button', { name: 'Discard', exact: true }).click();
  await expect(page.getByTestId('add-toggle')).toHaveAttribute('aria-pressed', 'false');
});

test('AC-S027-2 Undo removes the step and the piece goes back', async ({ page }) => {
  // Starting a recording may re-lay the board out a moment later (the step list takes the right slot at the first step, a closed slot opens), so pixel positions measured
  // before and after differ for reasons that have nothing to do with Undo. The fraction of the drawn board does not.
  await page.getByTestId('record').click();
  await expect(page.getByTestId('rec-indicator')).toBeVisible();
  const before = await boardFraction(page, 's1-1');
  await dragBy(page, 's1-1', 80, 20);
  await expect(count(page)).toHaveText('1 step');
  await expect
    .poll(async () => {
      const moved = await boardFraction(page, 's1-1');
      return Math.hypot(moved.fx - before.fx, moved.fy - before.fy);
    })
    .toBeGreaterThan(0.02);
  await page.getByTestId('undo').click();
  await expect(count(page)).toHaveText('No steps yet');
  await expect(page.getByTestId('undo')).toBeDisabled();
  await expect
    .poll(async () => {
      const after = await boardFraction(page, 's1-1');
      return Math.hypot(after.fx - before.fx, after.fy - before.fy);
    })
    .toBeLessThan(0.001);
});

test('AC-S028 title is editable, counted and limited to 80', async ({ page }) => {
  await page.getByTestId('record').click();
  await dragBy(page, 's1-1', 80, 20);
  await page.getByTestId('step-list').getByRole('button').nth(1).click();
  const title = page.getByTestId('step-title');
  await title.fill('x'.repeat(120));
  await expect(title).toHaveValue('x'.repeat(80));
  await expect(page.getByText('80 of 80')).toBeVisible();
});

test('AC-S031-1/2/3 playback: pause, seek to the end gives the recorded final position, seek to 0 the start', async ({ page }) => {
  await page.getByTestId('record').click();
  await dragBy(page, 's1-1', 100, 40);
  await page.getByTestId('stop').click();
  await page.getByTestId('play').click();
  await page.getByTestId('play-toggle').click(); // pause
  // Pixel positions depend on the board size, which changes with the panels: measure in the final layout.
  const slider0 = page.getByRole('slider', { name: 'Playback position' });
  await slider0.fill('0');
  const start = await centre(page, 's1-1');
  await slider0.fill('2000');
  const end = await centre(page, 's1-1');
  expect(Math.hypot(end.x - start.x, end.y - start.y)).toBeGreaterThan(80);
  const slider = page.getByRole('slider', { name: 'Playback position' });
  await slider.fill('2000'); // 0.5 s + 1.5 s for one step
  await expect.poll(async () => Math.hypot((await centre(page, 's1-1')).x - end.x, (await centre(page, 's1-1')).y - end.y)).toBeLessThan(1);
  await slider.fill('1000'); // half way through the move
  const mid = await centre(page, 's1-1');
  expect(Math.abs(mid.x - (start.x + end.x) / 2)).toBeLessThan(2);
  await slider.fill('0');
  await expect.poll(async () => Math.hypot((await centre(page, 's1-1')).x - start.x, (await centre(page, 's1-1')).y - start.y)).toBeLessThan(1);
  await page.getByTestId('play-close').click();
  await expect(page.getByTestId('play')).toBeVisible();
});

test('AC-S031-4 during playback pieces cannot be dragged', async ({ page }) => {
  await page.getByTestId('record').click();
  await dragBy(page, 's1-1', 100, 40);
  await page.getByTestId('stop').click();
  await page.getByTestId('play').click();
  await page.getByTestId('play-toggle').click();
  const slider = page.getByRole('slider', { name: 'Playback position' });
  await slider.fill('0');
  const before = await centre(page, 's2-1');
  await dragBy(page, 's2-1', 60, 0);
  const after = await centre(page, 's2-1');
  expect(Math.hypot(after.x - before.x, after.y - before.y)).toBeLessThan(1);
  await expect(page.getByTestId('record')).toBeDisabled();
});

test('AC-S022-9 Record on a finished recording asks before discarding', async ({ page }) => {
  await page.getByTestId('record').click();
  await dragBy(page, 's1-1', 100, 40);
  await page.getByTestId('stop').click();
  await page.getByTestId('record').click();
  await expect(page.getByRole('alertdialog')).toBeVisible();
  await expect(page.getByRole('alertdialog')).toContainText('The 1 step of this recording will be lost.');
  await page.keyboard.press('Escape');
  await expect(page.getByRole('alertdialog')).toHaveCount(0);
  await expect(page.getByTestId('play')).toBeVisible(); // recording kept
  await page.getByTestId('discard').click();
  await page.getByRole('button', { name: 'Discard', exact: true }).click();
  await expect(page.getByTestId('record')).toBeVisible();
});

test('AC-S003-5 selection by tap toggles aria-pressed; window blur cancels a drag and the piece returns', async ({ page }) => {
  const piece = page.locator('[data-piece="s1-2"]');
  await piece.click();
  await expect(piece).toHaveAttribute('aria-pressed', 'true');
  await piece.click();
  await expect(piece).toHaveAttribute('aria-pressed', 'false');

  const before = await centre(page, 's1-3');
  await page.mouse.move(before.x, before.y);
  await page.mouse.down();
  await page.mouse.move(before.x + 90, before.y + 10, { steps: 4 });
  await page.evaluate(() => window.dispatchEvent(new Event('blur')));
  await page.mouse.up();
  await expect.poll(async () => Math.hypot((await centre(page, 's1-3')).x - before.x, (await centre(page, 's1-3')).y - before.y)).toBeLessThan(1);
});

test('AC-S003-6 a viewport change during a drag cancels it and the piece sits where the layout says', async ({ page }) => {
  await page.setViewportSize({ width: 900, height: 700 });
  await page.reload();
  const expected = await centre(page, 's1-1');
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.reload();
  const c = await centre(page, 's1-1');
  await page.mouse.move(c.x, c.y);
  await page.mouse.down();
  await page.mouse.move(c.x + 120, c.y + 30, { steps: 4 });
  const widthBefore = await page.getByTestId('board').getAttribute('width');
  await page.setViewportSize({ width: 900, height: 700 });
  // The browser re-lays out asynchronously: release the pointer only once the new viewport has been applied.
  await expect.poll(() => page.getByTestId('board').getAttribute('width')).not.toBe(widthBefore);
  await page.mouse.up();
  await expect
    .poll(async () => {
      const now = await centre(page, 's1-1');
      return Math.hypot(now.x - expected.x, now.y - expected.y);
    })
    .toBeLessThan(1.5);
});
