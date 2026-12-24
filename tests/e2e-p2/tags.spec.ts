import type { Locator, Page } from '@playwright/test';
import { dragBy, expect, expectNoIds, signIn as loginAs, logout, smallTargets, test } from './fixtures';

/** STORY-062 (tags, PM ruling 5): the chip field of the Save and Edit dialogs, chips on cards and the detail, the single-select tag filter. Synthetic data only. */

async function menu(page: Page, name: string): Promise<void> {
  await page.getByTestId('account-button').click();
  await page.getByTestId('account-menu').getByRole('link', { name, exact: true }).click();
}

async function record(page: Page): Promise<void> {
  await page.getByTestId('record').click();
  await dragBy(page, 's1-1', 80, 20);
  await expect(page.getByTestId('step-count')).toHaveText('1 step');
  await page.getByTestId('stop').click();
}

/** The tags the fake server stored, by title: a check of what was stored, never an input of the app. */
async function storedTags(page: Page): Promise<Record<string, unknown>> {
  return page.evaluate(() => {
    const world = JSON.parse(sessionStorage.getItem('futsal.fake.world') ?? '{}') as Record<string, Record<string, unknown>>;
    return Object.fromEntries(Object.entries(world).filter(([k]) => /\/teams\/[^/]+\/tactics\/[^/]+$/.test(k)).map(([, v]) => [String(v['title']), v['tags']]));
  });
}

const chips = (scope: Locator) => scope.getByTestId('save-tags-chip');

/** Opens the Save dialog (asking again when this recording was saved before). */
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
  await expect(chips(dialog)).toHaveCount(tags.length);
  await dialog.getByTestId('save-submit').click();
  await expect(page.getByTestId('save-done')).toContainText('Saved to');
}

test('AC5.1 the Save dialog tag field: Enter and comma make chips, Backspace removes the last, a chip has a labelled 44 px remove button, invalid text is refused, a sixth tag does not fit', async ({ page }) => {
  await page.goto('/');
  await loginAs(page, 'playerA1');
  await record(page);
  const dialog = await openSave(page);
  const input = dialog.getByRole('textbox', { name: 'Tags (optional)' });
  await expect(dialog.getByTestId('save-tags-counter')).toHaveText('0 of 5 tags');
  await expect(input).toHaveAccessibleDescription(/0 of 5 tags.*Up to 5 tags of letters, digits, spaces, - _ and \/\. Press Enter or comma to add one\./);

  // Enter makes a chip and does NOT submit the dialog; the text is normalised (trimmed, collapsed, lower-cased)
  await input.fill('  Corner  ');
  await input.press('Enter');
  await expect(dialog).toBeVisible();
  await expect(chips(dialog)).toHaveCount(1);
  await expect(chips(dialog).first()).toContainText('corner');
  await expect(input).toHaveValue('');
  await expect(dialog.getByTestId('save-tags-live')).toHaveText('Tag corner added.');
  // a comma makes a chip too, also from a pasted list; a duplicate is dropped silently
  await input.pressSequentially('Set   Piece,');
  await expect(chips(dialog)).toHaveCount(2);
  await expect(chips(dialog).nth(1)).toContainText('set piece');
  await input.fill('CORNER, press'); // a comma in pasted text splits it at once; nothing is left in the field
  await expect(chips(dialog)).toHaveCount(3);
  await expect(input).toHaveValue('');
  await expect(dialog.getByTestId('save-tags-error')).toHaveText('');
  await expect(dialog.getByTestId('save-tags-counter')).toHaveText('3 of 5 tags');
  // the chips are a named list; every remove button has its own name and is 44 px
  await expect(dialog.getByRole('list', { name: 'Tags' }).getByRole('listitem')).toHaveCount(3);
  await expect(dialog.getByRole('button', { name: 'Remove tag set piece' })).toBeVisible();
  for (const b of await dialog.getByTestId('save-tags-remove').all()) {
    const box = (await b.boundingBox())!;
    expect(box.width).toBeGreaterThanOrEqual(43.5);
    expect(box.height).toBeGreaterThanOrEqual(43.5);
  }
  expect((await smallTargets(page)).filter((t) => !t.startsWith('input ""'))).toEqual([]); // the radio inputs of the visibility group sit in 44 px labels

  // Backspace in the empty field removes the last chip and says so; the focus stays in the field
  await input.press('Backspace');
  await expect(chips(dialog)).toHaveCount(2);
  await expect(dialog.getByTestId('save-tags-live')).toHaveText('Tag press removed.');
  await expect(input).toBeFocused();
  // Backspace with text in the field edits the text, never a chip
  await input.fill('ab');
  await input.press('Backspace');
  await expect(input).toHaveValue('a');
  await expect(chips(dialog)).toHaveCount(2);
  await input.fill('');
  // a remove button removes its chip and puts the focus back in the field
  await dialog.getByRole('button', { name: 'Remove tag corner' }).click();
  await expect(chips(dialog)).toHaveCount(1);
  await expect(input).toBeFocused();
  await expect(dialog.getByTestId('save-tags-live')).toHaveText('Tag corner removed.');

  // invalid text is refused, not cleaned: it stays in the field with a message
  await input.fill('bad#tag');
  await input.press('Enter');
  await expect(dialog.getByTestId('save-tags-error')).toHaveText('The character # is not allowed in a tag (symbols and punctuation). Use letters, digits, spaces, - _ and /.');
  await expect(input).toHaveValue('bad#tag');
  await expect(input).toHaveAttribute('aria-invalid', 'true');
  await expect(chips(dialog)).toHaveCount(1);
  // ... and nothing is saved while it is there
  await dialog.getByTestId('save-submit').click();
  await expect(dialog).toBeVisible();
  await expect(input).toBeFocused();
  await input.fill('x'.repeat(21));
  await input.press('Enter');
  await expect(dialog.getByTestId('save-tags-error')).toHaveText('A tag has at most 20 characters. Shorten it.');
  await input.fill('');
  await expect(dialog.getByTestId('save-tags-error')).toHaveText('');

  // the fifth fits, the sixth does not
  for (const t of ['a', 'b', 'c', 'd']) {
    await input.fill(t);
    await input.press('Enter');
  }
  await expect(chips(dialog)).toHaveCount(5);
  await input.fill('f');
  await input.press('Enter');
  await expect(dialog.getByTestId('save-tags-error')).toHaveText('You can add up to 5 tags. Remove one first.');
  await expect(chips(dialog)).toHaveCount(5);
  await input.fill('');

  // leaving the field with valid text makes it a chip: pressing Save never loses a typed tag
  await dialog.getByRole('button', { name: 'Remove tag d' }).click();
  await input.fill('Typed Last');
  await dialog.getByTestId('save-name').fill('Tagged play');
  await expect(chips(dialog)).toHaveCount(5);
  await dialog.getByTestId('save-submit').click();
  await expect(page.getByTestId('save-done')).toContainText('Saved to');
  expect(await storedTags(page)).toEqual({ 'Tagged play': ['set piece', 'a', 'b', 'c', 'typed last'] });
});

