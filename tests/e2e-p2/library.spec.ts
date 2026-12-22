import { readFile } from 'node:fs/promises';
import type { Page } from '@playwright/test';
import { GifReader } from 'omggif';
import { boardFraction, dragBy, expect, expectNoIds, signIn as loginAs, logout, openTeam, test } from './fixtures';

const FALCONS = 'Synthetic Falcons';

/** Open an entry of the account menu by its visible name. */
async function menu(page: Page, name: string): Promise<void> {
  await page.getByTestId('account-button').click();
  await page.getByTestId('account-menu').getByRole('link', { name, exact: true }).click();
}

/** Two steps on the board, then Stop (review). */
async function record(page: Page, steps = 2, pieces: string[] = ['s1-1', 's2-1', 's1-2']): Promise<void> {
  await page.getByTestId('record').click();
  const moves: [number, number][] = [[80, 20], [-70, 30], [60, -40]];
  for (let i = 0; i < steps; i++) await dragBy(page, pieces[i]!, moves[i]![0], moves[i]![1]);
  await expect(page.getByTestId('step-count')).toHaveText(steps === 1 ? '1 step' : `${steps} steps`);
  await page.getByTestId('stop').click();
}

async function relabel(page: Page, id: string, number: string, name: string): Promise<void> {
  const b = (await page.locator(`[data-piece="${id}"]`).boundingBox())!;
  await page.mouse.click(b.x + b.width / 2, b.y + b.height / 2);
  await page.getByTestId('piece-number').fill(number);
  await page.getByTestId('piece-name').fill(name);
  await page.getByTestId('piece-done').click();
}

/** Save the finished recording from the board's Save button. Returns the id of the new tactic (from the "View" link). */
async function save(page: Page, name: string, visibility: 'private' | 'team'): Promise<string> {
  await page.getByTestId('save-button').click();
  const dialog = page.getByRole('dialog', { name: 'Save tactic' });
  await expect(dialog).toBeVisible();
  await dialog.getByTestId('save-name').fill(name);
  await dialog.getByTestId(visibility === 'private' ? 'save-vis-private' : 'save-vis-team').check();
  await dialog.getByTestId('save-submit').click();
  await expect(page.getByTestId('save-done')).toContainText('Saved to');
  const href = await page.getByTestId('save-view').getAttribute('href');
  return href!.replace('/tactics/', '');
}

/** The tactic documents of the fake server, read from the saved world: a check of what was stored, never an input of the app. */
async function stored(page: Page): Promise<Record<string, unknown>[]> {
  return page.evaluate(() => {
    const world = JSON.parse(sessionStorage.getItem('futsal.fake.world') ?? '{}') as Record<string, Record<string, unknown>>;
    return Object.entries(world).filter(([k]) => /\/teams\/[^/]+\/tactics\/[^/]+$/.test(k)).map(([, v]) => v);
  });
}

async function discard(page: Page): Promise<void> {
  await page.getByTestId('discard').click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Discard', exact: true }).click();
}

const tile = (page: Page, title: string) => page.getByTestId('library-list').locator('li', { hasText: title });

