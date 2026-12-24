import type { Page } from '@playwright/test';
import { adminTeamId, expect, expectNoIds, freshLinkPath, signIn as loginAs, logout, menuGo, openLinkAs, openTeam, smallTargets, test } from './fixtures';

async function asAdmin(page: Page): Promise<void> {
  await page.goto('/');
  await loginAs(page, 'admin');
  await menuGo(page, 'Admin');
  await expect(page.getByTestId('admin-page')).toBeVisible();
}

async function createTeam(page: Page, name: string): Promise<void> {
  await page.getByTestId('create-name-input').fill(name);
  await page.getByTestId('create-team-submit').click();
}

test('AC-S046-1 the Admin creates a team; blank, short and duplicate names are refused; the name has a counter', async ({ page }) => {
  await asAdmin(page);
  const submit = page.getByTestId('create-team-submit');
  await expect(submit).toBeDisabled();
  await page.getByTestId('create-name-input').fill('ab');
  await expect(submit).toBeDisabled();
  await expect(page.getByTestId('create-name-counter')).toHaveText('2/40');
  await page.getByTestId('create-name-input').fill('  Lion   Cubs  ');
  await expect(page.getByTestId('create-name-counter')).toHaveText('9/40');
  await submit.click();
  await expect(page.getByTestId('admin-note')).toHaveText('Team Lion Cubs was created.');
  await expect(page.locator('[data-team-name="Lion Cubs"]')).toContainText('No team admin yet');
  // A duplicate, compared without regard to case, is refused with its own message.
  await createTeam(page, 'LION cubs');
  await expect(page.getByTestId('create-team-error')).toHaveText('A team with this name already exists.');
  await createTeam(page, 'Synthetic Falcons');
  await expect(page.getByTestId('create-team-error')).toHaveText('A team with this name already exists.');
  await expect(page.getByTestId('admin-teams').locator('li[data-team-name]')).toHaveCount(3);
  // Over-length names cannot be sent.
  await page.getByTestId('create-name-input').fill('x'.repeat(41));
  await expect(submit).toBeDisabled();
});

test('AC-S046-1 rename: a new name works, a name that exists is refused, Cancel keeps the old one', async ({ page }) => {
  await asAdmin(page);
  await page.getByRole('button', { name: 'Rename Synthetic Owls' }).click();
  const dialog = page.getByRole('dialog', { name: 'Rename Synthetic Owls' });
  await dialog.getByTestId('rename-name-input').fill('synthetic falcons');
  await dialog.getByTestId('rename-dialog-confirm').click();
  await expect(dialog.getByTestId('rename-dialog-error')).toHaveText('A team with this name already exists.');
  await dialog.getByTestId('rename-dialog-cancel').click();
  await expect(page.locator('[data-team-name="Synthetic Owls"]')).toBeVisible();
  await page.getByRole('button', { name: 'Rename Synthetic Owls' }).click();
  await page.getByRole('dialog').getByTestId('rename-name-input').fill('Synthetic Barn Owls');
  await page.getByTestId('rename-dialog-confirm').click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page.getByTestId('admin-note')).toHaveText('The team was renamed.');
  await expect(page.locator('[data-team-name="Synthetic Barn Owls"]')).toBeVisible();
  await expect(page.locator('[data-team-name="Synthetic Owls"]')).toHaveCount(0);
});

