import type { Page } from '@playwright/test';
import { dragBy, expect, test } from './fixtures';

/** QA pass 3 (22.12.2026): presets, extra checks next to presets.spec.ts. */

const readBoard = (page: Page) => page.evaluate(() => JSON.parse(localStorage.getItem('futsal.board')!) as { board: { view: string; full: unknown; half: unknown; look: unknown } });
const piece = (page: Page, id: string) => page.locator(`[data-piece="${id}"]`);

test.beforeEach(async ({ page }) => {
  await page.goto('/');
  await expect(page.getByTestId('board')).toBeVisible();
});

test('AC-S109-2 applying a preset of the other court leaves the stored layout of the court I came from byte-equal', async ({ page }) => {
  await dragBy(page, 's1-1', 60, 20);
  const before = await readBoard(page);
  await page.getByTestId('preset-corner').click(); // Half preset from Full
  const during = await readBoard(page);
  expect(during.board.view).toBe('half');
  expect(JSON.stringify(during.board.full)).toBe(JSON.stringify(before.board.full));
  expect(JSON.stringify(during.board.look)).toBe(JSON.stringify(before.board.look));
  await page.getByTestId('preset-undo').click();
  const after = await readBoard(page);
  expect(JSON.stringify(after.board)).toBe(JSON.stringify(before.board)); // Undo: the whole board, half "not yet opened" again
});

test('AC-S111-6 a Half preset is not overwritten when I switch to Full and come back', async ({ page }) => {
  await page.getByTestId('preset-corner').click();
  const half = (await readBoard(page)).board.half;
  await page.getByTestId('view-full').click();
  await page.getByTestId('view-half').click();
  await expect(page.getByTestId('view-snackbar')).toHaveCount(0); // the first-entry placement does not run again
  expect(JSON.stringify((await readBoard(page)).board.half)).toBe(JSON.stringify(half));
});

test('AC-S111-5 numbers, names and the goalkeeper badge survive every preset; Attack 5 with GK keeps the badge on the goalkeeper', async ({ page }) => {
  const b = (await piece(page, 's1-3').boundingBox())!;
  await page.mouse.click(b.x + b.width / 2, b.y + b.height / 2);
  await page.getByTestId('piece-number').fill('10');
  await page.getByTestId('piece-name').fill('Pat');
  await page.getByTestId('piece-done').click();
  const names = await piece(page, 's1-3').getAttribute('aria-label');
  expect(names).toBe('Side 1 player 10, Pat');
  const gkLabel = await piece(page, 's1-gk').getAttribute('aria-label');
  for (const id of ['corner', 'out', 'startAttack', 'startDefence', 'attack5', 'defence5']) {
    await page.getByTestId(`preset-${id}`).click();
    await expect(piece(page, 's1-3')).toHaveAttribute('aria-label', names!);
    await expect(piece(page, 's1-gk')).toHaveAttribute('aria-label', gkLabel!);
  }
  await page.getByTestId('preset-attack5').click();
  await expect(piece(page, 's1-gk').locator('text')).toContainText(['GK']); // the badge stays with the goalkeeper
  await expect(page.locator('[data-piece$="-gk"]')).toHaveCount(2); // one goalkeeper per side
});

test('AC-S112-1 the Left/Right choice is kept for the session and resets to Left after a reload', async ({ page }) => {
  await page.getByRole('radio', { name: 'Right' }).click();
  await expect(page.getByRole('radio', { name: 'Right' })).toHaveAttribute('aria-checked', 'true');
  await page.getByTestId('preset-corner').click();
  await page.getByTestId('preset-startAttack').click(); // another preset does not reset it
  await expect(page.getByRole('radio', { name: 'Right' })).toHaveAttribute('aria-checked', 'true');
  await page.reload();
  await expect(page.getByRole('radio', { name: 'Left' })).toHaveAttribute('aria-checked', 'true');
});

test('AC-S109-1 the thumbnails follow the theme', async ({ page }) => {
  const fill = () => page.getByTestId('preset-corner').locator('svg.preset-thumb rect').first().getAttribute('fill');
  const wood = await fill();
  await page.getByTestId('open-settings').click();
  await page.getByRole('radiogroup', { name: 'Board theme' }).getByRole('radio', { name: 'Blue' }).click();
  await page.keyboard.press('Escape');
  expect(await fill()).not.toBe(wood);
});