test('AC-S057-1..3, AC-S057-5, AC-S058-1 save a draft: the dialog, what is stored, and where it shows', async ({ page }) => {
  await page.goto('/');
  await loginAs(page, 'playerA1');
  await relabel(page, 's1-2', 'A1', 'Secret Name');
  await record(page, 2, ['s1-1', 's1-2']); // the renamed piece moves in the last step, whose title is generated
  await expect(page.getByTestId('step-title')).toHaveValue(/Secret Name/); // the board's generated title DOES carry the name, so storing it would leak it
  await page.getByTestId('save-button').click();
  const dialog = page.getByRole('dialog', { name: 'Save tactic' });
  await expect(dialog).toBeVisible();
  await expect(dialog.getByTestId('save-team')).toHaveText(FALCONS);
  await expect(dialog.getByTestId('save-vis-private')).toBeChecked(); // Draft is the default
  await expect(dialog.getByTestId('save-name')).toHaveValue(/^Tactic \w+ \d+$/);
  await expect(dialog.getByTestId('save-numberless')).toHaveText('1 piece has no number in the saved tactic. Only numbers of 1 to 3 digits are saved.');
  await expect(dialog.getByTestId('thumb')).toBeVisible();
  // An empty name is refused inline and nothing is sent.
  await dialog.getByTestId('save-name').fill('   ');
  await dialog.getByTestId('save-submit').click();
  await expect(dialog.getByTestId('save-name-error')).toHaveText('Give the tactic a name of 1 to 60 characters.');
  await expect(dialog.getByTestId('save-name')).toHaveAttribute('aria-invalid', 'true');
  expect(await stored(page)).toHaveLength(0);
  await dialog.getByTestId('save-name').fill('Corner near post');
  await expect(dialog.getByTestId('save-name-counter')).toHaveText('16/60');
  await dialog.getByTestId('save-submit').dblclick(); // a double press creates exactly one tactic
  await expect(page.getByTestId('save-done')).toContainText('Saved to Synthetic Falcons.');

  const docs = await stored(page);
  expect(docs).toHaveLength(1);
  const json = JSON.stringify(docs[0]);
  expect(docs[0]).toMatchObject({ title: 'Corner near post', visibility: 'private' });
  expect(json).not.toMatch(/"from"|"after"|Secret|theme|pieceStyle|photo|image/i);
  const content = docs[0]!['content'] as { courtType: string; steps: unknown[]; pieces: { id: string; number?: string }[] };
  expect(content.courtType).toBe('full');
  expect(content.steps).toHaveLength(2);
  expect(content.pieces.find((p) => p.id === 's1-2')).not.toHaveProperty('number'); // "A1" is not stripped to "1"
  const titles = (content as unknown as { steps: { title: string }[] }).steps.map((x) => x.title);
  expect(titles).toEqual(['', '']); // a generated title is never stored: it names the piece
  expect(json).not.toContain('Secret');

  // After saving, the recording is saved: leaving does not ask (STORY-030), and the button says so.
  await expect(page.getByTestId('step-count')).toHaveText('2 steps');
  await expect(page.getByTestId('save-button')).toHaveText('Saved');

  await menu(page, 'My tactics');
  await expect(page.getByRole('heading', { level: 1, name: 'My tactics' })).toBeVisible();
  const mine = tile(page, 'Corner near post');
  await expect(mine).toHaveCount(1);
  await expect(mine.getByTestId('tile-visibility')).toHaveText('Draft');
  await expect(mine.getByTestId('thumb')).toBeVisible(); // drawn by the shared renderer
  await expect(page.getByTestId('library-count')).toHaveText('1 tactic');
  await expectNoIds(page);
  await page.getByTestId('tab-team').click();
  await expect(page.getByTestId('library-empty')).toContainText('Nothing shared with Synthetic Falcons yet');

  // Someone else in the same team does not see the draft anywhere: not in the lists, not by its address.
  const id = String(docs[0]!['id']);
  await logout(page);
  await loginAs(page, 'playerA2');
  await menu(page, 'My tactics');
  await expect(page.getByTestId('library-empty')).toContainText('No tactics in Synthetic Falcons yet');
  await page.goto('/tactics/team');
  await expect(page.getByTestId('library-empty')).toBeVisible();
  await page.goto(`/tactics/${id}`);
  await expect(page.getByTestId('not-found')).toBeVisible();
  // ... nor does the team admin.
  await logout(page);
  await loginAs(page, 'coachA');
  await page.goto('/tactics/team');
  await expect(page.getByTestId('library-empty')).toBeVisible();
  await page.goto(`/tactics/${id}`);
  await expect(page.getByTestId('not-found')).toBeVisible();
  await expect(page.getByTestId('tactic-edit')).toHaveCount(0);
});

