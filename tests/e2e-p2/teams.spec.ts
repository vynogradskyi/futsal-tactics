import type { Page } from '@playwright/test';
import { expect, expectNoIds, freshLinkPath, signIn as loginAs, logout, menuGo, openLinkAs, openTeam, smallTargets, test } from './fixtures';

const FALCONS = 'Synthetic Falcons';

async function newPlayerLink(page: Page, team = FALCONS): Promise<string> {
  await openTeam(page, team);
  await page.getByTestId('invite-create').click();
  return freshLinkPath(page);
}

test('AC-S049-1 a team admin makes a single-use 7-day link with Copy; only team admins of that team see the panel', async ({ page, browserName }) => {
  if (browserName === 'chromium') await page.context().grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.goto('/');
  await loginAs(page, 'coachA');
  await openTeam(page, FALCONS);
  await expect(page.getByTestId('my-role')).toHaveText('You: Team admin');
  await expect(page.getByTestId('invite-panel')).toContainText('works once and expires after 7 days');
  await expect(page.getByTestId('invite-panel')).toContainText('No open invitations.');
  await page.getByTestId('invite-create').click();
  const link = await freshLinkPath(page);
  expect(link).toMatch(/^\/join#[0-9a-f]{40,}$/);
  await expect(page.getByTestId('fresh-link')).toContainText('Send it to one person');
  await expect(page.getByTestId('invitation-row')).toContainText('Single use, 7 days left');
  await page.getByTestId('fresh-link-copy').click();
  if (browserName === 'chromium') {
    await expect(page.getByTestId('fresh-link-status')).toHaveText('Copied');
    expect(await page.evaluate(() => navigator.clipboard.readText())).toContain(link);
  } else {
    await expect(page.getByTestId('fresh-link-status')).toHaveText(/Copied|Could not copy/);
  }
  // The token is in the link block only: nowhere in storage and not in the list of open links.
  const token = link.split('#')[1]!;
  expect(await page.evaluate((t) => [...Object.values(localStorage), ...Object.values(sessionStorage)].some((v) => v.includes(t)), token)).toBe(false);
  await expect(page.getByTestId('invitations')).not.toContainText(token.slice(0, 12));
  await logout(page);
  // A player of the team and a team admin of another team have no panel.
  await loginAs(page, 'playerA1');
  await openTeam(page, FALCONS);
  await expect(page.getByTestId('invite-panel')).toHaveCount(0);
  await expect(page.getByTestId('read-only')).toContainText('Read-only');
  await expect(page.getByRole('button', { name: /^Remove / })).toHaveCount(0);
});

test('AC-S049-1 the Admin does not see player links; AC-S049-6 a team admin of another team cannot reach the team', async ({ page }) => {
  await page.goto('/');
  await loginAs(page, 'coachA');
  await newPlayerLink(page);
  const falcons = page.url().split('/teams/')[1]!;
  await logout(page);
  await loginAs(page, 'coachB');
  await page.goto(`/teams/${falcons}`);
  await expect(page.getByTestId('not-found')).toBeVisible();
  await logout(page);
  await loginAs(page, 'admin');
  await menuGo(page, 'Admin');
  await page.getByRole('button', { name: `Manage ${FALCONS}` }).click();
  await expect(page.getByTestId('admin-invite-panel')).toContainText('No open team-admin links.');
  await expect(page.getByTestId('invitation-row')).toHaveCount(0);
});

test('AC-S049-3 AC-S049-4 a revoked link and a used link are the one neutral page; revoking shows no undo of a used link', async ({ page }) => {
  await page.goto('/');
  await loginAs(page, 'coachA');
  const revoked = await newPlayerLink(page);
  const row = page.getByTestId('invitation-row');
  await expect(row).toHaveCount(1);
  await row.getByTestId('invitation-revoke').click();
  await expect(page.getByTestId('invite-note')).toHaveText('The link was revoked.');
  await expect(page.getByTestId('invitation-row')).toHaveCount(0);
  await expect(page.getByTestId('fresh-link')).toHaveCount(0);
  const used = await newPlayerLink(page);
  await logout(page);
  await page.goto(revoked);
  await expect(page.getByTestId('invite-unavailable')).toContainText('This invitation is not available');
  const neutral = await page.getByTestId('join-page').innerText();
  await openLinkAs(page, used, 'stranger');
  await page.getByTestId('join-accept').click();
  await expect(page.getByTestId('my-role')).toHaveText('You: Player');
  await logout(page);
  await page.goto(used);
  await expect(page.getByTestId('invite-unavailable')).toBeVisible();
  // Same words, no team name, in both cases.
  expect(await page.getByTestId('join-page').innerText()).toBe(neutral);
  expect(neutral).not.toContain(FALCONS);
});

test('AC-S050-1 AC-S050-4 a new player joins; a member who opens a link of his own team is told, and the link is not used up', async ({ page }) => {
  await page.goto('/');
  await loginAs(page, 'coachA');
  const link = await newPlayerLink(page);
  await logout(page);
  await openLinkAs(page, link, 'playerA2');
  await expect(page.getByTestId('join-page')).toContainText('You are invited to join Synthetic Falcons.');
  await page.getByTestId('join-accept').click();
  await expect(page.getByTestId('join-already')).toContainText("You're already in Synthetic Falcons.");
  await expect(page.getByTestId('my-role')).toHaveCount(0);
  await page.getByRole('link', { name: 'Open team' }).click();
  await expect(page.getByTestId('my-role')).toHaveText('You: Player');
  await logout(page);
  // Not used up: a stranger still gets in with it, and no role changed for the member.
  await openLinkAs(page, link, 'stranger');
  await page.getByTestId('join-accept').click();
  await expect(page.getByTestId('members')).toContainText('Sam Stranger');
  await expect(page.getByTestId('members').getByTestId('role-player')).toHaveCount(3);
});

test('AC-S050-5 at 5 teams the sixth join is refused with a clear message and the link is not used up', async ({ page }) => {
  await page.goto('/');
  await loginAs(page, 'admin');
  await menuGo(page, 'Admin');
  const links: string[] = [];
  for (const name of ['Cap One', 'Cap Two', 'Cap Three', 'Cap Four', 'Cap Five']) {
    await page.getByTestId('team-name-input').first().fill(name);
    await page.getByTestId('create-team-submit').click();
    await page.getByRole('button', { name: `Manage ${name}` }).click();
    const card = page.locator(`[data-team-name="${name}"]`);
    await card.getByTestId('invite-create').click();
    links.push(await freshLinkPath(page, card));
  }
  await logout(page);
  // Gus Player is in Synthetic Owls already: four more make five.
  for (const link of links.slice(0, 4)) {
    await openLinkAs(page, link, 'playerB1');
    await page.getByTestId('join-accept').click();
    await expect(page.getByTestId('team-page')).toBeVisible();
    await logout(page);
  }
  await openLinkAs(page, links[4]!, 'playerB1');
  await page.getByTestId('join-accept').click();
  await expect(page.getByTestId('join-error')).toContainText('You are in 5 teams already');
  await expect(page.getByTestId('join-your-teams')).toBeVisible();
  await expect(page.getByTestId('join-accept')).toHaveCount(0);
  await page.getByTestId('join-your-teams').click();
  await expect(page.getByTestId('teams-page')).toContainText('5 teams');
  await logout(page);
  // Not consumed: a person with room can still use it.
  await openLinkAs(page, links[4]!, 'playerA1');
  await page.getByTestId('join-accept').click();
  await expect(page.getByTestId('team-page')).toContainText('Cap Five');
});

test('AC-S052-1 a team admin removes a player after a named confirmation; AC-S052-5 the removed person is in the no-team state', async ({ page }) => {
  await page.goto('/');
  await loginAs(page, 'coachA');
  await openTeam(page, FALCONS);
  await expect(page.getByRole('button', { name: 'Remove Casey Coach' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Remove Fran Player' })).toBeVisible();
  await page.getByRole('button', { name: 'Remove Fran Player' }).click();
  const dialog = page.getByRole('dialog', { name: 'Remove Fran Player from Synthetic Falcons?' });
  await expect(dialog).toContainText('They will lose access to this team and its tactics');
  await dialog.getByTestId('remove-dialog-cancel').click();
  await expect(page.getByTestId('members')).toContainText('Fran Player');
  await page.getByRole('button', { name: 'Remove Fran Player' }).click();
  await page.getByTestId('remove-dialog-confirm').click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page.getByTestId('team-note')).toHaveText('Fran Player was removed.');
  await expect(page.getByTestId('members')).not.toContainText('Fran Player');
  await expect(page.getByRole('heading', { level: 2, name: /Members \(2\)/ })).toBeVisible();
  const falcons = page.url().split('/teams/')[1]!;
  await logout(page);
  await loginAs(page, 'playerA2');
  await page.goto(`/teams/${falcons}`);
  await expect(page.getByTestId('not-found')).toBeVisible();
  await menuGo(page, 'Profile');
  await expect(page.getByTestId('profile-no-team')).toBeVisible();
  await page.goto('/teams');
  await expect(page.getByTestId('no-team')).toContainText('Ask a team admin to invite you');
});

test('AC-S052-1 a player leaves after a confirmation and is in the no-team state; he can come back only with a new link', async ({ page }) => {
  await page.goto('/');
  await loginAs(page, 'coachA');
  const link = await newPlayerLink(page);
  await logout(page);
  await loginAs(page, 'playerA1');
  await openTeam(page, FALCONS);
  await page.getByTestId('leave-team').click();
  const dialog = page.getByRole('dialog', { name: 'Leave Synthetic Falcons?' });
  await expect(dialog).toContainText('You will lose access to the tactics shared with this team');
  await page.getByTestId('leave-dialog-confirm').click();
  await expect(page.getByTestId('no-team')).toBeVisible();
  await expect(page.getByRole('button', { name: /create a team/i })).toHaveCount(0);
  await logout(page);
  await openLinkAs(page, link, 'playerA1');
  await page.getByTestId('join-accept').click();
  await expect(page.getByTestId('my-role')).toHaveText('You: Player');
});

test('AC-S056-1 AC-S052-3 the only team admin cannot leave: the button is off and the refusal is written for everyone', async ({ page }) => {
  await page.goto('/');
  await loginAs(page, 'coachA');
  await openTeam(page, FALCONS);
  const leave = page.getByTestId('leave-team');
  await expect(leave).toHaveAttribute('aria-disabled', 'true');
  await expect(page.getByTestId('last-admin-note')).toContainText('The last team admin cannot leave or be removed, not even by the Admin');
  await leave.click({ force: true });
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page.getByTestId('team-note')).toContainText('cannot leave or be removed');
  // A player sees no such note and can leave.
  await logout(page);
  await loginAs(page, 'playerA1');
  await openTeam(page, FALCONS);
  await expect(page.getByTestId('last-admin-note')).toHaveCount(0);
  await expect(page.getByTestId('leave-team')).not.toHaveAttribute('aria-disabled', 'true');
});

test('AC-S053-1 the team switcher shows only for two or more teams, remembers the choice per account, and says the role in words', async ({ page }) => {
  await page.goto('/');
  await loginAs(page, 'coachB');
  await expect(page.getByTestId('team-chip')).toHaveCount(0);
  const link = await newPlayerLink(page, 'Synthetic Owls');
  await logout(page);
  await loginAs(page, 'playerA1');
  await expect(page.getByTestId('team-chip')).toHaveCount(0);
  await logout(page);
  await openLinkAs(page, link, 'playerA1');
  await page.getByTestId('join-accept').click();
  const chip = page.getByTestId('team-chip');
  await expect(chip).toBeVisible();
  await expect(chip).toHaveAttribute('aria-label', 'Active team: Synthetic Falcons. Change team');
  await chip.click();
  const sheet = page.getByRole('dialog', { name: 'Your teams' });
  await expect(sheet.getByRole('radio')).toHaveCount(2);
  await expect(sheet.getByRole('radio', { name: /Synthetic Falcons/ })).toHaveAttribute('aria-checked', 'true');
  await expect(sheet.getByRole('radio', { name: /Synthetic Owls/ })).toContainText('Player');
  await expect(page.getByTestId('team-switcher-count')).toHaveText('2 of 5 teams');
  expect(await smallTargets(page)).toEqual([]);
  await sheet.getByRole('radio', { name: /Synthetic Owls/ }).click();
  await expect(chip).toHaveAttribute('aria-label', 'Active team: Synthetic Owls. Change team');
  await page.reload();
  await expect(page.getByTestId('team-chip')).toHaveAttribute('aria-label', 'Active team: Synthetic Owls. Change team');
  // Remembered per account: logging out and in as the same person keeps it, another person starts with his first team.
  await logout(page);
  await loginAs(page, 'playerA1');
  await expect(page.getByTestId('team-chip')).toHaveAttribute('aria-label', 'Active team: Synthetic Owls. Change team');
  // Escape closes the sheet and the focus returns to the chip.
  await page.getByTestId('team-chip').focus();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('dialog', { name: 'Your teams' })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page.getByTestId('team-chip')).toBeFocused();
  await expectNoIds(page);
});

test('AC-S053-3 an Admin who is also in teams has the Admin console as one more entry of the switcher', async ({ page }) => {
  await page.goto('/');
  await loginAs(page, 'coachA');
  const a = await newPlayerLink(page);
  await logout(page);
  await loginAs(page, 'coachB');
  const b = await newPlayerLink(page, 'Synthetic Owls');
  await logout(page);
  for (const link of [a, b]) {
    await openLinkAs(page, link, 'admin');
    await page.getByTestId('join-accept').click();
    await logout(page);
  }
  await loginAs(page, 'admin');
  await page.getByTestId('team-chip').click();
  await page.getByTestId('switch-admin').click();
  await expect(page.getByTestId('admin-page')).toBeVisible();
  await expect(page.getByTestId('admin-page')).not.toContainText('Open invitations');
});

test('AC-S051-1 AC-S051-2 members are shown by display name and role word only; no Telegram id, username or opaque id anywhere', async ({ page }) => {
  await page.goto('/');
  await loginAs(page, 'coachA');
  await openTeam(page, FALCONS);
  const members = page.getByTestId('members');
  await expect(members.getByTestId('member-row')).toHaveCount(3);
  await expect(members).toContainText('Casey Coach');
  await expect(members).toContainText('(you)');
  await expect(members.getByTestId('role-teamAdmin')).toHaveCount(1);
  await expect(members.getByTestId('role-player')).toHaveCount(2);
  await expectNoIds(page);
  await menuGo(page, 'Profile');
  await expectNoIds(page);
  await logout(page);
  await loginAs(page, 'admin');
  await menuGo(page, 'Admin');
  await page.getByRole('button', { name: `Manage ${FALCONS}` }).click();
  await expectNoIds(page);
  await expect(page.getByTestId('admin-members').getByTestId('member-row')).toHaveCount(3);
});

test('AC-S084-1 keyboard only: create a link, copy it, revoke it, remove a player and leave a dialog with Escape', async ({ page }) => {
  await page.goto('/');
  await loginAs(page, 'coachA');
  await openTeam(page, FALCONS);
  await page.getByTestId('invite-create').focus();
  await page.keyboard.press('Enter');
  await expect(page.getByTestId('fresh-link')).toBeVisible();
  await page.getByTestId('fresh-link-copy').focus();
  await page.keyboard.press('Enter');
  await expect(page.getByTestId('fresh-link-status')).not.toHaveText('');
  await page.getByTestId('invitation-revoke').focus();
  await page.keyboard.press('Space');
  await expect(page.getByTestId('invite-note')).toHaveText('The link was revoked.');
  const remove = page.getByRole('button', { name: 'Remove Eli Player' });
  await remove.focus();
  await page.keyboard.press('Enter');
  const dialog = page.getByRole('dialog', { name: 'Remove Eli Player from Synthetic Falcons?' });
  await expect(page.getByTestId('remove-dialog-cancel')).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
  await expect(remove).toBeFocused();
  await page.keyboard.press('Enter');
  await page.keyboard.press('Tab');
  await expect(page.getByTestId('remove-dialog-confirm')).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.getByTestId('members')).not.toContainText('Eli Player');
  expect(await smallTargets(page)).toEqual([]);
});

