import { dragBy, expect, test } from './fixtures';

test('AC-S101-1 the shell has a banner, a named main navigation with the board as the current page, a main area and the gear', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByTestId('board')).toBeVisible();
  await expect(page.getByRole('banner')).toHaveCount(1);
  await expect(page.getByRole('main')).toHaveCount(1);
  const nav = page.getByRole('navigation', { name: 'Main' });
  await expect(nav).toHaveCount(1);
  await expect(nav.locator('[aria-current="page"]')).toHaveText('Board');
  await expect(page.getByRole('button', { name: 'Open settings' })).toBeVisible();
});

test('AC-S101-1 a guest sees no My tactics, Team, Profile or Login anywhere, on every size and in every mode', async ({ page }) => {
  await page.goto('/');
  for (const [w, h] of [[1280, 720], [820, 1180], [390, 844]] as const) {
    await page.setViewportSize({ width: w, height: h });
    const text = await page.locator('body').innerText();
    for (const word of ['My tactics', 'Team', 'Profile', 'Log in', 'Login', 'Admin']) expect(text, `${word} at ${w}`).not.toContain(word);
    const names = await page.getByRole('button').evaluateAll((els) => els.map((e) => e.getAttribute('aria-label') ?? e.textContent ?? ''));
    expect(names.join('|')).not.toMatch(/log ?in|my tactics|profile/i);
  }
});

test('AC-S101-1 the navigation text shows from 600 px and is read-only text below, still in the accessibility tree', async ({ page }) => {
  await page.goto('/');
  await page.setViewportSize({ width: 820, height: 1180 });
  await expect(page.getByTestId('app-nav')).toBeVisible();
  await page.setViewportSize({ width: 390, height: 844 });
  const box = (await page.getByTestId('app-nav').boundingBox())!;
  expect(box.width).toBeLessThanOrEqual(1);
  await expect(page.getByRole('navigation', { name: 'Main' })).toHaveCount(1);
});

test('AC-S102-1 loading: the page shows a text placeholder until the app has started', async ({ page }) => {
  await page.route('**/assets/*.js', async (route) => {
    await new Promise((r) => setTimeout(r, 600));
    await route.continue();
  });
  await page.goto('/', { waitUntil: 'commit' });
  await expect(page.locator('.boot')).toContainText('Loading the board');
  await expect(page.getByTestId('board')).toBeVisible();
  await expect(page.locator('.boot')).toHaveCount(0);
});

test('AC-S102-1 empty: a recording without steps says so and what to do next', async ({ page }) => {
  await page.goto('/');
  // STORY-149: the open Positions panel keeps the right slot while a recording has no step (the first step brings the step list in), so the note shows when the panel is closed (the documented exception).
  await page.getByTestId('positions').click();
  await expect(page.getByTestId('positions-panel')).toHaveCount(0);
  await page.getByTestId('record').click();
  await expect(page.getByTestId('steps-empty')).toHaveText('No steps yet. Move a piece to record the first step.');
  await dragBy(page, 's1-1', 60, 20);
  await expect(page.getByTestId('steps-empty')).toHaveCount(0);
});

test('AC-S102-1 offline: a quiet chip says the board still works, and it goes when the network is back', async ({ page, context }) => {
  await page.goto('/');
  await expect(page.getByTestId('board')).toBeVisible();
  await expect(page.getByTestId('offline-chip')).toBeHidden();
  await context.setOffline(true);
  await expect(page.getByTestId('offline-chip')).toHaveText('Offline. The board still works.');
  await dragBy(page, 's1-1', 60, 20); // the board keeps working
  await context.setOffline(false);
  await expect(page.getByTestId('offline-chip')).toBeHidden();
});

test('AC-S102-1 error: storage that cannot be written shows the notice and the board still works (see persistence tests)', async ({ page }) => {
  await page.addInitScript(() => {
    Storage.prototype.setItem = () => {
      throw new DOMException('blocked', 'SecurityError');
    };
  });
  await page.goto('/');
  await expect(page.getByTestId('toast')).toContainText('will not keep your board');
});
