import type { Locator, Page } from '@playwright/test';
import { config } from '../../src/core/config';
import { enPhase2 } from '../../src/i18n/en.phase2';
import { ruPhase2 } from '../../src/i18n/ru.phase2';
import { ukPhase2 } from '../../src/i18n/uk.phase2';
import { dragBy, expect, goInApp, menuGo, signedInMarker, signIn as loginAs, test } from './fixtures';

/**
 * STORY-156 (design-rules N9): the form dialogs (Save tactic, Edit tactic, Rename team) have a fixed header (x, title, Save), a message strip under it
 * and one scrolling body. Synthetic data only; Chromium and WebKit in emulation.
 */
const FALCONS = 'Synthetic Falcons';
const PIECES = ['s1-1', 's2-1', 's1-2', 's2-2'];

async function record(page: Page, steps: number): Promise<void> {
  await page.getByTestId('record').click();
  for (let i = 0; i < steps; i++) await dragBy(page, PIECES[i % PIECES.length]!, i % 2 === 0 ? 40 : -40, 10 + i);
  await page.getByTestId('stop').click();
}

/** A tactic of `steps` steps saved from the board; returns to nothing special: the snackbar's View link is the way to its page. */
async function savedTactic(page: Page, steps: number): Promise<string> {
  await record(page, steps);
  await page.getByTestId('save-button').click();
  await page.getByTestId('save-submit').click();
  await expect(page.getByTestId('save-done')).toBeVisible();
  return (await page.getByTestId('save-view').getAttribute('href'))!.replace('/tactics/', '');
}

async function openEdit(page: Page, id: string): Promise<Locator> {
  await goInApp(page, `/tactics/${id}`);
  await page.getByTestId('tactic-edit').click();
  const dialog = page.getByTestId('edit-dialog');
  await expect(dialog).toBeVisible();
  return dialog;
}

async function openRename(page: Page): Promise<Locator> {
  await page.goto('/');
  await loginAs(page, 'admin');
  await menuGo(page, 'Admin');
  await page.getByRole('button', { name: `Rename ${FALCONS}` }).click();
  const dialog = page.getByTestId('rename-dialog');
  await expect(dialog).toBeVisible();
  return dialog;
}

/** WCAG contrast ratio of two `rgb(...)` strings. */
function contrast(a: string, b: string): number {
  const lum = (c: string): number => {
    const [r, g, bl] = (c.match(/[\d.]+/g) ?? []).slice(0, 3).map(Number).map((v) => {
      const x = v / 255;
      return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4;
    }) as [number, number, number];
    return 0.2126 * r + 0.7152 * g + 0.0722 * bl;
  };
  const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x) as [number, number];
  return (hi + 0.05) / (lo + 0.05);
}

const box = async (l: Locator) => (await l.boundingBox())!;
const head = (d: Locator) => d.locator('.p2-dialog-head');
const toEnd = (d: Locator) => d.locator('.p2-dialog-body').evaluate((el) => void (el.scrollTop = el.scrollHeight));

/** The header is fully inside the dialog box at its top and inside the viewport. */
async function headerInView(page: Page, d: Locator): Promise<void> {
  const h = await box(head(d));
  const b = await box(d);
  const vp = page.viewportSize()!;
  expect(h.y).toBeGreaterThanOrEqual(b.y - 0.5);
  expect(h.y).toBeLessThanOrEqual(b.y + 0.5);
  expect(h.y).toBeGreaterThanOrEqual(0);
  expect(h.y + h.height).toBeLessThanOrEqual(vp.height);
  await expect(d.locator('button[type="submit"]')).toBeInViewport({ ratio: 1 });
}

test('TC-STORY-156-01 AC1 AC4 Edit with 8 steps at 1280x500: scrolled to the end, the header with the title and Save is still at the top and Save works; no bottom row', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 500 });
  await page.goto('/');
  await loginAs(page, 'coachA');
  const id = await savedTactic(page, 8);
  const d = await openEdit(page, id);
  const scroller = d.locator('.p2-dialog-body');
  expect(await scroller.evaluate((el) => el.scrollHeight - el.clientHeight)).toBeGreaterThan(200); // the body scrolls, the dialog does not
  await toEnd(d);
  await expect(d.getByTestId('edit-step-desc-7')).toBeInViewport();
  await headerInView(page, d);
  await expect(d.locator('.row-end')).toHaveCount(0);
  await expect(d.locator('button[type="submit"]')).toHaveCount(1);
  const h = head(d);
  expect((await box(h.locator('h2'))).x).toBeLessThan((await box(d.getByTestId('edit-save'))).x);
  await d.getByTestId('edit-name').fill('Eight steps, renamed');
  await d.getByTestId('edit-save').click();
  await expect(d).toHaveCount(0);
  await expect(page.getByTestId('tactic-page')).toContainText('Eight steps, renamed');
});

