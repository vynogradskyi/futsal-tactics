import type { Page } from '@playwright/test';
import { dragBy, expect, freshLinkPath, menuGo, openLinkAs, openTeam, signIn as loginAs, logout, test } from './fixtures';

/**
 * Phase 2 QA pass (22.12.2026): the defects found then, now FIXED (22.12.2026) and kept as regression tests under their defect ids
 * (QA-D1..D8; D7 is in `tests/backend/qaOpenDefects.test.ts`). The list with severity is in `docs/03-qa-review.md`, "Phase 2 QA pass".
 */

const FALCONS = 'Synthetic Falcons';
const OWLS = 'Synthetic Owls';

async function newTactic(page: Page, name: string, visibility: 'private' | 'team'): Promise<string> {
  await page.goto('/');
  if (await page.getByTestId('discard').isVisible()) {
    await page.getByTestId('discard').click();
    await page.getByRole('alertdialog').getByRole('button', { name: 'Discard', exact: true }).click();
  }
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

test('QA-D1 (Major, AC-S053-2) a link to a tactic of another own team switches the active team to it', async ({ page }) => {
  await page.goto('/');
  await loginAs(page, 'coachA');
  const inFalcons = await newTactic(page, 'Falcons corner', 'team');
  await openTeam(page, FALCONS);
  await page.getByTestId('invite-create').click();
  const link = await freshLinkPath(page);
  await logout(page);
  await openLinkAs(page, link, 'playerB1'); // Gus: Owls first, then Falcons
  await page.getByTestId('join-accept').click();
  const chip = page.getByTestId('team-chip');
  await chip.click();
  await page.getByRole('dialog', { name: 'Your teams' }).getByRole('radio', { name: new RegExp(OWLS) }).click();
  await expect(chip).toHaveAttribute('aria-label', `Active team: ${OWLS}. Change team`);
  await page.goto(`/tactics/${inFalcons}`);
  await expect(page.getByRole('heading', { level: 1, name: 'Falcons corner' })).toBeVisible();
  // Expected: the context follows the tactic (so "Team tactics" and Save act on Falcons). Actual: the chip still says Owls.
  await expect(page.getByTestId('team-chip')).toHaveAttribute('aria-label', `Active team: ${FALCONS}. Change team`);
});

test('QA-D2 (Minor, AC-S115-3 spirit) the join page, the Teams page and the Profile have no horizontal scroll at 360 px with a 40-character team name without spaces', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await page.goto('/');
  await loginAs(page, 'admin');
  await menuGo(page, 'Admin');
  const name = 'W'.repeat(40);
  await page.getByTestId('create-name-input').fill(name);
  await page.getByTestId('create-team-submit').click();
  await page.getByRole('button', { name: `Manage ${name}` }).click();
  await page.locator(`[data-team-name="${name}"]`).getByTestId('invite-create').click();
  const link = await freshLinkPath(page, page.locator(`[data-team-name="${name}"]`));
  await logout(page);
  await openLinkAs(page, link, 'stranger');
  await expect(page.getByTestId('join-page')).toContainText(name);
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(0); // actual: 274 px of horizontal scroll (Chromium and WebKit)
  await page.getByTestId('join-accept').click();
  await expect(page.getByTestId('team-page')).toBeVisible();
  for (const where of ['Teams', 'Profile'] as const) {
    await menuGo(page, where);
    const h = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(h, where).toBeLessThanOrEqual(0); // actual in WebKit: 298 px on both pages
  }
});

test('QA-D3 (Minor, AC-S046-1) pressing Create team twice quickly makes one team and shows no error', async ({ page }) => {
  await page.goto('/');
  await loginAs(page, 'admin');
  await menuGo(page, 'Admin');
  await page.getByTestId('create-name-input').fill('Double Press FC');
  await page.getByTestId('create-team-submit').dblclick();
  await expect(page.locator('[data-team-name="Double Press FC"]')).toHaveCount(1); // holds: one team
  await expect(page.getByTestId('create-team-error')).toHaveText(''); // was: "A team with this name already exists." after a success
  await expect(page.getByTestId('admin-note')).toHaveText('Team Double Press FC was created.');
});

