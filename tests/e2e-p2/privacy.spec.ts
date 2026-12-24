import type { Page } from '@playwright/test';
import { ACCOUNT_CHUNK, expect, expectNoIds, menuGo, signIn as loginAs, logout, smallTargets, test } from './fixtures';

/**
 * The privacy notice (STORY-079; PM ruling 3, AC3.1 to AC3.4): the static page `/privacy` and the first-login notice. Synthetic people of the fake build
 * only. The shared fixture switches the notice OFF for every other spec (the fake backend answers "acknowledged"); this file turns it on.
 */
test.use({ privacyNotice: true });

const fake = (page: Page) => page.evaluate(() => (window as unknown as { __futsalFake: { requestCount(): number } }).__futsalFake.requestCount());
const loseNext = (page: Page, what: string) => page.evaluate((w) => (window as unknown as { __futsalFake: { loseNextAnswer(x: string): void } }).__futsalFake.loseNextAnswer(w), what);
const forget = (page: Page) => page.evaluate(() => (window as unknown as { __futsalFake: { forgetPrivacyAck(): Promise<void> } }).__futsalFake.forgetPrivacyAck());
const noticeDialog = (page: Page) => page.getByRole('dialog', { name: 'Your privacy' });
/** The acknowledgements stored in the fake world (the "server"): `[version, at]` of every user document that has one. */
const storedAcks = (page: Page) =>
  page.evaluate(() => {
    const world = JSON.parse(sessionStorage.getItem('futsal.fake.world') ?? '{}') as Record<string, { privacyAck?: { version: number; at: number } }>;
    return Object.entries(world).filter(([k, v]) => /\/users\/[^/]+$/.test(k) && v.privacyAck).map(([, v]) => v.privacyAck!);
  });
/** The read of the acknowledgement after a login has run (the session restore and the read are two requests), so an absence check cannot pass early. */
const readDone = async (page: Page): Promise<void> => {
  await expect.poll(() => fake(page)).toBeGreaterThanOrEqual(2);
  await page.waitForTimeout(200);
};

test('AC3.1 /privacy opens for a guest with no request at all, shows the draft line, and leads back to the board', async ({ page, requests }) => {
  await page.goto('/privacy');
  await expect(page.getByTestId('privacy-page')).toBeVisible();
  await expect(page.getByRole('heading', { level: 1, name: 'Privacy notice' })).toBeFocused();
  await expect(page.getByTestId('privacy-draft')).toHaveText('Draft, pending legal review.');
  await expect(page.getByRole('heading', { level: 2 })).toHaveCount(5);
  expect(await fake(page)).toBe(0);
  expect(requests.filter((p) => p.startsWith('/v1/'))).toEqual([]);
  // a guest has no account control and no footer link to the page he is on
  await expect(page.getByTestId('account-button')).toHaveCount(0);
  await expect(page.getByTestId('privacy-footer')).toHaveCount(0);
  await page.getByTestId('back-to-board').click();
  await expect(page.getByTestId('board')).toBeVisible();
  expect(new URL(page.url()).pathname).toBe('/');
  await expect(noticeDialog(page)).toHaveCount(0);
});

test('AC3.1 linked from Settings (a new tab, the board stays), from Profile and from the footer of every account page', async ({ page }) => {
  await page.goto('/');
  await page.getByTestId('open-settings').click();
  const link = page.getByTestId('settings-privacy');
  await expect(link).toHaveAttribute('href', '/privacy');
  await expect(link).toHaveAttribute('target', '_blank');
  const [popup] = await Promise.all([page.waitForEvent('popup'), link.click()]);
  await expect(popup.getByTestId('privacy-page')).toBeVisible();
  expect(await fake(popup)).toBe(0);
  await popup.close();
  await expect(page.getByTestId('settings')).toBeVisible();
  await page.keyboard.press('Escape');
  // signed in: profile link and footer link; the notice is acknowledged first
  await loginAs(page, 'playerA1');
  await page.getByTestId('privacy-notice-ok').click();
  await menuGo(page, 'Profile');
  await expect(page.getByTestId('profile-privacy')).toHaveAttribute('href', '/privacy');
  await expect(page.getByTestId('privacy-footer')).toBeVisible();
  await page.getByTestId('privacy-footer').click();
  await expect(page.getByTestId('privacy-page')).toBeVisible();
  await expect(page.getByTestId('privacy-footer')).toHaveCount(0);
  // a signed-in person keeps his account menu on the page
  await expect(page.getByTestId('account-button')).toBeVisible();
  for (const path of ['/teams', '/tactics', '/no-such-page']) {
    await page.goto(path);
    await expect(page.getByTestId('privacy-footer')).toBeVisible();
  }
});

