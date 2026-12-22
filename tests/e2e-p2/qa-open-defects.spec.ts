import type { Page } from '@playwright/test';
import { dragBy, expect, freshLinkPath, menuGo, openLinkAs, openTeam, signIn as loginAs, logout, test } from './fixtures';

/**
 * Phase 2 QA pass (22.12.2026): OPEN DEFECTS. Each test states the expected behaviour from the acceptance criterion and is marked
 * `test.fixme` with the defect id, so the suite stays green and the failing expectation is kept ready. Nothing here is quarantined
 * silently: the defect list with severity is in `docs/03-qa-review.md`, "Phase 2 QA pass (22.12.2026)". When a defect is fixed,
 * remove the `fixme` (the test then runs as a regression test) and move it to the spec of its story.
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

test.fixme('QA-D1 (Major, AC-S053-2) a link to a tactic of another own team switches the active team to it', async ({ page }) => {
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

test.fixme('QA-D2 (Minor, AC-S115-3 spirit) the join page, the Teams page and the Profile have no horizontal scroll at 360 px with a 40-character team name without spaces', async ({ page }) => {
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

test.fixme('QA-D3 (Minor, AC-S046-1) pressing Create team twice quickly makes one team and shows no error', async ({ page }) => {
  await page.goto('/');
  await loginAs(page, 'admin');
  await menuGo(page, 'Admin');
  await page.getByTestId('create-name-input').fill('Double Press FC');
  await page.getByTestId('create-team-submit').dblclick();
  await expect(page.locator('[data-team-name="Double Press FC"]')).toHaveCount(1); // holds: one team
  await expect(page.getByTestId('create-team-error')).toHaveCount(0); // actual: "A team with this name already exists." after a success
});

test.fixme('QA-D4 (Minor, AC-S061-6, known: backlog STORY-061) Escape or Cancel in the edit dialog with changed text warns before dropping it', async ({ page }) => {
  await page.goto('/');
  await loginAs(page, 'playerA1');
  const id = await newTactic(page, 'Warn me', 'team');
  await page.goto(`/tactics/${id}`);
  await page.getByTestId('tactic-edit').click();
  await page.getByTestId('edit-name').fill('Changed but not saved');
  await page.keyboard.press('Escape');
  // Expected: a question ("Discard changes?") or the dialog stays. Actual: the dialog closes and the text is lost with no warning.
  await expect(page.getByRole('alertdialog').or(page.getByTestId('edit-name'))).toBeVisible();
});

test.fixme('QA-D5 (Major, AC-S052-4 / decision 14) the leave and the remove dialogs say that the leaver\'s drafts are deleted at once', async ({ page }) => {
  await page.goto('/');
  await loginAs(page, 'playerA1');
  await newTactic(page, 'My private draft', 'private');
  await openTeam(page, FALCONS);
  await page.getByTestId('leave-team').click();
  const dialog = page.getByRole('dialog', { name: `Leave ${FALCONS}?` });
  // Actual text: "You will lose access to the tactics shared with this team. You can join again only with a new invitation." Drafts are not named,
  // although the server deletes every draft of the leaver (immediately, irreversibly), and the shared ones stay as "Former member".
  await expect(dialog).toContainText(/draft/i);
  await menuGo(page, 'Teams');
});

test.fixme('QA-D8 (Minor, AC-S057-4 spirit) pressing Create link twice quickly makes exactly one link', async ({ page }) => {
  await page.goto('/');
  await loginAs(page, 'coachA');
  await openTeam(page, FALCONS);
  await page.getByTestId('invite-create').dblclick();
  // Actual (about 1 run in 4 in WebKit under load, a button that is not guarded against a second press before it re-renders): two pending links.
  await expect(page.getByTestId('invitation-row')).toHaveCount(1);
  await page.waitForTimeout(500);
  await expect(page.getByTestId('invitation-row')).toHaveCount(1);
});