test('AC-S046-2 a non-Admin has no Admin entry and the direct address shows "not found"; AC-S046-3 the Admin console shows no content', async ({ page }) => {
  await page.goto('/');
  await loginAs(page, 'coachA');
  await page.getByTestId('account-button').click();
  await expect(page.getByRole('link', { name: 'Admin', exact: true })).toHaveCount(0);
  await page.keyboard.press('Escape');
  await page.goto('/admin');
  await expect(page.getByTestId('not-found')).toBeVisible();
  await logout(page);
  await asAdmin(page);
  const body = page.getByTestId('admin-page');
  await expect(page.getByTestId('admin-banner')).toContainText('No access to tactics');
  await expect(body).toContainText('cannot see, open or count tactics, drafts or comments');
  await expect(body).not.toContainText(/tactic[s]? \(\d|\d+ tactic|\d+ comment|\d+ draft/i);
  await page.getByRole('button', { name: 'Manage Synthetic Falcons' }).click();
  await expect(page.getByTestId('admin-members')).toContainText('Casey Coach');
  await expect(page.getByTestId('admin-members')).toContainText('Team admin');
  await expect(body.getByRole('link', { name: /tactic/i })).toHaveCount(0);
  await expectNoIds(page);
});

test('AC-S047-1 a team-admin link: the Admin makes it in the console, a new person joins as team admin, the link works once', async ({ page }) => {
  await asAdmin(page);
  await createTeam(page, 'Lion Cubs');
  await page.getByRole('button', { name: 'Manage Lion Cubs' }).click();
  const card = page.locator('[data-team-name="Lion Cubs"]');
  await card.getByTestId('invite-create').click();
  const link = await freshLinkPath(page);
  expect(link).toMatch(/^\/join#[0-9a-f]{40,}$/);
  await expect(card.getByTestId('fresh-link')).toContainText('shown only now');
  await expect(card.getByTestId('invitation-row')).toHaveCount(1);
  await expect(card.getByTestId('invitation-row')).toContainText('Single use, 7 days left');
  await expect(card.getByTestId('admin-invite-panel')).toContainText('You cannot accept a link you created yourself');
  // The creator cannot use it: the one neutral page, nothing consumed (AC-S055-5).
  await page.goto(link);
  await page.getByTestId('join-accept').click();
  await expect(page.getByTestId('invite-unavailable')).toContainText('This invitation is not available');
  await logout(page);
  // A person with no account at all becomes the team admin.
  await openLinkAs(page, link, 'stranger');
  await page.getByTestId('join-accept').click();
  await expect(page.getByTestId('my-role')).toHaveText('You: Team admin');
  await expect(page.getByTestId('invite-panel')).toBeVisible();
  await expect(page.getByTestId('promotion-history')).toBeVisible();
  await page.getByTestId('account-button').click();
  await expect(page.getByRole('link', { name: 'Admin', exact: true })).toHaveCount(0);
  await page.getByTestId('account-button').click(); // closes the menu again (Safari does not focus a clicked button, so Escape would not reach it)
  await logout(page);
  // The link was used up.
  await page.goto(link);
  await expect(page.getByTestId('invite-unavailable')).toBeVisible();
  // The console now lists him as the team admin.
  await loginAs(page, 'admin');
  await menuGo(page, 'Admin');
  await expect(page.locator('[data-team-name="Lion Cubs"]').getByTestId('team-admins')).toContainText('Sam Stranger');
  await expect(page.locator('[data-team-name="Lion Cubs"]').getByTestId('no-team-admin')).toHaveCount(0);
});

test('AC-S047-1 the Admin promotes a member; AC-S047-3 a team admin has no promote or demote control and no team-admin link', async ({ page }) => {
  await asAdmin(page);
  await page.getByRole('button', { name: 'Manage Synthetic Falcons' }).click();
  await page.getByRole('button', { name: 'Make Eli Player team admin' }).click();
  await expect(page.getByTestId('admin-note')).toHaveText('Eli Player is now a team admin.');
  await expect(page.locator('[data-team-name="Synthetic Falcons"]').getByTestId('team-admins')).toContainText('Eli Player');
  await logout(page);
  await loginAs(page, 'coachA');
  await openTeam(page, 'Synthetic Falcons');
  await expect(page.getByRole('button', { name: /Make .* team admin/ })).toHaveCount(0);
  await expect(page.getByRole('button', { name: /Make .* player/ })).toHaveCount(0);
  await expect(page.getByTestId('admin-invite-panel')).toHaveCount(0);
  await expect(page.getByTestId('members')).toContainText('Eli Player');
  await expect(page.getByTestId('members').locator('[data-testid="role-teamAdmin"]')).toHaveCount(2);
  // The new team admin sees the player controls.
  await logout(page);
  await loginAs(page, 'playerA1');
  await openTeam(page, 'Synthetic Falcons');
  await expect(page.getByTestId('my-role')).toHaveText('You: Team admin');
});

test('AC-S056-1 the last team admin cannot be demoted by the Admin (the refusal is shown) and a second one makes it possible', async ({ page }) => {
  await asAdmin(page);
  await page.getByRole('button', { name: 'Manage Synthetic Falcons' }).click();
  const demote = page.getByRole('button', { name: 'Make Casey Coach a player' });
  await expect(demote).toHaveAttribute('aria-disabled', 'true');
  await expect(page.getByTestId('last-admin-note')).toContainText('The last team admin cannot be removed, by anyone, including the Admin');
  await demote.click({ force: true });
  await expect(page.getByTestId('panel-note')).toContainText('cannot be removed, by anyone');
  await expect(page.locator('[data-team-name="Synthetic Falcons"]').getByTestId('team-admins')).toContainText('Casey Coach');
  await page.getByRole('button', { name: 'Make Fran Player team admin' }).click();
  await expect(page.getByRole('button', { name: 'Make Casey Coach a player' })).not.toHaveAttribute('aria-disabled', 'true');
  await expect(page.getByTestId('last-admin-note')).toHaveCount(0);
  await page.getByRole('button', { name: 'Make Casey Coach a player' }).click();
  await expect(page.getByTestId('admin-note')).toHaveText('Casey Coach is now a player.');
  // Fran is the last one now.
  await expect(page.getByRole('button', { name: 'Make Fran Player a player' })).toHaveAttribute('aria-disabled', 'true');
});

test('AC-S055-9 an Admin who is a player of a team promotes himself after a notice; the team admin sees it in the history; other teams stay closed', async ({ page }) => {
  await page.goto('/');
  await loginAs(page, 'coachA');
  await openTeam(page, 'Synthetic Falcons');
  await page.getByTestId('invite-create').click();
  const link = await freshLinkPath(page);
  await logout(page);
  await openLinkAs(page, link, 'admin');
  await page.getByTestId('join-accept').click();
  await expect(page.getByTestId('my-role')).toHaveText('You: Player');
  // The Admin is a player of Falcons, with the team admin controls missing.
  await expect(page.getByTestId('invite-panel')).toHaveCount(0);
  await menuGo(page, 'Admin');
  const falcons = await adminTeamId(page, 'Synthetic Falcons');
  const owls = await adminTeamId(page, 'Synthetic Owls');
  await page.getByRole('button', { name: 'Manage Synthetic Falcons' }).click();
  await page.getByRole('button', { name: 'Make myself team admin' }).click();
  const notice = page.getByRole('dialog', { name: 'Make yourself team admin of Synthetic Falcons?' });
  await expect(notice).toContainText('This bypasses the Admin');
  await expect(notice).toContainText('recorded');
  await notice.getByTestId('self-promote-dialog-confirm').click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page.locator('[data-team-name="Synthetic Falcons"]').getByTestId('team-admins')).toContainText('Avery Admin');
  // Allowed for his own team only: team B stays closed to him.
  await page.goto(`/teams/${owls}`);
  await expect(page.getByTestId('admin-no-access')).toBeVisible();
  await page.goto(`/teams/${falcons}`);
  await expect(page.getByTestId('my-role')).toHaveText('You: Team admin');
  await logout(page);
  // The team admin sees who did it; a player does not see the history.
  await loginAs(page, 'coachA');
  await openTeam(page, 'Synthetic Falcons');
  const history = page.getByTestId('promotion-history');
  await expect(history.getByTestId('audit-row')).toHaveCount(1);
  await expect(history).toContainText('Avery Admin made themselves team admin');
  await expect(history).toContainText('Admin who is also a player');
  await logout(page);
  await loginAs(page, 'playerA2');
  await openTeam(page, 'Synthetic Falcons');
  await expect(page.getByTestId('promotion-history')).toHaveCount(0);
  await expectNoIds(page);
});

test('AC-S055-1 AC-S055-4 an Admin who is no member opening a team gets the "no access" modal, never content; Escape returns to the Admin area', async ({ page }) => {
  await asAdmin(page);
  const falcons = await adminTeamId(page, 'Synthetic Falcons');
  await page.goto(`/teams/${falcons}`);
  const modal = page.getByRole('dialog', { name: 'No access to team tactics' });
  await expect(modal).toBeVisible();
  await expect(modal).toContainText('manages teams and team admins only');
  await expect(page.getByTestId('members')).toHaveCount(0);
  await expect(page.getByTestId('invite-panel')).toHaveCount(0);
  await expect(page.getByTestId('team-page')).toHaveCount(0);
  expect(await smallTargets(page)).toEqual([]);
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('admin-page')).toBeVisible();
  // A team that does not exist gives the Admin the same modal: nothing tells him whether it exists.
  await page.goto('/teams/t_doesnotexist');
  await expect(page.getByTestId('admin-no-access')).toBeVisible();
});