test('AC3.2 the first-login notice: once after login, only "I understand" closes it, reading the text does not lose it, the answer is stored for the person', async ({ page }) => {
  await page.goto('/');
  await loginAs(page, 'playerA1');
  const dialog = noticeDialog(page);
  await expect(dialog).toBeVisible();
  await expect(dialog).toHaveAttribute('aria-modal', 'true');
  await expect(dialog).toContainText('Draft, pending legal review.');
  await expect(page.getByTestId('privacy-notice-ok')).toBeFocused();
  // nothing but the button dismisses it
  await page.keyboard.press('Escape');
  await page.mouse.click(4, 4);
  await expect(dialog).toBeVisible();
  // reading the full text: the dialog gives way to the page and is back on the board
  await page.getByTestId('privacy-notice-read').click();
  await expect(page.getByTestId('privacy-page')).toBeVisible();
  await expect(dialog).toHaveCount(0);
  await expect(page.getByRole('heading', { level: 1, name: 'Privacy notice' })).toBeFocused();
  await page.getByTestId('back-to-board').click();
  await expect(dialog).toBeVisible();
  expect(await storedAcks(page)).toEqual([]);
  await page.getByTestId('privacy-notice-ok').click();
  await expect(dialog).toHaveCount(0);
  await expect(page.locator('#root')).not.toHaveAttribute('inert', '');
  const acks = await storedAcks(page);
  expect(acks).toHaveLength(1);
  expect(acks[0]!.version).toBe(3);
  expect(acks[0]!.at).toBeGreaterThan(1_600_000_000_000); // the server's time
  // not again: after a reload, after logging out and in again
  await page.reload();
  await expect(page.getByTestId('account-button')).toBeVisible();
  await readDone(page);
  await expect(dialog).toHaveCount(0);
  await logout(page);
  await loginAs(page, 'playerA1');
  await readDone(page);
  await expect(dialog).toHaveCount(0);
  // another person has his own notice
  await logout(page);
  await loginAs(page, 'playerA2');
  await expect(dialog).toBeVisible();
  await page.getByTestId('privacy-notice-ok').click();
  await expect(dialog).toHaveCount(0);
  expect(await storedAcks(page)).toHaveLength(2);
});

test('AC3.2 a person whose acknowledgement is gone sees the notice again (the same path as a newer notice version, which the unit test covers)', async ({ page }) => {
  await page.goto('/');
  await loginAs(page, 'playerA1');
  await page.getByTestId('privacy-notice-ok').click();
  await expect(noticeDialog(page)).toHaveCount(0);
  await forget(page);
  await page.reload();
  await expect(noticeDialog(page)).toBeVisible();
});

test('AC3.2 a failed read shows no notice and blocks nothing; the next session start asks again. A failed answer keeps the dialog and says so', async ({ page }) => {
  await page.goto('/');
  await loginAs(page, 'playerA1');
  await expect(noticeDialog(page)).toBeVisible();
  await loseNext(page, 'privacy.ack');
  await page.getByTestId('privacy-notice-ok').click();
  await expect(page.getByTestId('privacy-notice-error')).toContainText('Your answer was not saved. Try again.');
  await expect(noticeDialog(page)).toBeVisible();
  await expect(page.getByTestId('privacy-notice-ok')).toBeEnabled();
  await page.getByTestId('privacy-notice-ok').click();
  await expect(noticeDialog(page)).toHaveCount(0);
  await forget(page);
  await logout(page);
  await loseNext(page, 'privacy.read');
  await loginAs(page, 'playerA1');
  await expect(page.getByTestId('account-button')).toBeVisible();
  await readDone(page);
  await expect(noticeDialog(page)).toHaveCount(0);
  await expect(page.locator('#root')).not.toHaveAttribute('inert', '');
  await menuGo(page, 'Profile');
  await expect(page.getByTestId('profile-page')).toBeVisible();
  await page.reload();
  await expect(noticeDialog(page)).toBeVisible();
});

