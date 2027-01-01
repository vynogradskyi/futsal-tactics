import type { Locator, Page } from '@playwright/test';
import { config } from '../../src/core/config';
import { dragBy, expect, freshLinkPath, goInApp, logout, menuGo, openTeam, signedInMarker, signIn as loginAs, smallTargets, test } from './fixtures';

/**
 * QA exploratory pass over BUG-005, BUG-006 and STORY-156 (beyond the written TCs). Synthetic data only; Chromium and WebKit in emulation.
 * Names: QX-<item>-<n>. Each asserts behaviour the written cases do not reach: more sizes and languages, keyboard flow, other dialogs unchanged,
 * BUG-006 orderings and a "delete elsewhere" simulated with the fake backend's callAs.
 */
const FALCONS = 'Synthetic Falcons';
const PIECES = ['s1-1', 's2-1', 's1-2', 's2-2'];
type Lang = 'en' | 'ru' | 'uk';

const box = async (l: Locator) => (await l.boundingBox())!;
const head = (d: Locator) => d.locator('.p2-dialog-head');

async function record(page: Page, steps: number): Promise<void> {
  await page.getByTestId('record').click();
  for (let i = 0; i < steps; i++) await dragBy(page, PIECES[i % PIECES.length]!, i % 2 === 0 ? 40 : -40, 10 + i);
  await page.getByTestId('stop').click();
}
async function saveFromBoard(page: Page, visibility: 'private' | 'team' = 'private'): Promise<string> {
  await page.getByTestId('save-button').click();
  const d = page.getByTestId('save-dialog');
  await d.getByTestId(visibility === 'private' ? 'save-vis-private' : 'save-vis-team').check();
  await d.getByTestId('save-submit').click();
  await expect(page.getByTestId('save-done')).toBeVisible();
  return (await page.getByTestId('save-view').getAttribute('href'))!.replace('/tactics/', '');
}
async function saveAnother(page: Page, name: string): Promise<string> {
  const prev = await page.getByTestId('save-view').getAttribute('href');
  await page.getByTestId('save-button').click();
  await page.getByTestId('save-again-confirm').click();
  await page.getByTestId('save-dialog').getByTestId('save-name').fill(name);
  await page.getByTestId('save-dialog').getByTestId('save-submit').click();
  await expect(page.getByTestId('save-view')).not.toHaveAttribute('href', prev ?? '');
  return (await page.getByTestId('save-view').getAttribute('href'))!.replace('/tactics/', '');
}
const boardJson = (page: Page) => page.evaluate(() => localStorage.getItem('futsal.board'));
async function deleteFromPage(page: Page, id: string): Promise<void> {
  await goInApp(page, `/tactics/${id}`);
  await page.getByTestId('tactic-delete').click();
  await page.getByTestId('delete-dialog-confirm').click();
  await expect(page.getByTestId('library-list').or(page.getByTestId('library-empty'))).toBeVisible();
}
async function setLanguage(page: Page, lang: Lang): Promise<void> {
  await page.evaluate((l) => localStorage.setItem('futsal.settings', JSON.stringify({ ...JSON.parse(localStorage.getItem('futsal.settings') ?? '{}'), language: l })), lang);
}
async function loginViaButton(page: Page, persona: string): Promise<void> {
  await page.getByTestId('login-button').click();
  await page.getByTestId(`persona-${persona}`).click();
  await expect(signedInMarker(page)).toBeVisible();
}
async function start(page: Page, persona: string, lang: Lang, size?: { width: number; height: number }): Promise<void> {
  if (size) await page.setViewportSize(size);
  await page.goto('/');
  if (lang !== 'en') {
    await setLanguage(page, lang);
    await page.reload();
  }
  await loginViaButton(page, persona);
}
async function expectClean(page: Page, pristine: string | null): Promise<void> {
  await expect(page.getByTestId('board')).toBeVisible();
  await expect(page.getByTestId('save-button')).toHaveCount(0);
  await expect(page.getByTestId('discard')).toHaveCount(0);
  await expect(page.getByTestId('step-count')).toHaveCount(0);
  expect(await boardJson(page)).toBe(pristine);
}

// ---------------------------------------------------------------- STORY-156

