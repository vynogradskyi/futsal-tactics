import type { Locator, Page } from '@playwright/test';
import { dragBy, expect, signIn as loginAs, test } from './fixtures';

/** STORY-062 and STORY-066 review findings: IME composition, layout under a pressed pointer, live regions, legacy tags, library filter, comment edit. Synthetic data only. */

async function record(page: Page): Promise<void> {
  await page.getByTestId('record').click();
  await dragBy(page, 's1-1', 80, 20);
  await expect(page.getByTestId('step-count')).toHaveText('1 step');
  await page.getByTestId('stop').click();
}

async function openSave(page: Page): Promise<Locator> {
  await page.getByTestId('save-button').click();
  const dialog = page.getByRole('dialog', { name: 'Save tactic' });
  const again = page.getByTestId('save-again-confirm');
  await again.or(dialog).first().waitFor();
  if (await again.isVisible()) await again.click();
  await expect(dialog).toBeVisible();
  return dialog;
}

async function saveWith(page: Page, name: string, visibility: 'private' | 'team', tags: string[]): Promise<void> {
  const dialog = await openSave(page);
  await dialog.getByTestId('save-name').fill(name);
  await dialog.getByTestId(visibility === 'private' ? 'save-vis-private' : 'save-vis-team').check();
  const input = dialog.getByTestId('save-tags-input');
  for (const t of tags) {
    await input.fill(t);
    await input.press('Enter');
  }
  await expect(dialog.getByTestId('save-tags-chip')).toHaveCount(tags.length);
  await dialog.getByTestId('save-submit').click();
  await expect(page.getByTestId('save-done')).toContainText('Saved to');
}

/** Saves one tactic and opens its page. */
async function tacticPage(page: Page, name: string, tags: string[], visibility: 'private' | 'team' = 'team'): Promise<string> {
  await page.goto('/');
  await loginAs(page, 'playerA1');
  await record(page);
  await saveWith(page, name, visibility, tags);
  const href = (await page.getByTestId('save-view').getAttribute('href'))!;
  await page.getByTestId('save-view').click();
  await expect(page.getByTestId('tactic-stage')).toBeVisible();
  return href.replace('/tactics/', '');
}

/** Runs one input-method sequence on the field: the events a browser sends while an IME composes (the page code sees the real event objects). */
async function compose(input: Locator, steps: ReadonlyArray<{ type: 'start' | 'end' | 'text' | 'key'; value?: string; key?: string; composing?: boolean }>): Promise<boolean[]> {
  return input.evaluate((el: HTMLInputElement, list) => {
    const prevented: boolean[] = [];
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!;
    for (const s of list) {
      if (s.type === 'start') el.dispatchEvent(new CompositionEvent('compositionstart', { bubbles: true }));
      else if (s.type === 'end') el.dispatchEvent(new CompositionEvent('compositionend', { bubbles: true, data: s.value ?? '' }));
      else if (s.type === 'text') {
        setter.call(el, s.value ?? '');
        el.dispatchEvent(new InputEvent('input', { bubbles: true, isComposing: s.composing ?? true, data: s.value ?? '' }));
      } else {
        const k = new KeyboardEvent('keydown', { key: s.key ?? 'Enter', keyCode: 229, bubbles: true, cancelable: true, isComposing: s.composing ?? true });
        el.dispatchEvent(k);
        prevented.push(k.defaultPrevented);
      }
    }
    return prevented;
  }, steps);
}

