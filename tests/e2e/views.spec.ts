import type { Page } from '@playwright/test';
import { boardFraction, dragBy, expect, test } from './fixtures';

test.beforeEach(async ({ page }) => {
  await page.goto('/');
  await expect(page.getByTestId('board')).toBeVisible();
  await page.getByTestId('positions-close').click(); // the rail is open at 1280 px; close it so the board keeps one size throughout
});

const view = (page: Page) => page.getByTestId('board').getAttribute('data-view');
const near = async (page: Page, id: string, want: { fx: number; fy: number }, tol = 0.004) =>
  expect
    .poll(async () => {
      const got = await boardFraction(page, id);
      return Math.max(Math.abs(got.fx - want.fx), Math.abs(got.fy - want.fy));
    }, { message: id })
    .toBeLessThan(tol);

test('AC-S007-1/4/5 each view keeps its own layout across switches; Full is exactly as left', async ({ page }) => {
  await dragBy(page, 's1-1', 70, 40);
  const fullBefore = await boardFraction(page, 's1-1');
  await page.getByTestId('view-half').click();
  await dragBy(page, 's2-1', -60, 50);
  const halfMoved = await boardFraction(page, 's2-1');
  await page.getByTestId('view-full').click();
  await near(page, 's1-1', fullBefore);
  await page.getByTestId('view-half').click();
  await near(page, 's2-1', halfMoved); // Half as I left it, not the default
  await expect(page.getByTestId('view-snackbar')).toHaveCount(0); // no placement and no toast after the first entry
});

test('AC-S007-2/3/7 the first entry into Half says how many pieces moved in; its Undo goes back to Full and the next entry repeats it', async ({ page }) => {
  await page.getByTestId('view-half').click();
  await expect(page.getByTestId('view-snackbar')).toContainText('5 pieces moved into view.');
  const gk = await boardFraction(page, 's1-gk'); // was outside the half, now on its default slot
  expect(gk.fy).toBeGreaterThan(0.3);
  // A piece that was already inside the half stays where it was in the canonical frame: Side 2's goalkeeper is at x = 3880 in Full.
  await page.getByTestId('view-undo').click();
  await expect(page.getByTestId('view-snackbar')).toHaveCount(0);
  expect(await view(page)).toBe('full');
  await page.getByTestId('view-half').click();
  await expect(page.getByTestId('view-snackbar')).toContainText('5 pieces moved into view.'); // "not yet opened": the same placement again
  await near(page, 's1-gk', gk);
  // The recording Undo is a different control with a different name.
  await expect(page.getByTestId('view-undo')).toHaveAccessibleName('Undo move to the half court');
});

test('AC-S007-6 both layouts and the view survive a reload', async ({ page }) => {
  await dragBy(page, 's1-1', 70, 40);
  const full = await boardFraction(page, 's1-1');
  await page.getByTestId('view-half').click();
  await dragBy(page, 's2-1', -60, 50);
  const half = await boardFraction(page, 's2-1');
  await page.reload();
  await expect(page.getByTestId('board')).toHaveAttribute('data-view', 'half');
  await near(page, 's2-1', half, 0.01);
  await page.getByTestId('view-full').click();
  await near(page, 's1-1', full, 0.01);
});

test('AC-S008-1 Reset returns only the current view; an 8 s Undo snackbar restores it', async ({ page }) => {
  const home = await boardFraction(page, 's1-1');
  await dragBy(page, 's1-1', 70, 40);
  const moved = await boardFraction(page, 's1-1');
  await page.getByTestId('view-half').click();
  await dragBy(page, 's2-1', -60, 50);
  const halfMoved = await boardFraction(page, 's2-1');
  await page.getByTestId('reset').click();
  await expect(page.getByRole('alertdialog')).toHaveCount(0); // nothing recorded: no confirmation
  await expect(page.getByTestId('reset-snackbar')).toContainText('Board reset.');
  expect(Math.abs((await boardFraction(page, 's2-1')).fx - halfMoved.fx)).toBeGreaterThan(0.01);
  await page.getByTestId('reset-undo').click();
  await near(page, 's2-1', halfMoved);
  await page.getByTestId('reset').click();
  await page.getByTestId('view-full').click();
  await near(page, 's1-1', moved); // the other view was never touched
  await page.getByTestId('reset').click();
  await near(page, 's1-1', home);
});

test('AC-S008-2 with finished steps Reset confirms with the step count, drops the recording, and Undo brings it back', async ({ page }) => {
  await page.getByTestId('record').click();
  await dragBy(page, 's1-1', 70, 40);
  await dragBy(page, 's1-2', 60, -40);
  await page.getByTestId('stop').click();
  await page.getByTestId('reset').click();
  const dialog = page.getByRole('alertdialog');
  await expect(dialog).toContainText('2 recorded steps will be deleted');
  await dialog.getByRole('button', { name: 'Cancel' }).click();
  await expect(page.getByTestId('step-count')).toHaveText('2 steps');
  await page.getByTestId('reset').click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Reset' }).click();
  await expect(page.getByTestId('step-count')).toHaveCount(0);
  await expect(page.getByTestId('reset-snackbar')).toBeVisible();
  await page.getByTestId('reset-undo').click();
  await expect(page.getByTestId('step-count')).toHaveText('2 steps');
  await expect(page.getByTestId('play')).toBeVisible();
});

test('AC-S008-3/6 Reset is disabled with a reason while recording and during playback, never hidden', async ({ page }) => {
  await page.getByTestId('record').click();
  await expect(page.getByTestId('reset')).toHaveAttribute('aria-disabled', 'true');
  await expect(page.getByTestId('reset')).toHaveAttribute('title', 'Stop recording to reset');
  await dragBy(page, 's1-1', 70, 40);
  const before = await boardFraction(page, 's1-1');
  await page.getByTestId('reset').click({ force: true });
  await expect(page.getByTestId('toast')).toHaveText('Stop recording to reset');
  await near(page, 's1-1', before);
  await expect(page.getByTestId('step-count')).toHaveText('1 step');
  await page.getByTestId('stop').click();
  await page.getByTestId('play').click();
  await expect(page.getByTestId('reset')).toHaveAttribute('aria-disabled', 'true');
  await expect(page.getByTestId('reset')).toHaveAttribute('title', 'Close playback to reset');
});

test('AC-S109-5 Reset after a preset brings back the default formation of the view, not the preset', async ({ page }) => {
  const defaults = { gk: await boardFraction(page, 's1-gk'), p: await boardFraction(page, 's2-3') };
  await page.getByTestId('positions').click();
  await page.getByTestId('preset-startDefence').click();
  await expect(page.getByTestId('preset-snackbar')).toBeVisible();
  const preset = await boardFraction(page, 's2-3');
  expect(Math.abs(preset.fx - defaults.p.fx) + Math.abs(preset.fy - defaults.p.fy)).toBeGreaterThan(0.02);
  await page.getByTestId('positions-close').click();
  await page.getByTestId('reset').click();
  await expect(page.getByTestId('preset-snackbar')).toHaveCount(0); // the preset Undo is replaced by the Reset one
  await near(page, 's2-3', defaults.p);
  await near(page, 's1-gk', defaults.gk);
});