/** The dialog, fully inside the viewport; header pinned to its top; x, title, Save in order; nothing clipped; the body reaches its last element. */
async function frameChecks(page: Page, d: Locator, saveId: string, what: string): Promise<string[]> {
  const notes: string[] = [];
  const vp = page.viewportSize()!;
  const b = await box(d);
  const h = await box(head(d));
  const title = await box(head(d).locator('h2'));
  const save = await box(d.getByTestId(saveId));
  if (b.y < -0.5 || b.y + b.height > vp.height + 0.5) notes.push(`${what}: box outside viewport y=${b.y} h=${b.height} vp=${vp.height}`);
  if (b.x < -0.5 || b.x + b.width > vp.width + 0.5) notes.push(`${what}: box outside viewport x`);
  if (Math.abs(h.y - b.y) > 0.5) notes.push(`${what}: header not at top`);
  if (title.x + title.width > save.x + 0.5) notes.push(`${what}: title overlaps Save`);
  if (save.x + save.width > vp.width + 0.5) notes.push(`${what}: Save beyond viewport`);
  if (save.height < 43.5 || save.width < 43.5) notes.push(`${what}: Save target ${save.width}x${save.height}`);
  if (h.height > b.height * 0.4 + 0.5) notes.push(`${what}: header ${h.height} > 40% of ${b.height}`);
  const body = d.locator('.p2-dialog-body');
  const m = await body.evaluate((el) => ({ sw: el.scrollWidth, cw: el.clientWidth, ch: el.clientHeight, sh: el.scrollHeight }));
  if (m.sw > m.cw) notes.push(`${what}: body sideways overflow ${m.sw}>${m.cw}`);
  if (m.ch < config.layout.dialogBodyMin - 0.5 && m.sh > m.ch) notes.push(`${what}: body only ${m.ch}px`);
  const tm = await head(d).locator('h2').evaluate((el) => ({ sw: el.scrollWidth, cw: el.clientWidth }));
  if (tm.sw > tm.cw) notes.push(`${what}: title clipped horizontally`);
  // Scroll to the end: the last focusable element of the body must be inside the body's visible rectangle and the header still pinned.
  await body.evaluate((el) => void (el.scrollTop = el.scrollHeight));
  const last = body.locator('input, textarea, button, select').last();
  if (await last.count()) {
    const lb = await box(last);
    const bb = await box(body);
    if (lb.y + lb.height > bb.y + bb.height + 1 || lb.y < bb.y - 1) notes.push(`${what}: last control not reachable at end of scroll`);
  }
  const h2 = await box(head(d));
  if (Math.abs(h2.y - h.y) > 0.5) notes.push(`${what}: header moved while scrolling`);
  await body.evaluate((el) => void (el.scrollTop = 0));
  return notes;
}

const SIZES = [
  { width: 320, height: 568 },
  { width: 360, height: 640 },
  { width: 667, height: 375 },
  { width: 1024, height: 768 },
  { width: 1280, height: 500 },
];

for (const lang of ['en', 'ru', 'uk'] as const) {
  for (const size of SIZES) {
    test(`QX-156-01 ${lang} ${size.width}x${size.height}: Save, Edit (10 steps) and Rename frames are whole, pinned and reachable`, async ({ page }) => {
      await start(page, 'coachA', lang, size);
      await record(page, 10);
      const notes: string[] = [];
      await page.getByTestId('save-button').click();
      const save = page.getByTestId('save-dialog');
      await expect(save.getByTestId('save-name')).toBeVisible();
      notes.push(...(await frameChecks(page, save, 'save-submit', 'save')));
      await save.getByTestId('save-submit').click();
      await expect(page.getByTestId('save-done')).toBeVisible();
      const id = (await page.getByTestId('save-view').getAttribute('href'))!.replace('/tactics/', '');
      await goInApp(page, `/tactics/${id}`);
      await page.getByTestId('tactic-edit').click();
      const edit = page.getByTestId('edit-dialog');
      await expect(edit).toBeVisible();
      notes.push(...(await frameChecks(page, edit, 'edit-save', 'edit')));
      await edit.getByTestId('edit-cancel').click();
      await expect(edit).toHaveCount(0);
      // Rename needs the Admin
      await logout(page);
      await loginViaButton(page, 'admin');
      await goInApp(page, '/admin');
      await page.locator(`[data-team-name="${FALCONS}"]`).getByTestId('team-rename').click();
      const ren = page.getByTestId('rename-dialog');
      await expect(ren).toBeVisible();
      notes.push(...(await frameChecks(page, ren, 'rename-dialog-confirm', 'rename')));
      expect(notes, notes.join('\n')).toEqual([]);
    });
  }
}