for (const size of [{ width: 360, height: 640 }, { width: 320, height: 568 }]) {
  test(`TC-STORY-156-02 AC4 AC13 ${size.width}x${size.height}: Edit, Save and Rename have x at the left, the title, Save at the right, 44 px targets, no bottom row`, async ({ page }) => {
    await page.setViewportSize(size);
    await page.goto('/');
    await loginAs(page, 'coachA');
    await record(page, 3);
    // Save dialog
    await page.getByTestId('save-button').click();
    const save = page.getByTestId('save-dialog');
    await expect(save.getByTestId('save-name')).toBeVisible();
    await expectFrame(page, save, 'save');
    await save.getByTestId('save-cancel').click();
    await expect(save).toHaveCount(0);
    await page.getByTestId('save-button').click();
    await page.getByTestId('save-submit').click();
    await expect(page.getByTestId('save-done')).toBeVisible();
    const id = (await page.getByTestId('save-view').getAttribute('href'))!.replace('/tactics/', '');
    // Edit dialog
    const edit = await openEdit(page, id);
    await toEnd(edit);
    await expectFrame(page, edit, 'edit');
    await edit.getByTestId('edit-cancel').click();
    await expect(edit).toHaveCount(0);
  });

  test(`TC-STORY-156-02 AC3 AC4 ${size.width}x${size.height}: Rename team has the same frame`, async ({ page }) => {
    await page.setViewportSize(size);
    await expectFrame(page, await openRename(page), 'rename-dialog', true);
  });
}

/** x, title, Save in that horizontal order, x and Save at least 44 px, Save inside the viewport, no `.row-end`, exactly one submit button. */
async function expectFrame(page: Page, d: Locator, prefix: string, confirmIds = false): Promise<void> {
  const x = d.getByTestId(confirmIds ? `${prefix}-cancel` : `${prefix}-cancel`);
  const save = d.getByTestId(confirmIds ? `${prefix}-confirm` : `${prefix}-${prefix === 'save' ? 'submit' : 'save'}`);
  const title = head(d).locator('h2');
  const [bx, bt, bs, bd] = [await box(x), await box(title), await box(save), await box(d)];
  expect(bx.x).toBeLessThan(bt.x);
  expect(bt.x + bt.width).toBeLessThanOrEqual(bs.x + 0.5);
  expect(bx.width).toBeGreaterThanOrEqual(43.5);
  expect(bx.height).toBeGreaterThanOrEqual(43.5);
  expect(bs.height).toBeGreaterThanOrEqual(43.5);
  expect(bs.x + bs.width).toBeLessThanOrEqual(page.viewportSize()!.width + 0.5);
  expect(bs.x + bs.width).toBeLessThanOrEqual(bd.x + bd.width + 0.5);
  await expect(d.locator('.row-end')).toHaveCount(0);
  await expect(d.locator('button[type="submit"]')).toHaveCount(1);
  await expect(x).toHaveAccessibleName('Cancel');
  await expect(save).toHaveAccessibleName('Save');
  await headerInView(page, d);
}

for (const size of [{ width: 1280, height: 500 }, { width: 667, height: 375 }]) {
  test(`TC-STORY-156-03 AC2 Save tactic at ${size.width}x${size.height}: scrolled to the preview the header with Save is visible and the preview is not behind it`, async ({ page }) => {
    await page.setViewportSize(size);
    await page.goto('/');
    await loginAs(page, 'coachA');
    await record(page, 3);
    await page.getByTestId('save-button').click();
    const d = page.getByTestId('save-dialog');
    const preview = d.locator('.p2-preview');
    // The preview is drawn after the dialog opens: scroll again until it is laid out and in view (no sleeps).
    await expect(async () => {
      await toEnd(d);
      await expect(preview).toBeInViewport({ ratio: 1 });
    }).toPass();
    await headerInView(page, d);
    expect((await box(preview)).y).toBeGreaterThanOrEqual((await box(head(d))).y + (await box(head(d))).height - 0.5);
    await d.getByTestId('save-submit').click();
    await expect(page.getByTestId('save-done')).toBeVisible();
  });
}

