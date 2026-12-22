import type { Page } from '@playwright/test';
import { dragBy, expect, expectNoIds, signIn as loginAs, logout, openTeam, test } from './fixtures';

const FALCONS = 'Synthetic Falcons';

/** One recorded step, then Stop, then Save to the team as `visibility`. Returns the id of the tactic (from the "View" link). */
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

async function open(page: Page, id: string): Promise<void> {
  await page.goto(`/tactics/${id}`);
  await expect(page.getByTestId('tactic-stage')).toBeVisible();
}

async function post(page: Page, text: string): Promise<void> {
  await page.getByTestId('comment-input').fill(text);
  await page.getByTestId('comment-send').click();
  await expect(page.getByTestId('comment-input')).toHaveValue('');
}

const bodies = (page: Page) => page.getByTestId('comment-body').allTextContents();
const mineByText = (page: Page, text: string) => page.getByTestId('comment').filter({ hasText: text });

test('AC-S064-1, AC-S064-3 members comment on a shared tactic: empty state, 500-character limit, plain text, oldest first with author and time, a message for the screen reader', async ({ page }) => {
  await page.goto('/');
  await loginAs(page, 'playerA1');
  const id = await newTactic(page, 'Press high', 'team');
  await open(page, id);
  const section = page.getByTestId('comments');
  await expect(section.getByRole('heading', { level: 2, name: 'Tactic discussion (0)' })).toBeVisible();
  await expect(section.getByTestId('comments-pill')).toHaveText('Whole tactic');
  await expect(page.getByTestId('comments-empty')).toBeVisible();
  // The one thread belongs to the whole tactic: no comment field among the steps.
  await expect(page.getByTestId('tactic-steps').locator('textarea, [data-testid="comment-input"]')).toHaveCount(0);
  await expect(page.getByTestId('tactic-steps')).toContainText('Comments are written on the whole tactic below');

  const input = page.getByRole('textbox', { name: 'Comment on the whole tactic' });
  const send = page.getByRole('button', { name: 'Send comment to the tactic thread' });
  await expect(send).toBeDisabled();
  await input.fill('x'.repeat(501));
  await expect(page.getByTestId('comment-counter')).toHaveText('Too long by 1. Shorten it to send.');
  await expect(send).toBeDisabled();
  await input.fill('x'.repeat(500));
  await expect(page.getByTestId('comment-counter')).toHaveText('500/500');
  await expect(send).toBeEnabled();
  await input.fill('   ');
  await expect(send).toBeDisabled();

  // Markup, links and script are plain text: nothing becomes an element and nothing is a link.
  await input.fill('First <b>bold</b> https://example.com <script>alert(1)</script>\nsecond line');
  await send.click();
  await expect(page.getByTestId('comment-live')).toHaveText('Comment added.');
  await expect(input).toHaveValue('');
  await expect(input).toBeFocused();
  await expect(section.getByRole('heading', { level: 2, name: 'Tactic discussion (1)' })).toBeVisible();
  const first = page.getByTestId('comment').first();
  await expect(first.getByTestId('comment-author')).toHaveText('Eli Player');
  await expect(first.getByTestId('comment-tactic-author')).toHaveText('tactic author');
  await expect(first.getByTestId('comment-body')).toContainText('<b>bold</b> https://example.com <script>alert(1)</script>');
  await expect(first.getByTestId('comment-body')).toContainText('second line');
  await expect(page.getByTestId('comment-list').locator('a, b, script, img')).toHaveCount(0);
  await expect(first.getByTestId('comment-time')).toHaveAttribute('datetime', /^\d{4}-\d\d-\d\dT/);
  await expect(first.getByTestId('comment-time')).toHaveText(/\d{4}/);

  // A teammate adds a second one; both see both, oldest first.
  await logout(page);
  await loginAs(page, 'playerA2');
  await open(page, id);
  await expect(page.getByTestId('comment')).toHaveCount(1);
  await post(page, 'Second comment');
  await expect(page.getByTestId('comment')).toHaveCount(2);
  expect((await bodies(page))[1]).toBe('Second comment');
  expect((await bodies(page))[0]).toContain('First');
  await expect(page.getByTestId('comment').nth(1).getByTestId('comment-author')).toHaveText('Fran Player');
  await expect(page.getByTestId('comment').nth(1).getByTestId('comment-tactic-author')).toHaveCount(0);
  await post(page, 'Third comment');
  await page.reload();
  await expect(page.getByTestId('comment')).toHaveCount(3);
  expect((await bodies(page)).map((b) => b.slice(0, 5))).toEqual(['First', 'Secon', 'Third']);
  await expectNoIds(page);
});

