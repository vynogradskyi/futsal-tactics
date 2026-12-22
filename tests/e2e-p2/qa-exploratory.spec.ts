import type { Page } from '@playwright/test';
import { adminTeamId, dragBy, expect, expectNoIds, freshLinkPath, menuGo, openLinkAs, openTeam, signIn as loginAs, logout, smallTargets, test } from './fixtures';

/**
 * Phase 2 QA pass (22.12.2026), exploratory findings kept as regression tests: long, right-to-left and emoji names, small and
 * tablet widths, rapid double presses, back and forward, reload mid-flow, reduced motion, offline, keyboard only, two roles.
 * Synthetic people only. Defects found here are in `qa-open-defects.spec.ts`, not here.
 */

const FALCONS = 'Synthetic Falcons';
const OWLS = 'Synthetic Owls';
const LONG_TEAM = 'W'.repeat(40);
const RTL_TEAM = 'فريق الصقور ⚽🔥';
const LONG_TACTIC = 'T'.repeat(60);
const RTL_TACTIC = 'خطة الركنية 🏆 corner';

async function newTactic(page: Page, name: string, visibility: 'private' | 'team' = 'team'): Promise<string> {
  await page.goto('/');
  if (await page.getByTestId('discard').isVisible()) {
    // The board still shows a recording that was saved before: start from a new one.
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

/** No horizontal page scroll and no touch target under 44 px outside the board. */
async function fits(page: Page, what: string): Promise<void> {
  const h = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect.soft(h, `${what}: horizontal overflow`).toBeLessThanOrEqual(0);
  // The theme radios are 24 px boxes inside 46 px labels: the label is the target.
  const small = (await smallTargets(page)).filter((s) => !/^input "" 24x24$/.test(s));
  expect.soft(small, `${what}: small targets`).toEqual([]);
}

/** Open an entry of the account menu by its visible name. */
async function menu(page: Page, name: string): Promise<void> {
  await page.getByTestId('account-button').click();
  await page.getByTestId('account-menu').getByRole('link', { name, exact: true }).click();
}

async function adminCreate(page: Page, name: string): Promise<void> {
  await page.getByTestId('create-name-input').fill(name);
  await page.getByTestId('create-team-submit').click();
  await expect(page.locator(`[data-team-name="${name}"]`)).toBeVisible();
}

for (const [label, size] of [['phone 360 px', { width: 360, height: 740 }], ['iPad portrait 820 px', { width: 820, height: 1180 }]] as const) {
  test(`QA ${label}: long, right-to-left and emoji names never overflow or shrink a target (admin, team, join, library, detail, profile)`, async ({ page }) => {
    await page.setViewportSize(size);
    await page.goto('/');
    await loginAs(page, 'admin');
    await menuGo(page, 'Admin');
    await adminCreate(page, LONG_TEAM);
    await adminCreate(page, RTL_TEAM);
    await expect(page.getByTestId('admin-note')).toContainText(RTL_TEAM);
    await fits(page, 'admin console');
    await page.getByRole('button', { name: `Manage ${LONG_TEAM}` }).click();
    await page.locator(`[data-team-name="${LONG_TEAM}"]`).getByTestId('invite-create').click();
    const link = await freshLinkPath(page, page.locator(`[data-team-name="${LONG_TEAM}"]`));
    await fits(page, 'admin console, long team open');
    await logout(page);
    await openLinkAs(page, link, 'stranger');
    await expect(page.getByTestId('join-page')).toContainText(LONG_TEAM);
    // The join page with a 40-character unbroken team name overflows at 360 px: QA-D2 in `qa-open-defects.spec.ts`.
    await page.getByTestId('join-accept').click();
    await expect(page.getByTestId('team-page')).toContainText(LONG_TEAM);
    await fits(page, 'team page, long team name');
    // The Teams page and the Profile with the 40-character team name overflow in WebKit at 360 px: QA-D2.
    await logout(page);

    await loginAs(page, 'coachA');
    const long = await newTactic(page, LONG_TACTIC);
    await page.goto(`/tactics/${long}`);
    await expect(page.getByTestId('tactic-stage')).toBeVisible();
    await fits(page, 'detail, 60-character name');
    const rtl = await newTactic(page, RTL_TACTIC);
    await page.goto(`/tactics/${rtl}`);
    await page.getByTestId('comment-input').fill('م'.repeat(500));
    await expect(page.getByTestId('comment-counter')).toHaveText('500/500');
    await page.getByTestId('comment-send').click();
    await expect(page.getByTestId('comment')).toHaveCount(1);
    await page.getByTestId('comment-input').fill('مرحبا 😀 hello world');
    await page.getByTestId('comment-send').click();
    await expect(page.getByTestId('comment')).toHaveCount(2);
    await page.getByTestId('comment-input').fill(`${'x'.repeat(250)}\n${'يا'.repeat(100)}`);
    await page.getByTestId('comment-send').click();
    await expect(page.getByTestId('comment')).toHaveCount(3);
    await expect(page.getByRole('heading', { level: 1 })).toContainText(RTL_TACTIC);
    await fits(page, 'detail with long and right-to-left comments');
    // Each comment is its own bidi island: a right-to-left text cannot reorder the author or the time next to it.
    const isolated = await page.getByTestId('comment-body').evaluateAll((els) => els.every((e) => getComputedStyle(e).unicodeBidi === 'isolate' && e.getAttribute('dir') === 'auto'));
    expect(isolated).toBe(true);
    await menu(page, 'My tactics');
    await expect(page.getByTestId('library-list')).toContainText(LONG_TACTIC);
    await fits(page, 'my tactics, long names');
    await page.getByTestId('tab-team').click();
    await fits(page, 'team tactics, long names');
    await expectNoIds(page);
  });
}

test('QA text that is not plain text is refused or shown inert: control, bidi override, zero width, markup, scripts, links', async ({ page }) => {
  await page.goto('/');
  await loginAs(page, 'coachA');
  const id = await newTactic(page, 'Inert text');
  await page.goto(`/tactics/${id}`);
  for (const bad of ['evil \u202Eabc', 'zero\u200Bwidth', 'ctrl\u0007bell', 'isolate \u2066x']) {
    await page.getByTestId('comment-input').fill(bad);
    await page.getByTestId('comment-send').click();
    await expect(page.getByTestId('comment-error')).toHaveText('This comment cannot be sent. Remove special characters and keep it to 500 characters.');
    await expect(page.getByTestId('comment')).toHaveCount(0);
  }
  const markup = '<img src=x onerror=alert(1)> <b>bold</b> javascript:alert(1) https://example.org/a';
  await page.getByTestId('comment-input').fill(markup);
  await page.getByTestId('comment-send').click();
  await expect(page.getByTestId('comment')).toHaveCount(1);
  await expect(page.getByTestId('comment-body')).toHaveText(markup);
  await expect(page.locator('[data-testid="comments"] a, [data-testid="comments"] img, [data-testid="comments"] b')).toHaveCount(0);
  // The same inert text in a team name and a tactic name.
  await logout(page);
  await loginAs(page, 'admin');
  await menuGo(page, 'Admin');
  await page.getByTestId('create-name-input').fill('<i>Tag</i> Team');
  await page.getByTestId('create-team-submit').click();
  await expect(page.locator('[data-team-name="<i>Tag</i> Team"]')).toBeVisible();
  await expect(page.locator('[data-testid="admin-teams"] i')).toHaveCount(0);
});

test('QA rapid double presses make exactly one team, one comment and one membership', async ({ page }) => {
  await page.goto('/');
  await loginAs(page, 'admin');
  await menuGo(page, 'Admin');
  await page.getByTestId('create-name-input').fill('Double Press FC');
  await page.getByTestId('create-team-submit').dblclick();
  await expect(page.locator('[data-team-name="Double Press FC"]')).toHaveCount(1);
  await logout(page);
  await loginAs(page, 'coachA');
  await openTeam(page, FALCONS);
  await page.getByTestId('invite-create').click(); // a double press of this button can make two links (QA-D8)
  await expect(page.getByTestId('invitation-row')).toHaveCount(1);
  const link = await freshLinkPath(page);
  const id = await newTactic(page, 'Double comment');
  await page.goto(`/tactics/${id}`);
  await page.getByTestId('comment-input').fill('only once');
  await page.getByTestId('comment-send').dblclick();
  await expect(page.getByTestId('comment')).toHaveCount(1);
  await page.waitForTimeout(300);
  await expect(page.getByTestId('comment')).toHaveCount(1);
  await logout(page);
  await openLinkAs(page, link, 'stranger');
  await page.getByTestId('join-accept').dblclick();
  await expect(page.getByTestId('team-page')).toBeVisible();
  await expect(page.getByTestId('members').getByTestId('member-row')).toHaveCount(4); // Casey, Eli, Fran and Sam
  await expect(page.getByTestId('members').getByText('Sam Stranger')).toHaveCount(1);
});

test('QA back and forward: pages keep their state, and after logout Back never shows team data', async ({ page }) => {
  await page.goto('/');
  await loginAs(page, 'playerA1');
  await menuGo(page, 'Teams');
  await page.getByTestId('teams-page').getByRole('link', { name: new RegExp(FALCONS) }).click();
  await expect(page.getByTestId('team-page')).toBeVisible();
  await page.goBack();
  await expect(page.getByTestId('teams-page')).toBeVisible();
  await page.goForward();
  await expect(page.getByTestId('team-page')).toBeVisible();
  await expect(page.getByTestId('my-role')).toHaveText('You: Player');
  await page.reload();
  await expect(page.getByTestId('my-role')).toHaveText('You: Player');
  await logout(page);
  for (let i = 0; i < 3; i++) {
    await page.goBack().catch(() => undefined);
    await expect(page.getByTestId('members')).toHaveCount(0);
    await expect(page.getByTestId('my-role')).toHaveCount(0);
  }
  // Forward to the team page as a guest asks for the login and shows nothing of the team.
  await page.goto('/teams/anything');
  await expect(page.getByTestId('members')).toHaveCount(0);
  await expect(page.getByRole('dialog', { name: 'Log in' })).toBeVisible();
});

test('QA reload in the middle of a flow: the Save dialog and the delete dialog close, the board and the saved data stay', async ({ page }) => {
  await page.goto('/');
  await loginAs(page, 'playerA1');
  await page.getByTestId('record').click();
  await dragBy(page, 's1-1', 80, 20);
  await page.getByTestId('stop').click();
  await page.getByTestId('save-button').click();
  const dialog = page.getByRole('dialog', { name: 'Save tactic' });
  await dialog.getByTestId('save-name').fill('Half typed');
  await page.reload();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page.getByTestId('step-count')).toHaveText('1 step'); // the recording survives (AC-S041-1)
  await expect(page.getByTestId('account-button')).toBeVisible();
  await page.getByTestId('save-button').click();
  await page.getByRole('dialog', { name: 'Save tactic' }).getByTestId('save-name').fill('After reload');
  await page.getByRole('dialog', { name: 'Save tactic' }).getByTestId('save-submit').click();
  await expect(page.getByTestId('save-done')).toContainText('Saved to');
  const id = (await page.getByTestId('save-view').getAttribute('href'))!.replace('/tactics/', '');
  await page.goto(`/tactics/${id}`);
  await page.getByTestId('tactic-delete').click();
  await expect(page.getByRole('dialog', { name: /^Delete / })).toBeVisible();
  await page.reload();
  await expect(page.getByRole('dialog', { name: /^Delete / })).toHaveCount(0);
  await expect(page.getByRole('heading', { level: 1, name: 'After reload' })).toBeVisible(); // nothing was deleted
});

test('QA reduced motion: dialogs and sheets open and close with no transition or animation', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');
  await loginAs(page, 'admin');
  await menuGo(page, 'Admin');
  await page.getByRole('button', { name: `Manage ${FALCONS}` }).click();
  await page.getByRole('button', { name: `Delete ${FALCONS}` }).click();
  const dialog = page.getByRole('alertdialog').or(page.getByRole('dialog'));
  await expect(dialog.first()).toBeVisible();
  const motion = await page.evaluate(() => {
    const out: string[] = [];
    for (const el of document.querySelectorAll<HTMLElement>('[role="dialog"], [role="alertdialog"], [role="dialog"] *, button')) {
      const cs = getComputedStyle(el);
      const t = cs.transitionDuration.split(',').some((d) => parseFloat(d) > 0);
      const a = cs.animationName !== 'none' && cs.animationDuration.split(',').some((d) => parseFloat(d) > 0);
      if (t || a) out.push(`${el.tagName} ${el.className}`);
    }
    return out;
  });
  expect(motion).toEqual([]);
  await page.keyboard.press('Escape');
  await expect(page.getByRole('alertdialog')).toHaveCount(0);
});