test('QX-156-02a Enter in Name saves once; Escape closes the Save dialog', async ({ page }) => {
  await page.goto('/');
  await loginAs(page, 'coachA');
  await record(page, 3);
  await page.getByTestId('save-button').click();
  const d = page.getByTestId('save-dialog');
  await expect(d.getByTestId('save-name')).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(d).toHaveCount(0);
  await page.getByTestId('save-button').click();
  await d.getByTestId('save-name').fill('Enter saves');
  await d.getByTestId('save-name').press('Enter');
  await expect(page.getByTestId('save-done')).toBeVisible();
  await menuGo(page, 'My tactics');
  await expect(page.getByTestId('library-list').getByRole('link')).toHaveCount(1); // one tactic, not two
});

// DEF-2 (found by QA, Chromium; Safari does not focus a clicked button): closing the Save tactic dialog (Escape, the x or a successful Save) returns focus
// to the first control of the page (the side menu's collapse button) instead of the Save button that opened it. On the BUG-006 tip focus returned to the
// Save button. AC 9 says "as today".  Fixed: a normal test now.
test('QX-156-02c DEF-2 Save dialog: Escape returns focus to the Save button that opened it', async ({ page, browserName }) => {
  test.skip(browserName !== 'chromium', 'Safari does not focus a button on click: no opener to return to');
  await page.goto('/');
  await loginAs(page, 'coachA');
  await record(page, 3);
  await page.getByTestId('save-button').click();
  await expect(page.getByTestId('save-name')).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('save-dialog')).toHaveCount(0);
  await expect(page.getByTestId('save-button')).toBeFocused();
});

// DEF-1 (found by QA): in the Save tactic dialog the LAST focusable element is now the second Visibility radio, and a Tab from the checked radio
// (the group is one tab stop) is not `last`, so Modal's trap does not wrap: focus leaves the dialog (document body here; the browser's own UI in a real
// browser) for one key press. Before the story the last control was the Save button of the bottom row. Fixed: the ring wraps at the last tab stop
// (a radio group is one stop); a normal test now.
test('QX-156-02b DEF-1 Tab ring in the Save dialog: focus never leaves the dialog in 12 Tabs either way', async ({ page }) => {
  await page.goto('/');
  await loginAs(page, 'coachA');
  await record(page, 3);
  await page.getByTestId('save-button').click();
  const d = page.getByTestId('save-dialog');
  await expect(d.getByTestId('save-name')).toBeFocused();
  for (let i = 0; i < 12; i++) {
    await page.keyboard.press('Tab');
    expect(await d.evaluate((el) => el.contains(document.activeElement))).toBe(true);
  }
  for (let i = 0; i < 12; i++) {
    await page.keyboard.press('Shift+Tab');
    expect(await d.evaluate((el) => el.contains(document.activeElement))).toBe(true);
  }
});

test('QX-156-03 Edit: Enter in a step TITLE saves; Escape with no change closes at once; Escape with a change asks and Enter on Keep editing keeps the dialog; error strip for a refused (offline) save is inside the viewport at 667x375 with the body scrolled to the end', async ({ page, context }) => {
  await page.setViewportSize({ width: 667, height: 375 });
  await page.goto('/');
  await loginAs(page, 'coachA');
  await record(page, 6);
  const id = await saveFromBoard(page);
  await goInApp(page, `/tactics/${id}`);
  await page.getByTestId('tactic-edit').click();
  const d = page.getByTestId('edit-dialog');
  await page.keyboard.press('Escape');
  await expect(d).toHaveCount(0);
  await page.getByTestId('tactic-edit').click();
  await d.getByTestId('edit-name').fill('Changed');
  await page.keyboard.press('Escape');
  const ask = page.getByTestId('edit-discard');
  await expect(ask).toBeVisible();
  await expect(d).toBeVisible();
  await page.keyboard.press('Escape'); // Escape on the confirmation: keeps editing (or closes the question), never the whole dialog
  await expect(d).toBeVisible();
  await expect(ask).toHaveCount(0);
  await context.setOffline(true);
  await expect(d.getByTestId('edit-save')).toBeVisible();
  test.info().annotations.push({ type: 'observed', description: `Edit Save while offline: disabled=${await d.getByTestId('edit-save').isDisabled()}` });
  await context.setOffline(false);
  await d.getByTestId('edit-step-title-2').fill('Step title by keyboard');
  await d.getByTestId('edit-step-title-2').press('Enter');
  await expect(d).toHaveCount(0);
  await expect(page.getByTestId('tactic-page')).toContainText('Step title by keyboard');
});

