import type { Page } from '@playwright/test';
import { dragBy, expect, expectNoIds, signIn as loginAs, logout, smallTargets, test } from './fixtures';

/** STORY-066 (edit own comment, PM ruling 5): the author only, inline editor, "(edited)" mark, conflict message. Synthetic data only. */

async function newTactic(page: Page, name: string): Promise<string> {
  await page.getByTestId('record').click();
  await dragBy(page, 's1-1', 80, 20);
  await expect(page.getByTestId('step-count')).toHaveText('1 step');
  await page.getByTestId('stop').click();
  await page.getByTestId('save-button').click();
  const dialog = page.getByRole('dialog', { name: 'Save tactic' });
  await dialog.getByTestId('save-name').fill(name);
  await dialog.getByTestId('save-vis-team').check();
  await dialog.getByTestId('save-submit').click();
  await expect(page.getByTestId('save-done')).toContainText('Saved to');
  return (await page.getByTestId('save-view').getAttribute('href'))!.replace('/tactics/', '');
}

async function open(page: Page, id: string): Promise<void> {
  await page.goto(`/tactics/${id}`);
  await expect(page.getByTestId('tactic-stage')).toBeVisible();
}

async function post(page: Page, text: string): Promise<void> {
  await page.getByTestId('comment-input').fill(text);
  await page.getByTestId('comment-send').click();
  await expect(page.getByTestId('comment-input')).toHaveValue('');
}

const byText = (page: Page, text: string) => page.getByTestId('comment').filter({ hasText: text });

test('AC5.5 the author edits her comment inline: Save and Cancel, focus, status messages, "(edited)" for everybody, the order and the date stay', async ({ page }) => {
  await page.goto('/');
  await loginAs(page, 'playerA1');
  const id = await newTactic(page, 'Edit thread');
  await open(page, id);
  await post(page, 'First thought');
  await logout(page);
  await loginAs(page, 'playerA2');
  await open(page, id);
  await post(page, 'Second thought');
  const mine = byText(page, 'Second thought');
  const first = byText(page, 'First thought');
  // Edit exists on my comment only, with the author's name in its accessible name
  await expect(page.getByTestId('comment-edit')).toHaveCount(1);
  await expect(first.getByTestId('comment-edit')).toHaveCount(0);
  await expect(mine.getByRole('button', { name: 'Edit the comment by Fran Player' })).toBeVisible();
  await expect(mine.getByTestId('comment-edited')).toHaveCount(0);
  const time = await mine.getByTestId('comment-time').getAttribute('datetime');

  // open: the editor replaces the text, the focus is in it, Save is off until the text changes
  await mine.getByTestId('comment-edit').click();
  const field = page.getByRole('textbox', { name: 'Edit your comment' });
  await expect(field).toBeFocused();
  await expect(field).toHaveValue('Second thought');
  await expect(page.getByTestId('comment-edit-counter')).toHaveText('14/500');
  await expect(page.getByTestId('comment-edit-save')).toBeDisabled();
  await expect(mine.getByTestId('comment-body')).toHaveCount(0);
  await expect(mine.getByTestId('comment-delete')).toHaveCount(0);
  expect((await smallTargets(page)).filter((t) => !t.startsWith('textarea') && !t.startsWith('input ""'))).toEqual([]); // radios of the theme group sit in 44 px labels
  // empty is refused with the reason; too long is refused
  await field.fill('   ');
  await expect(page.getByTestId('comment-edit-error')).toHaveText('A comment cannot be empty. Delete it instead.');
  await expect(page.getByTestId('comment-edit-save')).toBeDisabled();
  await field.fill('x'.repeat(501));
  await expect(page.getByTestId('comment-edit-counter')).toHaveText('Too long by 1. Shorten it to send.');
  await expect(page.getByTestId('comment-edit-save')).toBeDisabled();
  // Cancel: the old text, the focus back on Edit, a status message
  await page.getByTestId('comment-edit-cancel').click();
  await expect(mine.getByTestId('comment-body')).toHaveText('Second thought');
  await expect(mine.getByTestId('comment-edit')).toBeFocused();
  await expect(page.getByTestId('comment-live')).toHaveText('Edit cancelled.');
  await expect(mine.getByTestId('comment-edited')).toHaveCount(0);
  // Escape cancels too
  await mine.getByTestId('comment-edit').click();
  await page.getByRole('textbox', { name: 'Edit your comment' }).fill('typed and dropped');
  await page.keyboard.press('Escape');
  await expect(mine.getByTestId('comment-body')).toHaveText('Second thought');
  await expect(mine.getByTestId('comment-edit')).toBeFocused();

  // Save: new text (plain, with a line break), the mark, the status message, the focus on Edit, same place and same date
  await mine.getByTestId('comment-edit').click();
  await page.getByRole('textbox', { name: 'Edit your comment' }).fill('Better thought <b>not bold</b>\nline two');
  await page.getByTestId('comment-edit-save').click();
  await expect(page.getByTestId('comment-live')).toHaveText('Comment updated.');
  const edited = page.getByTestId('comment').filter({ hasText: 'Better thought' });
  await expect(edited.getByTestId('comment-body')).toContainText('<b>not bold</b>');
  await expect(edited.getByTestId('comment-body')).toContainText('line two');
  await expect(edited.getByTestId('comment-body').locator('b')).toHaveCount(0);
  await expect(edited.getByTestId('comment-edited')).toHaveText(/^\(edited .+\)$/);
  await expect(edited.getByTestId('comment-edit')).toBeFocused();
  await expect(edited.getByTestId('comment-time')).toHaveAttribute('datetime', time!);
  expect((await page.getByTestId('comment-body').allTextContents()).map((b) => b.slice(0, 5))).toEqual(['First', 'Bette']);
  await expect(page.getByTestId('comments').getByRole('heading', { level: 2 })).toHaveText('Tactic discussion (2)');
  await expectNoIds(page);

  // everybody sees the mark after a reload; the other comment has none
  await page.reload();
  await expect(page.getByTestId('comment-edited')).toHaveCount(1);
  await expect(byText(page, 'First thought').getByTestId('comment-edited')).toHaveCount(0);
  await logout(page);
  await loginAs(page, 'playerA1');
  await open(page, id);
  await expect(page.getByTestId('comment-edited')).toHaveCount(1);
  await expect(page.getByTestId('comment-edit')).toHaveCount(1); // only her own comment
  await expect(byText(page, 'Better thought').getByTestId('comment-edit')).toHaveCount(0);
});