test('AC-S065-1, AC-S065-2 only the comment author and a team admin delete; the tactic author has no extra right; deleting never changes the tactic', async ({ page }) => {
  await page.goto('/');
  await loginAs(page, 'playerA1');
  const id = await newTactic(page, 'Corner routine', 'team');
  await open(page, id);
  await post(page, 'By Eli, the tactic author');
  await logout(page);
  await loginAs(page, 'playerA2');
  await open(page, id);
  await post(page, 'By Fran');
  const metaBefore = await page.getByTestId('tactic-meta').textContent();
  // Fran: Delete on his own comment only.
  await expect(page.getByTestId('comment-delete')).toHaveCount(1);
  await expect(mineByText(page, 'By Fran').getByRole('button', { name: 'Delete the comment by Fran Player' })).toBeVisible();
  await expect(mineByText(page, 'By Eli').getByTestId('comment-delete')).toHaveCount(0);
  await logout(page);

  // The tactic's author deletes his own comment only, not Fran's: no control, and he has no extra right.
  await loginAs(page, 'playerA1');
  await open(page, id);
  await expect(page.getByTestId('comment-delete')).toHaveCount(1);
  await expect(mineByText(page, 'By Fran').getByTestId('comment-delete')).toHaveCount(0);
  await expect(mineByText(page, 'By Eli').getByTestId('comment-delete')).toHaveCount(1);
  await logout(page);

  // A team admin of the team deletes anyone's. Cancel keeps the comment; the confirmation names what goes.
  await loginAs(page, 'coachA');
  await open(page, id);
  await expect(page.getByTestId('comment-delete')).toHaveCount(2);
  for (const id of ['comment-delete', 'comment-send', 'comment-input']) {
    for (const el of await page.getByTestId(id).all()) expect((await el.boundingBox())!.height, id).toBeGreaterThanOrEqual(44);
  }
  await mineByText(page, 'By Fran').getByTestId('comment-delete').click();
  const dialog = page.getByRole('dialog', { name: 'Delete this comment?' });
  await expect(dialog).toContainText('It disappears for everyone in Synthetic Falcons. This cannot be undone.');
  await expect(dialog).toContainText('By Fran');
  await dialog.getByTestId('comment-delete-dialog-cancel').click();
  await expect(dialog).toHaveCount(0);
  await expect(mineByText(page, 'By Fran')).toHaveCount(1);
  await mineByText(page, 'By Fran').getByTestId('comment-delete').click();
  await dialog.getByTestId('comment-delete-dialog-confirm').click();
  await expect(dialog).toHaveCount(0);
  await expect(mineByText(page, 'By Fran')).toHaveCount(0);
  await expect(page.getByTestId('comment')).toHaveCount(1);
  // Focus stays in the thread (its heading), not lost to the page top or the account button; the change is announced.
  await expect(page.getByRole('heading', { level: 2, name: 'Tactic discussion (1)' })).toBeFocused();
  await expect(page.getByTestId('comment-live')).toHaveText('Comment deleted.');
  // The tactic is untouched: same visibility, same meta line, same steps.
  await expect(page.getByTestId('tactic-visibility')).toHaveText('Shared');
  await expect(page.getByTestId('tactic-meta')).toHaveText(metaBefore!);
  await expect(page.getByTestId('tactic-steps').locator('li')).toHaveCount(1);
  // Gone for everyone: Fran no longer sees it.
  await logout(page);
  await loginAs(page, 'playerA2');
  await open(page, id);
  await expect(page.getByTestId('comment')).toHaveCount(1);
  await expect(page.getByTestId('comments-empty')).toHaveCount(0);
  // A person of another team has nothing.
  await logout(page);
  await loginAs(page, 'playerB1');
  await page.goto(`/tactics/${id}`);
  await expect(page.getByTestId('not-found')).toBeVisible();
  await expect(page.getByTestId('comments')).toHaveCount(0);
});

test('AC-S064-2, AC-S065-4 a draft has no comment section; making a shared tactic private hides its thread; sharing it again brings the thread back', async ({ page }) => {
  await page.goto('/');
  await loginAs(page, 'playerA1');
  const draft = await newTactic(page, 'Private idea', 'private');
  await open(page, draft);
  await expect(page.getByTestId('tactic-visibility')).toHaveText('Draft');
  await expect(page.getByTestId('comments')).toHaveCount(0);
  await expect(page.getByTestId('comment-input')).toHaveCount(0);

  await page.goto('/');
  await page.getByTestId('save-button').click(); // the board still holds the recording: save the second tactic as shared
  await page.getByTestId('save-again-confirm').click(); // it is already saved once: the board asks "Save another copy?"
  const dialog = page.getByRole('dialog', { name: 'Save tactic' });
  await dialog.getByTestId('save-name').fill('Shared idea');
  await dialog.getByTestId('save-vis-team').check();
  await dialog.getByTestId('save-submit').click();
  await expect(page.getByTestId('save-done')).toContainText('Saved to');
  const id = (await page.getByTestId('save-view').getAttribute('href'))!.replace('/tactics/', '');
  await open(page, id);
  await post(page, 'Visible while shared');
  await expect(page.getByTestId('comment')).toHaveCount(1);

  await page.getByTestId('tactic-edit').click();
  await page.getByTestId('edit-vis-private').check();
  await page.getByTestId('edit-save').click();
  await expect(page.getByTestId('tactic-visibility')).toHaveText('Draft');
  await expect(page.getByTestId('comments')).toHaveCount(0);
  await expect(page.getByText('Visible while shared')).toHaveCount(0);
  // The team sees nothing of the tactic at all.
  await logout(page);
  await loginAs(page, 'playerA2');
  await page.goto(`/tactics/${id}`);
  await expect(page.getByTestId('not-found')).toBeVisible();
  await expect(page.getByTestId('comments')).toHaveCount(0);
  // Shared again: the thread is back for the team (nothing was deleted).
  await logout(page);
  await loginAs(page, 'playerA1');
  await open(page, id);
  await page.getByTestId('tactic-edit').click();
  await page.getByTestId('edit-vis-team').check();
  await page.getByTestId('edit-save').click();
  await expect(page.getByTestId('tactic-visibility')).toHaveText('Shared');
  await expect(page.getByTestId('comment')).toHaveCount(1);
});