test('IME: Enter, a comma and Backspace while an input method composes make no chip, remove none and do not submit; after the composition they work', async ({ page }) => {
  await tacticPage(page, 'Ime play', ['keep']);
  await page.getByTestId('tactic-edit').click();
  const dialog = page.getByRole('dialog', { name: 'Edit tactic' });
  const input = dialog.getByTestId('edit-tags-input');
  const chips = dialog.getByTestId('edit-tags-chip');
  await expect(chips).toHaveCount(1);
  await input.focus();
  // composing: the Enter that commits the word (key code 229, composing) is the input method's
  const prevented = await compose(input, [{ type: 'start' }, { type: 'text', value: 'ni' }, { type: 'key', key: 'Enter' }]);
  expect(prevented).toEqual([true]); // its default is stopped: it cannot submit the dialog
  await expect(chips).toHaveCount(1);
  await expect(input).toHaveValue('ni');
  await expect(dialog).toBeVisible();
  // a comma typed into the composed text waits for the end of the composition
  await compose(input, [{ type: 'text', value: 'ni,hon' }]);
  await expect(chips).toHaveCount(1);
  await expect(input).toHaveValue('ni,hon');
  // Backspace while composing edits the composed text, never a chip (also with an empty field)
  await compose(input, [{ type: 'text', value: '' }, { type: 'key', key: 'Backspace' }]);
  await expect(chips).toHaveCount(1);
  // the composition ends: the comma splits the text now
  await compose(input, [{ type: 'text', value: 'ni,hon', composing: true }, { type: 'end', value: 'ni,hon' }]);
  await expect(chips).toHaveCount(3);
  await expect(input).toHaveValue('');
  // Safari reports the Enter that ended a composition AFTER compositionend, still as 229: no chip, no submit either
  await compose(input, [{ type: 'start' }, { type: 'text', value: 'late' }, { type: 'end', value: 'late' }]);
  const after = await compose(input, [{ type: 'key', key: 'Enter', composing: false }]);
  expect(after).toEqual([true]);
  await expect(chips).toHaveCount(3);
  await expect(input).toHaveValue('late');
  await expect(dialog).toBeVisible();
  // a real Enter makes the chip
  await input.press('Enter');
  await expect(chips).toHaveCount(4);
  await expect(dialog).toBeVisible();
});

test('a chip made when the field loses focus does not move the buttons; clicking Save with text in the field saves it', async ({ page }) => {
  await page.goto('/');
  await loginAs(page, 'playerA1');
  await record(page);
  const dialog = await openSave(page);
  await dialog.getByTestId('save-name').fill('Blur play');
  const submit = dialog.getByTestId('save-submit');
  const input = dialog.getByTestId('save-tags-input');
  await input.fill('late tag');
  const before = (await submit.boundingBox())!;
  await input.blur();
  await expect(dialog.getByTestId('save-tags-chip')).toHaveCount(1);
  const after = (await submit.boundingBox())!;
  expect(after.y).toBe(before.y);
  expect(after.x).toBe(before.x);
  await input.focus();
  await input.fill('later');
  await submit.click(); // mousedown blurs the field and makes the chip; the click must still arrive
  await expect(page.getByTestId('save-done')).toContainText('Saved to');
  const stored = await page.evaluate(() => {
    const world = JSON.parse(sessionStorage.getItem('futsal.fake.world') ?? '{}') as Record<string, Record<string, unknown>>;
    return Object.entries(world).filter(([k]) => /\/tactics\/[^/]+$/.test(k)).map(([, v]) => v['tags']);
  });
  expect(stored).toEqual([['late tag', 'later']]);
});

test('Edit dialog: unfinished text in the tag field is a change (Escape and Cancel ask), also text that is refused', async ({ page }) => {
  await tacticPage(page, 'Dirty play', ['one']);
  await page.getByTestId('tactic-edit').click();
  const dialog = page.getByRole('dialog', { name: 'Edit tactic' });
  const input = dialog.getByTestId('edit-tags-input');
  // text that is refused stays in the field (it never becomes a chip): Cancel must still ask
  await input.fill('no!');
  await dialog.getByTestId('edit-cancel').click();
  await expect(page.getByRole('dialog', { name: 'Discard your changes?' })).toBeVisible();
  await page.getByTestId('edit-discard-cancel').click();
  // Escape with the same text in the field asks too
  await input.focus();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog', { name: 'Discard your changes?' })).toBeVisible();
  await page.getByTestId('edit-discard-cancel').click();
  // valid unfinished text: Escape asks as well
  await input.fill('abc');
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog', { name: 'Discard your changes?' })).toBeVisible();
  await page.getByTestId('edit-discard-cancel').click();
  await expect(page.getByRole('dialog', { name: 'Edit tactic' })).toBeVisible();
});

test('Edit dialog: with nothing changed Cancel closes without a question', async ({ page }) => {
  await tacticPage(page, 'Clean play', ['one']);
  await page.getByTestId('tactic-edit').click();
  await page.getByTestId('edit-cancel').click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
});