test('AC-S059-1, AC-S060-1, AC-S060-3 a shared tactic shows in Team tactics with its author; viewers cannot edit or delete it', async ({ page }) => {
  await page.goto('/');
  await loginAs(page, 'playerA1');
  await record(page);
  const id = await save(page, 'Press high', 'team');
  await menu(page, 'My tactics');
  await expect(tile(page, 'Press high').getByTestId('tile-visibility')).toHaveText('Shared');
  await page.getByTestId('tab-team').click();
  await expect(tile(page, 'Press high').getByTestId('tile-author')).toHaveText('By Eli Player');
  await expectNoIds(page);

  await logout(page);
  await loginAs(page, 'playerA2');
  await menu(page, 'Team tactics');
  const row = tile(page, 'Press high');
  await expect(row.getByTestId('tile-author')).toHaveText('By Eli Player');
  await menu(page, 'My tactics');
  await expect(page.getByTestId('library-empty')).toBeVisible(); // not his own
  await page.goto(`/tactics/${id}`);
  await expect(page.getByRole('heading', { level: 1, name: 'Press high' })).toBeVisible();
  await expect(page.getByTestId('tactic-author')).toHaveText('By Eli Player');
  await expect(page.getByTestId('tactic-edit')).toHaveCount(0);
  await expect(page.getByTestId('tactic-delete')).toHaveCount(0);
  await expect(page.getByTestId('tactic-steps').locator('li')).toHaveCount(2);

  // The team admin may not edit it and may not delete it while the author is an active member.
  await logout(page);
  await loginAs(page, 'coachA');
  await page.goto(`/tactics/${id}`);
  await expect(page.getByRole('heading', { level: 1, name: 'Press high' })).toBeVisible();
  await expect(page.getByTestId('tactic-edit')).toHaveCount(0);
  await expect(page.getByTestId('tactic-delete')).toHaveCount(0);

  // A person of another team gets "not found" and nothing else.
  await logout(page);
  await loginAs(page, 'playerB1');
  await page.goto(`/tactics/${id}`);
  await expect(page.getByTestId('not-found')).toBeVisible();
  await expect(page.getByTestId('tactic-stage')).toHaveCount(0);
});

test('AC-S061-4 a team admin deletes a FORMER member\'s tactic after removing him, never edits it; afterwards the link is not found', async ({ page }) => {
  await page.goto('/');
  await loginAs(page, 'playerA2');
  await record(page, 1);
  const id = await save(page, 'Old routine', 'team');
  await logout(page);
  await loginAs(page, 'coachA');
  await openTeam(page, FALCONS);
  await page.getByRole('button', { name: 'Remove Fran Player' }).click();
  await page.getByTestId('remove-dialog-confirm').click();
  await expect(page.getByTestId('team-note')).toHaveText('Fran Player was removed.');
  await menu(page, 'Team tactics');
  await expect(tile(page, 'Old routine').getByTestId('tile-author')).toHaveText('By Former member');
  await tile(page, 'Old routine').getByRole('link').click();
  await expect(page.getByTestId('tactic-author')).toHaveText('By Former member');
  await expect(page.getByTestId('tactic-former')).toBeVisible();
  await expect(page.getByTestId('tactic-edit')).toHaveCount(0);
  await page.getByTestId('tactic-delete').click();
  const dialog = page.getByRole('dialog', { name: 'Delete "Old routine"?' });
  await dialog.getByTestId('delete-dialog-cancel').click();
  await expect(page.getByTestId('tactic-delete')).toBeVisible();
  await page.getByTestId('tactic-delete').click();
  await page.getByTestId('delete-dialog-confirm').click();
  await expect(page.getByRole('heading', { level: 1, name: 'Team tactics' })).toBeVisible();
  await expect(page.getByTestId('library-empty')).toBeVisible();
  await page.goto(`/tactics/${id}`);
  await expect(page.getByTestId('not-found')).toBeVisible();
  expect(await stored(page)).toHaveLength(0);
});