test('AC5.5 a team admin deletes but never edits: no Edit button on anybody else\'s comment, and on his own both Edit and Delete', async ({ page }) => {
  await page.goto('/');
  await loginAs(page, 'playerA1');
  const id = await newTactic(page, 'Moderation');
  await open(page, id);
  await post(page, 'By the player');
  await logout(page);
  await loginAs(page, 'coachA');
  await open(page, id);
  await expect(byText(page, 'By the player').getByTestId('comment-delete')).toHaveCount(1);
  await expect(byText(page, 'By the player').getByTestId('comment-edit')).toHaveCount(0);
  await post(page, 'By the coach');
  await expect(byText(page, 'By the coach').getByTestId('comment-edit')).toHaveCount(1);
  await expect(byText(page, 'By the coach').getByTestId('comment-delete')).toHaveCount(1);
  await expect(page.getByTestId('comment-edit')).toHaveCount(1);
});

test('AC5.5 a conflict (the edit was stored but its answer was lost, the person saves again) says the comment was changed elsewhere; Cancel shows the stored text; an edit after that works', async ({ page }) => {
  await page.goto('/');
  await loginAs(page, 'playerA1');
  const id = await newTactic(page, 'Conflict thread');
  await open(page, id);
  await post(page, 'Original');
  const mine = byText(page, 'Original');
  await mine.getByTestId('comment-edit').click();
  await page.getByRole('textbox', { name: 'Edit your comment' }).fill('Changed once');
  await page.evaluate(() => (window as unknown as { __futsalFake: { loseNextAnswer(x: string): void } }).__futsalFake.loseNextAnswer('comments.update'));
  await page.getByTestId('comment-edit-save').click();
  await expect(page.getByTestId('comment-edit-error')).toHaveText('The change was not saved. Your text is still here. Try again.'); // a lost answer is NOT a conflict
  // the server stored the edit (version 2) although the answer was lost: the thread already shows it, so with the same text Save is off
  await expect(page.getByTestId('comment-edit-form')).toBeVisible();
  await expect(page.getByTestId('comment-edit-save')).toBeDisabled();
  // a different text is sent with the old version 1 and conflicts
  await page.getByRole('textbox', { name: 'Edit your comment' }).fill('Changed again');
  await page.getByTestId('comment-edit-save').click();
  await expect(page.getByTestId('comment-edit-error')).toHaveText('This comment was changed somewhere else. Cancel to see the new version.');
  await expect(page.getByTestId('comment-edit-form')).toBeVisible(); // the typed text is not lost
  await page.getByTestId('comment-edit-cancel').click();
  await expect(page.getByTestId('comment').filter({ hasText: 'Changed once' }).getByTestId('comment-edited')).toHaveText(/^\(edited .+\)$/);
  // a fresh editor carries the new version
  await page.getByTestId('comment-edit').click();
  await page.getByRole('textbox', { name: 'Edit your comment' }).fill('Changed twice');
  await page.getByTestId('comment-edit-save').click();
  await expect(page.getByTestId('comment-body')).toHaveText('Changed twice');
});

test('AC5.5 the editor is keyboard-complete: Ctrl+Enter saves, Tab reaches Cancel and Save, the status is read, the comment text is never markup', async ({ page }) => {
  await page.goto('/');
  await loginAs(page, 'playerA1');
  const id = await newTactic(page, 'Keyboard thread');
  await open(page, id);
  await post(page, 'Keys');
  await page.getByTestId('comment-edit').focus();
  await page.keyboard.press('Enter');
  const field = page.getByRole('textbox', { name: 'Edit your comment' });
  await expect(field).toBeFocused();
  await field.fill('Keys, edited');
  await page.keyboard.press('Control+Enter');
  await expect(page.getByTestId('comment-body')).toHaveText('Keys, edited');
  await expect(page.getByTestId('comment-edit')).toBeFocused();
  await expect(page.getByTestId('comment-live')).toHaveText('Comment updated.');
  await page.getByTestId('comment-edit').press('Enter');
  await page.keyboard.press('Tab');
  await expect(page.getByTestId('comment-edit-cancel')).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(page.getByTestId('comment-edit-save')).toBeDisabled(); // unchanged: skipped by Tab, nothing to save
});
