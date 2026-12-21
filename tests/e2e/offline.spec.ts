import { dragBy, expect, settled, test } from './fixtures';

test('AC-S088 after the first load the board works offline, with the board kept', async ({ page, context }) => {
  await page.goto('/');
  await expect(page.getByTestId('board')).toBeVisible();
  // Wait until the worker controls the page (it claims clients on activation).
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
    if (!navigator.serviceWorker.controller) await new Promise<void>((r) => navigator.serviceWorker.addEventListener('controllerchange', () => r(), { once: true }));
  });
  await dragBy(page, 's1-1', 70, 20);
  const before = await settled(page, 's1-1');
  await context.setOffline(true);
  await page.reload();
  await expect(page.locator('[data-piece]')).toHaveCount(11);
  const after = await settled(page, 's1-1');
  expect(Math.hypot(after.x - before.x, after.y - before.y)).toBeLessThan(1);
  await dragBy(page, 's2-1', -60, 0); // still draggable offline
  await page.getByTestId('record').click();
  await dragBy(page, 's1-2', 50, 40);
  await page.getByTestId('stop').click();
  await page.getByTestId('gif-button').click(); // the GIF is built on the device: no network needed
  await expect(page.getByTestId('gif-save')).toBeVisible({ timeout: 60_000 });
  await context.setOffline(false);
});

test('AC-S088 version.json is a same-origin static file', async ({ page }) => {
  const res = await page.request.get('/version.json');
  expect(res.ok()).toBe(true);
  expect(Object.keys(await res.json())).toEqual(['version']);
});
