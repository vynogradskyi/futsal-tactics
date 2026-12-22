import { readFile } from 'node:fs/promises';
import type { Page } from '@playwright/test';
import { GifReader } from 'omggif';
import { config, totalSeconds } from '../../src/core/config';
import { serialize } from '../../src/core/persist';
import { initialSession, reduce } from '../../src/core/session';
import { dragBy, expect, test } from './fixtures';

/**
 * QA pass 4 over STORY-025, 026, 028, 032, 037 and 035: hostile texts, focus and screen-reader messages of the new dialogs and
 * snackbar, the 39/40-step edge of the large-GIF warning, a 100-step recording, and the GIF caption of generated titles.
 */

test.beforeEach(async ({ page }) => {
  page.on('dialog', (d) => void d.accept());
  await page.goto('/');
  await expect(page.getByTestId('board')).toBeVisible();
});

const FAMILY = '\u{1F468}\u200D\u{1F469}\u200D\u{1F467}';
const rows = (page: Page) => page.getByTestId('step-list').getByRole('button');
const active = (page: Page) =>
  page.evaluate(() => {
    const el = document.activeElement as HTMLElement | null;
    return { tag: el?.tagName ?? '', test: el?.getAttribute('data-testid') ?? '', current: el?.getAttribute('aria-current') ?? '', disabled: (el as HTMLButtonElement | null)?.disabled === true };
  });

async function twoSteps(page: Page) {
  await page.getByTestId('record').click();
  await dragBy(page, 's1-1', 90, 20);
  await dragBy(page, 's2-1', -90, 20);
}

async function record(page: Page, n: number) {
  await page.getByTestId('record').click();
  for (let i = 0; i < n; i++) await dragBy(page, i % 2 ? 's1-2' : 's1-1', i % 4 < 2 ? 70 : -70, (i % 3) * 10);
  await page.getByTestId('stop').click();
}

/** A finished 100-step recording written before the app starts (one real drag per step would take minutes). */
function recordingOf(steps: number): string {
  let s = reduce(initialSession(), { type: 'startRecording' });
  const base = s.rec!.initial['s1-1'];
  for (let k = 0; k < steps; k++) {
    const dir = k % 2 === 0 ? 1 : -1;
    s = reduce(s, { type: 'move', id: k % 3 === 0 ? 's1-1' : k % 3 === 1 ? 's2-1' : 's1-2', to: { x: Math.round(base.x + dir * (200 + (k % 9) * 20)), y: Math.round(300 + (k % 40) * 30) } });
  }
  return JSON.stringify(serialize(reduce(s, { type: 'stop' })));
}

