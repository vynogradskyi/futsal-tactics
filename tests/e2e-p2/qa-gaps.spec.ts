import type { Page } from '@playwright/test';
import { dragBy, expect, freshLinkPath, openLinkAs, openTeam, signIn as loginAs, logout, test, signedInMarker } from './fixtures';

/**
 * Phase 2 QA pass (22.12.2026): acceptance criteria that had no UI test. Synthetic people and teams of the fake build only.
 * The fake world lives in this tab's `sessionStorage`; a few tests read or seed it directly (said in the test) because a second
 * person cannot act in the same tab at the same moment.
 */

const FALCONS = 'Synthetic Falcons';
const OWLS = 'Synthetic Owls';
const WORLD = 'futsal.fake.world';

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

/** A new board after a save: the finished recording is discarded (the board of a saved recording stays on screen). */
async function freshBoard(page: Page): Promise<void> {
  await page.goto('/');
  await page.getByTestId('discard').click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Discard', exact: true }).click();
}

/** The text of the "not found" page after opening `path` (the page must have settled on it). */
async function notFoundText(page: Page, path: string): Promise<string> {
  await page.goto(path);
  await expect(page.getByTestId('not-found')).toBeVisible();
  // The person's own name and initials (the top of the side menu, STORY-150) are not part of the page's words: the header and the page column are compared.
  const page_ = page.getByTestId('not-found');
  const words = `${await page_.locator('.p2-head').innerText()}\n${await page_.locator('.p2-col').innerText()}`;
  return words.split('\n').filter((l) => l.trim().length > 2).join('\n');
}

test('AC-S060-2 every tactic that cannot be read is the one identical "not found" page: nonexistent, deleted, long id, another draft, another team', async ({ page }) => {
  await page.goto('/');
  await loginAs(page, 'playerA1');
  const draft = await newTactic(page, 'Secret draft title', 'private');
  await freshBoard(page);
  const shared = await newTactic(page, 'Shared title for Falcons', 'team');
  await freshBoard(page);
  const gone = await newTactic(page, 'Deleted title', 'team');
  await page.goto(`/tactics/${gone}`);
  await page.getByTestId('tactic-delete').click();
  await page.getByTestId('delete-dialog-confirm').click();
  await expect(page.getByTestId('library-empty').or(page.getByTestId('library-list'))).toBeVisible();

  const reference = await notFoundText(page, '/tactics/tac_zzzzzzzzzzzzzzzzzzzz'); // well formed, never existed
  expect(reference.length).toBeGreaterThan(5);
  expect(await notFoundText(page, `/tactics/${gone}`)).toBe(reference); // deleted
  expect(await notFoundText(page, `/tactics/${'a'.repeat(300)}`)).toBe(reference); // very long id
  expect(await notFoundText(page, '/tactics/..%2F..%2Fteams')).toBe(reference); // path trickery
  expect(await notFoundText(page, '/tactics/<img src=x>')).toBe(reference);

  // Another member of the same team: the draft is not found, the shared tactic is readable (control, so "not found" means something).
  await logout(page);
  await loginAs(page, 'playerA2');
  expect(await notFoundText(page, `/tactics/${draft}`)).toBe(reference);
  await page.goto(`/tactics/${shared}`);
  await expect(page.getByTestId('tactic-stage')).toBeVisible();
  // A member of another team and the platform Admin, who is in no team: the same page for the draft and for the shared tactic.
  await logout(page);
  await loginAs(page, 'playerB1');
  expect(await notFoundText(page, `/tactics/${shared}`)).toBe(reference);
  expect(await notFoundText(page, `/tactics/${draft}`)).toBe(reference);
  await expect(page.locator('body')).not.toContainText('Shared title for Falcons');
  await logout(page);
  await loginAs(page, 'admin');
  await page.goto(`/tactics/${shared}`);
  await expect(page.getByTestId('no-access-admin').or(page.getByTestId('not-found'))).toBeVisible();
  await expect(page.locator('body')).not.toContainText('Shared title for Falcons');
  await expect(page.getByTestId('tactic-stage')).toHaveCount(0);
});

test('AC-S060-2 a logged-out person who opens a tactic address is offered the login and nothing of the tactic', async ({ page }) => {
  await page.goto('/');
  await loginAs(page, 'playerA1');
  const id = await newTactic(page, 'Members only title', 'team');
  await logout(page);
  await page.goto(`/tactics/${id}`);
  await expect(page.getByRole('dialog', { name: 'Log in' })).toBeVisible();
  await expect(page.getByTestId('tactic-stage')).toHaveCount(0);
  await expect(page.locator('body')).not.toContainText('Members only title');
});