test('AC-S048-1 delete: the name must be typed, the warning is shown, no counts; AC-S048-3 after it the team and its links are gone', async ({ page }) => {
  await page.goto('/');
  await loginAs(page, 'coachB');
  await openTeam(page, 'Synthetic Owls');
  await page.getByTestId('invite-create').click();
  const link = await freshLinkPath(page);
  await logout(page);
  await asAdmin(page);
  await page.getByRole('button', { name: 'Delete Synthetic Owls' }).click();
  const dialog = page.getByRole('dialog', { name: 'Delete Synthetic Owls permanently?' });
  await expect(dialog).toContainText('This cannot be undone');
  await expect(dialog).toContainText('There is no trash and no restore');
  await expect(dialog).not.toContainText(/\d/);
  const confirm = dialog.getByTestId('delete-dialog-confirm');
  await expect(confirm).toBeDisabled();
  await dialog.getByTestId('delete-confirm-name').fill('synthetic owls');
  await expect(confirm).toBeDisabled();
  await dialog.getByTestId('delete-confirm-name').fill('Synthetic Owls');
  await expect(confirm).toBeEnabled();
  await confirm.click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page.getByTestId('admin-note')).toHaveText('The team was deleted.');
  await expect(page.locator('[data-team-name="Synthetic Owls"]')).toHaveCount(0);
  await logout(page);
  // The unused player link of the deleted team: the neutral page, not a hint that a team existed.
  await page.goto(link);
  await expect(page.getByTestId('invite-unavailable')).toBeVisible();
  await expect(page.getByTestId('join-page')).not.toContainText('Owls');
  // Its members no longer have it.
  await loginAs(page, 'playerB1');
  await expect(page.getByTestId('no-team')).toBeVisible();
});