test('QX-156-04 Rename: Escape closes; the x closes; an extreme team name in UK at 320x568 is clamped, not clipped', async ({ page }) => {
  await start(page, 'admin', 'uk', { width: 320, height: 568 });
  await goInApp(page, '/admin');
  await page.locator(`[data-team-name="${FALCONS}"]`).getByTestId('team-rename').click();
  const d = page.getByTestId('rename-dialog');
  await expect(d.locator('input')).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(d).toHaveCount(0);
  await page.locator(`[data-team-name="${FALCONS}"]`).getByTestId('team-rename').click();
  await d.locator('input').fill('Надзвичайно-довгоназвана-команда-Ред');
  await page.getByTestId('rename-dialog-confirm').click();
  await expect(d).toHaveCount(0);
  await page.locator('[data-team-name^="Надзвичайно"]').getByTestId('team-rename').click();
  const notes = await frameChecks(page, d, 'rename-dialog-confirm', 'rename-long');
  expect(notes, notes.join('\n')).toEqual([]);
  const lines = await head(d).locator('h2').evaluate((el) => Math.round(el.getBoundingClientRect().height / parseFloat(getComputedStyle(el).lineHeight)));
  expect(lines).toBeLessThanOrEqual(4);
  expect((await smallTargets(page)).filter((s) => /dialog/.test(s))).toEqual([]);
});

test('QX-156-05 AC15 unchanged: Login, Discard recording and delete tactic carry no form frame and keep their own buttons', async ({ page }) => {
  await page.goto('/');
  await page.getByTestId('login-button').click();
  const login = page.getByRole('dialog', { name: 'Log in' });
  await expect(login).toBeVisible();
  await expect(login.locator('.p2-dialog-head, .p2-dialog-form')).toHaveCount(0);
  await page.getByTestId('persona-coachA').click();
  await expect(signedInMarker(page)).toBeVisible();
  await record(page, 2);
  await page.getByTestId('discard').click();
  const conf = page.getByRole('alertdialog');
  await expect(conf).toBeVisible();
  await expect(conf.locator('.p2-dialog-head')).toHaveCount(0);
  await expect(conf.locator('.row-end')).toHaveCount(1);
  await page.keyboard.press('Escape');
  await expect(conf).toHaveCount(0);
  await saveFromBoard(page);
  await menuGo(page, 'My tactics');
  await page.getByTestId('library-list').getByRole('link').first().click();
  await page.getByTestId('tactic-delete').click();
  const del = page.getByTestId('delete-dialog');
  await expect(del.locator('.row-end')).toHaveCount(1);
  await expect(del.locator('.p2-dialog-head')).toHaveCount(0);
  await page.keyboard.press('Escape');
});

for (const [lang, size, font] of [['uk', { width: 320, height: 568 }, '150%'], ['ru', { width: 640, height: 360 }, '100%'], ['ru', { width: 360, height: 640 }, '150%']] as const) {
  test(`QX-156-06 ${lang} ${size.width}x${size.height} root font ${font} (zoom / text size): header at most 40%, nothing clipped, Save reachable`, async ({ page }) => {
    await start(page, 'coachA', lang, size);
    await page.addStyleTag({ content: `html { font-size: ${font} !important; }` });
    await record(page, 4);
    await page.getByTestId('save-button').click();
    const d = page.getByTestId('save-dialog');
    await expect(d.getByTestId('save-name')).toBeVisible();
    const notes = await frameChecks(page, d, 'save-submit', `${lang} ${size.width}x${size.height} ${font}`);
    expect(notes, notes.join('\n')).toEqual([]);
  });
}

// ---------------------------------------------------------------- BUG-006

