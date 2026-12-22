import { centre, dragBy, expect, settled, test } from './fixtures';

test.beforeEach(async ({ page }) => {
  // The unsaved-recording prompt of the browser (AC-S030-1) must not block the test's own reloads.
  page.on('dialog', (d) => void d.accept());
  await page.goto('/');
  await expect(page.getByTestId('board')).toBeVisible();
});

test('AC-S011-1 a moved piece and an unsaved recording survive a reload', async ({ page }) => {
  await dragBy(page, 's1-1', 70, 30);
  await page.getByTestId('record').click();
  await dragBy(page, 's2-1', -90, 20);
  await page.getByTestId('add-toggle').click();
  await dragBy(page, 's2-2', -60, 40);
  const before = await settled(page, 's2-1');
  await page.reload();
  await expect(page.getByTestId('rec-indicator')).toBeVisible();
  await expect(page.getByTestId('step-count')).toHaveText('1 step');
  await expect(page.getByTestId('add-toggle')).toHaveAttribute('aria-pressed', 'true');
  const after = await settled(page, 's2-1');
  expect(Math.hypot(after.x - before.x, after.y - before.y)).toBeLessThan(1);
});

test('AC-S011-5 a corrupt stored board gives the default board without a crash, and the board is saved afresh', async ({ page }) => {
  const start = await settled(page, 's1-1');
  await dragBy(page, 's1-1', 90, 40); // a real stored board that the corrupt value replaces
  // The page writes its board when it is hidden, so a value set from the test would be overwritten before the reload.
  // An init script runs before the app starts on the next load, so the app reads exactly the corrupt value.
  const corrupt = '{"schemaVersion":0,"board":';
  await page.addInitScript((value) => {
    if (sessionStorage.getItem('corrupted') === null) {
      sessionStorage.setItem('seen', value);
      sessionStorage.setItem('corrupted', '1');
      localStorage.setItem('futsal.board', value);
    }
  }, corrupt);
  await page.reload();
  expect(await page.evaluate(() => sessionStorage.getItem('seen'))).toBe(corrupt); // the app really started on the corrupt value
  await expect(page.getByTestId('board')).toBeVisible();
  await expect(page.locator('[data-piece]')).toHaveCount(11);
  const c = await settled(page, 's1-1');
  expect(Math.hypot(c.x - start.x, c.y - start.y)).toBeLessThan(1); // the default board, not the moved one
  // The app is usable and writes a valid board over the corrupt one.
  await dragBy(page, 's1-1', 60, 30);
  await page.reload();
  const raw = await page.evaluate(() => localStorage.getItem('futsal.board'));
  expect(() => JSON.parse(raw ?? '')).not.toThrow();
  const moved = await settled(page, 's1-1');
  expect(Math.hypot(moved.x - start.x, moved.y - start.y)).toBeGreaterThan(40);
});

test('AC-S011-2 blocked storage: the board still works and says so once', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(window, 'localStorage', {
      get() {
        throw new DOMException('blocked', 'SecurityError');
      },
    });
  });
  await page.reload();
  await expect(page.locator('[data-piece]')).toHaveCount(11);
  await expect(page.getByTestId('toast')).toContainText('will not keep your board');
  const c = await centre(page, 's1-1');
  await dragBy(page, 's1-1', 60, 20);
  const d = await settled(page, 's1-1');
  expect(Math.hypot(d.x - c.x, d.y - c.y)).toBeGreaterThan(40);
});

test('AC-S030-1 an unsaved recording registers a beforeunload prompt, an idle board does not', async ({ page }) => {
  const prompts = async () => page.evaluate(() => {
    const e = new Event('beforeunload', { cancelable: true });
    window.dispatchEvent(e);
    return e.defaultPrevented;
  });
  expect(await prompts()).toBe(false);
  await page.getByTestId('record').click();
  await dragBy(page, 's1-1', 80, 20);
  expect(await prompts()).toBe(true);
});