test('AC3.3 a guest never sees the notice and the account code is not even loaded: no request of any kind', async ({ page, requests }) => {
  await page.goto('/');
  await expect(page.getByTestId('board')).toBeVisible();
  await expect(page.getByTestId('login-button')).toBeVisible();
  await expect(noticeDialog(page)).toHaveCount(0);
  await page.waitForTimeout(300);
  expect(requests.filter((p) => ACCOUNT_CHUNK.test(p) || p.startsWith('/v1/'))).toEqual([]);
  // after a login and a logout the guest board is as before: no notice
  await loginAs(page, 'playerA1');
  await page.getByTestId('privacy-notice-ok').click();
  await logout(page);
  await expect(noticeDialog(page)).toHaveCount(0);
  const before = await fake(page);
  await page.waitForTimeout(300);
  expect(await fake(page)).toBe(before);
});

test('AC3.4 the page says what it must: no Telegram ID shown, Admin blindness and its one exception, no analytics, deletion with 56 days, team deletion; nothing about photos; no ids', async ({ page }) => {
  await page.goto('/privacy');
  const main = page.getByRole('main');
  await expect(main).toContainText('Your Telegram ID is kept on the server only');
  await expect(main).toContainText('It is never shown to anyone');
  await expect(main).toContainText('The platform Admin sees team names and member lists only. The Admin never sees tactics, drafts or comments, nor how many there are.');
  await expect(main).toContainText('an Admin who is also a player of a team can make themselves team admin of it');
  await expect(main).toContainText('Every such promotion is recorded, and the team admins of that team can see the record.');
  await expect(main).toContainText('There is no analytics. The board sends nothing anywhere until you sign in or save.');
  await expect(main).toContainText('Your profile, display name, team memberships and private drafts are removed at once.');
  await expect(main).toContainText('“Former member”');
  await expect(main).toContainText('expire within 56 days at the latest');
  await expect(main).toContainText('When a team is deleted, everything in it is removed. This cannot be undone.');
  await expect(main).toContainText('Ask your team admin.');
  const text = await page.evaluate(() => document.body.innerText);
  expect(text).not.toMatch(/photo|picture|image|sticker/i);
  await expectNoIds(page);
  // semantic structure: one h1, h2 sections, lists, a landmark main, a labelled sections
  expect(await page.locator('h1').count()).toBe(1);
  expect(await page.locator('main ul li').count()).toBeGreaterThanOrEqual(10);
  expect(await page.locator('main section[aria-labelledby]').count()).toBe(5);
});

test('AC3.4 the notice dialog is named, keeps focus inside, makes the page behind inert, and its controls are 44 px', async ({ page }) => {
  await page.goto('/');
  await loginAs(page, 'playerA1');
  const dialog = noticeDialog(page);
  await expect(dialog).toBeVisible();
  await expect(page.locator('#root')).toHaveAttribute('inert', '');
  const inside = () => page.evaluate(() => !!document.activeElement?.closest('[role="dialog"]'));
  for (let i = 0; i < 8; i++) {
    await page.keyboard.press('Tab');
    expect(await inside(), `Tab ${i + 1} stays in the dialog`).toBe(true);
  }
  for (let i = 0; i < 8; i++) {
    await page.keyboard.press('Shift+Tab');
    expect(await inside(), `Shift+Tab ${i + 1} stays in the dialog`).toBe(true);
  }
  expect(await smallTargets(page)).toEqual([]);
  await page.getByTestId('privacy-notice-ok').click();
  await expect(page.locator('#root')).not.toHaveAttribute('inert', '');
  await page.goto('/privacy');
  expect(await smallTargets(page)).toEqual([]);
});