test('AC-S060-1 the detail plays the saved steps: the end of each step is where the recording left the pieces, a half court stays half', async ({ page }) => {
  await page.goto('/');
  await loginAs(page, 'playerA1');
  await record(page);
  const end = { a: await boardFraction(page, 's1-1'), b: await boardFraction(page, 's2-1'), ball: await boardFraction(page, 'ball') };
  const id = await save(page, 'Two moves', 'private');
  await page.goto(`/tactics/${id}`);
  await expect(page.getByTestId('board')).toHaveAttribute('data-view', 'full');
  await expect(page.getByTestId('tactic-steps').locator('li')).toHaveCount(2);
  await expect(page.getByTestId('tactic-steps')).toContainText('Side 1 player 2'); // generated titles are derived again, no name was stored
  await page.getByRole('button', { name: 'Next step' }).click();
  await page.getByRole('button', { name: 'Next step' }).click();
  await expect(page.getByTestId('play-caption-title')).toContainText('Side 2 player 2');
  const a = await boardFraction(page, 's1-1');
  const b = await boardFraction(page, 's2-1');
  const ball = await boardFraction(page, 'ball');
  for (const [got, want] of [[a, end.a], [b, end.b], [ball, end.ball]] as const) {
    expect(got.fx).toBeCloseTo(want.fx, 2);
    expect(got.fy).toBeCloseTo(want.fy, 2);
  }
  // The viewer's theme is the viewer's: changing it here changes the look, never the tactic.
  await page.getByTestId('theme-blue').check();
  await expect(page.getByTestId('tactic-stage')).toHaveAttribute('data-theme', 'blue');
  expect((await stored(page))[0]).not.toHaveProperty('theme');
  expect(JSON.stringify((await stored(page))[0])).not.toContain('blue');

  // A half court tactic reopens as Half (AC-S057-6).
  await page.goto('/');
  await expect(page.getByTestId('board')).toBeVisible();
  await page.getByTestId('discard').click();
  await page.getByRole('alertdialog').getByRole('button').last().click();
  await page.getByTestId('view-half').click();
  await record(page, 1);
  const half = await save(page, 'Half court idea', 'private');
  await page.goto(`/tactics/${half}`);
  await expect(page.getByTestId('board')).toHaveAttribute('data-view', 'half');
});

test('AC-S041-3, AC-S057-2 Save as a guest asks to log in and the Save dialog opens with the board intact; with no team Save explains and nothing is lost', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByTestId('board')).toBeVisible();
  await record(page);
  const board = await page.evaluate(() => localStorage.getItem('futsal.board'));
  await page.getByTestId('save-button').click();
  await expect(page.getByRole('dialog', { name: 'Log in' })).toBeVisible();
  await page.getByTestId('login-close').click(); // cancelled: the board is as it was, no dialog follows
  await expect(page.getByRole('dialog')).toHaveCount(0);
  expect(await page.evaluate(() => localStorage.getItem('futsal.board'))).toBe(board);
  await expect(page.getByTestId('step-count')).toHaveText('2 steps');

  await page.getByTestId('save-button').click();
  await page.getByTestId('persona-playerA1').click();
  await expect(page.getByRole('dialog', { name: 'Save tactic' })).toBeVisible();
  expect(await page.evaluate(() => localStorage.getItem('futsal.board'))).toBe(board);
  await expect(page.getByTestId('step-count')).toHaveText('2 steps');
  await page.getByTestId('save-cancel').click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  expect(await stored(page)).toHaveLength(0); // nothing was sent before the person pressed Save

  // No team (a former member): the board is intact and Save says why it is unavailable.
  await logout(page);
  await page.getByTestId('save-button').click();
  await page.getByTestId('persona-former').click();
  const none = page.getByRole('dialog', { name: 'Saving needs a team' });
  await expect(none).toContainText('Ask a team admin to invite you');
  await none.getByTestId('save-no-team-close').click();
  expect(await page.evaluate(() => localStorage.getItem('futsal.board'))).toBe(board);
  await expect(page.getByTestId('step-count')).toHaveText('2 steps');
});

test('AC-S055-1 the Admin has no tactic entries and the tactic pages say "no access"', async ({ page }) => {
  await page.goto('/');
  await loginAs(page, 'admin');
  await page.getByTestId('account-button').click();
  await expect(page.getByRole('link', { name: 'My tactics' })).toHaveCount(0);
  await expect(page.getByRole('link', { name: 'Team tactics' })).toHaveCount(0);
  await page.keyboard.press('Escape');
  await page.goto('/tactics');
  await expect(page.getByTestId('admin-no-access')).toBeVisible();
  await page.goto('/tactics/tac_doesnotexist');
  await expect(page.getByTestId('admin-no-access')).toBeVisible();
  // Saving: the Admin role has no team content.
  await page.goto('/');
  await record(page, 1);
  await page.getByTestId('save-button').click();
  await expect(page.getByRole('dialog', { name: 'Saving needs a team' })).toContainText('cannot open, save or comment');
});

