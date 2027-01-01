import type { Page } from '@playwright/test';
import { expect, freshLinkPath, signIn as loginAs, openTeam, signedInMarker, smallTargets, test } from './fixtures';

/**
 * BUG-005: the row of a pending link said "Link ending 0cdm", but the four characters are the end of the invitation ID, never of the link (the
 * server keeps only a hash of the token). The row now names the invitation and its creation date, in the three languages; the token is never shown.
 */
const FALCONS = 'Synthetic Falcons';
const DAY = /^[\p{L}\p{N}.\s]{2,12}$/u; // "1 Jan", "1 янв.", "1 січ."

type Reply = { ok: boolean; value?: unknown };
const callAs = (page: Page, persona: string, route: string, params: Record<string, string>) =>
  page.evaluate(([p, r, pa]) => (window as unknown as { __futsalFake: { callAs(p: string, r: string, pa: unknown, b: unknown): Promise<Reply> } }).__futsalFake.callAs(p, r, pa, {}), [persona, route, params] as const);

/** The ids of the team's pending invitations as the server holds them, oldest first. */
async function serverInvitations(page: Page): Promise<{ id: string; createdAt: number }[]> {
  const teamId = page.url().split('/teams/')[1]!.split(/[/?#]/)[0]!;
  const r = await callAs(page, 'coachA', 'invitations.list', { teamId });
  return (r.value as { id: string; createdAt: number }[]).slice().sort((a, b) => a.createdAt - b.createdAt);
}
const setLanguage = (page: Page, language: string) =>
  page.evaluate((l) => localStorage.setItem('futsal.settings', JSON.stringify({ ...JSON.parse(localStorage.getItem('futsal.settings') ?? '{}'), language: l })), language);
const dateIn = (page: Page, locale: string) => page.evaluate((l) => new Intl.DateTimeFormat(l, { day: 'numeric', month: 'short' }).format(new Date()), locale);

async function asCoach(page: Page): Promise<void> {
  await page.goto('/');
  await loginAs(page, 'coachA');
  await openTeam(page, FALCONS);
}

test('TC-BUG-005-01 AC1 AC3 the row reads "Invitation {4}, created {date}" with the end of the invitation id, not of the link; Revoke is named the same way', async ({ page }) => {
  await asCoach(page);
  await page.getByTestId('invite-create').click();
  await freshLinkPath(page);
  const [inv] = await serverInvitations(page);
  const tail = inv!.id.slice(-4);
  const date = await dateIn(page, 'en');
  const row = page.getByTestId('invitation-row');
  await expect(row.locator('strong')).toHaveText(`Invitation ${tail}, created ${date}`);
  await expect(row).toContainText('Single use, 7 days left');
  await expect(row).not.toContainText(/link|ending/i);
  const revoke = row.getByTestId('invitation-revoke');
  await expect(revoke).toHaveText('Revoke');
  await expect(revoke).toHaveAttribute('aria-label', `Revoke invitation ${tail}, created ${date}`);
  expect(date).toMatch(DAY);
});

for (const [lang, invitation, created, revokeText] of [
  ['ru', 'Приглашение', 'создано', 'Отозвать приглашение'],
  ['uk', 'Запрошення', 'створено', 'Відкликати запрошення'],
] as const) {
  test(`TC-BUG-005-02 AC2 AC7 ${lang} at 360x640: the wording of the table, the date in the language, no sideways scroll, Revoke 44 px`, async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 640 });
    await page.goto('/');
    await setLanguage(page, lang);
    await page.reload();
    await page.getByTestId('login-button').click(); // the shared helper looks for the English dialog name
    await page.getByTestId('persona-coachA').click();
    await expect(signedInMarker(page)).toBeVisible();
    await openTeam(page, FALCONS);
    await page.getByTestId('invite-create').click();
    await freshLinkPath(page);
    const [inv] = await serverInvitations(page);
    const tail = inv!.id.slice(-4);
    const date = await dateIn(page, lang);
    const row = page.getByTestId('invitation-row');
    await expect(row.locator('strong')).toHaveText(`${invitation} ${tail}, ${created} ${date}`);
    const revoke = row.getByTestId('invitation-revoke');
    await expect(revoke).toHaveAttribute('aria-label', new RegExp(`^${revokeText} ${tail}, .+ ${date}$`));
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
    const box = (await revoke.boundingBox())!;
    expect(box.width).toBeGreaterThanOrEqual(43.5);
    expect(box.height).toBeGreaterThanOrEqual(43.5);
    expect((await smallTargets(page)).filter((s) => s.includes('invitation'))).toEqual([]);
  });
}

test('TC-BUG-005-03 AC4 AC3 two links differ in the row, and Revoke by its own name removes only that invitation', async ({ page }) => {
  await asCoach(page);
  await page.getByTestId('invite-create').click();
  await freshLinkPath(page);
  await page.getByTestId('invite-create').click();
  await expect(page.getByTestId('invitation-row')).toHaveCount(2);
  const ids = await serverInvitations(page);
  expect(ids).toHaveLength(2);
  const [first, second] = ids.map((i) => i.id.slice(-4)) as [string, string];
  expect(first).not.toBe(second);
  const texts = await page.getByTestId('invitation-row').locator('strong').allTextContents();
  expect(new Set(texts).size).toBe(2);
  await page.getByRole('button', { name: new RegExp(`^Revoke invitation ${second},`) }).click();
  await expect(page.getByTestId('invitation-row')).toHaveCount(1);
  await expect(page.getByTestId('invitation-row').locator('strong')).toContainText(`Invitation ${first},`);
  expect((await serverInvitations(page)).map((i) => i.id.slice(-4))).toEqual([first]);
});

test('TC-BUG-005-04 AC1 the Admin\'s team-admin link list uses the same wording; the fresh-link box is unchanged', async ({ page }) => {
  await page.goto('/');
  await loginAs(page, 'admin');
  await page.evaluate(() => {
    window.history.pushState({}, '', '/admin');
    window.dispatchEvent(new PopStateEvent('popstate'));
  });
  await expect(page.getByTestId('admin-page')).toBeVisible();
  await page.getByRole('button', { name: `Manage ${FALCONS}` }).click();
  const card = page.locator(`[data-team-name="${FALCONS}"]`);
  await card.getByTestId('invite-create').click();
  await freshLinkPath(page);
  await expect(card.getByTestId('fresh-link')).toContainText('shown only now');
  await expect(card.getByTestId('invitation-row').locator('strong')).toHaveText(/^Invitation \w{4}, created .+$/);
  await expect(card.getByTestId('invitation-row')).not.toContainText(/link|ending/i);
});

test('TC-BUG-005-06 AC6 the token (or any part of it) is in no list row, attribute or storage; no request besides the usual ones', async ({ page, requests }) => {
  await asCoach(page);
  await page.getByTestId('invite-create').click();
  const token = (await freshLinkPath(page)).split('#')[1]!;
  await page.getByTestId('invite-create').click();
  const dom = await page.getByTestId('invitations').evaluate((el) => el.outerHTML + el.textContent);
  for (const part of [token.slice(0, 8), token.slice(-8)]) expect(dom).not.toContain(part);
  expect(await page.evaluate((t) => [...Object.values(localStorage), ...Object.values(sessionStorage)].some((v) => v.includes(t.slice(-8))), token)).toBe(false);
  expect(requests.filter((p) => /invitation/i.test(p))).toEqual([]); // the fake backend runs in the page: no extra network call for the row
});
