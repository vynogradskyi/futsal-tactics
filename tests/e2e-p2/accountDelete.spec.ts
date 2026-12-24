import type { Page } from '@playwright/test';
import { dragBy, expect, expectNoIds, freshLinkPath, menuGo, openLinkAs, openTeam, signIn as loginAs, logout, test } from './fixtures';

/**
 * "Delete my account" (STORY-043, 080, 081; PM ruling 2, AC2.1 to AC2.8). Synthetic people of the fake build only. The fake world lives in this tab's
 * `sessionStorage` (read directly where a test needs to prove that something is gone from the store).
 */
const FALCONS = 'Synthetic Falcons';
const WORLD = 'futsal.fake.world';

async function newTactic(page: Page, name: string, visibility: 'private' | 'team'): Promise<string> {
  await page.getByTestId('record').click();
  await dragBy(page, 's1-1', 80, 20);
  await expect(page.getByTestId('step-count')).toHaveText('1 step');
  await page.getByTestId('stop').click();
  await page.getByTestId('save-button').click();
  const dialog = page.getByRole('dialog', { name: 'Save tactic' });
  await dialog.getByTestId('save-name').fill(name);
  await dialog.getByTestId(visibility === 'private' ? 'save-vis-private' : 'save-vis-team').check();
  await dialog.getByTestId('save-submit').click();
  await expect(page.getByTestId('save-done')).toContainText('Saved to');
  return (await page.getByTestId('save-view').getAttribute('href'))!.replace('/tactics/', '');
}

async function freshBoard(page: Page): Promise<void> {
  await page.goto('/');
  await page.getByTestId('discard').click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Discard', exact: true }).click();
}

async function comment(page: Page, id: string, text: string): Promise<void> {
  await page.goto(`/tactics/${id}`);
  await expect(page.getByTestId('tactic-stage')).toBeVisible();
  await page.getByTestId('comment-input').fill(text);
  await page.getByTestId('comment-send').click();
  await expect(page.getByTestId('comment-input')).toHaveValue('');
}

async function openDialog(page: Page) {
  await menuGo(page, 'Profile');
  await expect(page.getByTestId('profile-page')).toBeVisible();
  await page.getByTestId('delete-account-open').click();
  const dialog = page.getByRole('dialog', { name: 'Delete your account?' });
  await expect(dialog).toBeVisible();
  return dialog;
}

const confirm = async (page: Page, box = false): Promise<void> => {
  if (box) await page.getByLabel('Also delete my shared tactics and comments').check();
  await page.getByLabel('Type DELETE in capital Latin letters to confirm').fill('DELETE');
  await page.getByTestId('delete-account-confirm').click();
};

async function storedTactics(page: Page): Promise<Record<string, unknown>[]> {
  return page.evaluate((key) => {
    const world = JSON.parse(sessionStorage.getItem(key) ?? '{}') as Record<string, Record<string, unknown>>;
    return Object.entries(world).filter(([k]) => /\/teams\/[^/]+\/tactics\/[^/]+$/.test(k)).map(([, v]) => v);
  }, WORLD);
}

const loseNext = (page: Page, what: string) =>
  page.evaluate((w) => (window as unknown as { __futsalFake: { loseNextAnswer(x: string): void } }).__futsalFake.loseNextAnswer(w), what);