test('AC-S053-2 a link to a tactic of another own team opens it (the switch of the active team is QA-D1); a team the person is not in is "not found"', async ({ page }) => {
  await page.goto('/');
  // Gus (Owls) gets a link to Falcons, so he is in two teams; Casey saves a shared tactic in Falcons first.
  await loginAs(page, 'coachA');
  const tacticInFalcons = await newTactic(page, 'Falcons corner', 'team');
  await openTeam(page, FALCONS);
  await page.getByTestId('invite-create').click();
  const link = await freshLinkPath(page);
  await logout(page);
  await openLinkAs(page, link, 'playerB1');
  await page.getByTestId('join-accept').click();
  await expect(page.getByTestId('team-chip')).toBeVisible();
  const chip = page.getByTestId('team-chip');
  // The first team is the active one; choose Owls, then open the Falcons tactic by its address.
  await chip.click();
  await page.getByRole('dialog', { name: 'Your teams' }).getByRole('radio', { name: new RegExp(OWLS) }).click();
  await expect(chip).toHaveAttribute('aria-label', `Active team: ${OWLS}. Change team`);
  await page.goto(`/tactics/${tacticInFalcons}`);
  await expect(page.getByTestId('tactic-stage')).toBeVisible();
  await expect(page.getByRole('heading', { level: 1, name: 'Falcons corner' })).toBeVisible();
  await logout(page);
  // Eli is in Falcons only: the same address of a tactic in Owls (made by Dana) is "not found", with no hint that it exists.
  await loginAs(page, 'coachB');
  await freshBoard(page);
  const inOwls = await newTactic(page, 'Owls secret press', 'team');
  await logout(page);
  await loginAs(page, 'playerA1');
  await page.goto(`/tactics/${inOwls}`);
  await expect(page.getByTestId('not-found')).toBeVisible();
  await expect(page.locator('body')).not.toContainText('Owls');
  await expect(page.locator('body')).not.toContainText('Owls secret press');
});

/** Adds `count` synthetic comments to the tactic straight into the saved fake world, then reloads, so the page reads them like any others. */
async function seedComments(page: Page, teamId: string, tacticId: string, authorUid: string, count: number): Promise<void> {
  await page.evaluate(
    ([key, team, tactic, author, n]) => {
      const world = JSON.parse(sessionStorage.getItem(key as string) ?? '{}') as Record<string, Record<string, unknown>>;
      const base = Date.now() - 10_000_000;
      for (let i = 0; i < (n as number); i++) {
        const id = `com_seeded${String(i).padStart(10, '0')}`;
        world[`apps/futsal/teams/${team}/tactics/${tactic}/comments/${id}`] = { id, tacticId: tactic, authorUid: author, body: `Seeded comment ${i + 1}`, createdAt: base + i * 1000 };
      }
      // Written by hand, so the count kept by the server is stale: drop it, as for a tactic from before counters (the next comment recounts, STORY-140).
      delete world[`apps/futsal/teams/${team}/tactics/${tactic}`]?.['commentCount'];
      sessionStorage.setItem(key as string, JSON.stringify(world));
    },
    [WORLD, teamId, tacticId, authorUid, count],
  );
}

test('AC-S064-6 a long thread (the 200-comment cap) shows the newest 50 and folds the rest behind "Show earlier"', async ({ page }) => {
  await page.goto('/');
  await loginAs(page, 'playerA1');
  const id = await newTactic(page, 'Long thread', 'team');
  const ids = await page.evaluate((key) => {
    const world = JSON.parse(sessionStorage.getItem(key) ?? '{}') as Record<string, { uid?: string }>;
    const tactic = Object.keys(world).find((k) => /\/tactics\/[^/]+$/.test(k))!;
    const m = /teams\/([^/]+)\/tactics\/([^/]+)$/.exec(tactic)!;
    const author = (world[tactic] as unknown as { authorUid: string }).authorUid;
    return { team: m[1]!, tactic: m[2]!, author };
  }, WORLD);
  expect(ids.tactic).toBe(id);
  await seedComments(page, ids.team, ids.tactic, ids.author, 200);
  await page.goto(`/tactics/${id}`);
  await expect(page.getByTestId('comments').getByRole('heading', { level: 2 })).toContainText('(200)');
  await expect(page.getByTestId('comment')).toHaveCount(50);
  await expect(page.getByTestId('comment').last()).toContainText('Seeded comment 200');
  await expect(page.getByTestId('comment').first()).toContainText('Seeded comment 151');
  await page.getByTestId('comments-earlier').click();
  await expect(page.getByTestId('comment')).toHaveCount(100);
  for (let i = 0; i < 3; i++) if (await page.getByTestId('comments-earlier').count()) await page.getByTestId('comments-earlier').click();
  await expect(page.getByTestId('comment')).toHaveCount(200);
  await expect(page.getByTestId('comments-earlier')).toHaveCount(0);
  // The 201st is refused by the server cap with a message and the text stays.
  await page.getByTestId('comment-input').fill('the 201st');
  await page.getByTestId('comment-send').click();
  await expect(page.getByTestId('comment-error')).toBeVisible();
  await expect(page.getByTestId('comment-input')).toHaveValue('the 201st');
  await expect(page.getByTestId('comment')).toHaveCount(200);
});

