import { centre, dragBy, expect, test } from './fixtures';

test.use({ reducedMotion: 'reduce' });

test('reduced motion: playback starts step by step, Next is instant, no auto-advance until Play automatically', async ({ page }) => {
  await page.goto('/');
  await page.getByTestId('record').click();
  await dragBy(page, 's1-1', 100, 40);
  await page.getByTestId('stop').click();
  await page.getByTestId('play').click();

  const toggle = page.getByTestId('play-toggle');
  await expect(toggle).toHaveText('Play automatically');
  await expect(page.getByRole('status').filter({ hasText: 'Reduced motion' })).toBeVisible();
  await page.waitForTimeout(300); // the layout settles after the bar appears
  const start = await centre(page, 's1-1'); // measured in the playback layout

  // No auto-advance: the piece stays at its start while we wait longer than a whole step.
  await page.waitForTimeout(2500);
  const still = await centre(page, 's1-1');
  expect(Math.hypot(still.x - start.x, still.y - start.y)).toBeLessThan(1);

  // Next jumps to the step end at once, with no in-between positions.
  await page.getByRole('button', { name: 'Next step' }).click();
  const end = await centre(page, 's1-1');
  expect(Math.hypot(end.x - start.x, end.y - start.y)).toBeGreaterThan(80);
  await page.waitForTimeout(2500); // no loop back to the start
  const after = await centre(page, 's1-1');
  expect(Math.hypot(after.x - end.x, after.y - end.y)).toBeLessThan(1);

  // Previous returns to the start.
  await page.getByRole('button', { name: 'Previous step' }).click();
  const back = await centre(page, 's1-1');
  expect(Math.hypot(back.x - start.x, back.y - start.y)).toBeLessThan(1);

  // Normal playback only on an explicit request.
  await toggle.click();
  await expect(toggle).toHaveAccessibleName('Pause');
  await expect(page.getByRole('status').filter({ hasText: 'Reduced motion' })).toHaveCount(0);
});

test('reduced motion: the scrubber inside a move shows the step end, not an in-between position', async ({ page }) => {
  await page.goto('/');
  await page.getByTestId('record').click();
  await dragBy(page, 's1-1', 100, 40);
  await page.getByTestId('stop').click();
  await page.getByTestId('play').click();
  const slider = page.getByRole('slider', { name: 'Playback position' });
  await expect(page.getByRole('status').filter({ hasText: 'Reduced motion' })).toBeVisible();
  await page.waitForTimeout(300); // the layout settles after the bar appears
  await slider.fill('2000');
  const end = await centre(page, 's1-1');
  await slider.fill('1000');
  const mid = await centre(page, 's1-1');
  expect(Math.hypot(mid.x - end.x, mid.y - end.y)).toBeLessThan(1);
});