test('AC-S109-1 phone 360x640: the six cards are all reachable in the sheet with 44 px targets, and Esc closes it', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 640 });
  await page.getByTestId('positions').click();
  const dlg = page.getByRole('dialog', { name: 'Positions' });
  await expect(dlg).toBeVisible();
  for (const id of ['corner', 'out', 'startAttack', 'startDefence', 'attack5', 'defence5']) {
    const c = page.getByTestId(`preset-${id}`);
    await c.scrollIntoViewIfNeeded();
    const cb = (await c.boundingBox())!;
    const db = (await dlg.boundingBox())!;
    expect(cb.height).toBeGreaterThanOrEqual(44);
    expect(cb.x).toBeGreaterThanOrEqual(0);
    expect(cb.x + cb.width).toBeLessThanOrEqual(360);
    expect(cb.y).toBeGreaterThanOrEqual(db.y - 1);
    expect(cb.y + cb.height).toBeLessThanOrEqual(db.y + db.height + 1);
  }
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
  await page.keyboard.press('Escape');
  await expect(dlg).toHaveCount(0);
});

test('AC-S109-4 hostile: twenty presets in a row, one Undo returns exactly the board before the last (no confirmation, no leftover offer)', async ({ page }) => {
  const ids = ['startAttack', 'startDefence', 'defence5'] as const;
  for (let i = 0; i < 20; i++) await page.getByTestId(`preset-${ids[i % 3]}`).click();
  const last = JSON.stringify((await readBoard(page)).board);
  await page.getByTestId('preset-startAttack').click(); // 21st: previous is 20th (defence5 or similar)
  await page.getByTestId('preset-undo').click();
  expect(JSON.stringify((await readBoard(page)).board)).toBe(last);
  await expect(page.getByTestId('preset-snackbar')).toHaveCount(0);
});

test('AC-S109-8 the first step swaps the step list into the place of the open panel without moving the court; playback hides it and closing playback brings it back (STORY-149: the panel used to stay and lock)', async ({ page }) => {
  await page.getByTestId('record').click();
  await expect(page.getByTestId('positions-panel')).toBeVisible(); // recording keeps the panel open (STORY-149)
  const settledBox = async () => {
    let prev = '';
    for (let i = 0; i < 40; i++) {
      const b = JSON.stringify(await page.getByTestId('board').boundingBox());
      if (b === prev) return JSON.parse(b) as { x: number; y: number; width: number; height: number };
      prev = b;
      await page.waitForTimeout(50);
    }
    throw new Error('the board never settled');
  };
  const before = await settledBox();
  await dragBy(page, 's1-1', 70, 30);
  await expect(page.getByTestId('step-panel')).toBeVisible();
  await expect(page.getByTestId('positions-panel')).toHaveCount(0);
  const after = await settledBox();
  expect(Math.abs(after.x - before.x)).toBeLessThanOrEqual(1);
  expect(Math.abs(after.y - before.y)).toBeLessThanOrEqual(1);
  expect(Math.abs(after.width - before.width)).toBeLessThanOrEqual(1);
  expect(Math.abs(after.height - before.height)).toBeLessThanOrEqual(1);
  await page.getByTestId('stop').click();
  await page.getByTestId('play').click();
  await expect(page.getByTestId('positions-panel')).toHaveCount(0);
});

/** The court must not jump when the first step lands (CLS spirit of AC-PERF-2 and AC-S109-8): the toolbar may not grow a row because "Length" appears. */
for (const [w, h] of [[1280, 720], [1440, 900], [1100, 800], [1180, 820], [390, 844], [360, 640], [844, 390]] as const) {
  test(`AC-S109-8 ${w}x${h}: the court does not move or resize when the first step is recorded`, async ({ page }) => {
    await page.setViewportSize({ width: w, height: h });
    await page.goto('/');
    await page.getByTestId('record').click();
    const settledBox = async () => {
      let prev = '';
      for (let i = 0; i < 40; i++) {
        const b = JSON.stringify(await page.getByTestId('board').boundingBox());
        if (b === prev) return JSON.parse(b) as { x: number; y: number; width: number; height: number };
        prev = b;
        await page.waitForTimeout(60);
      }
      throw new Error('the board never settled');
    };
    const before = await settledBox();
    await dragBy(page, 's1-1', 50, 20);
    await expect(page.getByTestId('gif-length')).toBeVisible();
    const after = await settledBox();
    for (const k of ['x', 'y', 'width', 'height'] as const) expect(Math.abs(after[k] - before[k]), k).toBeLessThanOrEqual(1);
  });
}
