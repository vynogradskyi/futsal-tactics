import type { Page } from '@playwright/test';
import { dragBy, expect, signIn as loginAs, menuGo, test } from './fixtures';

/** STORY-141: a lost answer, then a retry, makes ONE object. The fake transport runs the call on the server and drops the answer (test aid `__futsalFake`). */

async function loseNext(page: Page, what: 'tactics.save' | 'teams.create'): Promise<void> {
  await page.evaluate((w) => (window as unknown as { __futsalFake: { loseNextAnswer(x: string): void } }).__futsalFake.loseNextAnswer(w), what);
}

/** Distinct idempotency records the fake server holds for keyed writes (one per key); a check of what was stored, never an input of the app. */
async function idemCount(page: Page): Promise<number> {
  return page.evaluate(() => {
    const world = JSON.parse(sessionStorage.getItem('futsal.fake.world') ?? '{}') as Record<string, unknown>;
    return Object.keys(world).filter((p) => /\/users\/[^/]+\/idem\/[^/]+$/.test(p)).length;
  });
}

/** What the fake server holds, read from the saved world: a check of what was stored, never an input of the app. */
async function storedCount(page: Page, kind: 'tactics' | 'teams'): Promise<number> {
  return page.evaluate((k) => {
    const world = JSON.parse(sessionStorage.getItem('futsal.fake.world') ?? '{}') as Record<string, unknown>;
    const re = k === 'tactics' ? /\/teams\/[^/]+\/tactics\/[^/]+$/ : /\/teams\/[^/]+$/;
    return Object.keys(world).filter((p) => re.test(p)).length;
  }, kind);
}

test('AC6.1, AC6.5 Save: the answer is lost, the person presses Save again, and exactly one tactic exists', async ({ page }) => {
  await page.goto('/');
  await loginAs(page, 'playerA1');
  const before = await storedCount(page, 'tactics');
  const keys = await idemCount(page);
  await page.getByTestId('record').click();
  await dragBy(page, 's1-1', 80, 20);
  await page.getByTestId('stop').click();
  await page.getByTestId('save-button').click();
  const dialog = page.getByRole('dialog', { name: 'Save tactic' });
  await dialog.getByTestId('save-name').fill('Lost answer play');
  await loseNext(page, 'tactics.save');
  await dialog.getByTestId('save-submit').click();
  await expect(dialog.getByTestId('save-error')).not.toHaveText(''); // the client saw a failure
  await expect(dialog).toBeVisible();
  await expect.poll(() => storedCount(page, 'tactics')).toBe(before + 1); // ... but the server had stored it
  await dialog.getByTestId('save-submit').click();
  await expect(page.getByTestId('save-done')).toContainText('Saved to');
  expect(await storedCount(page, 'tactics')).toBe(before + 1);
  // key lifecycle: the same key after the error (one record for two presses); the dialog is gone after success
  expect(await idemCount(page)).toBe(keys + 1);
});

test('AC6.5 Save: a changed name after a lost answer is a new action (a second tactic)', async ({ page }) => {
  await page.goto('/');
  await loginAs(page, 'playerA1');
  const before = await storedCount(page, 'tactics');
  const keys = await idemCount(page);
  await page.getByTestId('record').click();
  await dragBy(page, 's1-1', 80, 20);
  await page.getByTestId('stop').click();
  await page.getByTestId('save-button').click();
  const dialog = page.getByRole('dialog', { name: 'Save tactic' });
  await dialog.getByTestId('save-name').fill('First name');
  await loseNext(page, 'tactics.save');
  await dialog.getByTestId('save-submit').click();
  await expect(dialog.getByTestId('save-error')).not.toHaveText('');
  await dialog.getByTestId('save-name').fill('Second name');
  await dialog.getByTestId('save-submit').click();
  await expect(page.getByTestId('save-done')).toContainText('Saved to');
  expect(await storedCount(page, 'tactics')).toBe(before + 2);
  expect(await idemCount(page)).toBe(keys + 2); // a changed name is a new key
});

test('AC6.1 create team: the answer is lost, the Admin presses Create again, and exactly one team exists', async ({ page }) => {
  await page.goto('/');
  await loginAs(page, 'admin');
  await menuGo(page, 'Admin');
  await expect(page.getByTestId('admin-page')).toBeVisible();
  const before = await storedCount(page, 'teams');
  await page.getByTestId('create-name-input').fill('Lost Answer Kites');
  await loseNext(page, 'teams.create');
  await page.getByTestId('create-team-submit').click();
  await expect(page.getByTestId('create-team-error')).not.toHaveText('');
  await page.getByTestId('create-team-submit').click();
  await expect(page.getByTestId('admin-note')).toHaveText('Team Lost Answer Kites was created.');
  expect(await storedCount(page, 'teams')).toBe(before + 1);
});

test('AC6.5 create team: after not_found (the team created by the lost answer was deleted) the key is forgotten and the next press is a new action', async ({ page }) => {
  await page.goto('/');
  await loginAs(page, 'admin');
  await menuGo(page, 'Admin');
  await expect(page.getByTestId('admin-page')).toBeVisible();
  const before = await storedCount(page, 'teams');
  await page.getByTestId('create-name-input').fill('Vanishing Kites');
  await loseNext(page, 'teams.create');
  await page.getByTestId('create-team-submit').click();
  await expect(page.getByTestId('create-team-error')).not.toHaveText('');
  await expect.poll(() => storedCount(page, 'teams')).toBe(before + 1);
  // the team the lost answer created is deleted by the Admin
  await page.getByRole('button', { name: 'Delete Vanishing Kites' }).click();
  const dialog = page.getByRole('dialog', { name: 'Delete Vanishing Kites permanently?' });
  await dialog.getByTestId('delete-confirm-name').fill('Vanishing Kites');
  await dialog.getByTestId('delete-dialog-confirm').click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect.poll(() => storedCount(page, 'teams')).toBe(before);
  // same key, the created team is gone: not_found ("no longer available"), and the key is forgotten
  await page.getByTestId('create-name-input').fill('Vanishing Kites');
  await page.getByTestId('create-team-submit').click();
  await expect(page.getByTestId('create-team-error')).toHaveText('This is no longer available. Go back and look again.');
  // the next press is a new action with a new key and creates the team
  await page.getByTestId('create-team-submit').click();
  await expect(page.getByTestId('admin-note')).toHaveText('Team Vanishing Kites was created.');
  expect(await storedCount(page, 'teams')).toBe(before + 1);
});