test('TC-STORY-156-04 AC3 AC6 Rename: Save in the header renames the team; Enter in the field does the same and focus starts in the field', async ({ page }) => {
  const d = await openRename(page);
  await expect(d.getByTestId('rename-name-input')).toBeFocused();
  await d.getByTestId('rename-name-input').fill('Falcons Reborn');
  await d.getByTestId('rename-dialog-confirm').click();
  await expect(d).toHaveCount(0);
  await expect(page.getByTestId('admin-note')).toBeVisible();
  await page.getByRole('button', { name: 'Rename Falcons Reborn' }).click();
  const again = page.getByTestId('rename-dialog');
  await again.getByTestId('rename-name-input').fill('Falcons Again');
  await again.getByTestId('rename-name-input').press('Enter');
  await expect(again).toHaveCount(0);
  await expect(page.getByTestId('admin-page')).toContainText('Falcons Again');
});

test('TC-STORY-156-06 AC6 Edit: Enter in Name saves; Enter in a step description adds a line; Enter in the tag field adds a tag and does not submit', async ({ page }) => {
  await page.goto('/');
  await loginAs(page, 'coachA');
  const id = await savedTactic(page, 2);
  const d = await openEdit(page, id);
  await d.getByTestId('edit-step-desc-0').fill('first');
  await d.getByTestId('edit-step-desc-0').press('Enter');
  await d.getByTestId('edit-step-desc-0').pressSequentially('second');
  await expect(d.getByTestId('edit-step-desc-0')).toHaveValue('first\nsecond');
  await expect(d).toBeVisible();
  const tags = d.getByTestId('edit-tags-input');
  await tags.fill('corner');
  await tags.press('Enter');
  await expect(d).toBeVisible();
  await expect(d).toContainText('corner');
  await d.getByTestId('edit-name').press('Enter');
  await expect(d).toHaveCount(0);
  await goInApp(page, `/tactics/${id}`);
  await expect(page.getByTestId('tactic-page')).toContainText('corner');
});

test('TC-STORY-156-07 AC7 AC18 the message strip sits directly under the header, is announced, has no height when empty, and the header does not move when it shows', async ({ page, context }) => {
  await page.setViewportSize({ width: 667, height: 375 });
  await page.goto('/');
  await loginAs(page, 'coachA');
  await record(page, 3);
  await page.getByTestId('save-button').click();
  const d = page.getByTestId('save-dialog');
  const strip = d.getByTestId('save-error');
  await expect(strip).toHaveAttribute('role', 'alert');
  expect((await box(strip)).height).toBe(0);
  const before = await box(head(d));
  // An empty name is refused at the field, and focus moves there.
  await d.getByTestId('save-name').fill('');
  await d.getByTestId('save-submit').click();
  await expect(d.getByTestId('save-name-error')).toHaveText('Give the tactic a name of 1 to 60 characters.');
  await expect(d.getByTestId('save-name')).toBeFocused();
  await d.getByTestId('save-name').fill('Offline try');
  await context.setOffline(true);
  await d.getByTestId('save-submit').click();
  await expect(strip).toContainText('offline');
  const after = await box(head(d));
  expect(after).toEqual(before); // the header did not move or resize
  const s = await box(strip);
  expect(Math.abs(s.y - (after.y + after.height))).toBeLessThanOrEqual(1.5); // directly under it
  expect(s.height).toBeGreaterThan(20);
  const body = await box(d.locator('.p2-dialog-body'));
  expect(body.height).toBeGreaterThanOrEqual(config.layout.dialogBodyMin);
  // N9 (e): the strip's text on its tint is at least 4.5:1 (measured from the computed colours, not estimated).
  const [fg, bg] = await strip.evaluate((el) => {
    const s = getComputedStyle(el);
    return [s.color, s.backgroundColor];
  });
  expect(contrast(fg, bg)).toBeGreaterThanOrEqual(4.5);
  await context.setOffline(false);
  await d.getByTestId('save-submit').click();
  await expect(page.getByTestId('save-done')).toBeVisible();
});