test('AC2.1 the dialog: the text, the box is off, Delete stays disabled until exactly DELETE is typed, Cancel and Escape return the focus', async ({ page }) => {
  await page.goto('/');
  await loginAs(page, 'playerA1');
  const dialog = await openDialog(page);
  await expect(dialog).toHaveAttribute('aria-modal', 'true');
  await expect(dialog).toContainText('Former member');
  const box = page.getByLabel('Also delete my shared tactics and comments');
  await expect(box).not.toBeChecked();
  const confirmButton = page.getByRole('button', { name: 'Delete account permanently' });
  await expect(confirmButton).toBeDisabled();
  const field = page.getByLabel('Type DELETE in capital Latin letters to confirm');
  for (const wrong of ['delete', 'Delete', 'DELETE ', ' DELETE', 'DELET']) {
    await field.fill(wrong);
    await expect(confirmButton, `"${wrong}" keeps it disabled`).toBeDisabled();
  }
  await field.fill('DELETE');
  await expect(confirmButton).toBeEnabled();
  await field.fill('');
  await expect(confirmButton).toBeDisabled();
  await expectNoIds(page);

  // Cancel returns the focus to the opener, nothing is deleted
  await page.getByTestId('delete-account-cancel').click();
  await expect(dialog).toHaveCount(0);
  await expect(page.getByTestId('delete-account-open')).toBeFocused();
  // Escape does the same
  await page.getByTestId('delete-account-open').click();
  await expect(dialog).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
  await expect(page.getByTestId('delete-account-open')).toBeFocused();
  await expect(page.getByTestId('account-button')).toBeVisible(); // still signed in
});

test('AC2.1 AC2.8 accessibility: a named modal dialog, focus goes in and stays in, labelled fields, live regions for errors and progress', async ({ page }) => {
  await page.goto('/');
  await loginAs(page, 'playerA1');
  const dialog = await openDialog(page);
  const inside = () => page.evaluate(() => !!document.activeElement?.closest('[role="dialog"]'));
  expect(await inside()).toBe(true);
  for (let i = 0; i < 12; i++) {
    await page.keyboard.press('Tab');
    expect(await inside(), `Tab ${i + 1}`).toBe(true);
  }
  for (let i = 0; i < 12; i++) {
    await page.keyboard.press('Shift+Tab');
    expect(await inside(), `Shift+Tab ${i + 1}`).toBe(true);
  }
  await expect(page.locator('#root')).toHaveAttribute('inert', '');
  await expect(dialog.getByRole('alert')).toHaveCount(1);
  await expect(dialog.getByRole('status')).toHaveCount(1);
  await expect(dialog.getByRole('checkbox', { name: 'Also delete my shared tactics and comments' })).toBeVisible();
  await expect(dialog.getByRole('textbox', { name: 'Type DELETE in capital Latin letters to confirm' })).toBeVisible();
  await expect(page.getByTestId('delete-account-open')).toHaveClass(/danger-outline/); // destructive styling; the filled red button is only the final confirm
  await expect(page.getByTestId('delete-account-confirm')).toHaveClass(/danger/);
});

test('AC2.4 the only team admin is refused with the team named, nothing is deleted; the last Admin is refused too', async ({ page }) => {
  await page.goto('/');
  await loginAs(page, 'coachA');
  await openDialog(page);
  await confirm(page);
  const error = page.getByTestId('delete-account-error');
  await expect(error).toHaveText(`You are the only team admin of ${FALCONS}. Make someone else team admin first, or delete the team.`);
  await expect(error).toHaveAttribute('role', 'alert');
  await expect(page.getByRole('dialog', { name: 'Delete your account?' })).toBeVisible();
  await expect(page.getByTestId('delete-account-confirm')).toBeEnabled();
  await expectNoIds(page);
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('account-button')).toBeVisible();
  // nothing was deleted: he is still a team admin of the team
  await openTeam(page, FALCONS);
  await expect(page.getByTestId('my-role')).toBeVisible();
  await logout(page);
  await loginAs(page, 'coachA'); // the same account logs in again

  await logout(page);
  await loginAs(page, 'admin');
  await openDialog(page);
  await confirm(page);
  await expect(page.getByTestId('delete-account-error')).toContainText('last platform Admin');
  await expect(page.getByRole('dialog', { name: 'Delete your account?' })).toBeVisible();
});