test('the tag error is a permanent live region and every message (also an identical one) is announced again', async ({ page }) => {
  await page.goto('/');
  await loginAs(page, 'playerA1');
  await record(page);
  const dialog = await openSave(page);
  const input = dialog.getByTestId('save-tags-input');
  const error = dialog.getByTestId('save-tags-error');
  const live = dialog.getByTestId('save-tags-live');
  await expect(error).toHaveAttribute('role', 'alert'); // there before any error
  await expect(live).toHaveAttribute('role', 'status');
  const watch = (id: string): Promise<void> =>
    page.evaluate((testId) => {
      const el = document.querySelector(`[data-testid="${testId}"]`)!;
      const log: string[] = [];
      (window as unknown as Record<string, string[]>)[`log_${testId}`] = log;
      new MutationObserver(() => log.push(el.textContent ?? '')).observe(el, { childList: true, characterData: true, subtree: true });
    }, id);
  const seen = (id: string): Promise<string[]> => page.evaluate((testId) => (window as unknown as Record<string, string[]>)[`log_${testId}`]!, id);
  await watch('save-tags-live');
  await watch('save-tags-error');
  for (let i = 0; i < 3; i++) {
    await input.fill('x');
    await input.press('Enter');
    await expect(live).toHaveText('Tag x added.');
    await dialog.getByRole('button', { name: 'Remove tag x' }).click();
    await expect(live).toHaveText('Tag x removed.');
  }
  const texts = await seen('save-tags-live');
  expect(texts.filter((t) => t === 'Tag x added.').length).toBe(3);
  // each announcement starts from an empty region, so the same text is read again
  for (let i = 0; i < texts.length; i++) if (texts[i] === texts[i + 1]) throw new Error(`the same live text twice in a row: ${texts[i]}`);
  // an identical refusal twice
  await input.fill('a#');
  await input.press('Enter');
  await expect(error).toContainText('The character # is not allowed');
  await input.fill('b#');
  await input.press('Enter');
  await expect(error).toContainText('The character # is not allowed');
  const errs = await seen('save-tags-error');
  expect(errs.filter((t) => t.includes('#')).length).toBe(2);
  expect(errs).toContain('');
});

test('tags with a mark (stress, Turkish İ) are accepted; a refusal says what was refused', async ({ page }) => {
  await page.goto('/');
  await loginAs(page, 'playerA1');
  await record(page);
  const dialog = await openSave(page);
  const input = dialog.getByTestId('save-tags-input');
  const error = dialog.getByTestId('save-tags-error');
  await input.fill('Углово\u0301й');
  await input.press('Enter');
  await input.fill('\u0130stanbul');
  await input.press('Enter');
  await expect(dialog.getByTestId('save-tags-chip')).toHaveCount(2);
  await expect(error).toHaveText('');
  await input.fill('a\u200Bb');
  await input.press('Enter');
  await expect(error).toHaveText('A tag cannot have an invisible, control or direction character. Remove it and type the tag again.');
  await input.fill('\u0301a');
  await input.press('Enter');
  await expect(error).toHaveText('A tag cannot start with an accent or have more than 4 accents in a row.');
  await input.fill('x'.repeat(21));
  await input.press('Enter');
  await expect(error).toHaveText('A tag has at most 20 characters. Shorten it.');
});

test('library: a chosen tag that leaves the list is forgotten (it does not filter again when it comes back); the search is NFC-normalised like the tags', async ({ page }) => {
  await page.goto('/');
  await loginAs(page, 'playerA1');
  await record(page);
  await saveWith(page, 'Alpha play', 'team', ['corner', 'caf\u00e9']);
  await saveWith(page, 'Secret play', 'private', ['secret']);
  await page.getByTestId('account-button').click();
  await page.getByTestId('account-menu').getByRole('link', { name: 'My tactics', exact: true }).click();
  const options = page.getByTestId('tag-filter-option');
  await page.getByRole('button', { name: 'secret', exact: true }).click();
  await expect(page.getByTestId('library-count')).toHaveText('1 tactic');
  await page.getByTestId('filter-team').click(); // the secret draft is not in this view: "secret" is no choice any more
  await expect(options).toHaveText(['café', 'corner']);
  await expect(page.getByTestId('library-count')).toHaveText('1 tactic');
  await page.getByTestId('filter-all').click();
  // "secret" is back as a choice, but is not pressed and filters nothing
  await expect(page.getByRole('button', { name: 'secret', exact: true })).toHaveAttribute('aria-pressed', 'false');
  await expect(page.getByTestId('library-count')).toHaveText('2 tactics');
  // a decomposed query finds the composed tag
  await page.getByTestId('library-search').fill('cafe\u0301');
  await expect(page.getByTestId('library-count')).toHaveText('1 tactic');
});

