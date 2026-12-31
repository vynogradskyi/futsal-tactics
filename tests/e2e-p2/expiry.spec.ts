import type { Page } from '@playwright/test';
import { ACCOUNT_CHUNK, boardFraction, dragBy, expect, logout, pageFits, signIn, smallTargets, test, signedInMarker, openMenu, menuGo } from './fixtures';

/**
 * STORY-042, PM ruling 4 (AC4.1 to AC4.4): the expiry banner and the neutral invitation page. Synthetic people of the fake build only. The fake build's
 * test aids (`__futsalFake.advanceClock`, `.deleteMyAccountElsewhere`, `.callAs`) live in the fake chunk, which the real build never contains.
 */
const TEXT = 'Your session has expired. Sign in again to continue.';
type Fake = { advanceClock(ms: number): void; deleteMyAccountElsewhere(): Promise<void>; callAs(p: string, r: string, params?: Record<string, string>, body?: unknown): Promise<{ ok: boolean; value?: unknown; code?: string }> };
const fake = <T,>(page: Page, f: (x: Fake) => T | Promise<T>): Promise<T> => page.evaluate(`(${f.toString()})(window.__futsalFake)`) as Promise<T>;

const expire = (page: Page): Promise<void> => fake(page, (x) => x.advanceClock(9 * 3_600_000));
const boardJson = (page: Page) => page.evaluate(() => localStorage.getItem('futsal.board'));
const banner = (page: Page) => page.getByTestId('session-expired');

async function record(page: Page, stop = false): Promise<void> {
  await page.getByTestId('record').click();
  await dragBy(page, 's1-1', 80, 20);
  await expect(page.getByTestId('step-count')).toHaveText('1 step');
  if (stop) await page.getByTestId('stop').click(); // Save is offered for a finished recording
}

test('AC4.1 the token passes its expiry: the banner with the exact text on the board, a live region, Sign in first in the Tab order and 44 px; nothing on the board changes', async ({ page }) => {
  await page.goto('/');
  await record(page);
  await signIn(page, 'coachA');
  const stored = await boardJson(page);
  const at = await boardFraction(page, 's1-1');
  await expect(banner(page)).toHaveCount(0);
  await expire(page);
  await expect(banner(page)).toHaveText(new RegExp(`^${TEXT}\\s*Sign in$`));
  await expect(page.getByTestId('session-expired-region')).toHaveAttribute('role', 'status');
  expect(await page.getByTestId('session-expired-region').evaluate((e) => e.parentElement === document.body && e === document.body.firstElementChild)).toBe(true);
  expect(await page.getByTestId('session-expired-signin').evaluate((e) => e.getBoundingClientRect().height)).toBeGreaterThanOrEqual(44);
  expect((await smallTargets(page)).filter((s) => s.includes('Sign in'))).toEqual([]);
  // keyboard: the first Tab stop of the page
  await page.evaluate(() => {
    (document.activeElement as HTMLElement | null)?.blur();
    document.body.tabIndex = -1; // the sequential navigation starts at the top of the document
    document.body.focus();
    document.body.removeAttribute('tabindex');
  });
  await page.keyboard.press('Tab');
  await expect(page.getByTestId('session-expired-signin')).toBeFocused();
  // nothing changed: no redirect, no sign-out of the screen, the board and the recording are as they were
  expect(new URL(page.url()).pathname).toBe('/');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(signedInMarker(page)).toBeVisible();
  expect(await boardJson(page)).toBe(stored);
  await expect(page.getByTestId('step-count')).toHaveText('1 step');
  await expect(page.getByTestId('rec-indicator')).toBeVisible();
  const after = await boardFraction(page, 's1-1');
  // The banner takes height, so the court is drawn a little smaller; with the menu strip beside it the rounded pixel size differs by half a pixel of about 900.
  expect(Math.abs(after.fx - at.fx)).toBeLessThan(0.002); // the strip gives half-pixel rounding: an explicit tolerance of 0.2% of the board
  expect(Math.abs(after.fy - at.fy)).toBeLessThan(0.002); // the strip gives half-pixel rounding: an explicit tolerance of 0.2% of the board
  // the board still takes a move (it is not frozen)
  await dragBy(page, 's1-2', 60, 10);
  await expect(page.getByTestId('step-count')).toHaveText('2 steps');
});