test('AC2.3 AC2.6 without the box: the session ends, the board is kept, the confirmation shows, he cannot come back without an invitation, shared content stays as "Former member"', async ({ page }) => {
  await page.goto('/');
  await loginAs(page, 'playerA1');
  await newTactic(page, 'Eli private draft', 'private');
  await freshBoard(page);
  const shared = await newTactic(page, 'Eli shared plan', 'team');
  await comment(page, shared, 'Eli remark');
  await page.goto('/');
  await expect(page.getByTestId('step-count')).toHaveText('1 step');
  const guestKeys = (): Promise<string | null> => page.evaluate(() => localStorage.getItem('futsal.board'));
  const before = await guestKeys();
  expect(before).toContain('"mode":"review"');
  expect(await storedTactics(page)).toHaveLength(2);

  await openDialog(page);
  await confirm(page);
  await expect(page.getByTestId('login-button')).toBeVisible();
  expect(new URL(page.url()).pathname).toBe('/');
  const done = page.getByTestId('account-deleted');
  await expect(done).toHaveText(/Your account was deleted\./);
  await expect(done.getByRole('status')).toBeVisible();
  await expect(page.getByTestId('step-count')).toHaveText('1 step'); // the guest board is untouched
  expect(await guestKeys()).toEqual(before); // what the guest board stored is byte for byte the same
  const left = await storedTactics(page);
  expect(left).toHaveLength(1); // the draft is gone
  expect(left[0]).toMatchObject({ title: 'Eli shared plan', authorUid: null });
  expect(await page.evaluate((k) => sessionStorage.getItem(k) ?? '', WORLD)).not.toContain('Eli Player'); // no name left in the store
  await expect(page.locator('body')).not.toContainText('Eli Player');

  // he cannot log in again without an invitation: no account is created
  await page.getByTestId('login-button').click();
  await page.getByTestId('persona-playerA1').click();
  await expect(page.getByRole('heading', { name: 'You are not invited yet' })).toBeVisible();
  await page.keyboard.press('Escape');

  // the others see his shared tactic and comment as "Former member"
  await page.goto('/');
  await loginAs(page, 'playerA2');
  await page.goto(`/tactics/${shared}`);
  await expect(page.getByTestId('tactic-former')).toBeVisible();
  await expect(page.getByTestId('comment-author')).toHaveText('Former member');
  await expect(page.getByTestId('comment-body')).toHaveText('Eli remark');
  await expect(page.locator('body')).not.toContainText('Eli Player');
  await logout(page);

  // with a new invitation the same person is a NEW account and gets nothing back
  await loginAs(page, 'coachA');
  await openTeam(page, FALCONS);
  await page.getByTestId('invite-create').click();
  const link = await freshLinkPath(page);
  await logout(page);
  await openLinkAs(page, link, 'playerA1');
  await page.getByTestId('join-accept').click();
  await expect(page.getByTestId('my-role')).toHaveText('You: Player');
  await page.goto(`/tactics/${shared}`);
  await expect(page.getByTestId('tactic-former')).toBeVisible();
  await expect(page.getByTestId('tactic-edit')).toHaveCount(0);
  await expect(page.getByTestId('comment-delete')).toHaveCount(0);
});

test('AC2.3 AC2.6 with the box: his shared tactics and his comments under others\' tactics are gone', async ({ page }) => {
  await page.goto('/');
  await loginAs(page, 'playerA2');
  const fran = await newTactic(page, 'Fran plan', 'team');
  await logout(page);
  await loginAs(page, 'playerA1');
  await freshBoard(page);
  const eli = await newTactic(page, 'Eli shared plan', 'team');
  await comment(page, fran, 'Eli under Fran');
  await comment(page, eli, 'Eli under his own');
  await page.goto('/');
  await openDialog(page);
  await confirm(page, true);
  await expect(page.getByTestId('login-button')).toBeVisible();
  await expect(page.getByTestId('account-deleted')).toBeVisible();
  const left = await storedTactics(page);
  expect(left.map((t) => t['title'])).toEqual(['Fran plan']);
  expect(await page.evaluate((k) => sessionStorage.getItem(k) ?? '', WORLD)).not.toContain('Eli under');

  await loginAs(page, 'playerA2');
  await page.goto(`/tactics/${fran}`);
  await expect(page.getByTestId('tactic-stage')).toBeVisible();
  await expect(page.getByTestId('comment')).toHaveCount(0);
  await expect(page.getByRole('heading', { level: 2, name: 'Tactic discussion (0)' })).toBeVisible(); // the counter is consistent
  await page.goto(`/tactics/${eli}`);
  await expect(page.getByTestId('tactic-stage')).toHaveCount(0);
  await expect(page.getByTestId('not-found').or(page.getByTestId('tactic-gone')).or(page.getByText(/not found|no longer|gone/i)).first()).toBeVisible();
});