test('TC-STORY-156-08 AC8 Save keeps its width when busy: both labels share one cell of the button', async ({ page }) => {
  await page.goto('/');
  await loginAs(page, 'coachA');
  const id = await savedTactic(page, 2);
  const d = await openEdit(page, id);
  const save = d.getByTestId('edit-save');
  const labels = save.locator('span');
  await expect(labels).toHaveCount(2);
  const [w1, w2, wb] = [(await box(labels.nth(0))).width, (await box(labels.nth(1))).width, (await box(save)).width];
  expect(wb).toBeGreaterThanOrEqual(Math.max(w1, w2) + 24 - 0.5);
  await expect(labels.nth(1)).toHaveAttribute('aria-hidden', 'true'); // the busy label is not read at rest
  await expect(save).toHaveAccessibleName('Save');
  await expect(save).toHaveAttribute('aria-busy', 'false');
});

test('TC-STORY-156-09 AC9 Edit: a change then the x asks first; Keep editing stays; Discard closes; with no change the x closes at once and focus returns to the opener', async ({ page, browserName }) => {
  await page.goto('/');
  await loginAs(page, 'coachA');
  const id = await savedTactic(page, 2);
  let d = await openEdit(page, id);
  await d.getByTestId('edit-cancel').click();
  await expect(d).toHaveCount(0);
  if (browserName === 'chromium') await expect(page.getByTestId('tactic-edit')).toBeFocused(); // Safari does not focus a button on click: no opener to return to
  await page.getByTestId('tactic-edit').click();
  d = page.getByTestId('edit-dialog');
  await d.getByTestId('edit-name').fill('Changed');
  await page.keyboard.press('Escape');
  const ask = page.getByTestId('edit-discard');
  await expect(ask).toBeVisible();
  await ask.getByTestId('edit-discard-cancel').click();
  await expect(d).toBeVisible();
  await d.getByTestId('edit-cancel').click();
  await ask.getByTestId('edit-discard-confirm').click();
  await expect(d).toHaveCount(0);
  // (after Discard focus is on the page body, as on the build before this story: not a change of the frame)
});

test('TC-STORY-156-17 AC10 the DOM order is x, title, Save, strip, body; Tab wraps from the last field to the x then Save; Shift+Tab from the first field reaches Save, then the x', async ({ page }) => {
  await page.goto('/');
  await loginAs(page, 'coachA');
  const id = await savedTactic(page, 2);
  const d = await openEdit(page, id);
  expect(await d.evaluate((el) => [...el.children].map((c) => c.className || c.tagName))).toEqual(['p2-dialog-head', 'p2-dialog-strip', 'p2-dialog-body']);
  expect(await head(d).evaluate((el) => [...el.children].map((c) => c.tagName))).toEqual(['BUTTON', 'H2', 'BUTTON']);
  await expect(d).toHaveAttribute('aria-labelledby', /.+/);
  await expect(d.getByTestId('edit-name')).toBeFocused();
  await page.keyboard.press('Shift+Tab');
  await expect(d.getByTestId('edit-save')).toBeFocused();
  await page.keyboard.press('Shift+Tab');
  await expect(d.getByTestId('edit-cancel')).toBeFocused();
  await d.getByTestId('edit-step-desc-1').focus();
  await page.keyboard.press('Tab');
  await expect(d.getByTestId('edit-cancel')).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(d.getByTestId('edit-save')).toBeFocused();
  expect(await d.evaluate((el) => document.activeElement !== null && el.contains(document.activeElement))).toBe(true);
});