test('a legacy tactic with more than 5 tags: the edit says so (not "changed elsewhere"), removing chips lets it save; a lost answer is "not saved", not a conflict', async ({ page }) => {
  await tacticPage(page, 'Legacy play', ['a']);
  await page.evaluate(() => {
    const world = JSON.parse(sessionStorage.getItem('futsal.fake.world') ?? '{}') as Record<string, Record<string, unknown>>;
    for (const [k, v] of Object.entries(world)) if (/\/tactics\/[^/]+$/.test(k)) v['tags'] = ['t1', 't2', 't3', 't4', 't5', 't6', 't7'];
    sessionStorage.setItem('futsal.fake.world', JSON.stringify(world));
  });
  await page.reload();
  await expect(page.getByTestId('tactic-tags-item')).toHaveCount(7);
  await page.getByTestId('tactic-edit').click();
  const dialog = page.getByRole('dialog', { name: 'Edit tactic' });
  await dialog.getByTestId('edit-name').fill('Legacy play 2');
  await dialog.getByTestId('edit-save').click();
  await expect(dialog.getByTestId('edit-error')).toHaveText('This tactic has more than 5 tags; remove some to save.');
  await dialog.getByRole('button', { name: 'Remove tag t7' }).click();
  await dialog.getByRole('button', { name: 'Remove tag t6' }).click();
  // a lost answer: the server stored it, the client saw a dropped connection
  await page.evaluate(() => (window as unknown as { __futsalFake: { loseNextAnswer(x: string): void } }).__futsalFake.loseNextAnswer('tactics.update'));
  await dialog.getByTestId('edit-save').click();
  await expect(dialog.getByTestId('edit-error')).toHaveText('The change was not saved. Check your connection and try again.');
  await expect(dialog).toBeVisible();
});

test('creating and renaming a team: a lost answer is "not saved, try again", the duplicate text is for a real duplicate only', async ({ page }) => {
  await page.goto('/');
  await loginAs(page, 'admin');
  await page.getByTestId('account-button').click();
  await page.getByTestId('account-menu').getByRole('link', { name: 'Admin', exact: true }).click();
  await expect(page.getByTestId('admin-page')).toBeVisible();
  await page.evaluate(() => (window as unknown as { __futsalFake: { loseNextAnswer(x: string): void } }).__futsalFake.loseNextAnswer('teams.create'));
  await page.getByTestId('create-name-input').fill('Lost Answer FC');
  await page.getByTestId('create-team-submit').click();
  await expect(page.getByTestId('create-team-error')).toHaveText('The team was not saved. Check your connection and try again.');
  await page.getByRole('button', { name: 'Rename Synthetic Owls' }).click();
  const dialog = page.getByRole('dialog');
  await page.evaluate(() => (window as unknown as { __futsalFake: { loseNextAnswer(x: string): void } }).__futsalFake.loseNextAnswer('teams.rename'));
  await dialog.getByTestId('rename-name-input').fill('Synthetic Barn Owls');
  await dialog.getByTestId('rename-dialog-confirm').click();
  await expect(dialog.getByTestId('rename-dialog-error')).toHaveText('The team was not saved. Check your connection and try again.');
});

test('comments: while one editor is open the other Edit buttons are off; saving again at once works (no false conflict); "(edited)" shows its time as text, not a tooltip', async ({ page }) => {
  await tacticPage(page, 'Thread play', []);
  const post = async (text: string): Promise<void> => {
    await page.getByTestId('comment-input').fill(text);
    await page.getByTestId('comment-send').click();
    await expect(page.getByTestId('comment-input')).toHaveValue('');
  };
  await post('First');
  await post('Second');
  const edits = page.getByTestId('comment-edit');
  await expect(edits).toHaveCount(2);
  await edits.first().click();
  await expect(page.getByTestId('comment-edit')).toHaveCount(1);
  await expect(page.getByTestId('comment-edit')).toBeDisabled();
  await page.getByTestId('comment-edit-cancel').click();
  await expect(page.getByTestId('comment-edit').first()).toBeEnabled();
  await expect(page.getByTestId('comment-edit').nth(1)).toBeEnabled();
  // three edits of one comment in a row, as fast as the page lets us: none of them is a conflict
  const mine = page.getByTestId('comment').filter({ hasText: 'First' });
  for (const text of ['First v2', 'First v3', 'First v4']) {
    await page.getByTestId('comment').first().getByTestId('comment-edit').click();
    await page.getByRole('textbox', { name: 'Edit your comment' }).fill(text);
    await page.getByTestId('comment-edit-save').click();
    await expect(page.getByTestId('comment-edit-form')).toHaveCount(0);
  }
  await expect(mine.getByTestId('comment-body')).toHaveText('First v4');
  const edited = mine.getByTestId('comment-edited');
  await expect(edited).toHaveText(/^\(edited .+\)$/);
  expect(await edited.getAttribute('title')).toBeNull();
});