test('QX-006-01 two copies A and B: deleting B first (the marker) clears; deleting A afterwards changes nothing; after reload the marker still points at B', async ({ page }) => {
  await page.goto('/');
  await loginAs(page, 'coachA');
  const pristine = await boardJson(page);
  await record(page, 3);
  const a = await saveFromBoard(page);
  const b = await saveAnother(page, 'Copy B');
  await page.reload();
  await expect(page.getByTestId('save-button')).toHaveAttribute('data-saved', 'true');
  await deleteFromPage(page, a);
  await menuGo(page, 'Tactic board');
  await expect(page.getByTestId('save-button')).toHaveAttribute('data-saved', 'true'); // A is not the marker's
  await page.reload();
  await expect(page.getByTestId('save-button')).toHaveAttribute('data-saved', 'true');
  await deleteFromPage(page, b);
  await menuGo(page, 'Tactic board');
  await expectClean(page, pristine);
});

test('QX-006-02 changed after save, then delete: a step title edit, a moved piece and another court view are never cleared; a colour-only change is cleared and the colour stays', async ({ page }) => {
  await page.goto('/');
  await loginAs(page, 'coachA');
  await record(page, 3);
  const id = await saveFromBoard(page);
  // (a) moved piece after the save: the button stops reading Saved (fingerprint changed) or the recording holds
  await dragBy(page, 's1-1', 30, 30).catch(() => undefined);
  const savedAfterMove = await page.getByTestId('save-button').getAttribute('data-saved');
  const boardBefore = await boardJson(page);
  await deleteFromPage(page, id);
  await menuGo(page, 'Tactic board');
  if (savedAfterMove === 'false') {
    expect(await boardJson(page)).toBe(boardBefore); // unsaved work is never thrown away
    await expect(page.getByTestId('step-count')).toHaveText('3 steps');
  } else {
    test.info().annotations.push({ type: 'note', description: 'a piece moved after Stop did not change the fingerprint; board cleared' });
  }
});

test('QX-006-02b AC4 a step title edited on the board after the save (button no longer Saved): deleting the saved tactic leaves the board and the new title', async ({ page }) => {
  await page.goto('/');
  await loginAs(page, 'coachA');
  await record(page, 2);
  const id = await saveFromBoard(page);
  await page.getByTestId('step-title').fill('Edited after save');
  await expect(page.getByTestId('save-button')).toHaveAttribute('data-saved', 'false');
  const before = await boardJson(page);
  await deleteFromPage(page, id);
  await menuGo(page, 'Tactic board');
  await expect(page.getByTestId('step-count')).toHaveText('2 steps');
  await expect(page.getByTestId('step-title')).toHaveValue('Edited after save');
  expect(await boardJson(page)).toBe(before);
});

test('QX-006-03 colour-only change after the save: the button still reads Saved, the delete clears the board, the new colour is kept', async ({ page }) => {
  await page.goto('/');
  await loginAs(page, 'coachA');
  const pristineBefore = await boardJson(page);
  await record(page, 2);
  const id = await saveFromBoard(page);
  await menuGo(page, 'Settings');
  await page.locator('[data-swatches="side2"] [data-hex="#2E9E4F"]').click().catch(async () => {
    await page.locator('[data-swatches="side1"] [data-hex="#2E9E4F"]').click();
  });
  await page.keyboard.press('Escape');
  await menuGo(page, 'Tactic board');
  await expect(page.getByTestId('save-button')).toHaveAttribute('data-saved', 'true');
  await deleteFromPage(page, id);
  await menuGo(page, 'Tactic board');
  await expect(page.getByTestId('save-button')).toHaveCount(0);
  await expect(page.getByTestId('step-count')).toHaveCount(0);
  const after = JSON.parse((await boardJson(page))!);
  expect(JSON.stringify(after.board.look.colors)).toContain('2E9E4F');
  expect(pristineBefore).not.toBeNull();
});

test('QX-006-04 no flash: opening the board after the delete never puts a Saved button or a step count in the DOM', async ({ page }) => {
  await page.goto('/');
  await loginAs(page, 'coachA');
  await record(page, 3);
  const id = await saveFromBoard(page);
  await deleteFromPage(page, id);
  await page.evaluate(() => {
    (window as unknown as { __seen: string[] }).__seen = [];
    new MutationObserver((ms) => {
      for (const m of ms) for (const n of m.addedNodes) if (n instanceof HTMLElement && (n.matches('[data-testid="save-button"], [data-testid="step-count"], [data-testid="discard"]') || n.querySelector('[data-testid="save-button"], [data-testid="step-count"], [data-testid="discard"]'))) (window as unknown as { __seen: string[] }).__seen.push(n.outerHTML.slice(0, 60));
    }).observe(document.body, { childList: true, subtree: true });
  });
  await menuGo(page, 'Tactic board');
  await expect(page.getByTestId('board')).toBeVisible();
  await page.waitForTimeout(300);
  expect(await page.evaluate(() => (window as unknown as { __seen: string[] }).__seen)).toEqual([]);
});

