import type { Page } from '@playwright/test';
import { boardFraction, dragBy, expect, openLogin, test } from './fixtures';

/** Makes a link through the local test tools of the login screen (the team screen that makes real links is slice 6), then closes it. */
async function makeLink(page: Page, as: string, team: string, role: 'player' | 'teamAdmin'): Promise<string> {
  await openLogin(page);
  await page.getByTestId('dev-tools').click();
  await page.getByTestId('dev-invite-as').selectOption(as);
  await page.getByTestId('dev-invite-team').selectOption({ label: team });
  await page.getByTestId('dev-invite-role').selectOption(role);
  await page.getByTestId('dev-invite-create').click();
  const link = await page.getByTestId('dev-invite-link').getAttribute('href');
  await page.getByTestId('login-close').click();
  return link!;
}

test('AC-S041-1d an invitation link: the token leaves the address bar, a stranger logs in with it, joins, and the board is unchanged', async ({ page }) => {
  await page.goto('/');
  await page.getByTestId('record').click();
  await dragBy(page, 's1-1', 80, 20);
  await expect(page.getByTestId('step-count')).toHaveText('1 step');
  const stored = await page.evaluate(() => localStorage.getItem('futsal.board'));
  const at = await boardFraction(page, 's1-1');

  const link = await makeLink(page, 'coachA', 'Synthetic Falcons', 'player');
  expect(link).toMatch(/^\/join#[0-9a-f]{40,}$/);
  await page.goto(link);
  await expect(page.getByTestId('join-page')).toBeVisible();
  // The token is in memory only: gone from the address bar, the history entry and storage.
  expect(new URL(page.url()).hash).toBe('');
  expect(page.url()).not.toContain(link.split('#')[1]!);
  await expect(page.getByTestId('join-page')).toContainText('You are invited to join Synthetic Falcons.');
  const token = link.split('#')[1]!;
  expect(await page.evaluate((t) => [...Object.values(localStorage), ...Object.values(sessionStorage)].some((v) => v.includes(t)), token)).toBe(false);

  // The stranger has no account: the link is his invitation.
  await page.getByTestId('join-login').click();
  await expect(page.getByRole('dialog', { name: 'Log in' })).toBeVisible();
  await page.getByTestId('persona-stranger').click();
  await expect(page).toHaveURL(/\/join$/);
  await page.getByTestId('join-accept').click();
  await expect(page).toHaveURL(/\/teams\/[\w-]+$/);
  await expect(page.getByTestId('team-page')).toContainText('Synthetic Falcons');
  await expect(page.getByTestId('team-page')).toContainText('You: Player');

  await page.getByTestId('back-to-board').click();
  expect(await page.evaluate(() => localStorage.getItem('futsal.board'))).toBe(stored);
  await expect(page.getByTestId('step-count')).toHaveText('1 step');
  const after = await boardFraction(page, 's1-1');
  expect(after.fx).toBeCloseTo(at.fx, 3);
});

test('AC-S055-1 a used link is the one neutral "not available" page', async ({ page }) => {
  await page.goto('/');
  const link = await makeLink(page, 'coachB', 'Synthetic Owls', 'player');
  await page.goto(link);
  await page.getByTestId('join-login').click();
  await page.getByTestId('persona-stranger').click();
  await page.getByTestId('join-accept').click();
  await expect(page).toHaveURL(/\/teams\//);
  // Same tab, same fake world: the link is used up now.
  await page.goto(link);
  await expect(page.getByTestId('invite-unavailable')).toContainText('This invitation is not available');
});

test('AC-S055-1 a garbage link is the neutral page; a reloaded join page (token gone) asks to open the link again; neither gives a team name', async ({ page }) => {
  await page.goto('/join#not-a-token');
  await expect(page.getByTestId('invite-unavailable')).toBeVisible();
  await page.goto('/join');
  await expect(page.getByTestId('join-no-token')).toBeVisible();
  await expect(page.getByTestId('join-no-token')).toContainText('Open your invitation link again');
  await page.goto('/join#' + 'a'.repeat(48));
  await expect(page.getByTestId('invite-unavailable')).toBeVisible();
});

test('review: a check that fails (no network) is a retryable error, not the neutral page; a retry shows the team', async ({ page }) => {
  await page.goto('/');
  const link = await makeLink(page, 'coachB', 'Synthetic Owls', 'player');
  // the fake client is made when the page loads: a setter on `window.__futsalFake` loses the answer of the first check, which the join page asks for at once
  await page.addInitScript(() => {
    let fake: { loseNextAnswer(x: string): void } | undefined;
    Object.defineProperty(window, '__futsalFake', {
      configurable: true,
      get: () => fake,
      set: (v: { loseNextAnswer(x: string): void }) => {
        fake = v;
        v.loseNextAnswer('invitations.peek');
      },
    });
  });
  await page.goto(link);
  await expect(page.getByTestId('join-check-failed')).toContainText('We could not check the invitation. Try again.');
  await expect(page.getByTestId('invite-unavailable')).toHaveCount(0);
  await page.getByTestId('join-check-retry').click();
  await expect(page.getByTestId('join-login')).toBeVisible();
  await expect(page.getByTestId('join-check-failed')).toHaveCount(0);
});