test('AC-S064-5, AC-S065-3 deleting the tactic removes its thread; a removed member\'s comments show "Former member"; no id is in the page', async ({ page }) => {
  await page.goto('/');
  await loginAs(page, 'playerA1');
  const id = await newTactic(page, 'Old plan', 'team');
  await logout(page);
  await loginAs(page, 'playerA2');
  await open(page, id);
  await post(page, 'Fran was here');
  await logout(page);
  await loginAs(page, 'coachA');
  await openTeam(page, FALCONS);
  await page.getByRole('button', { name: 'Remove Fran Player' }).click();
  await page.getByTestId('remove-dialog-confirm').click();
  await expect(page.getByTestId('team-note')).toHaveText('Fran Player was removed.');
  await open(page, id);
  await expect(page.getByTestId('comment-author')).toHaveText('Former member');
  await expect(page.getByTestId('comment-tactic-author')).toHaveCount(0);
  await expect(page.getByTestId('comment-delete')).toHaveCount(1); // the team admin still deletes it
  await expectNoIds(page);
  await logout(page);

  await loginAs(page, 'playerA1');
  await open(page, id);
  await page.getByTestId('tactic-delete').click();
  await page.getByTestId('delete-dialog-confirm').click();
  await expect(page.getByTestId('library-empty')).toBeVisible();
  await page.goto(`/tactics/${id}`);
  await expect(page.getByTestId('not-found')).toBeVisible();
  await expect(page.getByTestId('comments')).toHaveCount(0);
  const left = await page.evaluate(() => Object.keys(JSON.parse(sessionStorage.getItem('futsal.fake.world') ?? '{}') as Record<string, unknown>).filter((k) => /\/comments\//.test(k)));
  expect(left).toEqual([]);
});

test('AC-S055-1, AC-S064-2 the platform Admin sees no comments, no thread and no count', async ({ page }) => {
  await page.goto('/');
  await loginAs(page, 'playerA1');
  const id = await newTactic(page, 'Secret plan', 'team');
  await open(page, id);
  await post(page, 'Only for the team');
  await logout(page);
  await loginAs(page, 'admin');
  await page.goto(`/tactics/${id}`);
  await expect(page.getByRole('dialog', { name: 'No access to team tactics' })).toBeVisible();
  await expect(page.getByTestId('comments')).toHaveCount(0);
  await expect(page.getByTestId('comment-input')).toHaveCount(0);
  await expect(page.locator('body')).not.toContainText('Only for the team');
  await expect(page.locator('body')).not.toContainText('Tactic discussion');
});

test('AC-S102-1 offline the thread stays readable, sending and deleting are off with a reason, and the text is kept', async ({ page, context }) => {
  await page.goto('/');
  await loginAs(page, 'coachA');
  const id = await newTactic(page, 'Offline plan', 'team');
  await open(page, id);
  await post(page, 'Already here');
  await page.getByTestId('comment-input').fill('Typed while offline');
  await context.setOffline(true);
  await expect(page.getByTestId('comment-offline')).toContainText('You are offline');
  await expect(page.getByTestId('comment-send')).toBeDisabled();
  await expect(page.getByTestId('comment-delete')).toBeDisabled();
  await expect(page.getByTestId('comment')).toHaveCount(1);
  await expect(page.getByTestId('comment-input')).toHaveValue('Typed while offline');
  await context.setOffline(false);
  await expect(page.getByTestId('comment-send')).toBeEnabled();
  await page.getByTestId('comment-send').click();
  await expect(page.getByTestId('comment')).toHaveCount(2);
});

test('AC-S064-4 too many comments in a minute: the server refuses with a message, the text stays, nothing is lost', async ({ page }) => {
  await page.goto('/');
  await loginAs(page, 'playerA1');
  const id = await newTactic(page, 'Chatty', 'team');
  await open(page, id);
  const input = page.getByTestId('comment-input');
  for (let i = 0; i < 20; i++) await post(page, `c${i}`);
  await input.fill('one too many');
  await page.getByTestId('comment-send').click();
  await expect(page.getByTestId('comment-error')).toHaveText('You are commenting too fast. Wait a minute and try again.');
  await expect(input).toHaveValue('one too many');
  await expect(page.getByTestId('comment')).toHaveCount(20);
});