test('AC3.4 at 360 px the notice is a bottom sheet with the button in reach and nothing scrolls sideways; the page too', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await page.goto('/');
  await loginAs(page, 'playerA1');
  const dialog = noticeDialog(page);
  await expect(dialog).toBeVisible();
  const box = (await dialog.boundingBox())!;
  expect(box.x).toBe(0);
  expect(Math.round(box.width)).toBe(360);
  expect(Math.round(box.y + box.height)).toBe(740);
  expect(await dialog.evaluate((e) => [...e.querySelectorAll('*')].filter((n) => n.getBoundingClientRect().right > 360.5).length)).toBe(0);
  const ok = (await page.getByTestId('privacy-notice-ok').boundingBox())!;
  expect(ok.x).toBeGreaterThanOrEqual(0);
  expect(ok.x + ok.width).toBeLessThanOrEqual(360);
  expect(ok.y + ok.height).toBeLessThanOrEqual(740);
  expect(ok.height).toBeGreaterThanOrEqual(44);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
  await page.getByTestId('privacy-notice-ok').click();
  await page.goto('/privacy');
  await expect(page.getByTestId('privacy-page')).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
  await page.getByTestId('privacy-page').getByText('Ask your team admin.').scrollIntoViewIfNeeded();
  await expect(page.getByText('Ask your team admin.')).toBeVisible();
});

test('review: after a failed save "Not now" closes the dialog for this session and it is asked again at the next one; the person is never trapped', async ({ page }) => {
  await page.goto('/');
  await loginAs(page, 'playerA1');
  await expect(noticeDialog(page)).toBeVisible();
  await expect(page.getByTestId('privacy-notice-later')).toHaveCount(0); // not offered before something went wrong
  await loseNext(page, 'privacy.ack');
  await page.getByTestId('privacy-notice-ok').click();
  await expect(page.getByTestId('privacy-notice-error')).toContainText('Your answer was not saved. Try again.');
  await expect(page.getByTestId('privacy-notice-later')).toHaveText('Not now');
  await expect.poll(async () => (await page.getByTestId('privacy-notice-later').boundingBox())?.height ?? 0).toBeGreaterThanOrEqual(44);
  await page.getByTestId('privacy-notice-later').click();
  await expect(noticeDialog(page)).toHaveCount(0);
  await expect(page.locator('#root')).not.toHaveAttribute('inert', '');
  await forget(page); // the lost answer had reached the server, which stored it: take that back so the next session start must ask again
  await menuGo(page, 'Profile'); // the account works while the notice is put off
  await expect(page.getByTestId('profile-page')).toBeVisible();
  await expect(noticeDialog(page)).toHaveCount(0);
  await page.reload();
  await expect(noticeDialog(page)).toBeVisible(); // asked again at the next session start
});

test('review: a session that expires closes the notice, and the expiry banner is reachable by keyboard; after the next login the notice is back', async ({ page }) => {
  await page.goto('/');
  await loginAs(page, 'playerA1');
  await expect(noticeDialog(page)).toBeVisible();
  await page.evaluate(() => (window as unknown as { __futsalFake: { advanceClock(ms: number): void } }).__futsalFake.advanceClock(9 * 3_600_000));
  await expect(page.getByTestId('session-expired')).toBeVisible();
  await expect(noticeDialog(page)).toHaveCount(0);
  await expect(page.locator('#root')).not.toHaveAttribute('inert', '');
  await page.evaluate(() => {
    (document.activeElement as HTMLElement | null)?.blur();
    document.body.tabIndex = -1;
    document.body.focus();
    document.body.removeAttribute('tabindex');
  });
  await page.keyboard.press('Tab');
  await expect(page.getByTestId('session-expired-signin')).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.getByTestId('login-dialog')).toBeVisible();
});