test('AC-S061-1, AC-S061-2, AC-S061-3 the author renames, changes visibility and step texts, then deletes after a confirmation', async ({ page }) => {
  await page.goto('/');
  await loginAs(page, 'playerA1');
  await record(page);
  const id = await save(page, 'First name', 'team');
  await page.goto(`/tactics/${id}`);
  await page.getByTestId('tactic-edit').click();
  await page.getByTestId('edit-name').fill('Better name');
  await page.getByTestId('edit-step-title-0').fill('Wing run');
  await page.getByTestId('edit-step-desc-0').fill('Go wide');
  await page.getByTestId('edit-vis-private').check();
  await expect(page.getByTestId('edit-to-draft')).toBeVisible();
  await page.getByTestId('edit-save').click();
  await expect(page.getByRole('heading', { level: 1, name: 'Better name' })).toBeVisible();
  await expect(page.getByTestId('tactic-visibility')).toHaveText('Draft');
  await expect(page.getByTestId('tactic-step-0')).toContainText('Wing run');
  await expect(page.getByTestId('tactic-step-0')).toContainText('Go wide');

  // Clearing a title: the dialog says an empty title shows the generated one; after saving the step has the generated caption again.
  await page.getByTestId('tactic-edit').click();
  await expect(page.getByTestId('edit-step-title-hint-0')).toHaveCount(0);
  await page.getByTestId('edit-step-title-0').fill('');
  await expect(page.getByTestId('edit-step-title-hint-0')).toHaveText(/empty title shows the title generated from the moves/);
  await expect(page.getByTestId('edit-step-title-0')).toHaveAccessibleDescription(/generated from the moves/);
  // Text the backend would refuse (an invisible character) is named as such, not reported as "changed somewhere else".
  await page.getByTestId('edit-name').fill('Bad\u200Bname');
  await expect(page.getByTestId('edit-error')).toContainText('characters that cannot be saved');
  await expect(page.getByTestId('edit-save')).toBeDisabled();
  await page.getByTestId('edit-name').fill('Better name');
  await expect(page.getByTestId('edit-error')).toHaveText('');
  await page.getByTestId('edit-save').click();
  await expect(page.getByTestId('tactic-step-0')).toContainText(/Side \d player \d+ moves/);
  await expect(page.getByTestId('tactic-step-0')).not.toContainText('Wing run');
  // Draft again: it is gone for the others at once.
  await logout(page);
  await loginAs(page, 'playerA2');
  await page.goto(`/tactics/${id}`);
  await expect(page.getByTestId('not-found')).toBeVisible();
  await logout(page);
  await loginAs(page, 'playerA1');
  await page.goto(`/tactics/${id}`);
  await page.getByTestId('tactic-delete').click();
  await expect(page.getByRole('dialog', { name: 'Delete "Better name"?' })).toContainText('This draft is deleted for good');
  await page.getByTestId('delete-dialog-confirm').click();
  await expect(page.getByTestId('library-empty')).toBeVisible();
  await page.goto(`/tactics/${id}`);
  await expect(page.getByTestId('not-found')).toBeVisible();
  expect(await stored(page)).toHaveLength(0);
});

test('the theme choice on the detail changes the theme only: other stored settings are re-read, not overwritten', async ({ page }) => {
  await page.goto('/');
  await loginAs(page, 'playerA1');
  await record(page);
  const id = await save(page, 'Theme test', 'private');
  await page.goto(`/tactics/${id}`);
  await expect(page.getByTestId('tactic-stage')).toBeVisible();
  // Another tab changed the labels while this page was open.
  await page.evaluate(() => localStorage.setItem('futsal.settings', JSON.stringify({ theme: 'wood', labels: 'none', pieceStyle: 'discs' })));
  await page.getByTestId('theme-blue').check();
  const now = await page.evaluate(() => JSON.parse(localStorage.getItem('futsal.settings') ?? '{}') as { theme: string; labels: string });
  expect(now).toMatchObject({ theme: 'blue', labels: 'none' });
});