test('AC-S042-2 a session token that is no longer accepted shows the expiry banner (STORY-042, no silent redirect), never a broken page; signing in again returns to the same screen', async ({ page }) => {
  await page.goto('/');
  await loginAs(page, 'playerA1');
  await expect(signedInMarker(page)).toBeVisible();
  const token = await page.evaluate(() => {
    const k = Object.keys(sessionStorage).find((x) => /token/i.test(x))!;
    const v = sessionStorage.getItem(k)!;
    sessionStorage.setItem(k, 'expired-or-garbage');
    return v.length;
  });
  expect(token).toBeGreaterThan(10);
  await page.goto('/teams');
  // The person had a session on this tab: the banner says it ended, the page stays (no redirect), no team list, no blank page or raw error.
  await expect(page.getByTestId('session-expired')).toContainText('Your session has expired. Sign in again to continue.');
  expect(new URL(page.url()).pathname).toBe('/teams');
  await expect(page.getByTestId('teams-page')).toHaveCount(0);
  await expect(page.locator('body')).not.toContainText(/undefined|\[object|NaN/);
  // Sign in again: the login screen over the board, then the screen he asked for.
  await page.getByTestId('session-expired-signin').click();
  await expect(page.getByRole('dialog', { name: 'Log in' })).toBeVisible();
  await expect(page.getByTestId('board')).toBeVisible();
  await page.getByTestId('persona-playerA1').click();
  await expect(page.getByTestId('teams-page')).toBeVisible();
  await expect(page.getByTestId('session-expired')).toHaveCount(0);
});

async function stored(page: Page): Promise<Record<string, unknown>[]> {
  return page.evaluate((key) => {
    const world = JSON.parse(sessionStorage.getItem(key) ?? '{}') as Record<string, Record<string, unknown>>;
    return Object.entries(world).filter(([k]) => /\/teams\/[^/]+\/tactics\/[^/]+$/.test(k)).map(([, v]) => v);
  }, WORLD);
}

test('AC-S052-4 AC-S081-2 leaving deletes the leaver\'s drafts at once; shared tactics stay as "Former member" and are not given back after a new invitation', async ({ page }) => {
  await page.goto('/');
  await loginAs(page, 'playerA1');
  await newTactic(page, 'Eli private draft', 'private');
  await freshBoard(page);
  const shared = await newTactic(page, 'Eli shared plan', 'team');
  expect(await stored(page)).toHaveLength(2);
  await openTeam(page, FALCONS);
  await page.getByTestId('leave-team').click();
  await page.getByRole('dialog', { name: `Leave ${FALCONS}?` }).getByRole('button', { name: 'Leave team' }).click();
  await expect(page.getByTestId('no-team').or(page.getByTestId('profile-no-team')).first()).toBeVisible();
  const left = await stored(page);
  expect(left).toHaveLength(1); // the draft is gone, no copy anywhere
  expect(left[0]).toMatchObject({ title: 'Eli shared plan', visibility: 'team', authorUid: null });
  expect(JSON.stringify(left)).not.toContain('Eli private draft');
  await logout(page);
  await loginAs(page, 'playerA2');
  await page.goto(`/tactics/${shared}`);
  await expect(page.getByTestId('tactic-former')).toBeVisible();
  await expect(page.getByTestId('tactic-edit')).toHaveCount(0);
  await expect(page.getByTestId('tactic-delete')).toHaveCount(0);
  await expect(page.locator('body')).not.toContainText('Eli Player');
  await logout(page);
  // A new invitation gives a new membership, not the old tactic back.
  await loginAs(page, 'coachA');
  await openTeam(page, FALCONS);
  await page.getByTestId('invite-create').click();
  const link = await freshLinkPath(page);
  await logout(page);
  await openLinkAs(page, link, 'playerA1');
  await page.getByTestId('join-accept').click();
  await expect(page.getByTestId('my-role')).toHaveText('You: Player');
  await page.goto(`/tactics/${shared}`);
  await expect(page.getByTestId('tactic-former')).toBeVisible();
  await expect(page.getByTestId('tactic-edit')).toHaveCount(0);
  await expect(page.getByTestId('tactic-delete')).toHaveCount(0);
});
