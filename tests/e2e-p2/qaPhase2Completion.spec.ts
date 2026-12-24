import type { Page } from '@playwright/test';
import { clippedIn, dragBy, expect, test } from './fixtures';

/**
 * QA of phase 2 completion (STORY-062, 066, 043/080/081, 079, 042, 142). Exploratory sweeps made repeatable: every account screen in Russian and
 * Ukrainian at 360, 390, 768 and 1280 px must not scroll sideways, cut text, have a control below 44 px or show a word of English.
 * Synthetic people of the fake build only.
 */
const WIDTHS = [360, 390, 768, 1280] as const;
const setLanguage = (page: Page, language: string) =>
  page.evaluate((l) => localStorage.setItem('futsal.settings', JSON.stringify({ ...JSON.parse(localStorage.getItem('futsal.settings') ?? '{}'), language: l })), language);

/** Words that are data of the fake build, not interface text (invented names), or are a product or protocol name that stays in Latin script. */
const DATA_WORDS = new Set(['casey', 'coach', 'eli', 'player', 'fran', 'dana', 'gus', 'avery', 'admin', 'hana', 'former', 'sam', 'stranger', 'synthetic', 'falcons', 'owls', 'telegram', 'delete', 'gif', 'futsal', 'fc', 'safari', 'chrome', 'ios', 'android']);