test('AC4.1 the server answers revoked (the account was deleted elsewhere): the banner on a full page, no redirect to login, the page stays', async ({ page }) => {
  await page.goto('/');
  await signIn(page, 'playerA2');
  await menuGo(page, 'Teams');
  await expect(page.getByTestId('teams-page')).toBeVisible();
  await fake(page, (x) => x.deleteMyAccountElsewhere());
  await expect(banner(page)).toContainText(TEXT);
  await page.waitForTimeout(400);
  expect(new URL(page.url()).pathname).toBe('/teams');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  // the banner is above the page header, and the page shrank instead of being covered
  const b = (await banner(page).boundingBox())!;
  const head = (await page.locator('.p2-head').boundingBox())!;
  expect(head.y).toBeGreaterThanOrEqual(b.y + b.height - 1);
});

test('AC4.1 a plain permission refusal does not raise it (a player cannot create a team)', async ({ page }) => {
  await page.goto('/');
  await signIn(page, 'playerA1');
  const r = await fake(page, (x) => x.callAs('playerA1', 'teams.create', {}, { name: 'Not allowed' }));
  expect(r.ok).toBe(false);
  await menuGo(page, 'Teams');
  await expect(page.getByTestId('teams-page')).toBeVisible();
  await page.waitForTimeout(400);
  await expect(banner(page)).toHaveCount(0);
});

test('AC4.2 a guest never sees it: no account code is loaded, nothing is requested, nothing is shown, the board is untouched', async ({ page, requests }) => {
  await page.goto('/');
  await record(page);
  const stored = await boardJson(page);
  await page.waitForTimeout(600);
  await expect(page.getByTestId('session-expired-region')).toHaveCount(0);
  await expect(banner(page)).toHaveCount(0);
  expect(requests.filter((r) => ACCOUNT_CHUNK.test(r))).toEqual([]);
  expect(await boardJson(page)).toBe(stored);
});

test('AC4.2 a guest who opened and closed the login screen, and a person who logged out on purpose, never get it; logging out while it shows removes it', async ({ page }) => {
  await page.goto('/');
  await page.getByTestId('login-button').click();
  await page.getByTestId('login-close').click();
  await fake(page, (x) => x.advanceClock(9 * 3_600_000));
  await page.waitForTimeout(400);
  await expect(banner(page)).toHaveCount(0);

  await signIn(page, 'coachA');
  await logout(page);
  await page.waitForTimeout(300);
  await expect(banner(page)).toHaveCount(0);

  await signIn(page, 'coachA');
  await expire(page);
  await expect(banner(page)).toBeVisible();
  await openMenu(page);
  await page.getByTestId('logout').click();
  await expect(page.getByTestId('login-button')).toBeVisible();
  await expect(banner(page)).toHaveCount(0);
  await expect(page.getByTestId('board')).toBeVisible();
});

test('AC4.2 after a reload the ended session still shows the banner (the person is not turned into a guest)', async ({ page }) => {
  await page.goto('/');
  await signIn(page, 'coachA');
  await expire(page);
  await expect(banner(page)).toBeVisible();
  await page.reload();
  await expect(banner(page)).toContainText(TEXT);
  await expect(page.getByTestId('board')).toBeVisible();
});

test('AC4.3 Sign in opens the login screen over the board; after it the same screen is back and the banner is gone', async ({ page }) => {
  await page.goto('/');
  await signIn(page, 'coachA');
  await menuGo(page, 'Profile');
  await expect(page.getByTestId('profile-page')).toBeVisible();
  await expire(page);
  await expect(banner(page)).toBeVisible();
  expect(new URL(page.url()).pathname).toBe('/profile'); // the banner alone changed nothing
  await page.getByTestId('session-expired-signin').click();
  await expect(page.getByRole('dialog', { name: 'Log in' })).toBeVisible();
  await expect(page.getByTestId('board')).toBeVisible();
  await expect(banner(page)).toBeVisible(); // it stays until he is in
  await page.getByTestId('persona-coachA').click();
  await expect(page.getByTestId('profile-page')).toBeVisible();
  expect(new URL(page.url()).pathname).toBe('/profile');
  await expect(banner(page)).toHaveCount(0);
  await expect(page.getByTestId('session-expired-region')).toHaveText('');
});