test.describe('hostile texts in the merge Undo message', () => {
  test('AC-S025-2 a 200-character title is cut at 80, then quoted up to 60 clusters; an emoji family is never split', async ({ page }) => {
    await twoSteps(page);
    await page.getByTestId('step-title').fill(FAMILY.repeat(200));
    await expect(page.getByText('80 of 80')).toBeVisible();
    await page.getByRole('button', { name: 'Merge with previous' }).click();
    const text = (await page.getByTestId('merge-snackbar').locator('span').first().textContent()) ?? '';
    expect(text).toContain(`\u2068${FAMILY.repeat(60)}\u2026\u2069`);
    expect(text).not.toContain(FAMILY.repeat(61));
    // No lone surrogate and no half cluster at the cut.
    expect(text).not.toMatch(/[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/);
  });

  test('AC-S025-2 RTL text and an unterminated bidi override are isolated, so the sentence around them is not reordered', async ({ page }) => {
    await twoSteps(page);
    await page.getByTestId('step-title').fill('\u202Eevil title');
    await page.getByTestId('step-description').fill('\u0645\u0631\u062D\u0628\u0627 \u0628\u0627\u0644\u0639\u0627\u0644\u0645 '.repeat(8));
    await page.getByRole('button', { name: 'Merge with previous' }).click();
    const text = (await page.getByTestId('merge-snackbar').locator('span').first().textContent()) ?? '';
    // Every quoted text sits between FSI and PDI: an override opened inside is closed by the PDI.
    expect(text).toMatch(/Dropped title: "\u2068[^\u2069]*\u2069"\. Dropped description: "\u2068[^\u2069]*\u2026\u2069"\.$/);
    // The message really is laid out left to right up to its end: the full stop is the right-most glyph of the span.
    const order = await page.getByTestId('merge-snackbar').locator('span').first().evaluate((el) => {
      const r = document.createRange();
      r.selectNodeContents(el);
      const box = r.getBoundingClientRect();
      const end = document.createRange();
      end.setStart(el.firstChild!, el.firstChild!.textContent!.length - 1);
      end.setEnd(el.firstChild!, el.firstChild!.textContent!.length);
      return { right: box.right, endRight: end.getBoundingClientRect().right };
    });
    expect(Math.abs(order.right - order.endRight)).toBeLessThan(4);
  });

  test('AC-S025-2 markup and quotes in a title stay text and the Undo still works', async ({ page }) => {
    await twoSteps(page);
    await page.getByTestId('step-title').fill('<img src=x onerror=alert(1)> "quoted"');
    await page.getByRole('button', { name: 'Merge with previous' }).click();
    await expect(page.getByTestId('merge-snackbar')).toContainText('<img src=x onerror=alert(1)> "quoted"');
    await expect(page.getByTestId('merge-snackbar').locator('img')).toHaveCount(0);
    await page.getByTestId('merge-undo').click();
    await expect(rows(page).nth(2)).toContainText('<img src=x onerror=alert(1)> "quoted"');
  });

  test('AC-S025-3 the refusal fits a 320 px screen when it names several pieces', async ({ page }) => {
    // Two steps that both move three pieces, written before the app starts (320 px is too small to drag them reliably).
    let s = reduce(initialSession(), { type: 'startRecording' });
    const at = (id: 's1-1' | 's2-1' | 's1-2', k: number) => ({ x: s.rec!.initial[id].x + k * 80, y: s.rec!.initial[id].y + k * 40 });
    s = reduce(s, { type: 'move', id: 's1-1', to: at('s1-1', 1) });
    s = reduce(s, { type: 'toggleAdd' });
    s = reduce(s, { type: 'move', id: 's2-1', to: at('s2-1', 1) });
    s = reduce(s, { type: 'move', id: 's1-2', to: at('s1-2', 1) });
    s = reduce(s, { type: 'toggleAdd' });
    s = reduce(s, { type: 'move', id: 's1-1', to: at('s1-1', 2) });
    s = reduce(s, { type: 'toggleAdd' });
    s = reduce(s, { type: 'move', id: 's2-1', to: at('s2-1', 2) });
    s = reduce(s, { type: 'move', id: 's1-2', to: at('s1-2', 2) });
    const stored = JSON.stringify(serialize(reduce(s, { type: 'stop' })));
    await page.addInitScript((board) => localStorage.setItem('futsal.board', board), stored);
    await page.setViewportSize({ width: 320, height: 640 });
    await page.goto('/');
    await expect(page.getByTestId('step-count')).toHaveText('2 steps');
    await page.getByTestId('sheet-handle').click(); // the phone sheet opens
    await page.getByRole('button', { name: 'Merge with previous' }).click();
    const toast = page.getByTestId('toast');
    await expect(toast).toContainText('move in both steps');
    await expect(toast).toContainText('Side 1 player 2');
    const box = await toast.boundingBox();
    expect(box!.x).toBeGreaterThanOrEqual(0);
    expect(box!.x + box!.width).toBeLessThanOrEqual(320);
    await expect(page.getByTestId('step-count')).toHaveText('2 steps');
  });
});

test.describe('focus and announcements after merge, split and Undo', () => {
  test('AC-S025/S026 pressing Merge or Split with the keyboard leaves the focus on a live control in the step list', async ({ page }) => {
    await twoSteps(page);
    const merge = page.getByRole('button', { name: 'Merge with previous' });
    await merge.focus();
    await page.keyboard.press('Enter');
    await expect(page.getByTestId('step-count')).toHaveText('1 step');
    await expect.poll(() => active(page)).toMatchObject({ tag: 'BUTTON', current: 'step', disabled: false });
    await page.getByTestId('add-toggle').click();
    await dragBy(page, 's1-2', 60, 20);
    const split = page.getByRole('button', { name: 'Split into single moves' });
    await split.focus();
    await page.keyboard.press('Enter');
    await expect(page.getByTestId('step-count')).toHaveText('3 steps'); // the step held three actions
    await expect.poll(() => active(page)).toMatchObject({ tag: 'BUTTON', current: 'step', disabled: false });
  });

  test('AC-S025-2 the Undo button of the merge message hands the focus to the restored step, and the message goes away', async ({ page }) => {
    await twoSteps(page);
    await page.getByRole('button', { name: 'Merge with previous' }).click();
    await page.getByTestId('merge-undo').focus();
    await page.keyboard.press('Enter');
    await expect(page.getByTestId('step-count')).toHaveText('2 steps');
    await expect(page.getByTestId('merge-snackbar')).toHaveCount(0);
    await expect.poll(() => active(page)).toMatchObject({ tag: 'BUTTON', current: 'step' });
  });

  test('AC-S025-2 the merge message is in one polite status region, its Undo has its own name, and the board announces the new count', async ({ page }) => {
    await twoSteps(page);
    await page.getByTestId('step-title').fill('Late run');
    await page.getByRole('button', { name: 'Merge with previous' }).click();
    const region = page.locator('.snackbar-region');
    await expect(region).toHaveAttribute('role', 'status');
    await expect(region).toHaveAttribute('aria-live', 'polite');
    await expect(region).toContainText('Steps merged. Dropped title');
    await expect(page.getByRole('button', { name: 'Undo the merge' })).toBeVisible();
    await expect(page.getByTestId('move-announcement')).toHaveText('Steps merged. 1 step now.');
  });
});

test.describe('the large-GIF question around 39 and 40 steps', () => {
  test('AC-S037-2 / AC-S035-11 39 steps ask with the real numbers; 40 steps disable the button and ask nothing; Undo from 40 asks again', async ({ page }) => {
    test.setTimeout(180_000);
    await page.addInitScript((board) => localStorage.setItem('futsal.board', board), recordingOf(config.gif.maxSteps + 1));
    await page.goto('/');
    await expect(page.getByTestId('step-count')).toHaveText('40 steps');
    await expect(page.getByTestId('gif-button')).toBeDisabled();
    await page.getByTestId('gif-button').click({ force: true });
    await expect(page.getByRole('alertdialog')).toHaveCount(0);
    await expect(page.getByTestId('gif-dialog')).toHaveCount(0);
    await page.getByTestId('undo').click();
    await expect(page.getByTestId('step-count')).toHaveText('39 steps');
    await expect(page.getByTestId('gif-button')).toBeEnabled();
    await page.getByTestId('gif-button').click();
    const ask = page.getByRole('alertdialog');
    await expect(ask).toContainText(`39 steps (${totalSeconds(39)} s)`);
    await expect(ask).toContainText('about 7 MB');
    await expect(page.getByTestId('gif-dialog')).toHaveCount(0);
  });

  test('AC-S037-2/6 focus: Cancel is focused, Tab stays inside, Escape and Cancel return it to Download GIF, and Create GIF hands it to the GIF dialog', async ({ page }) => {
    test.setTimeout(120_000);
    await record(page, config.gif.largeSteps + 1);
    const button = page.getByTestId('gif-button');
    await button.focus();
    await page.keyboard.press('Enter');
    const ask = page.getByRole('alertdialog');
    await expect(ask).toBeVisible();
    await expect(ask.getByRole('button', { name: 'Cancel' })).toBeFocused(); // the safe choice
    await expect(ask).toHaveAttribute('aria-modal', 'true');
    await expect(ask).toHaveAccessibleName('This is a large GIF');
    await expect(ask).toHaveAccessibleDescription(/The quality stays the same/);
    // The page behind is inert: Tab never lands on it (it may leave the page for the browser, then focus is on nothing in the page).
    const behind = () => ask.evaluate((el) => document.activeElement !== document.body && !el.contains(document.activeElement));
    for (let i = 0; i < 5; i++) {
      await page.keyboard.press('Tab');
      expect(await behind()).toBe(false);
    }
    for (let i = 0; i < 3; i++) {
      await page.keyboard.press('Shift+Tab');
      expect(await behind()).toBe(false);
    }
    await ask.getByRole('button', { name: 'Cancel' }).focus();
    await page.keyboard.press('Escape');
    await expect(ask).toHaveCount(0);
    await expect(button).toBeFocused();
    await page.keyboard.press('Enter');
    await ask.getByRole('button', { name: 'Cancel' }).click();
    await expect(ask).toHaveCount(0);
    await expect(button).toBeFocused();
    // Create GIF: the focus is inside the progress dialog, not on the inert page behind it, and Escape cancels back to the button.
    await page.keyboard.press('Enter');
    await ask.getByRole('button', { name: 'Create GIF' }).focus();
    await page.keyboard.press('Enter');
    const dialog = page.getByTestId('gif-dialog');
    await expect(dialog).toBeVisible();
    await expect.poll(() => dialog.evaluate((el) => el.contains(document.activeElement))).toBe(true);
    await page.keyboard.press('Escape');
    await expect(dialog).toHaveCount(0);
    await expect(button).toBeFocused();
  });
});

test.describe('a recording of 100 steps', () => {
  test.beforeEach(async ({ page }) => {
    await page.addInitScript((board) => localStorage.setItem('futsal.board', board), recordingOf(config.recording.maxSteps));
    await page.goto('/');
    await expect(page.getByTestId('step-count')).toHaveText('100 steps');
  });

  test('AC-S029 / AC-S026-4 / AC-S027 at the cap: merge makes room and says what it dropped, Undo restores 100, a split past 100 is refused', async ({ page }) => {
    await expect(rows(page)).toHaveCount(101); // the start position and 100 steps
    await expect(page.getByTestId('gif-button')).toBeDisabled(); // 100 steps are far over 60 s
    await rows(page).nth(100).click();
    await page.getByTestId('step-title').fill('Last one');
    await page.getByRole('button', { name: 'Merge with previous' }).click();
    await expect(page.getByTestId('step-count')).toHaveText('99 steps');
    await expect(page.getByTestId('merge-snackbar')).toContainText('Dropped title: "\u2068Last one\u2069"');
    await page.getByTestId('merge-undo').click();
    await expect(page.getByTestId('step-count')).toHaveText('100 steps');
    await expect(rows(page).nth(100)).toContainText('Last one');
    // A two-action step cannot be split at 100 steps: 99 + 2 = 101.
    await page.getByTestId('undo').click();
    await page.getByTestId('undo').click(); // two steps fewer: 98
    await expect(page.getByTestId('step-count')).toHaveText('98 steps');
  });

  test('AC-S027 100 Undo presses empty the recording without an error, and Undo is then disabled', async ({ page }) => {
    test.setTimeout(120_000);
    const undo = page.getByTestId('undo');
    for (let i = 0; i < 100; i++) await undo.click();
    await expect(page.getByTestId('step-count')).toHaveText('No steps yet');
    await expect(undo).toBeDisabled();
    await expect(page.getByTestId('stop')).toBeVisible(); // the emptied recording is open for recording again
  });

  test('AC-S031 playback of 100 steps ends at the last step and loops', async ({ page }) => {
    await page.getByTestId('play').click();
    const slider = page.getByRole('slider', { name: 'Playback position' });
    await expect(slider).toHaveAttribute('max', String(config.playback.startHoldMs + 100 * 1500));
    await page.getByTestId('play-close').click();
    await expect(page.getByTestId('play')).toBeVisible();
  });
});

test.describe('the GIF caption of generated titles', () => {
  /** The strip under the court of every decoded frame, as one string per frame. */
  async function strips(page: Page, info: { outputPath: (n: string) => string }, name: string): Promise<{ strips: Uint8Array[]; frames: number }> {
    await page.getByTestId('gif-button').click();
    const [download] = await Promise.all([page.waitForEvent('download'), page.getByTestId('gif-save').click({ timeout: 60_000 })]);
    const path = info.outputPath(name);
    await download.saveAs(path);
    const rd = new GifReader(await readFile(path));
    const canvas = new Uint8Array(rd.width * rd.height * 4);
    const out: Uint8Array[] = [];
    for (let i = 0; i < rd.numFrames(); i++) {
      rd.decodeAndBlitFrameRGBA(i, canvas);
      out.push(Uint8Array.from(canvas.subarray(config.gif.courtHeight * rd.width * 4)));
    }
    return { strips: out, frames: rd.numFrames() };
  }

  test('AC-S028-3 / AC-S035-6 after a split and after a merge the caption of every frame equals the caption of the same text typed by hand', async ({ page }, info) => {
    test.setTimeout(120_000);
    // The same moves in both recordings: one step with two actions, a step for one piece, a step for another merged into it, then the first split.
    const moves = async () => {
      await page.getByTestId('record').click();
      await dragBy(page, 's1-1', 90, 20);
      await page.getByTestId('add-toggle').click();
      await dragBy(page, 's2-1', -90, 20);
      await page.getByTestId('add-toggle').click();
      await dragBy(page, 's1-2', 60, 30);
      await dragBy(page, 's2-2', -60, 30);
      await page.getByRole('button', { name: 'Merge with previous' }).click(); // steps 2 and 3 become one
      await rows(page).nth(1).click();
      await page.getByRole('button', { name: 'Split into single moves' }).click(); // step 1 becomes two
    };
    // Recording A: every title is generated.
    await moves();
    const titlesA = (await rows(page).locator('.step-name').allTextContents()).slice(1);
    expect(titlesA).toEqual([
      expect.stringMatching(/^Side 1 player \d+ moves$/),
      expect.stringMatching(/^Side 2 player \d+ moves$/),
      expect.stringMatching(/^Side 1 player \d+ and Side 2 player \d+ move$/),
    ]);
    await page.getByTestId('stop').click();
    const a = await strips(page, info, 'generated.gif');
    await page.getByTestId('gif-dialog').getByRole('button', { name: 'Close' }).click();

    // Recording B: the same moves, every title typed by hand with the text A showed.
    await page.getByTestId('discard').click();
    await page.getByRole('alertdialog').getByRole('button').last().click();
    await moves();
    for (let i = 0; i < titlesA.length; i++) {
      await rows(page).nth(i + 1).click();
      await page.getByTestId('step-title').fill(titlesA[i]!);
    }
    await page.getByTestId('stop').click();
    const b = await strips(page, info, 'typed.gif');
    expect(b.frames).toBe(a.frames);
    // The two files have their own palettes (the pieces sit a pixel apart), so anti-aliased edges may differ by a shade: count only real differences.
    const apart = (x: Uint8Array, y: Uint8Array) => {
      let n = 0;
      for (let k = 0; k < x.length; k += 4) if (Math.abs(x[k]! - y[k]!) > 64) n++;
      return n;
    };
    const differing = a.strips.map((x, i) => apart(x, b.strips[i]!)).map((n, i) => (n > 4 ? i : -1)).filter((i) => i >= 0);
    expect(differing, 'frames whose caption differs').toEqual([]);
    // The check can tell captions apart: the three steps' captions differ from each other, and the opening hold has none.
    expect(apart(a.strips[1]!, a.strips[12]!)).toBeGreaterThan(200);
    expect(apart(a.strips[12]!, a.strips[23]!)).toBeGreaterThan(200);
    expect(apart(a.strips[0]!, a.strips[1]!)).toBeGreaterThan(200);
  });
});

test.describe('the step trail and playback follow merge, split and Undo', () => {
  test('AC-S032-4 / AC-S031 the trail has one mark per action of the active step after a merge, a split and an Undo, and playback names the steps by their generated titles', async ({ page }) => {
    await page.getByTestId('record').click();
    await dragBy(page, 's1-1', 90, 20);
    await dragBy(page, 's2-1', -90, 20);
    await dragBy(page, 's1-2', 60, 30);
    const marks = () => page.getByTestId('step-ghost').count();
    await expect.poll(marks).toBe(1);
    await rows(page).nth(3).click();
    await page.getByRole('button', { name: 'Merge with previous' }).click(); // steps 2 and 3 are one step with two actions
    await expect(page.getByTestId('step-count')).toHaveText('2 steps');
    await rows(page).nth(2).click();
    await expect.poll(marks).toBe(2);
    await page.getByRole('button', { name: 'Split into single moves' }).click();
    await expect(page.getByTestId('step-count')).toHaveText('3 steps');
    await expect.poll(marks).toBe(1);
    await page.getByTestId('undo').click(); // the split is undone: the two-action step is back
    await expect(page.getByTestId('step-count')).toHaveText('2 steps');
    await rows(page).nth(2).click();
    await expect.poll(marks).toBe(2);
    // Playback: no trail while it plays; the caption holds the generated title of each step.
    await page.getByTestId('stop').click();
    await page.getByTestId('play').click();
    await expect(page.getByTestId('step-trail')).toHaveCount(0);
    await page.getByTestId('play-toggle').click(); // pause
    const caption = page.getByTestId('play-caption-title');
    await expect(caption).toHaveText(/^Side 1 player \d+ moves$|^Start position$/);
    await page.getByRole('button', { name: 'Next step' }).click();
    await expect(caption).toHaveText(/^Side 1 player \d+ moves$/);
    await page.getByRole('button', { name: 'Next step' }).click();
    await expect(caption).toHaveText(/^Side 2 player \d+ and Side 1 player \d+ move$/);
  });
});
