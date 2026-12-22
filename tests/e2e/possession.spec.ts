import { boardFraction, centre, dragBy, expect, settled, test } from './fixtures';
import type { Page } from '@playwright/test';

/** Distance in px between the centres of two pieces. */
async function apart(page: Page, a: string, b: string): Promise<number> {
  const p = await centre(page, a);
  const q = await centre(page, b);
  return Math.hypot(p.x - q.x, p.y - q.y);
}
/** Drag the ball to a point `dx` px to the right of a player's centre. */
async function ballBeside(page: Page, id: string, dx: number): Promise<void> {
  const ball = await settled(page, 'ball');
  const p = await centre(page, id);
  await dragBy(page, 'ball', p.x + dx - ball.x, p.y - ball.y);
}
const label = (page: Page) => page.locator('[data-piece="ball"]').getAttribute('aria-label');

test('the ball sticks, travels with its holder and comes off when pulled away', async ({ page }) => {
  await page.goto('/');
  await ballBeside(page, 's1-4', 40);
  expect(await label(page)).toContain('held by');
  const touching = await apart(page, 'ball', 's1-4');

  await dragBy(page, 's1-4', 90, -100);
  await expect.poll(() => apart(page, 'ball', 's1-4')).toBeCloseTo(touching, 0);

  await page.reload();
  await settled(page, 'ball');
  expect(await apart(page, 'ball', 's1-4')).toBeCloseTo(touching, 0);

  await dragBy(page, 'ball', 80, 0);
  expect(await label(page)).toBe('Ball');
  const before = await boardFraction(page, 'ball');
  await dragBy(page, 's1-4', -60, 40);
  expect(await boardFraction(page, 'ball')).toEqual(before);
});

test('a drag from inside the holder moves the player, not the ball', async ({ page }) => {
  await page.goto('/');
  await ballBeside(page, 's1-4', 40);
  const p = await settled(page, 's1-4');
  const touching = await apart(page, 'ball', 's1-4');
  // 4 px inside the disc edge on the ball's side, where the ball's hit area overlaps.
  const radius = await page.locator('[data-piece="s1-4"]').evaluate((el) => (el.getBoundingClientRect().width / 2) * 0.8);
  await page.mouse.move(p.x + Math.min(radius, touching - 14), p.y);
  await page.mouse.down();
  await page.mouse.move(p.x + 10, p.y + 120, { steps: 6 });
  await page.mouse.up();
  expect((await centre(page, 's1-4')).y).toBeGreaterThan(p.y + 60);
  expect(await label(page)).toContain('held by');
});

test('a cancelled drag of the holder returns the ball too', async ({ page }) => {
  await page.goto('/');
  await ballBeside(page, 's1-4', 40);
  const p = await settled(page, 's1-4');
  const before = await boardFraction(page, 'ball');
  await page.mouse.move(p.x, p.y);
  await page.mouse.down();
  await page.mouse.move(p.x + 80, p.y + 80, { steps: 6 });
  await page.keyboard.press('Escape');
  await page.mouse.up();
  await expect.poll(async () => (await boardFraction(page, 'ball')).fx).toBeCloseTo(before.fx, 3);
});

test('a run with the ball is one step and plays back with the ball on the player', async ({ page }) => {
  await page.goto('/');
  await ballBeside(page, 's1-4', 40);
  const touching = await apart(page, 'ball', 's1-4');
  await page.getByTestId('record').click();
  await dragBy(page, 's1-4', 100, -90);
  await expect(page.getByTestId('step-count')).toHaveText('1 step');
  await page.getByTestId('stop').click();
  await page.getByTestId('play').click();
  for (let i = 0; i < 5; i++) {
    const [d, size] = await page.evaluate(() => {
      const c = (id: string) => document.querySelector(`[data-piece="${id}"]`)!.getBoundingClientRect();
      const a = c('ball');
      const b = c('s1-4');
      return [Math.hypot(a.x + a.width / 2 - b.x - b.width / 2, a.y + a.height / 2 - b.y - b.height / 2), b.width] as const;
    });
    expect(size).toBeGreaterThan(0);
    expect(d).toBeGreaterThan(touching * 0.9);
    expect(d).toBeLessThan(touching * 1.15);
    await page.waitForTimeout(300);
  }
});

test('keyboard: arrows carry the ball with its holder and release it from the ball', async ({ page }) => {
  await page.goto('/');
  await ballBeside(page, 's1-4', 40);
  const touching = await apart(page, 'ball', 's1-4');
  await page.locator('[data-piece="s1-4"]').focus();
  await page.keyboard.press('Shift+ArrowUp');
  await expect.poll(() => apart(page, 'ball', 's1-4')).toBeCloseTo(touching, 0);
  await settled(page, 's1-4'); // the app gives the player its focus back on the next frame; only then move on
  await page.locator('[data-piece="ball"]').focus();
  await page.keyboard.press('ArrowRight');
  await expect(page.locator('[data-piece="ball"]')).toHaveAttribute('aria-label', 'Ball');
  await expect(page.getByTestId('ball-announcement')).toHaveText('Ball released.');
});