test('AC4.3 closing the login screen keeps the banner and returns to the screen he was on', async ({ page }) => {
  await page.goto('/');
  await signIn(page, 'coachA');
  await menuGo(page, 'Teams');
  await expect(page.getByTestId('teams-page')).toBeVisible();
  await expire(page);
  await page.getByTestId('session-expired-signin').click();
  await expect(page.getByRole('dialog', { name: 'Log in' })).toBeVisible();
  await page.getByTestId('login-close').click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  expect(new URL(page.url()).pathname).toBe('/teams');
  await expect(banner(page)).toBeVisible();
});

test('AC4.3 Save pressed while the session has expired goes to sign-in and the Save dialog resumes with the recording intact; it saves', async ({ page }) => {
  await page.goto('/');
  await record(page, true);
  await signIn(page, 'playerA1');
  await expire(page);
  await expect(banner(page)).toBeVisible();
  const stored = await boardJson(page);
  await page.getByTestId('save-button').click();
  await expect(page.getByRole('dialog', { name: 'Log in' })).toBeVisible();
  await expect(page.getByRole('dialog', { name: 'Save tactic' })).toHaveCount(0);
  await page.getByTestId('persona-playerA1').click();
  const dialog = page.getByRole('dialog', { name: 'Save tactic' });
  await expect(dialog).toBeVisible();
  await expect(banner(page)).toHaveCount(0);
  expect(await boardJson(page)).toBe(stored);
  await dialog.getByTestId('save-name').fill('Resumed plan');
  await dialog.getByTestId('save-submit').click();
  await expect(page.getByTestId('save-done')).toContainText('Saved to');
});

test('AC4.3 the session ends while the Save dialog is open: the dialog closes (its data is gone), the banner is shown, Sign in brings the Save dialog back after login and it saves', async ({ page }) => {
  await page.goto('/');
  await record(page, true);
  await signIn(page, 'playerA1');
  await page.getByTestId('save-button').click();
  await expect(page.getByRole('dialog', { name: 'Save tactic' })).toBeVisible();
  await expire(page);
  await expect(banner(page)).toBeVisible();
  await expect(page.getByRole('dialog', { name: 'Save tactic' })).toHaveCount(0); // a dialog with no teams to show would only be a dead end
  await expect(page.getByRole('dialog')).toHaveCount(0); // and nothing opens by itself: no login screen either
  await page.getByTestId('session-expired-signin').click();
  await expect(page.getByRole('dialog', { name: 'Log in' })).toBeVisible();
  await page.getByTestId('persona-playerA1').click();
  const dialog = page.getByRole('dialog', { name: 'Save tactic' });
  await expect(dialog).toBeVisible();
  await dialog.getByTestId('save-submit').click();
  await expect(page.getByTestId('save-done')).toContainText('Saved to');
});

test('360 px: the banner wraps, does not overlap the board controls, nothing scrolls sideways; on a full page it sits above the header', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await page.goto('/');
  await signIn(page, 'coachA');
  await expire(page);
  await expect(banner(page)).toBeVisible();
  const b = (await banner(page).boundingBox())!;
  expect(b.x).toBe(0);
  expect(Math.round(b.width)).toBe(360);
  expect(await banner(page).evaluate((e) => e.scrollWidth <= e.clientWidth)).toBe(true);
  expect(await page.getByTestId('session-expired-signin').evaluate((e) => e.getBoundingClientRect().right <= 360)).toBe(true);
  const rec = (await page.getByTestId('record').boundingBox())!;
  expect(rec.y).toBeGreaterThanOrEqual(b.y + b.height - 1);
  const app = (await page.locator('.app').boundingBox())!;
  expect(app.y + app.height).toBeLessThanOrEqual(740 + 1);
  expect(await pageFits(page)).toEqual({ h: 0, v: 0 });
  await menuGo(page, 'Profile');
  await expect(page.getByTestId('profile-page')).toBeVisible();
  const head = (await page.locator('.p2-head').boundingBox())!;
  expect(head.y).toBeGreaterThanOrEqual(b.y + b.height - 1);
  expect((await pageFits(page)).h).toBe(0);
  expect((await smallTargets(page)).filter((s) => s.includes('Sign in'))).toEqual([]);
});