test('AC-S046-1 Cancel in the delete dialog keeps the team', async ({ page }) => {
  await asAdmin(page);
  await page.getByRole('button', { name: 'Delete Synthetic Falcons' }).click();
  await page.getByTestId('delete-dialog-cancel').click();
  await expect(page.locator('[data-team-name="Synthetic Falcons"]')).toBeVisible();
});

test('AC-S084-1 the Admin console, its dialogs and the team panel have 44 px targets and a named, focus-trapped dialog', async ({ page }) => {
  await asAdmin(page);
  await page.getByRole('button', { name: 'Manage Synthetic Falcons' }).click();
  await page.getByTestId('invite-create').click();
  expect(await smallTargets(page)).toEqual([]);
  // Opened from the keyboard: the control that opened a dialog gets the focus back (a mouse click does not focus a button in Safari).
  await page.getByRole('button', { name: 'Delete Synthetic Falcons' }).focus();
  await page.keyboard.press('Enter');
  const dialog = page.getByRole('dialog', { name: 'Delete Synthetic Falcons permanently?' });
  await expect(dialog).toHaveAttribute('aria-modal', 'true');
  expect(await smallTargets(page)).toEqual([]);
  const inside = () => page.evaluate(() => !!document.activeElement?.closest('[role="dialog"]'));
  for (let i = 0; i < 8; i++) {
    await page.keyboard.press('Tab');
    expect(await inside()).toBe(true);
  }
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Delete Synthetic Falcons' })).toBeFocused();
});

test('AC-S102-1 offline: the Admin console says so and its actions are off', async ({ page, context }) => {
  await asAdmin(page);
  await context.setOffline(true);
  await expect(page.getByTestId('page-offline')).toContainText('You are offline');
  await page.getByTestId('create-name-input').fill('Lion Cubs');
  await expect(page.getByTestId('create-team-submit')).toBeDisabled();
  await expect(page.getByRole('button', { name: 'Delete Synthetic Falcons' })).toBeDisabled();
  await context.setOffline(false);
  await expect(page.getByTestId('page-offline')).toHaveCount(0);
  await expect(page.getByTestId('create-team-submit')).toBeEnabled();
});

test('a 503 on the delete (the rounds ran out of time) says the team is still being deleted, and the dialog stays', async ({ page }) => {
  await asAdmin(page);
  await page.evaluate(() => (window as unknown as { __futsalFake: { loseNextAnswer(x: string): void } }).__futsalFake.loseNextAnswer('teams.delete.unavailable'));
  await page.getByRole('button', { name: 'Delete Synthetic Owls' }).click();
  const dialog = page.getByRole('dialog', { name: 'Delete Synthetic Owls permanently?' });
  await dialog.getByTestId('delete-confirm-name').fill('Synthetic Owls');
  await dialog.getByTestId('delete-dialog-confirm').click();
  await expect(dialog.getByRole('alert').filter({ hasText: /.+/ })).toHaveText('The team is still being deleted. Try again in a moment to finish.');
  await expect(dialog).toBeVisible();
  // the same dialog, pressed again, finishes the delete
  await dialog.getByTestId('delete-dialog-confirm').click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page.getByTestId('admin-note')).toHaveText('The team was deleted.');
  await expect(page.locator('[data-team-name="Synthetic Owls"]')).toHaveCount(0);
});
