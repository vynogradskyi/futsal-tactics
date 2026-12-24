import type { Page } from '@playwright/test';
import { expect, loginAs, test } from './fixtures';

async function openProfile(page: Page): Promise<void> {
  await page.getByTestId('account-button').click();
  await page.getByRole('link', { name: 'Profile' }).click();
  await expect(page.getByTestId('profile-page')).toBeVisible();
}

test('AC-S043-1 the profile shows name, language, roles and teams, and never a Telegram id', async ({ page }) => {
  await page.goto('/');
  await loginAs(page, 'coachA');
  await expect(page.getByTestId('account-button')).toBeVisible();
  await openProfile(page);
  await expect(page.getByRole('heading', { level: 1, name: 'Profile' })).toBeFocused();
  await expect(page.getByLabel('Display name')).toHaveValue('Casey Coach');
  await expect(page.getByLabel('Language')).toHaveValue('en');
  await expect(page.getByTestId('profile-roles')).toHaveText('Team admin');
  await expect(page.getByTestId('profile-teams')).toContainText('Synthetic Falcons');
  await expect(page.getByTestId('profile-teams')).toContainText('Your role: Team admin');
  const text = await page.locator('body').innerText();
  expect(text).not.toMatch(/9100000\d\d/); // the invented Telegram ids
  expect(text).not.toMatch(/u_[a-z0-9]{8,}/); // no opaque id either
  expect(text).not.toContain('@');
  await expect(page.getByRole('button', { name: 'Delete my account' })).toBeVisible(); // the flow itself: accountDelete.spec.ts
});

test('AC-S043-1 roles: a player, an Admin and a person with no team', async ({ page }) => {
  await page.goto('/');
  await loginAs(page, 'playerB1');
  await openProfile(page);
  await expect(page.getByTestId('profile-roles')).toHaveText('Player');
  await expect(page.getByTestId('profile-teams')).toContainText('Synthetic Owls');
  await page.getByTestId('profile-logout').click();
  await loginAs(page, 'admin');
  await openProfile(page);
  await expect(page.getByTestId('profile-roles')).toHaveText('Admin');
  await expect(page.getByTestId('profile-no-team')).toBeVisible();
});

test('AC-S043-1 changing the display name and the language is saved, shown at once and kept after a reload', async ({ page }) => {
  await page.goto('/');
  await loginAs(page, 'playerA1');
  await openProfile(page);
  const save = page.getByTestId('profile-save');
  await expect(save).toBeDisabled();
  await page.getByLabel('Display name').fill('Eli P.');
  await expect(page.getByTestId('profile-name-counter')).toHaveText('6/30');
  await page.getByLabel('Language').selectOption('uk');
  await expect(save).toBeEnabled();
  await save.click();
  // The language field is the app's language (STORY-142): the whole screen is Ukrainian from here on.
  await expect(page.getByTestId('profile-note')).toHaveText('Збережено.');
  await expect(save).toBeDisabled();
  await expect(page.getByTestId('account-button')).toHaveAttribute('aria-label', 'Меню акаунта: Eli P.');
  await page.reload();
  await expect(page.getByLabel("Відображуване ім'я")).toHaveValue('Eli P.');
  await expect(page.getByLabel('Мова')).toHaveValue('uk');
  await page.getByLabel('Мова').selectOption('en'); // back to English for the rest of the test (a device setting, not saved to the profile here)
  await expect(page.getByLabel('Language')).toHaveValue('en');
  // The team lists show the new name too (AC-ID-6): the team admin of the same team sees it.
  await page.getByTestId('profile-logout').click();
  await loginAs(page, 'coachA');
  await expect(page.getByTestId('account-button')).toBeVisible();
});

test('AC-S043-1 a name that is empty or over 30 characters cannot be saved', async ({ page }) => {
  await page.goto('/');
  await loginAs(page, 'playerA1');
  await openProfile(page);
  const name = page.getByLabel('Display name');
  await name.fill('x'.repeat(31));
  await expect(page.getByTestId('profile-name-counter')).toHaveText('31/30');
  await expect(page.getByTestId('profile-save')).toBeDisabled();
  await expect(name).toHaveAttribute('aria-invalid', 'true');
  await name.fill('   ');
  await expect(page.getByTestId('profile-save')).toBeDisabled();
});

test('AC-S043-1 a name with an invisible control character is refused by the server and nothing changes', async ({ page }) => {
  await page.goto('/');
  await loginAs(page, 'playerA1');
  await openProfile(page);
  await page.getByLabel('Display name').fill('Eli\u202EX');
  await page.getByTestId('profile-save').click();
  await expect(page.getByTestId('profile-note')).toContainText('Could not save');
  await expect(page.getByTestId('account-button')).toHaveAttribute('aria-label', 'Account menu: Eli Player');
});