test('AC2.7 a repeat after a lost answer finishes the job', async ({ page }) => {
  await page.goto('/');
  await loginAs(page, 'playerA1');
  await newTactic(page, 'Eli shared plan', 'team');
  await page.goto('/');
  await openDialog(page);
  await loseNext(page, 'account.delete'); // the server does everything, the answer never arrives
  await confirm(page);
  await expect(page.getByTestId('delete-account-error')).toHaveText('Could not finish. Try again.');
  await expect(page.getByRole('dialog', { name: 'Delete your account?' })).toBeVisible();
  await expect(page.getByTestId('delete-account-confirm')).toBeEnabled();
  await page.getByTestId('delete-account-confirm').click(); // the account is gone already: `revoked` counts as done
  await expect(page.getByTestId('login-button')).toBeVisible();
  await expect(page.getByTestId('account-deleted')).toBeVisible();
  expect(new URL(page.url()).pathname).toBe('/');
});

test('AC2.8 at 360 px the dialog is a bottom sheet, nothing scrolls sideways and the buttons are reachable', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await page.goto('/');
  await loginAs(page, 'playerA1');
  const dialog = await openDialog(page);
  const box = (await dialog.boundingBox())!;
  expect(box.x).toBe(0);
  expect(Math.round(box.width)).toBe(360);
  expect(Math.round(box.y + box.height)).toBe(740); // sits on the bottom edge
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
  // nothing inside the sheet reaches past the right edge of the screen
  expect(await dialog.evaluate((e) => [...e.querySelectorAll('*')].filter((n) => n.getBoundingClientRect().right > 360.5).length)).toBe(0);
  for (const id of ['delete-account-cancel', 'delete-account-confirm']) {
    await page.getByTestId(id).scrollIntoViewIfNeeded();
    const b = (await page.getByTestId(id).boundingBox())!;
    expect(b.x).toBeGreaterThanOrEqual(0);
    expect(b.x + b.width).toBeLessThanOrEqual(360);
    expect(b.y + b.height).toBeLessThanOrEqual(740);
    expect(b.height).toBeGreaterThanOrEqual(44);
  }
  await confirm(page, true);
  await expect(page.getByTestId('login-button')).toBeVisible();
  await expect(page.getByTestId('account-deleted')).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
});

test('review: a dialog open when the session expires keeps the expiry banner in its Tab ring (Shift+Tab from the first control reaches Sign in)', async ({ page }) => {
  await page.goto('/');
  await loginAs(page, 'playerA1');
  const dialog = await openDialog(page);
  await page.evaluate(() => (window as unknown as { __futsalFake: { advanceClock(ms: number): void } }).__futsalFake.advanceClock(9 * 3_600_000));
  await expect(page.getByTestId('session-expired')).toBeVisible();
  await expect(dialog).toBeVisible();
  // walk backwards through the ring: the banner's button is in it
  let reached = false;
  for (let i = 0; i < 12 && !reached; i++) {
    await page.keyboard.press('Shift+Tab');
    reached = await page.getByTestId('session-expired-signin').evaluate((e) => e === document.activeElement);
  }
  expect(reached).toBe(true);
  // and forwards again: the next stop is inside the dialog
  await page.keyboard.press('Tab');
  expect(await dialog.evaluate((d) => d.contains(document.activeElement))).toBe(true);
});