test('QA-D4 (Minor, AC-S061-6, known: backlog STORY-061) Escape or Cancel in the edit dialog with changed text warns before dropping it', async ({ page }) => {
  await page.goto('/');
  await loginAs(page, 'playerA1');
  const id = await newTactic(page, 'Warn me', 'team');
  await page.goto(`/tactics/${id}`);
  await page.getByTestId('tactic-edit').click();
  await page.getByTestId('edit-name').fill('Changed but not saved');
  await page.keyboard.press('Escape');
  // A question comes first; "Keep editing" returns to the text, "Discard changes" closes the dialog and the saved name stays.
  const ask = page.getByRole('dialog', { name: 'Discard your changes?' });
  await expect(ask).toBeVisible();
  await ask.getByRole('button', { name: 'Keep editing' }).click();
  await expect(page.getByTestId('edit-name')).toHaveValue('Changed but not saved');
  await expect(page.getByTestId('edit-name')).toBeFocused();
  await page.getByTestId('edit-cancel').click();
  await page.getByRole('dialog', { name: 'Discard your changes?' }).getByRole('button', { name: 'Discard changes' }).click();
  await expect(page.getByTestId('edit-dialog')).toHaveCount(0);
  await expect(page.getByRole('heading', { level: 1, name: 'Warn me' })).toBeVisible();
  // Nothing changed: Escape closes at once, with no question.
  await page.getByTestId('tactic-edit').click();
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('edit-dialog')).toHaveCount(0);
});

test('QA-D5 (Major, AC-S052-4 / decision 14) the leave and the remove dialogs say that the leaver\'s drafts are deleted at once', async ({ page }) => {
  await page.goto('/');
  await loginAs(page, 'playerA1');
  await newTactic(page, 'My private draft', 'private');
  await openTeam(page, FALCONS);
  await page.getByTestId('leave-team').click();
  const dialog = page.getByRole('dialog', { name: `Leave ${FALCONS}?` });
  // Actual text: "You will lose access to the tactics shared with this team. You can join again only with a new invitation." Drafts are not named,
  // although the server deletes every draft of the leaver (immediately, irreversibly), and the shared ones stay as "Former member".
  await expect(dialog).toContainText(/drafts in this team are deleted immediately and permanently/i);
  await expect(dialog).toContainText('Former member');
  await dialog.getByRole('button', { name: 'Cancel' }).click();
  await menuGo(page, 'Teams');
});

test('QA-D8 (Minor, AC-S057-4 spirit) pressing Create link twice quickly makes exactly one link', async ({ page }) => {
  await page.goto('/');
  await loginAs(page, 'coachA');
  await openTeam(page, FALCONS);
  await page.getByTestId('invite-create').dblclick();
  // Fixed 24.12.2026: the button stays shut for 700 ms after the answer (before, the second click of WebKit's double press came after the first answer: two links).
  await expect(page.getByTestId('invitation-row')).toHaveCount(1);
  await page.waitForTimeout(500);
  await expect(page.getByTestId('invitation-row')).toHaveCount(1);
});

test('QA-D6 (Minor, AC-S064-4) a double press on Send stores one comment and clears the field (no server dedupe, by decision)', async ({ page }) => {
  await page.goto('/');
  await loginAs(page, 'coachA');
  const id = await newTactic(page, 'Talk about it', 'team');
  await page.goto(`/tactics/${id}`);
  await page.getByTestId('comment-input').fill('Same words');
  await page.getByTestId('comment-send').dblclick();
  await expect(page.getByTestId('comment-input')).toHaveValue('');
  await expect(page.getByTestId('comment')).toHaveCount(1);
  await page.waitForTimeout(300);
  await expect(page.getByTestId('comment')).toHaveCount(1);
});