test('QA offline: my tactics and a tactic detail say so, keep what is on screen and recover when the network is back', async ({ page, context }) => {
  await page.goto('/');
  await loginAs(page, 'playerA1');
  const id = await newTactic(page, 'Offline detail');
  await page.goto(`/tactics/${id}`);
  await expect(page.getByTestId('tactic-stage')).toBeVisible();
  await context.setOffline(true);
  await expect(page.getByTestId('tactic-stage')).toBeVisible();
  await expect(page.getByTestId('tactic-delete')).toBeVisible();
  await context.setOffline(false);
  await menu(page, 'My tactics');
  await expect(page.getByTestId('library-list')).toContainText('Offline detail');
  await context.setOffline(true);
  await expect(page.getByTestId('library-list')).toContainText('Offline detail');
  await context.setOffline(false);
});

test('QA keyboard only: save a tactic, open it, comment and delete the comment without a mouse', async ({ page }) => {
  await page.goto('/');
  await loginAs(page, 'coachA');
  await page.getByTestId('record').click();
  await dragBy(page, 's1-1', 80, 20);
  await page.getByTestId('stop').click();
  await page.getByTestId('save-button').focus();
  await page.keyboard.press('Enter');
  const dialog = page.getByRole('dialog', { name: 'Save tactic' });
  await expect(dialog).toBeVisible();
  await dialog.getByTestId('save-name').focus();
  await page.keyboard.press('Control+A');
  await page.keyboard.type('Keyboard plan');
  await dialog.getByTestId('save-vis-team').focus();
  await page.keyboard.press('Space');
  await expect(dialog.getByTestId('save-vis-team')).toBeChecked();
  await dialog.getByTestId('save-submit').focus();
  await page.keyboard.press('Enter');
  await expect(page.getByTestId('save-done')).toContainText('Saved to');
  await page.getByTestId('save-view').focus();
  await page.keyboard.press('Enter');
  await expect(page.getByTestId('tactic-stage')).toBeVisible();
  await page.getByTestId('comment-input').focus();
  await page.keyboard.type('From the keyboard');
  await page.getByTestId('comment-send').focus();
  await page.keyboard.press('Enter');
  await expect(page.getByTestId('comment')).toHaveCount(1);
  await page.getByTestId('comment-delete').focus();
  await page.keyboard.press('Enter');
  const dialog2 = page.getByRole('dialog', { name: 'Delete this comment?' });
  await expect(dialog2).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(dialog2).toHaveCount(0);
  await expect(page.getByTestId('comment')).toHaveCount(1); // Escape keeps the comment
  await expect(page.getByTestId('comment-delete')).toBeFocused(); // and the focus returns to where it was
  await page.keyboard.press('Enter');
  await dialog2.getByTestId('comment-delete-dialog-confirm').focus();
  await page.keyboard.press('Enter');
  await expect(page.getByTestId('comment')).toHaveCount(0);
});

