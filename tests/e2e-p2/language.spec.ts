import type { Page } from '@playwright/test';
import { clippedIn, dragBy, expect, signIn, test } from './fixtures';

/**
 * STORY-142: Russian and Ukrainian in the account screens. A synthetic person of the fake build; the language is a per-device setting
 * (`futsal.settings`), and the profile field uses the same one. Every page is checked at 360 px for sideways scrolling and cut-off text.
 */
const setLanguage = (page: Page, language: string) =>
  page.evaluate((l) => localStorage.setItem('futsal.settings', JSON.stringify({ ...JSON.parse(localStorage.getItem('futsal.settings') ?? '{}'), language: l })), language);

test('AC1.1 the profile language field is the same setting: it switches the app at once, is kept after a reload, and Save sends it to the profile', async ({ page, requests }) => {
  await page.goto('/');
  await signIn(page, 'playerA1');
  await page.goto('/profile');
  await expect(page.getByTestId('profile-page')).toBeVisible();
  const field = page.getByTestId('profile-language');
  await expect(field).toHaveValue('en');
  const before = requests.length;
  await field.selectOption('ru');
  await expect(page.getByRole('heading', { level: 1, name: 'Профиль' })).toBeVisible();
  await expect(page.locator('html')).toHaveAttribute('lang', 'ru');
  await expect(page.getByTestId('profile-save')).toBeEnabled();
  await expect(page.getByLabel('Язык')).toHaveValue('ru');
  await expect(page.getByTestId('profile-unreviewed')).toHaveText('Перевод ещё не проверен');
  // switching is not a server call: only static files (the Russian chunks) were fetched
  expect(requests.slice(before).filter((p) => p.startsWith('/v1/'))).toEqual([]);
  await page.reload();
  await expect(page.getByRole('heading', { level: 1, name: 'Профиль' })).toBeVisible();
  await page.getByLabel('Язык').selectOption('uk');
  await page.getByTestId('profile-save').click();
  await expect(page.getByTestId('profile-note')).toHaveText('Збережено.');
  expect(JSON.parse(await page.evaluate(() => localStorage.getItem('futsal.settings') ?? '{}')).language).toBe('uk');
});

test('AC1.1 a person who never opens an account screen makes no request for a language beyond its own chunks (guest board)', async ({ page, requests }) => {
  await page.goto('/');
  await expect(page.getByTestId('board')).toBeVisible();
  await page.getByTestId('open-settings').click();
  await page.locator('[data-language="ru"]').click();
  await expect(page.getByRole('heading', { name: 'Настройки' })).toBeVisible();
  expect(requests.filter((p) => p.startsWith('/v1/'))).toEqual([]);
  expect(requests.some((p) => /\/assets\/(boot|fake)-/.test(p))).toBe(false); // the account code is not loaded by a guest who only changes the language
});

for (const lang of ['ru', 'uk'] as const) {
  test(`AC1.3 ${lang}: login, team, library, comments, profile, deletion and privacy fit 360 px with no clipped text`, async ({ page }) => {
    test.setTimeout(120_000);
    await page.setViewportSize({ width: 360, height: 740 });
    await page.goto('/');
    await setLanguage(page, lang);
    await page.reload();
    await expect(page.locator('html')).toHaveAttribute('lang', lang);
    const fits = async (root: string, what: string) => {
      expect(await clippedIn(page, root), what).toEqual([]);
      expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), `${what} scrolls sideways`).toBeLessThanOrEqual(0);
    };

    await page.getByTestId('login-button').click();
    await expect(page.getByRole('dialog')).toBeVisible();
    await fits('[role="dialog"]', 'login dialog');
    await page.getByTestId('persona-coachA').click();
    await expect(page.getByTestId('account-button')).toBeVisible();

    // the board with the account control and the Save button
    await fits('#root', 'board with account');
    await page.getByTestId('record').click();
    await dragBy(page, 's1-1', 60, 20);
    await page.getByTestId('stop').click();
    await page.getByTestId('save-button').click();
    await expect(page.getByTestId('save-name')).toBeVisible();
    await fits('[role="dialog"]', 'save dialog');
    await page.getByTestId('save-vis-team').check();
    await page.getByTestId('save-tags-input').fill('угловой');
    await page.keyboard.press('Enter');
    await page.getByTestId('save-submit').click();
    await expect(page.getByTestId('save-done')).toBeVisible();
    await fits('#root', 'saved notice');
    await page.getByTestId('save-view').click();

    // the tactic with its comments
    await expect(page.getByTestId('tactic-stage')).toBeVisible();
    await page.getByTestId('comment-input').fill('x'.repeat(10));
    await page.getByTestId('comment-send').click();
    await expect(page.getByTestId('comment-input')).toHaveValue('');
    await fits('#root', 'tactic and comments');

    // the lists, the team page with invitations
    await page.goto('/teams');
    await expect(page.getByTestId('teams-page')).toBeVisible();
    await fits('#root', 'teams');
    await page.locator('[data-testid="teams-page"] a[href^="/teams/"]').first().click();
    await expect(page.getByTestId('my-role')).toBeVisible();
    await page.getByTestId('invite-create').click();
    await expect(page.getByTestId('fresh-link-url')).toBeVisible();
    await fits('#root', 'team page');

    // the profile and the deletion dialog
    await page.goto('/profile');
    await expect(page.getByTestId('profile-page')).toBeVisible();
    await fits('#root', 'profile');
    await page.getByTestId('delete-account-open').click();
    await expect(page.getByRole('dialog')).toBeVisible();
    await fits('[role="dialog"]', 'account deletion dialog');
    await page.keyboard.press('Escape');

    // the privacy page
    await page.goto('/privacy');
    await expect(page.getByTestId('privacy-page')).toBeVisible();
    await fits('#root', 'privacy page');

    // the platform Admin console
    await page.goto('/');
    await page.getByTestId('account-button').click();
    await page.getByTestId('logout').click();
    await page.getByTestId('login-button').click();
    await page.getByTestId('persona-admin').click();
    await expect(page.getByTestId('account-button')).toBeVisible();
    await page.goto('/admin');
    await expect(page.getByTestId('admin-banner')).toBeVisible();
    await fits('#root', 'admin console');
    await page.getByTestId('account-button').click();
    await fits('#root', 'account menu');
  });
}