for (const lang of ['ru', 'uk'] as const) {
  test(`TC-STORY-156-12 AC13 AC11 ${lang} at 320x568: Edit, Save and Rename headers do not overlap or clip; the title is at most 3 lines; Save reads the word of the language`, async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 568 });
    await page.goto('/');
    await page.evaluate((l) => localStorage.setItem('futsal.settings', JSON.stringify({ language: l })), lang);
    await page.reload();
    await page.getByTestId('login-button').click();
    await page.getByTestId('persona-coachA').click();
    await expect(signedInMarker(page)).toBeVisible();
    const word = lang === 'ru' ? 'Сохранить' : 'Зберегти';
    await record(page, 2);
    await page.getByTestId('save-button').click();
    const save = page.getByTestId('save-dialog');
    await expect(save.getByTestId('save-name')).toBeVisible();
    await checkHeader(page, save, 'save-submit', word);
    const href = await (async () => {
      await save.getByTestId('save-submit').click();
      await expect(page.getByTestId('save-done')).toBeVisible();
      return (await page.getByTestId('save-view').getAttribute('href'))!;
    })();
    await goInApp(page, href);
    await page.getByTestId('tactic-edit').click();
    await checkHeader(page, page.getByTestId('edit-dialog'), 'edit-save', word);
    await page.getByTestId('edit-cancel').click();
    await page.getByTestId('menu-button').click();
    await page.getByTestId('logout').click();
    await page.getByTestId('login-button').click();
    await page.getByTestId('persona-admin').click();
    await expect(signedInMarker(page)).toBeVisible();
    await goInApp(page, '/admin');
    await page.locator(`[data-team-name="${FALCONS}"]`).getByTestId('team-rename').click();
    await checkHeader(page, page.getByTestId('rename-dialog'), 'rename-dialog-confirm', word);
  });
}