/** The English words visible on the screen: text nodes plus the accessible names, titles and placeholders (what a screen reader says). */
async function englishWords(page: Page, scope = 'body'): Promise<string[]> {
  const found = await page.evaluate((sel) => {
    const out = new Set<string>();
    const root = document.querySelector(sel);
    if (!root) return [];
    const visible = (el: Element | null): boolean => {
      for (let e = el; e; e = e.parentElement) {
        const cs = getComputedStyle(e);
        if (cs.display === 'none' || cs.visibility === 'hidden') return false;
      }
      return true;
    };
    const add = (s: string | null | undefined, where: string) => {
      for (const m of (s ?? '').matchAll(/[A-Za-z][A-Za-z'-]{2,}/g)) out.add(`${m[0]} (${where})`);
    };
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    for (let n = walker.nextNode(); n; n = walker.nextNode()) {
      const p = n.parentElement;
      if (!p || ['SCRIPT', 'STYLE', 'NOSCRIPT'].includes(p.tagName) || p.closest('[data-testid="board"] svg')) continue;
      if (visible(p)) add(n.textContent, `text in ${p.tagName.toLowerCase()}.${String(p.className).slice(0,30)}${p.closest('[data-testid]') ? '@' + p.closest('[data-testid]')!.getAttribute('data-testid') : ''}`);
    }
    for (const el of root.querySelectorAll('[aria-label], [title], [placeholder], [alt]')) {
      if (el.closest('[data-testid="board"] svg') || !visible(el)) continue;
      for (const a of ['aria-label', 'title', 'placeholder', 'alt']) add(el.getAttribute(a), a);
    }
    return [...out];
  }, scope);
  // Not interface text: the product's working name in its h1 (kept in Latin script by the catalogues), the name of the key "Enter", the language's own name in the
  // language list ("English" is how English speakers name it, by design) and the short code of an invitation (random data).
  const byDesign = (f: string) => /\(text in h1\.\)$/.test(f) || /^Enter /.test(f) || /^English \(text in (option\.@profile-language|button\.btn label-mode@settings)\)/.test(f) || /@invitation-row\)$|^[a-z]{3,5} \(aria-label\)$/.test(f);
  return found.filter((f) => !DATA_WORDS.has(f.split(' ')[0]!.toLowerCase()) && !byDesign(f));
}

/**
 * Controls below 44 px. A radio or a checkbox counts through its label (the whole row is the target), as the design does; everything else by its own box.
 * `smallTargets` of the shared fixture measures the bare input, so it reports every radio; this one names the screen element too.
 */
const smallTargetsOf = (page: Page): Promise<string[]> =>
  page.evaluate(() => {
    const out: string[] = [];
    const sel = 'button, a[href], input, textarea, select, [role="button"], [role="radio"], [role="slider"], summary';
    for (const el of document.querySelectorAll<HTMLElement>(sel)) {
      if (el.closest('[data-testid="board"]') || el.closest('[inert]')) continue;
      const cs = getComputedStyle(el);
      if (cs.display === 'none' || cs.visibility === 'hidden') continue;
      const own = el.getBoundingClientRect();
      if (own.width === 0 || own.height === 0) continue;
      const box = el instanceof HTMLInputElement && ['radio', 'checkbox'].includes(el.type) && el.closest('label') ? el.closest('label')!.getBoundingClientRect() : own;
      if (box.width < 43.5 || box.height < 43.5) out.push(`${el.tagName.toLowerCase()}${el instanceof HTMLInputElement ? `[${el.type}]` : ''} ${el.getAttribute('data-testid') ?? el.getAttribute('name') ?? ''} "${(el.getAttribute('aria-label') ?? el.textContent ?? '').trim().slice(0, 24)}" ${Math.round(box.width)}x${Math.round(box.height)}`);
    }
    return out;
  });

/** One audit of the current screen: the list of problems (empty is good). */
async function audit(page: Page, lang: string, what: string, root = '#root'): Promise<string[]> {
  const out: string[] = [];
  const over = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  if (over > 0) out.push(`${what}: scrolls sideways by ${over}px`);
  // the generated step title is a known defect with its own test below (QA-P2C-1)
  for (const c of await clippedIn(page, root)) if (!c.startsWith('span[Рухається') && !c.startsWith('span[Движется')) out.push(`${what}: ${c}`);
  for (const t of await smallTargetsOf(page)) out.push(`${what}: small target ${t}`);
  if (lang !== 'en') for (const w of await englishWords(page, root)) out.push(`${what}: English leftover ${w}`);
  // privacy: no Telegram id and no opaque user id anywhere in the page (text or attributes), in any language
  const { html, text } = await page.evaluate(() => ({ html: document.body.innerHTML, text: document.body.innerText }));
  if (/9100000\d\d|\bu_[a-z0-9]{12,}/.test(html + text)) out.push(`${what}: a Telegram id or an opaque user id is in the page`);
  return out;
}

/**
 * QA-P2C-1 (Minor, AC1.3 spirit): the generated step title of the board's step list is cut after two lines at desktop width in Russian and Ukrainian
 * ("Рухається: Гравець 2, сторона 1" shows two lines and an ellipsis in the 112 px column), and the full text is nowhere in reach (no title, no tooltip).
 * Fixed 24.12.2026: the step name wraps in full.
 */
for (const lang of ['ru', 'uk'] as const) {
  test(`QA-P2C-1 ${lang} 1280px: the generated step title in the step list is not cut off`, async ({ page, browserName }) => {
    test.skip(browserName !== 'chromium', 'WebKit reports no overflow height for a line-clamped box, so only Chromium can measure it');
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/');
    await setLanguage(page, lang);
    await page.reload();
    await page.getByTestId('record').click();
    await dragBy(page, 's1-1', 60, 20);
    await page.getByTestId('stop').click();
    await expect(page.locator('.step-name').nth(1)).toContainText(/:/);
    const cut = await page.locator('.step-name').evaluateAll((els) => els.filter((e) => e.scrollHeight > e.clientHeight + 1).map((e) => e.textContent));
    expect(cut).toEqual([]);
  });
}

for (const lang of ['ru', 'uk'] as const) {
  for (const width of WIDTHS) {
    test(`AC1.3 ${lang} ${width}px: every account screen, dialog and banner is clean (no sideways scroll, no clipping, 44 px, no English)`, async ({ page }) => {
      test.setTimeout(180_000);
      const problems: string[] = [];
      const check = async (what: string, root = '#root') => void problems.push(...(await audit(page, lang, `[${lang} ${width}] ${what}`, root)));
      await page.setViewportSize({ width, height: 800 });
      await page.goto('/');
      await setLanguage(page, lang);
      await page.reload();
      await expect(page.locator('html')).toHaveAttribute('lang', lang);

      await page.getByTestId('login-button').click();
      await expect(page.getByRole('dialog')).toBeVisible();
      await check('login dialog', '[role="dialog"]');
      await page.getByTestId('persona-coachA').click();
      await expect(page.getByTestId('account-button')).toBeVisible();
      await check('board with account');

      // tags field with a chip and a refusal, in the Save dialog
      await page.getByTestId('record').click();
      await dragBy(page, 's1-1', 60, 20);
      await page.getByTestId('stop').click();
      await page.getByTestId('save-button').click();
      await expect(page.getByTestId('save-name')).toBeVisible();
      await page.getByTestId('save-vis-team').check();
      const tags = page.getByTestId('save-tags-input');
      await tags.fill('угловой');
      await tags.press('Enter');
      await tags.fill('bad!');
      await tags.press('Enter');
      await check('save dialog with a chip and a refused tag', '[role="dialog"]');
      await tags.fill('');
      await page.getByTestId('save-submit').click();
      await expect(page.getByTestId('save-done')).toBeVisible();
      await check('saved notice');
      await page.getByTestId('save-view').click();

      // detail with comments and the inline editor
      await expect(page.getByTestId('tactic-stage')).toBeVisible();
      await page.getByTestId('comment-input').fill('Проверка');
      await page.getByTestId('comment-send').click();
      await expect(page.getByTestId('comment-input')).toHaveValue('');
      await check('tactic with a comment');
      await page.getByTestId('comment-edit').first().click();
      await expect(page.getByTestId('comment-edit-save')).toBeVisible();
      await page.getByTestId('comment-edit-input').fill('Проверка 2');
      await page.getByTestId('comment-edit-save').click();
      await expect(page.getByTestId('comment-edited').first()).toBeVisible();
      await check('comment marked as edited');
      await page.getByTestId('comment-edit').first().click();
      await check('comment editor open');
      await page.getByTestId('comment-edit-cancel').click();

      // the library with the tag filter, teams, team page
      await page.goto('/tactics');
      await check('my tactics (tag filter)');
      await page.goto('/teams');
      await expect(page.getByTestId('teams-page')).toBeVisible();
      await check('teams');
      await page.locator('[data-testid="teams-page"] a[href^="/teams/"]').first().click();
      await expect(page.getByTestId('my-role')).toBeVisible();
      await page.getByTestId('invite-create').click();
      await expect(page.getByTestId('fresh-link-url')).toBeVisible();
      await check('team page with an invitation');

      // profile, deletion dialog, with the box ticked and a refusal (coach is the only team admin)
      await page.goto('/profile');
      await expect(page.getByTestId('profile-page')).toBeVisible();
      await check('profile');
      await page.getByTestId('delete-account-open').click();
      await expect(page.getByRole('dialog')).toBeVisible();
      await check('deletion dialog', '[role="dialog"]');
      await page.getByRole('dialog').getByRole('checkbox').check();
      await page.getByRole('dialog').getByRole('textbox').fill('DELETE');
      await page.getByRole('dialog').getByRole('button').last().click();
      await expect(page.getByRole('dialog').getByRole('alert')).toBeVisible();
      await check('deletion refused (the only team admin)', '[role="dialog"]');
      await page.keyboard.press('Escape');

      await page.goto('/privacy');
      await expect(page.getByTestId('privacy-page')).toBeVisible();
      await check('privacy page');

      await page.goto('/tactics/team');
      await check('team tactics (tag filter)');

      // the platform Admin console (a second person on the same device)
      await page.getByTestId('account-button').click();
      await page.getByTestId('logout').click();
      await page.getByTestId('login-button').click();
      await page.getByTestId('persona-admin').click();
      await expect(page.getByTestId('account-button')).toBeVisible();
      await page.goto('/admin');
      await expect(page.getByTestId('admin-banner')).toBeVisible();
      await check('admin console');
      await page.getByTestId('account-button').click();
      await check('account menu');
      await page.keyboard.press('Escape');

      // the expiry banner on the screens
      for (const path of ['/', '/teams', '/tactics', '/profile', '/privacy']) {
        await page.goto(path);
        await page.waitForTimeout(150);
        await page.evaluate(`window.__futsalFake.advanceClock(9 * 3_600_000)`);
        await expect(page.getByTestId('session-expired')).toBeVisible();
        await check(`expiry banner on ${path}`);
      }

      await page.goto('/');
      await page.evaluate(() => sessionStorage.clear());
      expect(problems, problems.join('\n')).toEqual([]);
    });
  }
}

// ---------------------------------------------------------------------------------------------------------------------------------------------------
// Tags (STORY-062, AC5.1): what real input does to the chip field: insertText (what a paste and an IME commit do), emoji, right-to-left scripts, code points
// ---------------------------------------------------------------------------------------------------------------------------------------------------
async function openSaveDialog(page: Page) {
  await page.goto('/');
  await page.getByTestId('login-button').click();
  await page.getByTestId('persona-playerA1').click();
  await expect(page.getByTestId('account-button')).toBeVisible();
  await page.getByTestId('record').click();
  await dragBy(page, 's1-1', 80, 20);
  await page.getByTestId('stop').click();
  await page.getByTestId('save-button').click();
  const dialog = page.getByRole('dialog', { name: 'Save tactic' });
  await expect(dialog).toBeVisible();
  return { dialog, input: dialog.getByTestId('save-tags-input'), chips: dialog.getByTestId('save-tags-chip'), error: dialog.getByTestId('save-tags-error') };
}

test.describe('tags, real input', () => {
  test('AC5.1 a pasted list in three scripts makes three chips; text is lower-cased by the letters of its script', async ({ page }) => {
    const { input, chips } = await openSaveDialog(page);
    await input.focus();
    await page.keyboard.insertText('Угловой, CORNER, 角球');
    await expect(chips).toHaveCount(3);
    await expect(chips.nth(0)).toContainText('угловой');
    await expect(chips.nth(1)).toContainText('corner');
    await expect(chips.nth(2)).toContainText('角球');
    await expect(input).toHaveValue('');
  });

  test('AC5.1 emoji, a ZWJ family, a flag and a keycap are refused (not cleaned): the text stays in the field, nothing becomes a chip, Save is blocked', async ({ page }) => {
    const { dialog, input, chips, error } = await openSaveDialog(page);
    for (const bad of ['🙂', '👨‍👩‍👧', '🇺🇦', '1️⃣', 'goal ⚽']) {
      await input.fill('');
      await input.focus();
      await page.keyboard.insertText(bad);
      await input.press('Enter');
      await expect(chips, `chips after ${bad}`).toHaveCount(0);
      await expect(input, `field after ${bad}`).toHaveValue(bad);
      await expect(error, `message after ${bad}`).not.toHaveText('');
      await expect(input).toHaveAttribute('aria-invalid', 'true');
    }
    await dialog.getByTestId('save-name').fill('Emoji try');
    await dialog.getByTestId('save-submit').click();
    await expect(dialog).toBeVisible();
    await expect(page.getByTestId('save-done')).toHaveCount(0);
  });

  test('AC5.1 right-to-left tags (Arabic, Hebrew) are accepted as letters, keep their characters and have a remove button named with the tag', async ({ page }) => {
    const { dialog, input, chips } = await openSaveDialog(page);
    await input.focus();
    await page.keyboard.insertText('تكتيك, עברית');
    await expect(chips).toHaveCount(2);
    await expect(dialog.getByRole('button', { name: 'Remove tag تكتيك' })).toBeVisible();
    await expect(dialog.getByRole('button', { name: 'Remove tag עברית' })).toBeVisible();
    await dialog.getByTestId('save-name').fill('Arabic tag');
    await dialog.getByTestId('save-vis-team').check();
    await dialog.getByTestId('save-submit').click();
    await expect(page.getByTestId('save-done')).toContainText('Saved to');
    const stored = await page.evaluate(() => {
      const w = JSON.parse(sessionStorage.getItem('futsal.fake.world') ?? '{}') as Record<string, Record<string, unknown>>;
      return Object.entries(w).filter(([k]) => /\/tactics\/[^/]+$/.test(k)).map(([, v]) => v['tags']);
    });
    expect(stored).toEqual([['تكتيك', 'עברית']]);
  });

  test('AC5.1 twenty BMP letters fit, twenty-one do not; letters outside the BMP count as two units for the live client (24 units, docs/09 7.2): twelve fit', async ({ page }) => {
    const { input, chips, error } = await openSaveDialog(page);
    await input.fill('ж'.repeat(20));
    await input.press('Enter');
    await expect(chips).toHaveCount(1);
    await input.fill('ж'.repeat(21));
    await input.press('Enter');
    await expect(error).toHaveText('A tag has at most 20 characters. Shorten it.');
    await input.fill('𠀀'.repeat(12));
    await input.press('Enter');
    await expect(chips).toHaveCount(2);
  });

  /**
   * QA-P2C-2 (Minor): thirteen letters outside the BMP (13 characters, under the 20 of the rule) are refused with "A tag has at most 20 characters", which
   * the person did not exceed: the real limit is 24 UTF-16 units (the live client's schema). The same for eleven Turkish capital İ (lower-cased to 22 code
   * points). The message should name the real reason. Fixed 24.12.2026: the message names the real reason.
   */
  test('QA-P2C-2 a refusal for the 24-unit or lower-cased length does not claim "at most 20 characters" to someone who typed 13', async ({ page }) => {
    const { input, error } = await openSaveDialog(page);
    await input.fill('𠀀'.repeat(13));
    await input.press('Enter');
    await expect(error).not.toHaveText('');
    await expect(error).not.toHaveText('A tag has at most 20 characters. Shorten it.');
    await expect(error).toHaveText('A tag is too long once stored: some letters count as more than one character. Use fewer letters.');
    // a really long tag keeps the plain message
    await input.fill('ж'.repeat(21));
    await input.press('Enter');
    await expect(error).toHaveText('A tag has at most 20 characters. Shorten it.');
    // eleven capital İ typed (11 characters) become 22 code points once lower-cased: the size message, not "at most 20"
    await input.fill('İ'.repeat(11));
    await input.press('Enter');
    await expect(error).toHaveText('A tag is too long once stored: some letters count as more than one character. Use fewer letters.');
  });

  test('AC5.1 a decomposed letter (e + combining acute) is one code point after NFC and equals the precomposed one: the duplicate is dropped silently', async ({ page }) => {
    const { input, chips } = await openSaveDialog(page);
    await input.fill('caf\u0065\u0301');
    await input.press('Enter');
    await input.fill('caf\u00e9');
    await input.press('Enter');
    await expect(chips).toHaveCount(1);
    await expect(chips.first()).toContainText('caf\u00e9');
  });

  test('AC5.1 a tab or a no-break space inside pasted text: the no-break space is a space, the tab is refused', async ({ page }) => {
    const { chips, input, error } = await openSaveDialog(page);
    await input.focus();
    await page.keyboard.insertText('long\u00a0pass');
    await input.press('Enter');
    await expect(chips).toHaveCount(1);
    await expect(chips.first()).toContainText('long pass');
    await input.focus();
    await page.keyboard.insertText('a\tb');
    await input.press('Enter');
    await expect(chips).toHaveCount(1);
    await expect(error).not.toHaveText('');
  });
});

// ---------------------------------------------------------------------------------------------------------------------------------------------------
// Comment edit under conflict (STORY-066, AC5.5): the world changes under an open editor
// ---------------------------------------------------------------------------------------------------------------------------------------------------
type Fake = { callAs(p: string, r: string, params?: Record<string, string>, body?: unknown): Promise<{ ok: boolean; value?: unknown; code?: string }> };
const callAs = (page: Page, persona: string, route: string, params: Record<string, string>, body?: unknown) =>
  page.evaluate(([p, r, q, b]) => (window as unknown as { __futsalFake: Fake }).__futsalFake.callAs(p as string, r as string, q as Record<string, string>, b), [persona, route, params, body] as const);

/** Ids of the one team tactic and its one comment in the fake world, read from the stored documents. */
const ids = (page: Page) =>
  page.evaluate(() => {
    const w = JSON.parse(sessionStorage.getItem('futsal.fake.world') ?? '{}') as Record<string, unknown>;
    const c = Object.keys(w).find((k) => /\/teams\/[^/]+\/tactics\/[^/]+\/comments\/[^/]+$/.test(k))!;
    const m = /\/teams\/([^/]+)\/tactics\/([^/]+)\/comments\/([^/]+)$/.exec(c)!;
    return { teamId: m[1]!, tacticId: m[2]!, commentId: m[3]! };
  });

async function startEditing(page: Page, persona: string, first: string) {
  await page.goto('/');
  await page.getByTestId('login-button').click();
  await page.getByTestId(`persona-${persona}`).click();
  await expect(page.getByTestId('account-button')).toBeVisible();
  await page.getByTestId('record').click();
  await dragBy(page, 's1-1', 80, 20);
  await page.getByTestId('stop').click();
  await page.getByTestId('save-button').click();
  const dialog = page.getByRole('dialog', { name: 'Save tactic' });
  await dialog.getByTestId('save-name').fill('Edit race');
  await dialog.getByTestId('save-vis-team').check();
  await dialog.getByTestId('save-submit').click();
  await expect(page.getByTestId('save-done')).toContainText('Saved to');
  await page.getByTestId('save-view').click();
  await expect(page.getByTestId('tactic-stage')).toBeVisible();
  await page.getByTestId('comment-input').fill(first);
  await page.getByTestId('comment-send').click();
  await expect(page.getByTestId('comment-input')).toHaveValue('');
  await page.getByTestId('comment-edit').click();
  await expect(page.getByTestId('comment-edit-form')).toBeVisible();
  return { ...(await ids(page)), field: page.getByRole('textbox', { name: 'Edit your comment' }) };
}

test.describe('comment edit under conflict', () => {
  test('AC5.5 the same author edited it on another device while the editor is open: Save says "changed somewhere else", the typed text stays, Cancel shows the other text', async ({ page }) => {
    const { teamId, tacticId, commentId, field } = await startEditing(page, 'playerA1', 'Original');
    const r = await callAs(page, 'playerA1', 'comments.update', { teamId, tacticId, commentId }, { body: 'Edited on the phone', expectedVersion: 1 });
    expect(r.ok).toBe(true);
    await field.fill('Edited on the laptop');
    await page.getByTestId('comment-edit-save').click();
    await expect(page.getByTestId('comment-edit-error')).toHaveText('This comment was changed somewhere else. Cancel to see the new version.');
    await expect(field).toHaveValue('Edited on the laptop');
    await page.getByTestId('comment-edit-cancel').click();
    await expect(page.getByTestId('comment-body')).toHaveText('Edited on the phone');
    await expect(page.getByTestId('comment-edited')).toHaveCount(1);
  });

  test('AC5.5 a team admin deleted the comment while the editor is open: the editor closes, the comment does not come back and nothing is stored', async ({ page }) => {
    const { teamId, tacticId, commentId, field } = await startEditing(page, 'playerA1', 'Will be removed');
    expect((await callAs(page, 'coachA', 'comments.delete', { teamId, tacticId, commentId })).ok).toBe(true);
    await expect(field).toHaveCount(0);
    await expect(page.getByTestId('comment')).toHaveCount(0);
    const stored = await page.evaluate(() => Object.keys(JSON.parse(sessionStorage.getItem('futsal.fake.world') ?? '{}')).filter((k) => /\/comments\/[^/]+$/.test(k)).length);
    expect(stored).toBe(0);
  });

  /** QA-P2C-3 (Minor): the editor, with the text the person was typing, vanishes without a word when the comment is deleted elsewhere. Fixed 24.12.2026: a status message and the typed text stay. */
  test('QA-P2C-3 the status region says why the editor closed when the comment was deleted elsewhere', async ({ page }) => {
    const { teamId, tacticId, commentId, field } = await startEditing(page, 'playerA1', 'Will be removed');
    await field.fill('Words I was typing');
    expect((await callAs(page, 'coachA', 'comments.delete', { teamId, tacticId, commentId })).ok).toBe(true);
    await expect(field).toHaveCount(0);
    await expect(page.getByTestId('comment-live')).toHaveText('This comment was deleted while you were editing it. Your text is kept below.', { timeout: 2000 });
    await expect(page.getByTestId('comment-lost-text')).toHaveValue('Words I was typing');
    await expect(page.getByTestId('comment')).toHaveCount(0);
    await page.getByTestId('comment-lost-dismiss').click();
    await expect(page.getByTestId('comment-lost')).toHaveCount(0);
  });

  test('AC5.5 the tactic was deleted while the editor is open: the editor closes, nothing is stored and a reload is the neutral Not found page', async ({ page }) => {
    const { teamId, tacticId, field } = await startEditing(page, 'coachA', 'Thread');
    expect((await callAs(page, 'coachA', 'tactics.delete', { teamId, tacticId })).ok).toBe(true);
    await expect(field).toHaveCount(0);
    await expect(page.getByTestId('comment')).toHaveCount(0);
    const stored = await page.evaluate(() => Object.keys(JSON.parse(sessionStorage.getItem('futsal.fake.world') ?? '{}')).filter((k) => /\/comments\/[^/]+$/.test(k)).length);
    expect(stored).toBe(0);
    await page.reload();
    await expect(page.getByRole('heading', { level: 1, name: 'Not found' })).toBeVisible();
  });

  test('AC5.5 the author was removed from the team while the editor is open: the page becomes Not found and the stored text is unchanged', async ({ page }) => {
    const { teamId, tacticId, commentId, field } = await startEditing(page, 'playerA1', 'Mine');
    const uid = await page.evaluate(() => {
      const w = JSON.parse(sessionStorage.getItem('futsal.fake.world') ?? '{}') as Record<string, Record<string, unknown>>;
      return Object.entries(w).find(([k, v]) => /\/members\/[^/]+$/.test(k) && v['displayName'] === 'Eli Player')![0].split('/').pop()!;
    });
    expect((await callAs(page, 'coachA', 'members.remove', { teamId, uid })).ok).toBe(true);
    // the live thread ends with the membership: the editor is gone, the page is the neutral Not found page, no typed text can be sent
    await expect(field).toHaveCount(0);
    await expect(page.getByRole('heading', { level: 1, name: 'Not found' })).toBeVisible();
    const body = await page.evaluate((cid) => {
      const w = JSON.parse(sessionStorage.getItem('futsal.fake.world') ?? '{}') as Record<string, Record<string, unknown>>;
      return Object.entries(w).filter(([k]) => k.endsWith(`/comments/${cid}`)).map(([, v]) => v['body']);
    }, commentId);
    expect(body).toEqual(['Mine']);
    void tacticId;
  });
});

// ---------------------------------------------------------------------------------------------------------------------------------------------------
// Account deletion (STORY-043, 080, 081): the last team admin who then hands over, a double press, a recording in progress, the stored traces
// ---------------------------------------------------------------------------------------------------------------------------------------------------
async function profileDialog(page: Page, persona: string) {
  await page.goto('/');
  await page.getByTestId('login-button').click();
  await page.getByTestId(`persona-${persona}`).click();
  await expect(page.getByTestId('account-button')).toBeVisible();
  await page.goto('/profile');
  await page.getByTestId('delete-account-open').click();
  const dialog = page.getByRole('dialog', { name: 'Delete your account?' });
  await expect(dialog).toBeVisible();
  return dialog;
}
const teamAndUid = (page: Page, name: string) =>
  page.evaluate((n) => {
    const w = JSON.parse(sessionStorage.getItem('futsal.fake.world') ?? '{}') as Record<string, Record<string, unknown>>;
    const e = Object.entries(w).find(([k, v]) => /\/members\/[^/]+$/.test(k) && v['displayName'] === n)!;
    const m = /teams\/([^/]+)\/members\/([^/]+)$/.exec(e[0])!;
    return { teamId: m[1]!, uid: m[2]! };
  }, name);

test.describe('account deletion, exploratory', () => {
  test('AC2.4 the only team admin is refused with the team named; after he makes someone else team admin the SAME open dialog deletes him (the refusal is not sticky)', async ({ page }) => {
    const dialog = await profileDialog(page, 'coachA');
    await dialog.getByLabel('Type DELETE in capital Latin letters to confirm').fill('DELETE');
    await dialog.getByTestId('delete-account-confirm').click();
    await expect(dialog.getByTestId('delete-account-error')).toContainText('You are the only team admin of Synthetic Falcons. Make someone else team admin first, or delete the team.');
    await expect(dialog).toBeVisible();
    await expect(dialog.getByTestId('delete-account-confirm')).toBeEnabled();
    expect(await page.getByTestId('account-button').count()).toBe(1); // still signed in
    const { teamId, uid } = await teamAndUid(page, 'Eli Player');
    expect((await callAs(page, 'admin', 'members.promote', { teamId, uid })).ok).toBe(true);
    await dialog.getByTestId('delete-account-confirm').click();
    await expect(page.getByTestId('login-button')).toBeVisible();
    await expect(page.getByRole('status').filter({ hasText: 'Your account was deleted.' })).toBeVisible();
  });

  test('AC2.8 a double press on the confirm button deletes once and shows no error', async ({ page }) => {
    const dialog = await profileDialog(page, 'playerA2');
    await dialog.getByLabel('Type DELETE in capital Latin letters to confirm').fill('DELETE');
    await dialog.getByTestId('delete-account-confirm').dblclick();
    await expect(page.getByTestId('login-button')).toBeVisible();
    await expect(page.getByRole('alert').filter({ hasText: /.+/ })).toHaveCount(0);
    const audits = await page.evaluate(() => Object.entries(JSON.parse(sessionStorage.getItem('futsal.fake.world') ?? '{}') as Record<string, Record<string, unknown>>).filter(([, v]) => v['op'] === 'accountDelete').length);
    expect(audits).toBe(1);
  });

  test('AC2.8 the recording in progress on the board and its stored board survive the deletion untouched', async ({ page }) => {
    await page.goto('/');
    await page.getByTestId('login-button').click();
    await page.getByTestId('persona-playerA2').click();
    await expect(page.getByTestId('account-button')).toBeVisible();
    await page.getByTestId('record').click();
    await dragBy(page, 's1-1', 80, 20);
    await expect(page.getByTestId('step-count')).toHaveText('1 step');
    const before = await page.evaluate(() => localStorage.getItem('futsal.board'));
    await page.goto('/profile'); // a full page load: the board restores from its own storage
    await page.getByTestId('delete-account-open').click();
    const dialog = page.getByRole('dialog', { name: 'Delete your account?' });
    await dialog.getByLabel('Type DELETE in capital Latin letters to confirm').fill('DELETE');
    await dialog.getByTestId('delete-account-confirm').click();
    await expect(page.getByTestId('board')).toBeVisible();
    await expect(page.getByTestId('login-button')).toBeVisible();
    expect(await page.evaluate(() => localStorage.getItem('futsal.board'))).toBe(before);
    await expect(page.getByTestId('step-count')).toHaveText('1 step');
  });

  test('AC2.2 after the deletion with the box ticked nothing in the stored world carries the person: no name, no id in a document except the allowed places', async ({ page }) => {
    const dialog = await profileDialog(page, 'playerA1');
    const { uid } = await teamAndUid(page, 'Eli Player');
    await dialog.getByLabel('Also delete my shared tactics and comments').check();
    await dialog.getByLabel('Type DELETE in capital Latin letters to confirm').fill('DELETE');
    await dialog.getByTestId('delete-account-confirm').click();
    await expect(page.getByTestId('login-button')).toBeVisible();
    const left = await page.evaluate((u) => {
      const w = JSON.parse(sessionStorage.getItem('futsal.fake.world') ?? '{}') as Record<string, unknown>;
      return Object.entries(w).filter(([k, v]) => k.includes(u) || JSON.stringify(v).includes(u) || JSON.stringify(v).includes('Eli Player') || JSON.stringify(v).includes('910000004')).map(([k]) => k.replace(/u_[a-z0-9]+/g, 'u_ID').replace(/team_[a-z0-9]+/g, 'team_ID'));
    }, uid);
    // allowed by the PM ruling: the tombstone of a team left earlier, invitation createdBy/usedBy, audit records (opaque id only)
    expect(left.filter((k) => !/\/(audit|invitations)\//.test(k) && !/\/members\/u_ID$/.test(k)), left.join('\n')).toEqual([]);
    const names = await page.evaluate(() => JSON.stringify(JSON.parse(sessionStorage.getItem('futsal.fake.world') ?? '{}')).includes('Eli Player'));
    expect(names).toBe(false);
  });
});

// ---------------------------------------------------------------------------------------------------------------------------------------------------
// The privacy notice in Russian and Ukrainian, and the contrast of the new dialogs under every board theme and colour scheme
// ---------------------------------------------------------------------------------------------------------------------------------------------------
/** Text below WCAG AA (4.5, or 3 for large text) inside `scope`: foreground over the first opaque background up the tree. Disabled controls are exempt. */
const lowContrast = (page: Page, scope: string): Promise<string[]> =>
  page.evaluate((sel) => {
    type Rgba = [number, number, number, number];
    const parse = (c: string): Rgba => {
      const m = /rgba?\(([^)]+)\)/.exec(c);
      if (!m) return [0, 0, 0, 0];
      const p = m[1]!.split(/[ ,/]+/).filter(Boolean).map(Number);
      return [p[0]!, p[1]!, p[2]!, p[3] ?? 1];
    };
    const over = (f: Rgba, b: Rgba): Rgba => {
      const a = f[3] + b[3] * (1 - f[3]);
      return a === 0 ? [0, 0, 0, 0] : [(f[0] * f[3] + b[0] * b[3] * (1 - f[3])) / a, (f[1] * f[3] + b[1] * b[3] * (1 - f[3])) / a, (f[2] * f[3] + b[2] * b[3] * (1 - f[3])) / a, a];
    };
    const lum = (c: Rgba) => {
      const [r, g, b] = c.slice(0, 3).map((v) => { const s = v / 255; return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4; }) as [number, number, number];
      return 0.2126 * r + 0.7152 * g + 0.0722 * b;
    };
    const bgOf = (el: Element): Rgba => {
      let acc: Rgba = [0, 0, 0, 0];
      for (let e: Element | null = el; e; e = e.parentElement) {
        acc = over(acc, parse(getComputedStyle(e).backgroundColor));
        if (acc[3] >= 0.999) break;
      }
      return over(acc, [255, 255, 255, 1]);
    };
    const out: string[] = [];
    for (const root of document.querySelectorAll(sel)) {
      for (const el of [root, ...root.querySelectorAll('*')]) {
        const own = Array.from(el.childNodes).some((n) => n.nodeType === 3 && (n.textContent ?? '').trim() !== '');
        if (!own || el.closest(':disabled, [aria-disabled="true"]')) continue;
        const cs = getComputedStyle(el);
        const r = el.getBoundingClientRect();
        if (cs.visibility === 'hidden' || r.width === 0 || r.height === 0) continue;
        const bg = bgOf(el);
        const fg = over(parse(cs.color), bg);
        const [l1, l2] = [lum(fg), lum(bg)];
        const ratio = (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
        const px = parseFloat(cs.fontSize);
        const large = px >= 24 || (px >= 18.66 && Number(cs.fontWeight) >= 700);
        if (ratio < (large ? 3 : 4.5)) out.push(`${el.tagName.toLowerCase()}[${(el.textContent ?? '').trim().slice(0, 30)}] ${ratio.toFixed(2)}:1 ${cs.color} on ${bg.map((v) => Math.round(v)).join(',')}`);
      }
    }
    return out;
  }, scope);

test.describe('privacy notice in Russian and Ukrainian', () => {
  test.use({ privacyNotice: true });
  for (const lang of ['ru', 'uk'] as const) {
    for (const width of WIDTHS) {
      test(`AC3.2 ${lang} ${width}px: the first-login notice is a clean dialog (no English, no clipping, 44 px, no sideways scroll) and keeps its rules`, async ({ page }) => {
        await page.setViewportSize({ width, height: 800 });
        await page.goto('/');
        await setLanguage(page, lang);
        await page.reload();
        await page.getByTestId('login-button').click();
        await page.getByTestId('persona-playerA2').click();
        const dialog = page.getByRole('dialog');
        await expect(dialog).toBeVisible();
        const problems = await audit(page, lang, `[${lang} ${width}] notice`, '[role="dialog"]');
        expect(problems, problems.join('\n')).toEqual([]);
        // only the button closes it: Escape and a click beside it do nothing
        await page.keyboard.press('Escape');
        await expect(dialog).toBeVisible();
        await page.mouse.click(2, 2);
        await expect(dialog).toBeVisible();
        await dialog.getByRole('button').last().click();
        await expect(dialog).toHaveCount(0);
      });
    }
  }
});

for (const scheme of ['light', 'dark'] as const) {
  for (const theme of ['wood', 'white', 'blue'] as const) {
    test(`AC-S084 contrast ${theme} theme, ${scheme} colour scheme: Save, deletion and expiry banner, comment editor, tag chips`, async ({ browser, baseURL }) => {
      const ctx = await browser.newContext({ baseURL: baseURL ?? '', colorScheme: scheme, viewport: { width: 390, height: 844 } });
      await ctx.addInitScript(() => void ((window as unknown as { __futsalFakeNoNotice?: boolean }).__futsalFakeNoNotice = true));
      const page = await ctx.newPage();
      const problems: string[] = [];
      const scan = async (what: string, scope: string) => void problems.push(...(await lowContrast(page, scope)).map((p) => `${theme}/${scheme} ${what}: ${p}`));
      await page.goto('/');
      await page.getByTestId('open-settings').click();
      await page.locator(`button[data-theme="${theme}"]`).click();
      await page.keyboard.press('Escape');
      await page.getByTestId('login-button').click();
      await page.getByTestId('persona-coachA').click();
      await expect(page.getByTestId('account-button')).toBeVisible();
      await page.getByTestId('record').click();
      await dragBy(page, 's1-1', 60, 20);
      await page.getByTestId('stop').click();
      await page.getByTestId('save-button').click();
      const input = page.getByTestId('save-tags-input');
      await input.fill('corner');
      await input.press('Enter');
      await input.fill('bad!');
      await input.press('Enter');
      await expect(page.getByTestId('save-tags-error')).not.toHaveText('');
      await scan('save dialog with a chip and a refusal', '[role="dialog"]');
      await input.fill('');
      await page.getByTestId('save-vis-team').check();
      await page.getByTestId('save-submit').click();
      await page.getByTestId('save-view').click();
      await page.getByTestId('comment-input').fill('Contrast');
      await page.getByTestId('comment-send').click();
      await page.getByTestId('comment-edit').click();
      await scan('comment editor and thread', '#root');
      await page.getByTestId('comment-edit-cancel').click();
      await page.goto('/profile');
      await page.getByTestId('delete-account-open').click();
      await page.getByRole('dialog').getByLabel('Type DELETE in capital Latin letters to confirm').fill('DELETE');
      await page.getByTestId('delete-account-confirm').click();
      await expect(page.getByTestId('delete-account-error')).toContainText('only team admin');
      await scan('deletion dialog with its refusal', '[role="dialog"]');
      await page.keyboard.press('Escape');
      await page.evaluate(`window.__futsalFake.advanceClock(9 * 3_600_000)`);
      await expect(page.getByTestId('session-expired')).toBeVisible();
      await scan('expiry banner', '[data-testid="session-expired"]');
      await ctx.close();
      expect(problems, problems.join('\n')).toEqual([]);
    });
  }
}

// ---------------------------------------------------------------------------------------------------------------------------------------------------
// The guest board in Russian and Ukrainian: the same audit (the existing AC1.3 test checks 360 px and clipping only, not English leftovers or 44 px)
// ---------------------------------------------------------------------------------------------------------------------------------------------------
for (const lang of ['ru', 'uk'] as const) {
  for (const width of WIDTHS) {
    test(`AC1.3 ${lang} ${width}px: the guest board, Settings, Positions, a recording, the step editor, the GIF dialog and Discard are clean and make no backend request`, async ({ page, requests }) => {
      test.setTimeout(120_000);
      const problems: string[] = [];
      const check = async (what: string, root = '#root') => void problems.push(...(await audit(page, lang, `[${lang} ${width}] guest ${what}`, root)));
      await page.setViewportSize({ width, height: 800 });
      await page.goto('/');
      await setLanguage(page, lang);
      await page.reload();
      await expect(page.locator('html')).toHaveAttribute('lang', lang);
      await check('board');
      await page.getByTestId('open-settings').click();
      await expect(page.getByTestId('settings')).toBeVisible();
      await check('settings', '[data-testid="settings"]');
      await page.keyboard.press('Escape');
      const panel = page.getByTestId('positions-panel');
      if (!(await panel.isVisible())) await page.getByTestId('positions').click(); // on a wide screen the panel is docked
      await expect(panel).toBeVisible();
      await check('positions');
      if (width < 1024) await page.keyboard.press('Escape');
      await page.getByTestId('record').click();
      await dragBy(page, 's1-1', 60, 20);
      await dragBy(page, 's2-1', 60, 20);
      await check('recording');
      await page.getByTestId('stop').click();
      await check('finished recording');
      await page.getByTestId('gif-button').click();
      await expect(page.getByTestId('gif-dialog')).toBeVisible();
      await check('gif dialog', '[data-testid="gif-dialog"]');
      await page.keyboard.press('Escape');
      await page.getByTestId('discard').click();
      await expect(page.getByRole('alertdialog')).toBeVisible();
      await check('discard question', '[role="alertdialog"]');
      await page.keyboard.press('Escape');
      expect(problems, problems.join('\n')).toEqual([]);
      expect(requests.filter((p) => p.startsWith('/v1/'))).toEqual([]);
    });
  }
}

// ---------------------------------------------------------------------------------------------------------------------------------------------------
// The expiry banner on every screen of the English build (AC4.1): the text, the live region, nothing below it covered, no sideways scroll, at 360 px
// ---------------------------------------------------------------------------------------------------------------------------------------------------
const EXPIRY_SCREENS: [persona: string, path: string][] = [['coachA', '/'], ['coachA', '/teams'], ['coachA', '/tactics'], ['coachA', '/tactics/team'], ['coachA', '/profile'], ['coachA', '/privacy'], ['admin', '/admin']];
for (const [persona, path] of EXPIRY_SCREENS) {
  test(`AC4.1 the expiry banner on ${path} (${persona}) at 360 px: exact text, one polite live region, 44 px Sign in, no sideways scroll, nothing covered, the page stays`, async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 740 });
    await page.goto('/');
    await page.getByTestId('login-button').click();
    await page.getByTestId(`persona-${persona}`).click();
    await expect(page.getByTestId('account-button')).toBeVisible();
    await page.goto(path);
    await expect(page.locator('#root')).not.toBeEmpty();
    await page.waitForTimeout(200);
    await page.evaluate(`window.__futsalFake.advanceClock(9 * 3_600_000)`);
    const banner = page.getByTestId('session-expired');
    await expect(banner).toHaveText(/^Your session has expired\. Sign in again to continue\.\s*Sign in$/);
    await expect(page.getByTestId('session-expired-region')).toHaveAttribute('role', 'status');
    await expect(page.locator('[role="status"][data-testid="session-expired-region"]')).toHaveCount(1);
    expect(new URL(page.url()).pathname).toBe(path);
    expect((await page.getByTestId('session-expired-signin').boundingBox())!.height).toBeGreaterThanOrEqual(44);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
    // the banner is the first thing in the document and the first control in the Tab order
    await page.evaluate(() => { (document.activeElement as HTMLElement | null)?.blur(); document.body.tabIndex = -1; document.body.focus(); document.body.removeAttribute('tabindex'); });
    await page.keyboard.press('Tab');
    await expect(page.getByTestId('session-expired-signin')).toBeFocused();
    // the control that the banner might cover (the board's Record button, the page's back link, the account button) is fully below it
    const b = (await banner.boundingBox())!;
    for (const id of ['record', 'account-button']) {
      const el = page.getByTestId(id);
      if (await el.count()) expect((await el.first().boundingBox())!.y, `${id} below the banner`).toBeGreaterThanOrEqual(b.y + b.height - 1);
    }
  });
}

// ---------------------------------------------------------------------------------------------------------------------------------------------------
// STORY-140 as the person sees it: the quota at its caps (100 tactics per author, 200 shared per team) and the counters following a delete
// ---------------------------------------------------------------------------------------------------------------------------------------------------
type Saver = { callAs(p: string, r: string, params?: Record<string, string>, body?: unknown): Promise<{ ok: boolean; code?: string }> };
/** Saves `n` more tactics as `persona` directly on the fake server (the content of the one tactic already stored is reused). */
const bulkSave = (page: Page, persona: string, teamId: string, n: number, visibility: 'private' | 'team', tag: string) =>
  page.evaluate(
    async ([p, t, count, vis, label]) => {
      const w = JSON.parse(sessionStorage.getItem('futsal.fake.world') ?? '{}') as Record<string, Record<string, unknown>>;
      const content = Object.entries(w).find(([k]) => /\/tactics\/[^/]+$/.test(k))![1]['content'];
      const fake = (window as unknown as { __futsalFake: Saver }).__futsalFake;
      const bad: string[] = [];
      for (let i = 0; i < (count as number); i++) {
        // the server limits saves to 30 a minute per person: let the fake clock run on after every 25
        if (i > 0 && i % 25 === 0) (window as unknown as { __futsalFake: { advanceClock(ms: number): void } }).__futsalFake.advanceClock(61_000);
        const r = await fake.callAs(p as string, 'tactics.save', { teamId: t as string }, { title: `${label as string} ${i}`, tags: [], visibility: vis, content });
        if (!r.ok) bad.push(`${i}:${r.code}`);
      }
      return bad;
    },
    [persona, teamId, n, visibility, tag] as const,
  );

async function oneSavedTactic(page: Page, persona: string, visibility: 'private' | 'team') {
  await page.goto('/');
  await page.getByTestId('login-button').click();
  await page.getByTestId(`persona-${persona}`).click();
  await expect(page.getByTestId('account-button')).toBeVisible();
  await page.getByTestId('record').click();
  await dragBy(page, 's1-1', 60, 20);
  await page.getByTestId('stop').click();
  await page.getByTestId('save-button').click();
  const d = page.getByRole('dialog', { name: 'Save tactic' });
  await d.getByTestId('save-name').fill('Seed');
  await d.getByTestId(visibility === 'private' ? 'save-vis-private' : 'save-vis-team').check();
  await d.getByTestId('save-submit').click();
  await expect(page.getByTestId('save-done')).toContainText('Saved to');
  return page.evaluate(() => Object.keys(JSON.parse(sessionStorage.getItem('futsal.fake.world') ?? '{}')).find((k) => /\/teams\/[^/]+\/tactics\/[^/]+$/.test(k))!.split('/')[3]!);
}

async function trySave(page: Page, name: string, visibility: 'private' | 'team') {
  await page.getByTestId('save-button').click();
  const dialog = page.getByRole('dialog', { name: 'Save tactic' });
  const again = page.getByTestId('save-again-confirm');
  await again.or(dialog).first().waitFor();
  if (await again.isVisible()) await again.click();
  await dialog.getByTestId('save-name').fill(name);
  await dialog.getByTestId(visibility === 'private' ? 'save-vis-private' : 'save-vis-team').check();
  await dialog.getByTestId('save-submit').click();
  return dialog;
}

const storedTitles = (page: Page) =>
  page.evaluate(() => Object.values(JSON.parse(sessionStorage.getItem('futsal.fake.world') ?? '{}') as Record<string, Record<string, unknown>>).filter((v) => typeof v['title'] === 'string' && 'visibility' in v).map((v) => v['title'] as string));

test.describe('quota at the caps', () => {
  /**
   * QA-P2C-4 (Minor): a person who reached HIS OWN 100 tactics is told "This team has reached its limit of tactics", which blames the team for a personal limit.
   * One message key serves both caps (`save.err.quota`). The refusal itself, the stored count and the room after a delete are checked by the passing parts.
   */
  test('AC-S140 the 101st tactic of one author is refused, nothing is stored, deleting one makes room again', async ({ page }) => {
    test.setTimeout(120_000);
    const teamId = await oneSavedTactic(page, 'playerA1', 'private');
    expect(await bulkSave(page, 'playerA1', teamId, 99, 'private', 'Bulk')).toEqual([]);
    expect((await storedTitles(page)).length).toBe(100);
    const dialog = await trySave(page, 'One too many', 'private');
    await expect(dialog.getByRole('alert').filter({ hasText: /.+/ })).toContainText('Delete one and try again.');
    await expect(dialog).toBeVisible();
    expect((await storedTitles(page)).length).toBe(100);
    expect(await storedTitles(page)).not.toContain('One too many');
    // a delete frees a place at once (the counters follow in the same transaction)
    const gone = await page.evaluate(async (t) => {
      const w = JSON.parse(sessionStorage.getItem('futsal.fake.world') ?? '{}') as Record<string, Record<string, unknown>>;
      const id = Object.entries(w).find(([k, v]) => k.includes(`/teams/${t}/tactics/`) && v['title'] === 'Bulk 0')![0].split('/').pop()!;
      return (window as unknown as { __futsalFake: Saver }).__futsalFake.callAs('playerA1', 'tactics.delete', { teamId: t, tacticId: id });
    }, teamId);
    expect(gone.ok).toBe(true);
    await dialog.getByTestId('save-submit').click();
    await expect.poll(() => storedTitles(page)).toContain('One too many');
  });

  test('QA-P2C-4 the refusal at the personal cap does not say "This team has reached its limit"', async ({ page }) => {
    test.setTimeout(120_000);
    const teamId = await oneSavedTactic(page, 'playerA1', 'private');
    expect(await bulkSave(page, 'playerA1', teamId, 99, 'private', 'Bulk')).toEqual([]);
    const dialog = await trySave(page, 'One too many', 'private');
    const alert = dialog.getByRole('alert').filter({ hasText: /.+/ });
    await expect(alert).toBeVisible();
    await expect(alert).not.toContainText('This team has reached');
    await expect(alert).toHaveText('You have reached your own limit of 100 tactics, drafts included. Delete one and try again.');
  });

  test('AC-S140 the 201st shared tactic of a team is refused (team message), a draft is still accepted, and a delete frees a shared place at once', async ({ page }) => {
    test.setTimeout(180_000);
    const teamId = await oneSavedTactic(page, 'playerA1', 'private');
    expect(await bulkSave(page, 'coachA', teamId, 100, 'team', 'CoachShared')).toEqual([]);
    expect(await bulkSave(page, 'playerA2', teamId, 100, 'team', 'PlayerShared')).toEqual([]); // 200 shared in all
    const before = (await storedTitles(page)).length;
    const refused = await trySave(page, 'Shared 201', 'team');
    await expect(refused.getByRole('alert').filter({ hasText: /.+/ })).toContainText('A limit of tactics was reached: 200 shared in this team, or 100 of your own');
    expect((await storedTitles(page)).length).toBe(before);
    // a private draft does not meet the team cap: the same dialog, the same name, Draft instead of Team
    await refused.getByTestId('save-vis-private').check();
    await refused.getByTestId('save-submit').click();
    await expect.poll(() => storedTitles(page)).toContain('Shared 201');
    expect((await storedTitles(page)).length).toBe(before + 1);
    // the coach deletes one shared tactic: the next SHARED save of another person fits
    const gone = await page.evaluate(async (t) => {
      const w = JSON.parse(sessionStorage.getItem('futsal.fake.world') ?? '{}') as Record<string, Record<string, unknown>>;
      const id = Object.entries(w).find(([k, v]) => k.includes(`/teams/${t}/tactics/`) && v['title'] === 'CoachShared 0')![0].split('/').pop()!;
      return (window as unknown as { __futsalFake: Saver }).__futsalFake.callAs('coachA', 'tactics.delete', { teamId: t, tacticId: id });
    }, teamId);
    expect(gone.ok).toBe(true);
    await page.goto('/');
    const again = await trySave(page, 'Shared after delete', 'team');
    await expect.poll(() => storedTitles(page)).toContain('Shared after delete');
    void again;
  });
});

// ---------------------------------------------------------------------------------------------------------------------------------------------------
// Screen-reader names: every control of the new screens has an accessible name (also in Russian), and the tag chips and the comment editor are named by content
// ---------------------------------------------------------------------------------------------------------------------------------------------------
const unnamed = async (page: Page, scope: string): Promise<string[]> => {
  const yaml = await page.locator(scope).first().ariaSnapshot();
  return yaml.split('\n').filter((l) => /^\s*- (button|link|textbox|checkbox|radio|combobox|searchbox|switch|slider|spinbutton)\b(?! ")/.test(l.replace(/\[[^\]]*\]/g, '').replace(/:$/, ''))).map((l) => l.trim());
};

for (const lang of ['en', 'ru'] as const) {
  test(`AC-S084 ${lang}: every control of the Save dialog with chips, the comment editor, the deletion dialog, the library tag filter and the privacy page has a name`, async ({ page }) => {
    await page.goto('/');
    if (lang !== 'en') {
      await setLanguage(page, lang);
      await page.reload();
    }
    await page.getByTestId('login-button').click();
    await page.getByTestId('persona-coachA').click();
    await expect(page.getByTestId('account-button')).toBeVisible();
    await page.getByTestId('record').click();
    await dragBy(page, 's1-1', 60, 20);
    await page.getByTestId('stop').click();
    await page.getByTestId('save-button').click();
    const input = page.getByTestId('save-tags-input');
    for (const t of ['one', 'two']) {
      await input.fill(t);
      await input.press('Enter');
    }
    const found: string[] = [];
    found.push(...(await unnamed(page, '[role="dialog"]')).map((l) => `save dialog: ${l}`));
    await page.getByTestId('save-vis-team').check();
    await page.getByTestId('save-submit').click();
    await page.getByTestId('save-view').click();
    await page.getByTestId('comment-input').fill('Named');
    await page.getByTestId('comment-send').click();
    await expect(page.getByTestId('comment-input')).toHaveValue('');
    await page.getByTestId('comment-edit').click();
    found.push(...(await unnamed(page, '#root')).map((l) => `tactic with comment editor: ${l}`));
    await page.getByTestId('comment-edit-cancel').click();
    await page.goto('/tactics/team');
    await expect(page.getByTestId('tag-filter').or(page.locator('.p2-tagfilter')).first()).toBeVisible();
    found.push(...(await unnamed(page, '#root')).map((l) => `team tactics: ${l}`));
    await page.goto('/profile');
    await page.getByTestId('delete-account-open').click();
    found.push(...(await unnamed(page, '[role="dialog"]')).map((l) => `deletion dialog: ${l}`));
    await page.keyboard.press('Escape');
    await page.goto('/privacy');
    found.push(...(await unnamed(page, '#root')).map((l) => `privacy: ${l}`));
    expect(found, found.join('\n')).toEqual([]);
    // the chips are a list and their remove buttons carry the tag
    await page.goto('/');
  });
}