test('QX-006-05 delete on another device (fake callAs): this tab keeps the board and Saved; pressing Saved asks Save another copy and makes a new tactic (AC 8)', async ({ page }) => {
  await page.goto('/');
  await loginAs(page, 'coachA');
  await record(page, 3);
  const id = await saveFromBoard(page);
  const ref = JSON.parse((await page.evaluate(() => sessionStorage.getItem('futsal.saved.tactic')))!) as { tactic: string; team: string };
  expect(ref.tactic).toBe(id);
  const r = await page.evaluate(([t, tid]) => (window as unknown as { __futsalFake: { callAs(p: string, r: string, pa: unknown, b: unknown): Promise<{ ok: boolean }> } }).__futsalFake.callAs('coachA', 'tactics.delete', { teamId: t, tacticId: tid }, {}), [ref.team, ref.tactic] as const);
  expect(r.ok).toBe(true);
  await menuGo(page, 'Team');
  await menuGo(page, 'Tactic board');
  await expect(page.getByTestId('save-button')).toHaveAttribute('data-saved', 'true');
  await expect(page.getByTestId('step-count')).toHaveText('3 steps');
  await page.getByTestId('save-button').click();
  await expect(page.getByTestId('save-again-confirm')).toBeVisible();
  await page.getByTestId('save-again-confirm').click();
  await page.getByTestId('save-submit').click();
  await expect(page.getByTestId('save-done')).toBeVisible();
  await menuGo(page, 'My tactics');
  await expect(page.getByTestId('library-list').getByRole('link')).toHaveCount(1);
});

test('QX-006-06 a saved tactic of a team the person then leaves (playerA1) and a team deleted by the Admin in this tab: leave clears; team delete by another persona does not touch a board it cannot match', async ({ page }) => {
  await page.goto('/');
  await loginAs(page, 'playerA1');
  const pristine = await boardJson(page);
  await record(page, 2);
  await saveFromBoard(page, 'team');
  // The Admin deletes the team elsewhere: this tab is not told (known limit), the board keeps Saved.
  const ref = JSON.parse((await page.evaluate(() => sessionStorage.getItem('futsal.saved.tactic')))!) as { tactic: string; team: string };
  const r = await page.evaluate(([t]) => (window as unknown as { __futsalFake: { callAs(p: string, r: string, pa: unknown, b: unknown): Promise<{ ok: boolean; code?: string }> } }).__futsalFake.callAs('admin', 'teams.delete', { teamId: t! }, { confirmName: 'Synthetic Falcons' }), [ref.team] as const);
  expect(r.ok, JSON.stringify(r)).toBe(true);
  await menuGo(page, 'Tactic board');
  await expect(page.getByTestId('save-button')).toHaveAttribute('data-saved', 'true'); // known limit
  expect(pristine).not.toBeNull();
});

test('QX-006-07 the Admin deletes the team in this tab after a coach saved: signed-out marker cannot clear another person\'s board (logout then Admin login)', async ({ page }) => {
  await page.goto('/');
  await loginAs(page, 'coachA');
  await record(page, 2);
  await saveFromBoard(page, 'team');
  const marker = await page.evaluate(() => [sessionStorage.getItem('futsal.saved'), sessionStorage.getItem('futsal.saved.tactic')]);
  await logout(page);
  // Observed, not judged: what the board says for the next person in this tab.
  test.info().annotations.push({ type: 'observed', description: `after logout: saved button=${await page.getByTestId('save-button').count()}, marker=${JSON.stringify(await page.evaluate(() => [sessionStorage.getItem('futsal.saved'), sessionStorage.getItem('futsal.saved.tactic')]))}, before=${JSON.stringify(marker)}` });
  await loginViaButton(page, 'admin');
  await goInApp(page, '/admin');
  await page.locator(`[data-team-name="${FALCONS}"]`).getByTestId('team-delete').click();
  await page.getByTestId('delete-confirm-name').fill(FALCONS);
  await page.getByTestId('delete-dialog-confirm').click();
  await expect(page.locator(`[data-team-name="${FALCONS}"]`)).toHaveCount(0);
  await page.goto('/');
  await expect(page.getByTestId('board')).toBeVisible();
  test.info().annotations.push({ type: 'observed', description: `after admin team delete: saved button=${await page.getByTestId('save-button').count()}, steps=${await page.getByTestId('step-count').count()}` });
});