test('AC5.1 a tactic can be saved with no tags (the field is optional)', async ({ page }) => {
  await page.goto('/');
  await loginAs(page, 'playerA1');
  await record(page);
  await saveWith(page, 'No tags', 'team', []);
  expect(await storedTags(page)).toEqual({ 'No tags': [] });
});

test('AC5.2, AC5.3 chips on the cards (two and "+N more") and on the detail; the single-select filter shows the tags of the visible tactics only, ANDs with the search and clears on the second choice', async ({ page }) => {
  await page.goto('/');
  await loginAs(page, 'playerA1');
  await record(page);
  await saveWith(page, 'Alpha play', 'team', ['corner', 'pressing', 'set piece']);
  await saveWith(page, 'Beta play', 'team', ['corner']);
  await saveWith(page, 'Gamma play', 'team', []);
  await saveWith(page, 'Secret play', 'private', ['secret']);

  await menu(page, 'My tactics');
  const tile = (title: string) => page.getByTestId('library-list').locator('li', { hasText: title });
  await expect(page.getByTestId('library-count')).toHaveText('4 tactics');
  // cards: up to two chips and "+N more"; none for a tactic without tags
  await expect(tile('Alpha play').getByTestId('tile-tags-item')).toHaveText(['corner', 'pressing']);
  await expect(tile('Alpha play').getByTestId('tile-tags-more')).toHaveText('+1 more');
  await expect(tile('Beta play').getByTestId('tile-tags-item')).toHaveText(['corner']);
  await expect(tile('Beta play').getByTestId('tile-tags-more')).toHaveCount(0);
  await expect(tile('Gamma play').getByTestId('tile-tags')).toHaveCount(0);

  // the filter: the tags of the tactics in this view, sorted, each a toggle button of 44 px
  const filter = page.getByRole('group', { name: 'Filter by tag' });
  const options = filter.getByTestId('tag-filter-option');
  await expect(options).toHaveText(['corner', 'pressing', 'secret', 'set piece']);
  expect(await smallTargets(page)).toEqual([]);
  await page.getByRole('button', { name: 'corner', exact: true }).click();
  await expect(options.nth(0)).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByTestId('library-count')).toHaveText('2 tactics');
  await expect(tile('Alpha play')).toHaveCount(1);
  await expect(tile('Beta play')).toHaveCount(1);
  await expect(tile('Gamma play')).toHaveCount(0);
  // single select: another tag replaces it
  await options.nth(1).click();
  await expect(options.nth(0)).toHaveAttribute('aria-pressed', 'false');
  await expect(page.getByTestId('library-count')).toHaveText('1 tactic');
  await expect(tile('Alpha play')).toHaveCount(1);
  // AND with the title search
  await options.nth(0).click();
  await page.getByTestId('library-search').fill('beta');
  await expect(page.getByTestId('library-count')).toHaveText('1 tactic');
  await expect(tile('Beta play')).toHaveCount(1);
  await page.getByTestId('library-search').fill('gamma');
  await expect(page.getByTestId('library-nomatch')).toBeVisible(); // corner AND "gamma": nothing
  await page.getByTestId('library-search').fill('');
  // choosing it again clears the filter
  await options.nth(0).click();
  await expect(options.nth(0)).toHaveAttribute('aria-pressed', 'false');
  await expect(page.getByTestId('library-count')).toHaveText('4 tactics');

  // a chosen tag that the visible tactics no longer carry (the status filter changed) filters nothing, and is not offered
  await options.nth(2).click(); // secret
  await expect(page.getByTestId('library-count')).toHaveText('1 tactic');
  await page.getByTestId('filter-team').click();
  await expect(options).toHaveText(['corner', 'pressing', 'set piece']);
  await expect(page.getByTestId('library-count')).toHaveText('3 tactics');

  // the detail shows every tag
  await tile('Alpha play').click();
  await expect(page.getByTestId('tactic-tags').getByTestId('tactic-tags-item')).toHaveText(['corner', 'pressing', 'set piece']);
  await expect(page.getByRole('list', { name: 'Tags' })).toBeVisible();
  await expectNoIds(page);

  // another member sees the tags of the SHARED tactics only: the draft's tag is nowhere
  await logout(page);
  await loginAs(page, 'playerA2');
  await menu(page, 'Team tactics');
  await expect(page.getByTestId('tag-filter').getByTestId('tag-filter-option')).toHaveText(['corner', 'pressing', 'set piece']);
  await expect(page.getByTestId('library-list')).not.toContainText('secret');
  await expect(page.getByTestId('library-list')).not.toContainText('Secret play');
});

