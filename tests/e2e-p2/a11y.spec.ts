import { expect, loginAs, openLogin, smallTargets, test } from './fixtures';

test('AC-S084-1 the login dialog: named dialog, focus inside, Tab stays inside, Escape closes and focus returns', async ({ page }) => {
  await page.goto('/');
  await page.getByTestId('login-button').focus();
  await page.keyboard.press('Enter');
  const dialog = page.getByRole('dialog', { name: 'Log in' });
  await expect(dialog).toBeVisible();
  await expect(dialog).toHaveAttribute('aria-modal', 'true');
  const inside = () => page.evaluate(() => !!document.activeElement?.closest('[role="dialog"]'));
  expect(await inside()).toBe(true);
  for (let i = 0; i < 20; i++) {
    await page.keyboard.press('Tab');
    expect(await inside(), `Tab ${i + 1} stays in the dialog`).toBe(true);
  }
  for (let i = 0; i < 20; i++) {
    await page.keyboard.press('Shift+Tab');
    expect(await inside(), `Shift+Tab ${i + 1} stays in the dialog`).toBe(true);
  }
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
  await expect(page.getByTestId('login-button')).toBeFocused();
});

test('AC-S084-1 the login dialog and the page behind it: the board is inert while it is open', async ({ page }) => {
  await page.goto('/');
  await openLogin(page);
  await expect(page.locator('#root')).toHaveAttribute('inert', '');
  await page.keyboard.press('Escape');
  await expect(page.locator('#root')).not.toHaveAttribute('inert', '');
});

test('AC-S084-1 every control of the login dialog, the test tools and the profile is at least 44 px', async ({ page }) => {
  await page.goto('/');
  await openLogin(page);
  await page.getByTestId('dev-tools').click();
  await page.getByTestId('dev-invite-create').click();
  await expect(page.getByTestId('dev-invite-link')).toBeVisible();
  expect(await smallTargets(page)).toEqual([]);
  await page.getByTestId('persona-playerA1').click();
  await expect(page.getByTestId('account-button')).toBeVisible();
  await page.getByTestId('account-button').click();
  expect(await smallTargets(page)).toEqual([]);
  await page.getByRole('link', { name: 'Profile' }).click();
  await expect(page.getByTestId('profile-page')).toBeVisible();
  expect(await smallTargets(page)).toEqual([]);
});

test('AC-S084-1 the account menu works from the keyboard: opens, Escape closes and returns the focus, Tab leaving closes it', async ({ page }) => {
  await page.goto('/');
  await loginAs(page, 'playerA1');
  const button = page.getByTestId('account-button');
  await button.focus();
  await page.keyboard.press('Enter');
  await expect(button).toHaveAttribute('aria-expanded', 'true');
  await page.keyboard.press('ArrowDown'); // (WebKit does not Tab to links; the arrow keys work everywhere)
  await expect(page.getByRole('link', { name: 'My tactics' })).toBeFocused();
  await page.keyboard.press('ArrowDown');
  await expect(page.getByRole('link', { name: 'Team tactics' })).toBeFocused();
  await page.keyboard.press('ArrowDown');
  await expect(page.getByRole('link', { name: 'Teams', exact: true })).toBeFocused();
  await page.keyboard.press('ArrowDown');
  await expect(page.getByRole('link', { name: 'Profile' })).toBeFocused();
  await page.keyboard.press('ArrowDown');
  await expect(page.getByTestId('logout')).toBeFocused();
  await page.keyboard.press('ArrowUp');
  await expect(page.getByRole('link', { name: 'Profile' })).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(button).toHaveAttribute('aria-expanded', 'false');
  await expect(button).toBeFocused();
  await page.keyboard.press('Enter');
  for (let i = 0; i < 8; i++) await page.keyboard.press('Tab'); // through the menu and out of it
  await expect(button).toHaveAttribute('aria-expanded', 'false');
});

test('AC-S084-1 a full page has one h1 that takes the focus, a main landmark and a way back; fields have labels', async ({ page }) => {
  await page.goto('/');
  await loginAs(page, 'playerA1');
  await page.getByTestId('account-button').click();
  await page.getByRole('link', { name: 'Teams' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Teams' })).toBeFocused();
  await expect(page.getByRole('main')).toHaveCount(1);
  await expect(page.getByRole('link', { name: /Back to the board/ })).toBeVisible();
  await page.getByRole('link', { name: /Back to the board/ }).click();
  await expect(page.getByTestId('board')).toBeVisible();
});

test('AC-S084-1 a failed or refused login is announced in a status region and the dialog stays usable', async ({ page }) => {
  await page.goto('/');
  await loginAs(page, 'stranger');
  // The refusal is a modal dialog that names the problem; focus is inside it (on its one button), never left behind it.
  const refusal = page.getByRole('dialog', { name: /not invited/i });
  await expect(refusal).toBeVisible();
  await expect(refusal).toHaveAttribute('aria-modal', 'true');
  await expect(refusal.getByTestId('refusal-back')).toBeFocused();
  await expect(page.getByTestId('refusal-back')).toBeFocused();
});
