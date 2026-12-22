import { dragBy, expect, loginAs, test } from './fixtures';

test('AC-S054-2 a person without an invitation gets the friendly message, no session, and the board stays usable', async ({ page }) => {
  await page.goto('/');
  await loginAs(page, 'stranger');
  const dialog = page.getByTestId('not-invited');
  await expect(dialog).toBeVisible();
  await expect(dialog).toContainText('You are not invited yet');
  await expect(dialog).toContainText('Ask a team admin for an invitation');
  await expect(dialog).toContainText('Nothing was saved: no account was created for you.');
  expect(await page.evaluate(() => [localStorage.getItem('futsal.session'), sessionStorage.getItem('futsal.fake.token')])).toEqual([null, null]);
  await page.getByTestId('refusal-back').click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page.getByTestId('login-button')).toBeVisible();
  // The board works as for a guest.
  await page.getByTestId('record').click();
  await dragBy(page, 's1-1', 80, 20);
  await expect(page.getByTestId('step-count')).toHaveText('1 step');
});

test('AC-S054-4 refusing again and again never creates an account', async ({ page }) => {
  await page.goto('/');
  await loginAs(page, 'stranger');
  await expect(page.getByTestId('not-invited')).toBeVisible();
  await page.getByTestId('refusal-back').click();
  await loginAs(page, 'stranger');
  await expect(page.getByTestId('not-invited')).toBeVisible();
  await expect(page.getByTestId('account-button')).toHaveCount(0);
});

test('AC-S054-1 a former member gets the no-team page: board as a guest, ask for an invitation, no Create a team', async ({ page }) => {
  await page.goto('/');
  await loginAs(page, 'former');
  await expect(page).toHaveURL(/\/teams$/);
  const none = page.getByTestId('no-team');
  await expect(none).toContainText("You're not in a team yet");
  await expect(none).toContainText('Ask a team admin to invite you');
  await expect(page.getByRole('button', { name: /create a team/i })).toHaveCount(0);
  await expect(page.getByRole('link', { name: /create a team/i })).toHaveCount(0);
  await page.getByTestId('back-to-board').click();
  await expect(page.getByTestId('board')).toBeVisible();
  await page.getByTestId('record').click();
  await dragBy(page, 's1-1', 80, 20);
  await expect(page.getByTestId('step-count')).toHaveText('1 step');
});

test('AC-S054-1 an Admin with no team is told teams are managed in the Admin area, and sees every team there', async ({ page }) => {
  await page.goto('/');
  await loginAs(page, 'admin');
  await expect(page).toHaveURL(/\/$/);
  await page.getByTestId('account-button').click();
  await expect(page.getByRole('link', { name: 'Admin' })).toBeVisible();
  await page.getByRole('link', { name: 'Admin' }).click();
  await expect(page.getByTestId('admin-page')).toContainText('Synthetic Falcons');
  await expect(page.getByTestId('admin-page')).toContainText('Synthetic Owls');
});

test('AC-S054-1 a player has no Admin entry and cannot open the Admin page', async ({ page }) => {
  await page.goto('/');
  await loginAs(page, 'playerA1');
  await page.getByTestId('account-button').click();
  await expect(page.getByRole('link', { name: 'Admin' })).toHaveCount(0);
  await page.keyboard.press('Escape');
  await page.goto('/admin');
  await expect(page.getByTestId('not-found')).toBeVisible();
});