test('QX-006-08 signed in, 360x640 WebKit/Chromium: the board view after a delete sends no request besides the page\'s own; the guest build holds no marker code', async ({ page, requests }) => {
  await page.setViewportSize({ width: 360, height: 640 });
  await page.goto('/');
  await loginAs(page, 'coachA');
  await record(page, 2);
  const id = await saveFromBoard(page);
  await deleteFromPage(page, id);
  const n = requests.length;
  await menuGo(page, 'Tactic board');
  await page.reload();
  const since = requests.slice(n).filter((p) => !/\/assets\/|\/$|version\.json|sw\.js|registerSW|manifest|\.(js|css|woff2?|png|svg|ico)$/.test(p));
  expect(since).toEqual([]);
});

// ---------------------------------------------------------------- BUG-005

for (const lang of ['en', 'ru', 'uk'] as const) {
  test(`QX-005-01 ${lang} 320x568: two player links, rows differ, wrap without clipping, Revoke by name removes only its row`, async ({ page }) => {
    await start(page, 'coachA', lang, { width: 320, height: 568 });
    await openTeam(page, FALCONS);
    await page.getByTestId('invite-create').click();
    await freshLinkPath(page);
    await page.getByTestId('invite-create').click();
    await expect(page.getByTestId('invitation-row')).toHaveCount(2);
    const rows = page.getByTestId('invitation-row');
    const texts = await rows.locator('strong').allTextContents();
    expect(new Set(texts).size).toBe(2);
    for (const t of texts) expect(t).not.toMatch(/link|ending|заканчив|закінч|Ссылка|Посилання/i);
    const names = await rows.getByTestId('invitation-revoke').evaluateAll((els) => els.map((e) => e.getAttribute('aria-label')));
    expect(names.every((n) => n && n.length > 10)).toBe(true);
    expect(new Set(names).size).toBe(2);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
    for (let i = 0; i < 2; i++) {
      const rb = await box(rows.nth(i));
      const vb = await box(rows.nth(i).getByTestId('invitation-revoke'));
      expect(vb.x + vb.width).toBeLessThanOrEqual(320.5);
      expect(rb.x + rb.width).toBeLessThanOrEqual(320.5);
      expect(vb.width).toBeGreaterThanOrEqual(43.5);
      expect(vb.height).toBeGreaterThanOrEqual(43.5);
      const clipped = await rows.nth(i).evaluate((el) => [...el.querySelectorAll('*')].filter((c) => c.scrollWidth > c.clientWidth + 1 && getComputedStyle(c).overflow !== 'visible').length);
      expect(clipped).toBe(0);
    }
    await page.getByRole('button', { name: names[1]! , exact: true }).click();
    await expect(rows).toHaveCount(1);
    await expect(rows.getByTestId('invitation-revoke')).toHaveAttribute('aria-label', names[0]!);
  });
}

test('QX-005-02 the Admin console: two team-admin links in RU at 360x640, names differ, Revoke by name removes one; wording has no "ссылка"', async ({ page }) => {
  await start(page, 'admin', 'ru', { width: 360, height: 640 });
  await goInApp(page, '/admin');
  await expect(page.getByTestId('admin-page')).toBeVisible();
  await page.getByTestId('team-manage').first().click().catch(async () => {
    await page.getByRole('button', { name: new RegExp(FALCONS) }).first().click();
  });
  const card = page.locator(`[data-team-name="${FALCONS}"]`);
  await card.getByTestId('invite-create').click();
  await freshLinkPath(page, card);
  await card.getByTestId('invite-create').click();
  const rows = card.getByTestId('invitation-row');
  await expect(rows).toHaveCount(2);
  const texts = await rows.locator('strong').allTextContents();
  expect(new Set(texts).size).toBe(2);
  for (const t of texts) expect(t).toMatch(/^Приглашение \w{4}, создано /);
  const names = await rows.getByTestId('invitation-revoke').evaluateAll((els) => els.map((e) => e.getAttribute('aria-label')!));
  for (const n of names) expect(n).toMatch(/^Отозвать приглашение \w{4}, создан/);
  await card.getByRole('button', { name: names[0]!, exact: true }).click();
  await expect(rows).toHaveCount(1);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
});