// ---------------------------------------------------------------------------------------------------------------------------------------------
// AC4.4: one neutral page for every unusable invitation. Each case is compared with the page of a token nobody ever made (the reference).

const NEUTRAL = ['This invitation is not available', 'Ask a team admin for a new one.', 'Open the board'];
const SHAPE = 'b'.repeat(48);

async function ready(page: Page): Promise<void> {
  await page.goto('/join');
  await page.waitForFunction(() => Boolean((window as unknown as { __futsalFake?: unknown }).__futsalFake));
}
const teamIdOf = async (page: Page, persona: string): Promise<string> => {
  const r = await fake(page, (x) => x.callAs('coachA', 'session.get'));
  void persona;
  return ((r.value as { teamIds: string[] }).teamIds)[0]!;
};
const invite = async (page: Page, teamId: string, role: 'player' | 'teamAdmin' = 'player', as = 'coachA'): Promise<string> => {
  const r = await page.evaluate(`window.__futsalFake.callAs(${JSON.stringify(as)}, 'invitations.create', { teamId: ${JSON.stringify(teamId)} }, { role: ${JSON.stringify(role)} })`) as { ok: boolean; value?: { token: string } };
  expect(r.ok).toBe(true);
  return r.value!.token;
};

/** What the person sees of the page: the main area as HTML and text, the heading and every link of it. Nothing of the header (it differs by login state). */
async function look(page: Page) {
  const main = page.locator('[data-testid="join-page"] main');
  await expect(page.getByTestId('invite-unavailable')).toBeVisible();
  return {
    html: await main.innerHTML(),
    text: (await main.innerText()).split('\n').map((l) => l.trim()).filter(Boolean),
    heading: await page.locator('[data-testid="join-page"] h1').innerText(),
    links: await main.locator('a').evaluateAll((as) => as.map((a) => `${a.getAttribute('href')}|${a.textContent}`)),
    path: new URL(page.url()).pathname,
  };
}

async function reference(page: Page) {
  await page.goto(`/join#${SHAPE}`);
  const ref = await look(page);
  expect(ref.text).toEqual(NEUTRAL);
  expect(ref.heading).toBe('Join a team');
  expect(ref.links).toEqual(['/|Open the board']);
  return ref;
}

const expectSame = async (page: Page, ref: Awaited<ReturnType<typeof look>>): Promise<void> => {
  const got = await look(page);
  expect(got.html).toBe(ref.html);
  expect(got).toEqual(ref);
  for (const name of ['Synthetic Falcons', 'Synthetic Owls', 'Synthetic Lions']) expect(got.text.join(' ')).not.toContain(name);
};

