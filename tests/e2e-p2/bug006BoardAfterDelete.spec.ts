import type { Page } from '@playwright/test';
import { dragBy, expect, goInApp, logout, menuGo, openTeam, signedInMarker, signIn as loginAs, test } from './fixtures';

/**
 * BUG-006: a recording saved as a tactic stays on the board after that tactic is deleted, with the blue "Saved" button. When the board still
 * holds exactly the saved recording, the delete now leaves a clean board (no question); a changed board is never touched; no request is added.
 */
const FALCONS = 'Synthetic Falcons';

async function record(page: Page, steps = 3): Promise<void> {
  await page.getByTestId('record').click();
  const moves: [string, number, number][] = [['s1-1', 80, 20], ['s2-1', -70, 30], ['s1-2', 60, -40]];
  for (let i = 0; i < steps; i++) await dragBy(page, moves[i]![0], moves[i]![1], moves[i]![2]);
  await page.getByTestId('stop').click();
}

/** Save the finished recording from the Save button; returns the new tactic's id. */
async function save(page: Page, visibility: 'private' | 'team' = 'private'): Promise<string> {
  await page.getByTestId('save-button').click();
  const dialog = page.getByTestId('save-dialog');
  await dialog.getByTestId(visibility === 'private' ? 'save-vis-private' : 'save-vis-team').check();
  await dialog.getByTestId('save-submit').click();
  await expect(page.getByTestId('save-done')).toBeVisible();
  const href = await page.getByTestId('save-view').getAttribute('href');
  return href!.replace('/tactics/', '');
}

const board = (page: Page) => page.evaluate(() => localStorage.getItem('futsal.board'));

/** Delete a tactic from its own page (where both lists lead), confirm, and come back to the board through the menu. */
async function deleteTactic(page: Page, id: string): Promise<void> {
  await goInApp(page, `/tactics/${id}`);
  await page.getByTestId('tactic-delete').click();
  await page.getByTestId('delete-dialog-confirm').click();
  await expect(page.getByTestId('library-list').or(page.getByTestId('library-empty'))).toBeVisible();
}

async function expectClean(page: Page, pristine: string | null): Promise<void> {
  await expect(page.getByTestId('board')).toBeVisible();
  await expect(page.getByTestId('save-button')).toHaveCount(0);
  await expect(page.getByTestId('discard')).toHaveCount(0);
  await expect(page.getByTestId('step-count')).toHaveCount(0);
  await expect(page.getByTestId('record')).toBeEnabled();
  expect(await board(page)).toBe(pristine); // both views at their initial layout: the stored board is the one of a fresh start
  expect(await page.evaluate(() => sessionStorage.getItem('futsal.saved'))).toBeNull();
}

test('TC-BUG-006-01 AC1 AC2 a draft saved and deleted from My tactics: the board is clean when opened, and after a reload; the look (colour, number, name) stays', async ({ page }) => {
  await page.goto('/');
  await loginAs(page, 'coachA');
  // A look of the person's own: a colour for side 1, a number and a name for one piece. Discard plus Reset keep these, so the delete does too.
  await menuGo(page, 'Settings');
  await page.locator('[data-swatches="side1"] [data-hex="#2E9E4F"]').click();
  await page.keyboard.press('Escape');
  const piece = (await page.locator('[data-piece="s1-2"]').boundingBox())!;
  await page.mouse.click(piece.x + piece.width / 2, piece.y + piece.height / 2);
  await page.getByTestId('piece-number').fill('9');
  await page.getByTestId('piece-name').fill('Synthetic Nine');
  await page.getByTestId('piece-done').click();
  const pristine = await board(page); // the board at its starting layout with this look
  expect(JSON.parse(pristine!)).toMatchObject({ board: { look: { colors: { side1: '#2E9E4F' } } } });
  await record(page);
  await expect(page.getByTestId('step-count')).toHaveText('3 steps');
  const id = await save(page);
  await expect(page.getByTestId('save-button')).toHaveText('Saved');
  await menuGo(page, 'My tactics');
  await page.getByTestId('library-list').getByRole('link').first().click();
  await page.getByTestId('tactic-delete').click();
  await page.getByTestId('delete-dialog-confirm').click();
  await expect(page.getByTestId('library-empty')).toBeVisible();
  expect(id).toBeTruthy();
  await menuGo(page, 'Tactic board');
  await expectClean(page, pristine);
  expect(await page.locator('[data-piece="s1-2"] text').first().textContent()).toBe('9');
  await page.reload();
  await expectClean(page, pristine);
});

test('TC-BUG-006-02 AC3 a shared tactic deleted on the Team tactics path gives the same clean board', async ({ page }) => {
  await page.goto('/');
  await loginAs(page, 'coachA');
  const pristine = await board(page);
  await record(page);
  await save(page, 'team');
  await menuGo(page, 'Team tactics');
  await page.getByTestId('library-list').getByRole('link').first().click();
  await page.getByTestId('tactic-delete').click();
  await page.getByTestId('delete-dialog-confirm').click();
  await expect(page.getByTestId('library-empty')).toBeVisible();
  await menuGo(page, 'Tactic board');
  await expectClean(page, pristine);
});