test('AC5.4 the edit dialog edits the tags too; changed tags ask before discarding; the new tags show on the detail and the list', async ({ page }) => {
  await page.goto('/');
  await loginAs(page, 'playerA1');
  await record(page);
  await saveWith(page, 'Editable', 'team', ['one', 'two']);
  await page.getByTestId('save-view').click();
  await expect(page.getByTestId('tactic-tags').getByTestId('tactic-tags-item')).toHaveText(['one', 'two']);
  await page.getByTestId('tactic-edit').click();
  const dialog = page.getByRole('dialog', { name: 'Edit tactic' });
  const input = dialog.getByRole('textbox', { name: 'Tags (optional)' });
  await expect(dialog.getByTestId('edit-tags-chip')).toHaveCount(2);
  await input.press('Backspace'); // removes "two"
  await input.fill('Three, four,');
  await expect(dialog.getByTestId('edit-tags-chip')).toHaveCount(3);
  // changed tags are a change: Cancel asks first
  await dialog.getByTestId('edit-cancel').click();
  await expect(page.getByRole('dialog', { name: 'Discard your changes?' })).toBeVisible();
  await page.getByTestId('edit-discard-cancel').click();
  // invalid text in the field blocks the save and says why
  await input.fill('no!');
  await input.press('Enter');
  await dialog.getByTestId('edit-save').click();
  await expect(dialog.getByTestId('edit-tags-error')).toContainText('The character ! is not allowed');
  await input.fill('');
  await dialog.getByTestId('edit-save').click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page.getByTestId('tactic-tags').getByTestId('tactic-tags-item')).toHaveText(['one', 'three', 'four']);
  expect(await storedTags(page)).toEqual({ Editable: ['one', 'three', 'four'] });
  // unchanged tags: a rename alone keeps them
  await page.getByTestId('tactic-edit').click();
  await page.getByTestId('edit-name').fill('Renamed');
  await page.getByTestId('edit-save').click();
  await expect(page.getByRole('heading', { level: 1, name: 'Renamed' })).toBeVisible();
  await expect(page.getByTestId('tactic-tags').getByTestId('tactic-tags-item')).toHaveText(['one', 'three', 'four']);
});