test('AC-S060-1 Download GIF from the detail uses the phase 1 pipeline and produces the same kind of file', async ({ page }, info) => {
  await page.goto('/');
  await loginAs(page, 'playerA1');
  await record(page);
  const id = await save(page, 'GIF me', 'private');
  await page.goto(`/tactics/${id}`);
  await page.getByTestId('gif-button').click();
  await expect(page.getByTestId('gif-dialog')).toBeVisible();
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByTestId('gif-save').click({ timeout: 60_000 })]);
  expect(download.suggestedFilename()).toBe('tactic.gif');
  const path = info.outputPath('detail.gif');
  await download.saveAs(path);
  const rd = new GifReader(await readFile(path));
  expect([rd.width, rd.height]).toEqual([640, 378]);
  const total = Array.from({ length: rd.numFrames() }, (_, i) => rd.frameInfo(i).delay).reduce((x, y) => x + y, 0);
  expect(total).toBe(350); // 0.5 s + 2 x 1.5 s
  expect(rd.numFrames()).toBe(1 + 11 * 2);
});

test('AC-S063-1 Edit a copy: a pristine board opens the copy at once; anything of the person\'s own is replaced only after a question that says what it is', async ({ page }) => {
  await page.goto('/');
  await loginAs(page, 'playerA1');
  await record(page);
  const id = await save(page, 'To copy', 'private');

  // 1. The recording on the board IS the saved one: the question says so (not "unsaved"), and it still asks.
  await page.goto(`/tactics/${id}`);
  await page.getByTestId('tactic-copy').click();
  const body = page.getByRole('dialog', { name: 'Replace the board?' }).getByTestId('copy-confirm-body');
  await expect(body).toContainText('already saved to a team');
  await expect(body).not.toContainText('unsaved');
  await page.getByTestId('copy-confirm-cancel').click();
  await expect(page.getByTestId('tactic-page')).toBeVisible();

  // 2. A reload does not forget that it was saved (the mark is kept for the tab).
  await page.reload();
  await page.getByTestId('tactic-copy').click();
  await expect(page.getByTestId('copy-confirm-body')).toContainText('already saved to a team');
  await page.getByTestId('copy-confirm-confirm').click();
  await expect(page.getByTestId('board')).toBeVisible();
  await expect(page.getByTestId('step-count')).toHaveText('2 steps');
  await expect(page.getByTestId('save-button')).toBeVisible();
  await expect(page.getByTestId('play')).toBeVisible();

  // 3. An edit makes the recording unsaved again: the question names it as unsaved.
  await page.getByTestId('step-title').fill('My own title');
  await page.getByTestId('step-title').blur();
  await page.goto(`/tactics/${id}`);
  await page.getByTestId('tactic-copy').click();
  await expect(page.getByTestId('copy-confirm-body')).toContainText('unsaved recording of 2 steps');
  await page.getByTestId('copy-confirm-cancel').click();
});

test('AC-S063-1 Edit a copy asks for a changed board without a recording, and not for a board that was never touched', async ({ page }) => {
  await page.goto('/');
  await loginAs(page, 'playerA1');
  await record(page);
  const id = await save(page, 'Copy source', 'private');
  // Clean slate: back to a board as it starts (removed on the detail page, where the board is not mounted and cannot write itself back).
  await page.goto(`/tactics/${id}`);
  await page.evaluate(() => localStorage.removeItem('futsal.board'));
  await page.getByTestId('tactic-copy').click();
  await expect(page.getByTestId('board')).toBeVisible(); // nothing of the person's own: no question
  await expect(page.getByTestId('step-count')).toHaveText('2 steps');
  await discard(page);

  const dlg = page.getByRole('dialog', { name: 'Replace the board?' });
  const openCopy = async (): Promise<void> => {
    await menu(page, 'My tactics');
    await tile(page, 'Copy source').click();
    await page.getByTestId('tactic-copy').click();
  };

  // A moved piece with no recording is the person's own setup.
  await dragBy(page, 's1-3', 50, 30);
  await openCopy();
  await expect(dlg.getByTestId('copy-confirm-body')).toContainText('your own setup');
  await page.getByTestId('copy-confirm-cancel').click();

  // Recording mode with no step yet counts too.
  await page.goto('/');
  await page.getByTestId('reset').click();
  await expect(page.getByTestId('record')).toBeVisible();
  await page.getByTestId('record').click();
  await openCopy();
  await expect(dlg.getByTestId('copy-confirm-body')).toContainText('your own setup');
  await page.getByTestId('copy-confirm-cancel').click();
});