test('TC-BUG-006-03 AC4 a board that holds a newer recording is not touched by deleting the older saved tactic', async ({ page }) => {
  await page.goto('/');
  await loginAs(page, 'coachA');
  await record(page, 2);
  const id = await save(page);
  await page.getByTestId('discard').click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Discard', exact: true }).click();
  await record(page, 1);
  await expect(page.getByTestId('step-count')).toHaveText('1 step');
  const before = await board(page);
  await deleteTactic(page, id);
  await menuGo(page, 'Tactic board');
  await expect(page.getByTestId('step-count')).toHaveText('1 step');
  await expect(page.getByTestId('save-button')).toHaveAttribute('data-saved', 'false');
  expect(await board(page)).toBe(before);
});

test('TC-BUG-006-04 AC5 two copies: deleting the first leaves the board, deleting the last copy (the marker\'s) clears it', async ({ page }) => {
  await page.goto('/');
  await loginAs(page, 'coachA');
  const pristine = await board(page);
  await record(page);
  const a = await save(page);
  await page.getByTestId('save-button').click();
  await page.getByTestId('save-again-confirm').click();
  await page.getByTestId('save-dialog').getByTestId('save-name').fill('Second copy');
  await page.getByTestId('save-dialog').getByTestId('save-submit').click();
  await expect(page.getByTestId('save-view')).not.toHaveAttribute('href', `/tactics/${a}`); // the snackbar now names the second copy
  const b = (await page.getByTestId('save-view').getAttribute('href'))!.replace('/tactics/', '');
  expect(b).not.toBe(a);
  await deleteTactic(page, a);
  await menuGo(page, 'Tactic board');
  await expect(page.getByTestId('save-button')).toHaveText('Saved');
  await expect(page.getByTestId('step-count')).toHaveText('3 steps');
  await deleteTactic(page, b);
  await menuGo(page, 'Tactic board');
  await expectClean(page, pristine);
});

for (const lang of ['ru', 'uk'] as const) {
  test(`TC-BUG-006-05 AC6 AC7 ${lang} at 360x640: a visit to Team and a reload keep the recording and "Saved"; a delete then Profile then the board is clean at once`, async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 640 });
    await page.goto('/');
    await page.evaluate((l) => localStorage.setItem('futsal.settings', JSON.stringify({ language: l })), lang);
    await page.reload();
    await page.getByTestId('login-button').click();
    await page.getByTestId('persona-coachA').click();
    await expect(signedInMarker(page)).toBeVisible();
    const pristine = await board(page);
    await record(page);
    const first = await save(page);
    await expect(page.getByTestId('save-button')).toHaveAttribute('data-saved', 'true');
    await menuGo(page, 'Team');
    await expect(page.getByTestId('team-page').or(page.getByTestId('teams-page'))).toBeVisible();
    await menuGo(page, 'Tactic board');
    await expect(page.getByTestId('save-button')).toHaveAttribute('data-saved', 'true');
    await page.reload();
    await expect(page.getByTestId('save-button')).toHaveAttribute('data-saved', 'true');
    // Save again (a second copy), delete that one, leave by Profile and open the board.
    await page.getByTestId('save-button').click();
    await page.getByTestId('save-again-confirm').click();
    await page.getByTestId('save-submit').click();
    await expect(page.getByTestId('save-done')).toBeVisible();
    await expect(page.getByTestId('save-view')).not.toHaveAttribute('href', `/tactics/${first}`);
    const id = (await page.getByTestId('save-view').getAttribute('href'))!.replace('/tactics/', '');
    await deleteTactic(page, id);
    await menuGo(page, 'Profile');
    await expect(page.getByTestId('profile-page')).toBeVisible();
    await menuGo(page, 'Tactic board');
    await expectClean(page, pristine);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
  });
}

test('TC-BUG-006-07 AC10 AC9 a guest records, discards, resets and reloads: zero account requests, no marker, as before', async ({ page, requests }) => {
  await page.goto('/');
  await record(page, 2);
  await page.getByTestId('discard').click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Discard', exact: true }).click();
  await page.reload();
  await expect(page.getByTestId('record')).toBeEnabled();
  expect(requests.some((p) => /\/assets\/(boot|fake)-/.test(p))).toBe(false);
  expect(await page.evaluate(() => [sessionStorage.getItem('futsal.saved'), sessionStorage.getItem('futsal.saved.tactic')])).toEqual([null, null]);
});

test('TC-BUG-006-08 a deleted team or a left team clears the board the same way (same tab)', async ({ page }) => {
  await page.goto('/');
  await loginAs(page, 'playerA1');
  const pristine = await board(page);
  await record(page);
  await save(page);
  await openTeam(page, FALCONS);
  await page.getByTestId('leave-team').click();
  await page.getByTestId('leave-dialog-confirm').click();
  await menuGo(page, 'Tactic board');
  await expectClean(page, pristine);
});

test('TC-BUG-006-09 AC9 after logout no tactic or team id of the person is left in the tab, and a guest board reads none (the fake world of the test build is not the app\'s)', async ({ page }) => {
  await page.goto('/');
  await loginAs(page, 'coachA');
  await record(page);
  await save(page);
  expect(await page.evaluate(() => sessionStorage.getItem('futsal.saved.tactic'))).toMatch(/tac_/);
  await logout(page);
  expect(await page.evaluate(() => sessionStorage.getItem('futsal.saved.tactic'))).toBeNull();
  expect(await page.evaluate(() => Object.entries(sessionStorage).some(([k, v]) => !k.startsWith('futsal.fake') && /tac_|tm_/.test(v)))).toBe(false);
});