test('AC4.4 unknown, malformed, used, revoked, expired and deleted-team links show the identical neutral page (guest)', async ({ page }) => {
  await ready(page);
  const falcons = await teamIdOf(page, 'coachA');
  const ref = await reference(page);

  // malformed (not a token at all)
  await page.goto('/join#not-a-token');
  await expectSame(page, ref);
  await page.goto('/join#' + 'x'.repeat(300));
  await expectSame(page, ref);

  // used
  const used = await invite(page, falcons);
  await page.evaluate(`window.__futsalFake.callAs('playerB1', 'invitations.accept', {}, { token: ${JSON.stringify(used)} })`);
  await page.goto(`/join#${used}`);
  await expectSame(page, ref);

  // revoked
  const revoked = await invite(page, falcons);
  const list = (await page.evaluate(`window.__futsalFake.callAs('coachA', 'invitations.list', { teamId: ${JSON.stringify(falcons)} })`)) as { value: Array<{ id: string; status?: string }> };
  for (const i of list.value) await page.evaluate(`window.__futsalFake.callAs('coachA', 'invitations.revoke', { teamId: ${JSON.stringify(falcons)}, invitationId: ${JSON.stringify(i.id)} })`);
  await page.goto(`/join#${revoked}`);
  await expectSame(page, ref);

  // the team of the link was deleted
  const lions = (await page.evaluate(`window.__futsalFake.callAs('admin', 'teams.create', {}, { name: 'Synthetic Lions' })`)) as { ok: boolean; value: { id: string } };
  expect(lions.ok).toBe(true);
  const lionToken = await invite(page, lions.value.id, 'teamAdmin', 'admin');
  const del = (await page.evaluate(`window.__futsalFake.callAs('admin', 'teams.delete', { teamId: ${JSON.stringify(lions.value.id)} }, { confirmName: 'Synthetic Lions' })`)) as { ok: boolean };
  expect(del.ok).toBe(true);
  await page.goto(`/join#${lionToken}`);
  await expectSame(page, ref);

  // expired: a good link, eight days later (the invitation lives 7 days)
  const soon = await invite(page, falcons);
  await page.goto(`/join#${soon}`);
  await expect(page.getByTestId('join-login')).toBeVisible(); // control: it is alive now
  await fake(page, (x) => x.advanceClock(8 * 24 * 3_600_000));
  await page.goto('/'); // a real reload: a hash-only change would keep the page (and its answer for the same token)
  await page.goto(`/join#${soon}`);
  await expectSame(page, ref);
});

test('AC4.4 the same neutral page for a signed-in person, who stays signed in (also another person using the link between his login and his accept)', async ({ page }) => {
  await ready(page);
  const falcons = await teamIdOf(page, 'coachA');
  const ref = await reference(page);

  // a signed-in person opens an unknown link and a malformed one
  await page.goto('/');
  await signIn(page, 'playerB1');
  await page.goto(`/join#${SHAPE}`);
  await expectSame(page, ref);
  // The invitation page has no side menu (STORY-150 AC 1): he is still signed in when the header offers no Log in and his teams are loaded.
  await expect(page.getByTestId('login-button')).toHaveCount(0);
  await expect(page.getByTestId('teams-settled')).toBeAttached();
  await page.goto('/join#nope');
  await expectSame(page, ref);
  await expect(page.getByTestId('login-button')).toHaveCount(0);
  await expect(page.getByTestId('teams-settled')).toBeAttached();

  // the link is alive when he opens it and used by somebody else before he presses Join
  const token = await invite(page, falcons);
  await page.goto(`/join#${token}`);
  await expect(page.getByTestId('join-accept')).toBeVisible();
  await expect(page.getByTestId('join-page')).toContainText('Synthetic Falcons'); // the team name is shown ONLY while the link is alive
  await page.evaluate(`window.__futsalFake.callAs('admin', 'invitations.accept', {}, { token: ${JSON.stringify(token)} })`);
  await page.getByTestId('join-accept').click();
  await expectSame(page, ref);
  await expect(page.getByTestId('teams-settled')).toBeAttached(); // /join has no side menu (STORY-150 AC1): signed in = no Log in button
  await expect(page.getByTestId('login-button')).toHaveCount(0);
  await expect(banner(page)).toHaveCount(0);
  await page.getByTestId('join-board').click();
  await expect(page.getByTestId('board')).toBeVisible();
  await expect(signedInMarker(page)).toBeVisible();
});

test('AC4.4 the unusable-link page at 360 px: no sideways scroll, the button is 44 px', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await page.goto(`/join#${SHAPE}`);
  await expect(page.getByTestId('invite-unavailable')).toBeVisible();
  expect((await pageFits(page)).h).toBe(0);
  expect(await smallTargets(page)).toEqual([]);
});