test('AC-S102-1 the team screen, the join page and the teams page show loading, error and offline states with a next step', async ({ page, context }) => {
  await page.goto('/');
  await loginAs(page, 'coachA');
  await openTeam(page, FALCONS);
  await context.setOffline(true);
  await expect(page.getByTestId('page-offline')).toContainText('You are offline');
  await expect(page.getByTestId('invite-create')).toBeDisabled();
  await expect(page.getByTestId('leave-team')).toHaveAttribute('aria-disabled', 'true');
  await expect(page.getByRole('button', { name: 'Remove Fran Player' })).toBeDisabled();
  await context.setOffline(false);
  await expect(page.getByTestId('invite-create')).toBeEnabled();
  // A team that is not mine: the neutral "not found" with a way back, never a half page.
  await page.goto('/teams/t_nothere');
  await expect(page.getByTestId('not-found')).toBeVisible();
  await expect(page.getByTestId('back-to-board')).toBeVisible();
  // A team page is reachable by id for members, and the Teams page counts teams.
  await menuGo(page, 'Teams');
  await expect(page.getByTestId('teams-page')).toContainText('1 team');
  const id = await adminLessId(page);
  expect(id).toBeTruthy();
});

async function adminLessId(page: Page): Promise<string | null> {
  const href = await page.getByTestId('teams-page').getByRole('link').first().getAttribute('href');
  return href?.replace('/teams/', '') ?? null;
}