test('AC-S057-6 after a save the button says Saved; pressing it again asks "Save another copy?" and only a yes makes a second tactic', async ({ page }) => {
  await page.goto('/');
  await loginAs(page, 'playerA1');
  await record(page);
  await save(page, 'Once', 'private');
  expect(await stored(page)).toHaveLength(1);
  const btn = page.getByTestId('save-button');
  await expect(btn).toHaveText('Saved');
  await expect(btn).toBeEnabled();
  // The snackbar's live region holds the sentence only; its buttons are outside it.
  await expect(page.getByTestId('save-done').getByRole('status')).toHaveText('Saved to Synthetic Falcons.');

  await btn.click();
  const ask = page.getByRole('dialog', { name: 'Save another copy?' });
  await expect(ask).toBeVisible();
  await page.getByTestId('save-again-cancel').click();
  expect(await stored(page)).toHaveLength(1);

  await page.reload(); // the mark survives a reload of the tab
  await expect(btn).toHaveText('Saved');
  await btn.click();
  await page.getByTestId('save-again-confirm').click();
  const dialog = page.getByRole('dialog', { name: 'Save tactic' });
  await dialog.getByTestId('save-name').fill('Twice');
  await dialog.getByTestId('save-submit').click();
  await expect(page.getByTestId('save-done')).toBeVisible();
  expect(await stored(page)).toHaveLength(2);

  // A new recording ends the mark: the button is Save again.
  await discard(page);
  await expect(btn).toHaveCount(0);
  await page.getByTestId('record').click();
  await dragBy(page, 's1-1', 60, 10);
  await page.getByTestId('stop').click();
  await expect(btn).toHaveText('Save');
});

test('a malformed tactic address is "not found" at once', async ({ page }) => {
  await page.goto('/');
  await loginAs(page, 'playerA1');
  await page.goto('/tactics/not%20an%20id');
  await expect(page.getByTestId('not-found')).toBeVisible();
});

test('the library cards draw their thumbnails from the list answer: no extra read per card, no repeated name in the link', async ({ page }) => {
  await page.goto('/');
  await loginAs(page, 'playerA1');
  await record(page);
  await save(page, 'Card one', 'private');
  await discard(page);
  await menu(page, 'My tactics');
  const card = tile(page, 'Card one');
  await expect(card.getByTestId('thumb')).toBeVisible();
  await expect(card.getByTestId('thumb')).toHaveAttribute('aria-hidden', 'true');
  await expect(page.getByTestId(/^tactic-tac_/).first()).toHaveAccessibleName(/^Card one\b(?!.*Card one)/s);
  await expect(card.getByRole('img')).toHaveCount(0);
  await expect(card).toContainText('Full court');
});

test('AC-S057-4 a failed save keeps the dialog, the typed values and the board, and saving again makes exactly one tactic', async ({ page, context }) => {
  await page.goto('/');
  await loginAs(page, 'playerA1');
  await record(page);
  await page.getByTestId('save-button').click();
  const dialog = page.getByRole('dialog', { name: 'Save tactic' });
  await dialog.getByTestId('save-name').fill('Offline try');
  await context.setOffline(true);
  await dialog.getByTestId('save-submit').click();
  await expect(dialog.getByTestId('save-error')).toContainText('You are offline');
  await expect(dialog.getByTestId('save-name')).toHaveValue('Offline try');
  expect(await stored(page)).toHaveLength(0);
  await context.setOffline(false);
  await dialog.getByTestId('save-submit').click();
  await expect(page.getByTestId('save-done')).toBeVisible();
  expect(await stored(page)).toHaveLength(1);
});
