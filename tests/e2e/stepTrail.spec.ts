import type { Page } from '@playwright/test';
import { centre, dragBy, expect, settled, test } from './fixtures';

/** STORY-032 AC-S032-4: every action of the active step shows its ghost, dashed path and arrow (up to 11). */

test.beforeEach(async ({ page }) => {
  page.on('dialog', (d) => void d.accept());
  await page.goto('/');
  await expect(page.getByTestId('board')).toBeVisible();
});

const ghosts = (page: Page) => page.getByTestId('step-ghost');
const paths = (page: Page) => page.getByTestId('step-path');
const arrows = (page: Page) => page.getByTestId('step-arrow');
const IDS = ['s1-gk', 's1-1', 's1-2', 's1-3', 's1-4', 's2-gk', 's2-1', 's2-2', 's2-3', 's2-4', 'ball'];

test('AC-S032-4 a recorded step shows a faded ghost where the piece started, a dashed path and an arrow to where it is now', async ({ page }) => {
  await page.getByTestId('record').click();
  const start = await settled(page, 's1-1');
  await dragBy(page, 's1-1', 120, 40);
  await expect(ghosts(page)).toHaveCount(1);
  await expect(paths(page)).toHaveCount(1);
  await expect(arrows(page)).toHaveCount(1);
  const g = (await ghosts(page).first().boundingBox())!;
  expect(Math.hypot(g.x + g.width / 2 - start.x, g.y + g.height / 2 - start.y)).toBeLessThan(3); // at the start position
  expect(await ghosts(page).first().getAttribute('opacity')).toBe('0.35');
  const dashed = await paths(page).first().locator('line').first().getAttribute('stroke-dasharray');
  expect(dashed).toMatch(/^\d+ \d+$/);
  const now = await settled(page, 's1-1');
  expect(Math.hypot(now.x - start.x, now.y - start.y)).toBeGreaterThan(60); // the piece itself is at the end
  // It never takes a pointer, and a screen reader gets nothing from it.
  expect(await page.getByTestId('step-trail').getAttribute('pointer-events')).toBe('none');
  expect(await page.getByTestId('step-trail').getAttribute('aria-hidden')).toBe('true');
});

test('AC-S032-4 every action of the step is drawn at once, up to 11, and only for the active step', async ({ page }) => {
  await page.getByTestId('record').click();
  await dragBy(page, 's1-1', 80, 30);
  await page.getByTestId('add-toggle').click();
  for (const id of IDS.filter((x) => x !== 's1-1')) {
    const before = await centre(page, id);
    await dragBy(page, id, id.startsWith('s2') ? -60 : 60, 40);
    expect(Math.abs((await centre(page, id)).y - before.y)).toBeGreaterThan(20);
  }
  await expect(page.getByTestId('step-count')).toHaveText('1 step');
  await expect(ghosts(page)).toHaveCount(11);
  await expect(paths(page)).toHaveCount(11);
  await expect(arrows(page)).toHaveCount(11);
  // Another step becomes the active one: only its own action is drawn; the start position has none.
  await page.getByTestId('add-toggle').click();
  await dragBy(page, 's1-gk', 0, 120);
  await expect(page.getByTestId('step-count')).toHaveText('2 steps');
  await expect(ghosts(page)).toHaveCount(1);
  await page.getByTestId('step-list').getByRole('button').nth(1).click();
  await expect(ghosts(page)).toHaveCount(11);
  await page.getByTestId('step-list').getByRole('button').nth(0).click();
  await expect(page.getByTestId('step-trail')).toHaveCount(0);
});

test('AC-S032-4 the trail stays in review and is gone while the step plays and after the recording is discarded', async ({ page }) => {
  await page.getByTestId('record').click();
  await dragBy(page, 's1-1', 90, 30);
  await page.getByTestId('stop').click();
  await expect(ghosts(page)).toHaveCount(1);
  await page.getByTestId('play').click();
  await expect(page.getByTestId('step-trail')).toHaveCount(0);
  await page.getByTestId('play-close').click();
  await expect(ghosts(page)).toHaveCount(1);
  await page.getByTestId('discard').click();
  await page.getByRole('button', { name: 'Discard', exact: true }).click();
  await expect(page.getByTestId('step-trail')).toHaveCount(0);
});

test('AC-S032-4 the trail does not change the recorded steps and survives a reload', async ({ page }) => {
  await page.getByTestId('record').click();
  await dragBy(page, 's1-1', 90, 30);
  await page.reload();
  await expect(ghosts(page)).toHaveCount(1);
  await expect(page.getByTestId('step-count')).toHaveText('1 step');
});
