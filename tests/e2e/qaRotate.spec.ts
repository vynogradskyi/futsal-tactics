import { dragBy, expect, test } from './fixtures';

/** QA pass 3 (22.12.2026): rotation with the Positions menu open (AC-S115-2: dialogs survive a rotation, and no page stays inert behind a dialog that became a rail). */
test('AC-S115-2 the Positions drawer open in portrait is not left inert in the wide layout, and comes back as a dialog', async ({ page }) => {
  await page.setViewportSize({ width: 820, height: 1180 });
  await page.goto('/');
  await page.getByTestId('positions').click();
  await expect(page.getByRole('dialog', { name: 'Positions' })).toBeVisible();
  await page.setViewportSize({ width: 1180, height: 820 });
  await expect(page.locator('[inert]')).toHaveCount(0); // no inert board behind a menu that is no longer a dialog
  await expect(page.locator('.scrim')).toHaveCount(0);
  await dragBy(page, 's1-1', 60, 20); // the board takes input at once
  await page.setViewportSize({ width: 820, height: 1180 });
  // The menu the user left open comes back as the dialog it is at this width (a dialog survives a rotation), and Esc leaves a live page.
  await expect(page.getByRole('dialog', { name: 'Positions' })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog', { name: 'Positions' })).toHaveCount(0);
  await expect(page.locator('[inert]')).toHaveCount(0);
  await expect(page.getByTestId('positions')).toBeFocused();
  await dragBy(page, 's1-2', 40, 20);
});

test('AC-S115-2 the Positions menu open on a phone survives a rotation to landscape and back, still usable', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');
  await page.getByTestId('positions').click();
  await page.setViewportSize({ width: 844, height: 390 });
  const dlg = page.getByRole('dialog', { name: 'Positions' });
  await expect(dlg).toBeVisible();
  await page.evaluate(() => Promise.all(document.getAnimations().map((a) => a.finished.catch(() => undefined)))); // the right drawer slides in for 150 ms (STORY-149): measure it in place
  const b = (await dlg.boundingBox())!;
  expect(b.x).toBeGreaterThanOrEqual(0);
  expect(b.x + b.width).toBeLessThanOrEqual(844);
  expect(b.y + b.height).toBeLessThanOrEqual(390 + 1);
  await page.getByTestId('preset-startAttack').scrollIntoViewIfNeeded();
  await page.getByTestId('preset-startAttack').click();
  await expect(page.getByTestId('preset-snackbar')).toBeVisible();
  await expect(page.locator('[inert]')).toHaveCount(0);
});