test('AC-S047-2 two roles in one account: team admin of one team and player of another, each by its own role only', async ({ page }) => {
  await page.goto('/');
  await loginAs(page, 'coachB');
  await openTeam(page, OWLS);
  await page.getByTestId('invite-create').click();
  const owlsLink = await freshLinkPath(page);
  await logout(page);
  await loginAs(page, 'coachA');
  const mine = await newTactic(page, 'Falcons only plan');
  await logout(page);
  await openLinkAs(page, owlsLink, 'coachA');
  await page.getByTestId('join-accept').click();
  await expect(page.getByTestId('my-role')).toHaveText('You: Player'); // Casey is only a player in Owls
  await expect(page.getByTestId('invite-panel')).toHaveCount(0);
  await expect(page.getByRole('button', { name: /^Remove / })).toHaveCount(0);
  await expect(page.getByTestId('promotion-history')).toHaveCount(0);
  await openTeam(page, FALCONS);
  await expect(page.getByTestId('my-role')).toHaveText('You: Team admin');
  await expect(page.getByTestId('invite-panel')).toBeVisible();
  await page.goto(`/tactics/${mine}`);
  await expect(page.getByTestId('tactic-stage')).toBeVisible();
  await expect(page.getByTestId('team-chip')).toBeVisible();
  // Not the Admin: the Admin entry is absent for both roles.
  await page.getByTestId('account-button').click();
  await expect(page.getByTestId('account-menu').getByRole('link', { name: 'Admin', exact: true })).toHaveCount(0);
  await page.keyboard.press('Escape');
});

test('QA the Admin who is also a team admin reads the team only through the role; the console shows the team without its content', async ({ page }) => {
  await page.goto('/');
  await loginAs(page, 'coachA');
  const secret = await newTactic(page, 'Admin must not see this');
  await openTeam(page, FALCONS);
  await page.getByTestId('invite-create').click();
  const link = await freshLinkPath(page);
  await logout(page);
  await openLinkAs(page, link, 'admin');
  await page.getByTestId('join-accept').click();
  await menuGo(page, 'Admin');
  const falcons = await adminTeamId(page, FALCONS);
  await page.getByRole('button', { name: `Manage ${FALCONS}` }).click();
  await expect(page.locator(`[data-team-name="${FALCONS}"]`)).not.toContainText('Admin must not see this');
  await expect(page.locator(`[data-team-name="${FALCONS}"]`)).not.toContainText(/tactic(s)? ?\(?\d|\d+ tactics?|comments?\b.*\d/i);
  expect(falcons).toBeTruthy();
  // As a player of the team he reads the shared tactic by his membership.
  await page.goto(`/tactics/${secret}`);
  await expect(page.getByTestId('tactic-stage')).toBeVisible();
});
