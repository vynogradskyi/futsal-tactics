import { adminTeamId, expect, freshLinkPath, menuGo, openTeam, signIn as loginAs, logout, test } from './fixtures';

/** Designer review of phase 2 (22.12.2026), fixed the same day: phone sheets, one-row header, guest invitation page, test-only marks, no-access state. */

test('Design 2: the account header is one row at 360 px (Back is an arrow with a name, the title shortens, targets are 44 px)', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await page.goto('/');
  await loginAs(page, 'admin');
  await menuGo(page, 'Admin');
  const head = page.locator('.p2-head');
  const box = await head.boundingBox();
  expect(box!.height).toBeLessThanOrEqual(64);
  const back = page.getByTestId('back-to-board');
  await expect(back).toHaveAccessibleName('Back to the board');
  const b = await back.boundingBox();
  expect(b!.width).toBeGreaterThanOrEqual(44);
  expect(b!.height).toBeGreaterThanOrEqual(44);
  const a = await page.getByTestId('account-button').boundingBox();
  expect(a!.width).toBeGreaterThanOrEqual(44);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
});

test('Design 1: a dialog on a phone is a bottom sheet inside the screen with its buttons in view', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 520 });
  await page.goto('/');
  await page.getByTestId('login-button').click();
  const dialog = page.getByRole('dialog', { name: 'Log in' });
  await expect(dialog).toBeVisible();
  const box = await dialog.boundingBox();
  expect(box!.y).toBeGreaterThanOrEqual(0);
  expect(box!.y + box!.height).toBeLessThanOrEqual(520 + 1);
  expect(box!.width).toBeGreaterThanOrEqual(359);
});

test('Design 3: a guest on the invitation page has no header Log in, is told he is invited, and can open the board', async ({ page }) => {
  await page.goto('/');
  await loginAs(page, 'coachA');
  await openTeam(page, 'Synthetic Falcons');
  await page.getByTestId('invite-create').click();
  const link = await freshLinkPath(page);
  await logout(page);
  await page.goto(link);
  await expect(page.getByTestId('join-invited')).toHaveText("You're invited to join a team");
  await expect(page.getByTestId('login-button')).toHaveCount(0);
  await expect(page.getByTestId('join-login')).toBeVisible();
  await expect(page.getByTestId('join-board-guest')).toBeVisible();
  // The one Log in button keeps the invitation.
  await page.getByTestId('join-login').click();
  await page.getByTestId('persona-playerB1').click();
  await expect(page.getByTestId('join-accept')).toBeVisible();
});

test('Design 7: the test login is marked test-only and the board top bar carries a Test build tag', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByTestId('test-build-tag')).toHaveText('Test build');
  await page.getByTestId('login-button').click();
  await expect(page.getByTestId('dev-badge')).toHaveText('Test build only');
  await expect(page.getByTestId('dev-panel').getByTestId('dev-login')).toBeVisible();
});

test('Design 8 and minors: the Admin no-access page is meaningful behind the modal (same words, links); team admins come first in a member list', async ({ page }) => {
  await page.goto('/');
  await loginAs(page, 'admin');
  await menuGo(page, 'Admin');
  const id = await adminTeamId(page, 'Synthetic Falcons');
  await page.getByRole('button', { name: 'Manage Synthetic Falcons' }).click();
  await expect(page.getByTestId('admin-members').getByTestId('member-row').first()).toBeVisible();
  const roles = await page.getByTestId('admin-members').getByTestId('member-row').evaluateAll((els) => els.map((e) => (e.querySelector('[data-testid^="role-"]') as HTMLElement).dataset['testid']));
  expect(roles.length).toBeGreaterThan(1);
  expect(roles[0]).toBe('role-teamAdmin');
  expect(roles.slice(roles.indexOf('role-player'))).not.toContain('role-teamAdmin');
  await page.goto(`/teams/${id}`);
  const modal = page.getByRole('dialog', { name: /No access to team tactics/ });
  await expect(modal).toContainText('manages teams and team admins only');
  await expect(page.getByTestId('no-access-inline')).toContainText('manages teams and team admins only');
  await expect(page.getByTestId('no-access-page').locator('svg').first()).toBeAttached(); // an icon drawn inline, not an emoji
});