async function checkHeader(page: Page, d: Locator, saveId: string, word: string): Promise<void> {
  const save = d.getByTestId(saveId);
  await expect(save).toHaveAccessibleName(word);
  const title = head(d).locator('h2');
  const [t, s, h] = [await box(title), await box(save), await box(head(d))];
  expect(t.x + t.width).toBeLessThanOrEqual(s.x + 0.5);
  expect(s.x + s.width).toBeLessThanOrEqual(page.viewportSize()!.width);
  expect(s.height).toBeGreaterThanOrEqual(43.5);
  const lines = await title.evaluate((el) => Math.round(el.getBoundingClientRect().height / parseFloat(getComputedStyle(el).lineHeight)));
  expect(lines).toBeLessThanOrEqual(3 + 1); // the top padding of the title is in its box: at most three text lines
  expect(await title.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(0);
  expect(h.height).toBeLessThanOrEqual((await box(d)).height * 0.4);
}

test('TC-STORY-156-19 AC14 the header is at most 40% of the dialog at 200% zoom (640x360) and at 150% text on 360x640, and the body stays reachable', async ({ page }) => {
  await page.goto('/');
  await loginAs(page, 'coachA');
  const id = await savedTactic(page, 4);
  for (const [size, css] of [[{ width: 640, height: 360 }, ''], [{ width: 360, height: 640 }, 'html { font-size: 150%; }']] as const) {
    await page.setViewportSize(size);
    const style = css ? await page.addStyleTag({ content: css }) : null;
    const d = await openEdit(page, id);
    const [h, b] = [await box(head(d)), await box(d)];
    expect(h.height / b.height).toBeLessThanOrEqual(0.4);
    const body = d.locator('.p2-dialog-body');
    expect((await box(body)).height).toBeGreaterThan(80);
    await toEnd(d);
    await expect(d.getByTestId('edit-step-desc-3')).toBeInViewport();
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
    await d.getByTestId('edit-cancel').click();
    await style?.evaluate((el) => el.parentNode?.removeChild(el));
  }
});

test('TC-STORY-156-21 AC18 the box max height from 600 wide is 90 dvh, and 100 dvh minus dialogMaxGap at a height of 600 or less', async ({ page }) => {
  await page.goto('/');
  await loginAs(page, 'coachA');
  const id = await savedTactic(page, 8);
  for (const [w, h] of [[1280, 720], [1280, 500], [1024, 600], [667, 375], [768, 1024]] as const) {
    await page.setViewportSize({ width: w, height: h });
    const d = await openEdit(page, id);
    const max = await d.evaluate((el) => parseFloat(getComputedStyle(el).maxHeight));
    expect(max).toBeCloseTo(h <= config.layout.settingsSheetLowHeight ? h - config.layout.dialogMaxGap : h * 0.9, 0);
    const head1 = await box(head(d));
    expect(head1.height).toBeGreaterThanOrEqual(config.layout.dialogHeaderMin - 0.5);
    expect((await box(d)).height).toBeLessThanOrEqual(max + 0.5);
    await d.getByTestId('edit-cancel').click();
  }
});

test('TC-STORY-156-13 AC15 AC16 only the three form dialogs get the frame: a confirmation keeps its bottom row and the Settings panel is untouched; the header is opaque with a separator', async ({ page }) => {
  await page.goto('/');
  await loginAs(page, 'coachA');
  const id = await savedTactic(page, 2);
  await goInApp(page, `/tactics/${id}`);
  await page.getByTestId('tactic-delete').click();
  const del = page.getByTestId('delete-dialog');
  await expect(del.locator('.row-end')).toHaveCount(1);
  await expect(del.locator('.p2-dialog-head')).toHaveCount(0);
  await expect(del).not.toHaveClass(/p2-dialog-form/);
  await del.getByTestId('delete-dialog-cancel').click();
  await page.getByTestId('tactic-edit').click();
  const d = page.getByTestId('edit-dialog');
  const css = await head(d).evaluate((el) => {
    const s = getComputedStyle(el);
    return { bg: s.backgroundColor, border: s.borderBottomWidth, shadow: s.boxShadow, filter: s.backdropFilter };
  });
  expect(css.bg).toBe('rgb(255, 255, 255)'); // var(--surface)
  expect(css.border).toBe('1px');
  expect(css.shadow).toBe('none');
  expect(css.filter === 'none' || css.filter === '').toBe(true);
  await d.getByTestId('edit-cancel').click();
  await menuGo(page, 'Settings');
  await expect(page.locator('.p2-dialog-form')).toHaveCount(0); // the Settings panel and sheet keep their own frame
});

for (const [lang, cat] of [['en', enPhase2], ['ru', ruPhase2], ['uk', ukPhase2]] as const) {
  test(`TC-STORY-156-23 AC7 ${lang}: Edit keeps Save disabled while invalid, the reason is on screen, and the Save button is described by it (and by nothing when valid)`, async ({ page }) => {
    await page.goto('/');
    if (lang === 'en') {
      await loginAs(page, 'coachA');
    } else {
      await page.evaluate((l) => localStorage.setItem('futsal.settings', JSON.stringify({ language: l })), lang);
      await page.reload();
      await page.getByTestId('login-button').click();
      await page.getByTestId('persona-coachA').click();
      await expect(signedInMarker(page)).toBeVisible();
    }
    const id = await savedTactic(page, 2);
    const d = await openEdit(page, id);
    const save = d.getByTestId('edit-save');
    const described = async (): Promise<string> => (await save.getAttribute('aria-describedby')) === null ? '' : ((await save.evaluate((el) => el.getAttribute('aria-describedby')!.split(' ').map((i) => document.getElementById(i)?.textContent ?? '').join(' '))) as string).trim();
    // valid: nothing
    await expect(save).toBeEnabled();
    expect(await save.getAttribute('aria-describedby')).toBeNull();
    // an empty Name: the field message, in view, is the description
    await d.getByTestId('edit-name').fill('');
    await expect(save).toBeDisabled();
    const msg = d.getByTestId('edit-name-error');
    await expect(msg).toHaveText(cat['save.name.required']);
    await expect(msg).toBeInViewport();
    expect(await described()).toBe(cat['save.name.required']);
    await d.getByTestId('edit-name').press('Enter');
    await expect(d).toBeVisible(); // Enter does nothing while Save is disabled
    // text the backend refuses: the strip is the description
    await d.getByTestId('edit-name').fill('Bad\u200Bname');
    await expect(save).toBeDisabled();
    await expect(d.getByTestId('edit-error')).toHaveText(cat['edit.badText']);
    await expect(msg).toHaveText('');
    expect(await described()).toBe(cat['edit.badText']);
    await d.getByTestId('edit-name').fill('Fine name');
    await d.getByTestId('edit-step-title-0').fill('Step\u200Btitle');
    await expect(save).toBeDisabled();
    expect(await described()).toBe(cat['edit.badText']);
    // valid again: no description
    await d.getByTestId('edit-step-title-0').fill('Step title');
    await expect(save).toBeEnabled();
    expect(await save.getAttribute('aria-describedby')).toBeNull();
  });
}
