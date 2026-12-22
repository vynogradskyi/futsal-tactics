import type { BrowserContext, Page } from '@playwright/test';
import { centre, dragBy, expect, settled, test } from './fixtures';
import { initialSession, reduce } from '../../src/core/session';
import { serialize } from '../../src/core/persist';
import type { Op } from '../../src/core/recording';

/** QA pass 2 over STORY-022..033: acceptance criteria that had no browser test, and hostile inputs. */

test.beforeEach(async ({ page }) => {
  page.on('dialog', (d) => void d.accept());
  await page.goto('/');
  await expect(page.getByTestId('board')).toBeVisible();
});

const count = (page: Page) => page.getByTestId('step-count');
const rows = (page: Page) => page.getByTestId('step-list').getByRole('button');
const pieceMoved = async (page: Page, id: string, from: { x: number; y: number }) => {
  const c = await settled(page, id);
  return Math.hypot(c.x - from.x, c.y - from.y);
};

test('AC-S028-4 a description keeps the line breaks typed with Enter, across a reload, and playback shows them on separate lines', async ({ page }) => {
  await page.getByTestId('record').click();
  await dragBy(page, 's1-1', 80, 20);
  await rows(page).nth(1).click();
  const d = page.getByTestId('step-description');
  await d.click();
  await d.pressSequentially('First line');
  await d.press('Enter');
  await d.pressSequentially('Second line');
  await expect(d).toHaveValue('First line\nSecond line');
  await expect(page.getByText('22 of 500')).toBeVisible(); // the break counts as one character
  await page.getByTestId('step-title').click();
  await page.reload();
  await rows(page).nth(1).click();
  await expect(page.getByTestId('step-description')).toHaveValue('First line\nSecond line');
  await page.getByTestId('stop').click();
  await page.getByTestId('play').click();
  await page.getByTestId('play-toggle').click();
  await page.getByRole('slider', { name: 'Playback position' }).fill('2000');
  const text = page.getByTestId('play-caption-text');
  await expect(text).toHaveText('First line\nSecond line');
  expect(await text.evaluate((e) => getComputedStyle(e).whiteSpace)).toBe('pre-wrap');
  const [h, lineHeight] = await text.evaluate((e) => [e.getBoundingClientRect().height, parseFloat(getComputedStyle(e).lineHeight) || 16]);
  expect(h).toBeGreaterThan(lineHeight * 1.5); // two lines
});

test('AC-S028-4 markup in a title and a description is shown as text and never becomes elements', async ({ page }) => {
  await page.getByTestId('record').click();
  await dragBy(page, 's1-1', 80, 20);
  await rows(page).nth(1).click();
  await page.getByTestId('step-title').fill('<img src=x onerror=alert(1)>');
  await page.getByTestId('step-description').fill('<b>bold</b>');
  await expect(rows(page).nth(1)).toContainText('<img src=x onerror=alert(1)>');
  await page.getByTestId('stop').click();
  await page.getByTestId('play').click();
  await expect(page.getByTestId('play-caption').locator('b, img')).toHaveCount(0);
  await expect(page.locator('.step-list img, .step-list b')).toHaveCount(0);
});

test('AC-S023-1 selecting a row shows the state after that step and creates no step', async ({ page }) => {
  await page.getByTestId('record').click();
  await dragBy(page, 's1-1', 120, 0);
  await dragBy(page, 's2-1', -120, 0);
  await expect(count(page)).toHaveText('2 steps');
  await expect(rows(page).nth(1)).toContainText('1 move');
  const end = await settled(page, 's2-1');
  await rows(page).nth(1).click(); // after step 1 the second piece has not moved yet
  await expect.poll(() => pieceMoved(page, 's2-1', end)).toBeGreaterThan(80);
  await rows(page).nth(0).click(); // start position
  await rows(page).nth(2).click();
  await expect.poll(() => pieceMoved(page, 's2-1', end)).toBeLessThan(1);
  await expect(count(page)).toHaveText('2 steps');
});

test('AC-S024-4 in add mode a piece dropped back at its step start removes its action; an empty step disappears and the numbering shrinks', async ({ page }) => {
  await page.getByTestId('record').click();
  await dragBy(page, 's1-1', 90, 0);
  await dragBy(page, 's2-1', -90, 0);
  await page.getByTestId('add-toggle').click();
  await dragBy(page, 's2-2', -80, 0); // second action in step 2
  await expect(rows(page).nth(2)).toContainText('2 moves');
  await dragBy(page, 's2-2', 80, 0); // back to where the step started: net zero
  await expect(rows(page).nth(2)).toContainText('1 move');
  await dragBy(page, 's2-1', 90, 0); // the first piece of step 2 returns too
  await expect(count(page)).toHaveText('1 step'); // the empty step is gone
  await expect(rows(page)).toHaveCount(2); // Start position + one step
});

test('AC-S025/S026/S027-3 merge, refusal for the same piece, split and Undo of both, in the browser', async ({ page }) => {
  await page.getByTestId('record').click();
  await dragBy(page, 's1-1', 90, 0);
  await dragBy(page, 's2-1', -90, 0);
  await dragBy(page, 's1-1', 0, 60); // same piece as step 1 again
  await expect(count(page)).toHaveText('3 steps');
  await rows(page).nth(1).click();
  await expect(page.getByRole('button', { name: 'Merge with previous' })).toBeDisabled(); // AC-S025-4: the first step
  await expect(page.getByRole('button', { name: 'Split into single moves' })).toBeDisabled(); // AC-S026-2: one action
  await page.getByTestId('step-title').fill('Keep me');
  await rows(page).nth(3).click();
  await page.getByRole('button', { name: 'Merge with previous' }).click(); // step 3 into step 2: different pieces
  await expect(count(page)).toHaveText('2 steps');
  await expect(rows(page).nth(2)).toContainText('2 moves');
  await page.getByTestId('step-title').fill('Second');
  await page.getByRole('button', { name: 'Merge with previous' }).click(); // step 2 holds s1-1 too, and step 1 moves s1-1: refused
  await expect(page.getByTestId('toast')).toContainText(/Cannot merge: \u2068Side 1 player \d+\u2069 moves in both steps/);
  await expect(count(page)).toHaveText('2 steps');
  await expect(rows(page).nth(2)).toContainText('2 moves');
  await page.getByRole('button', { name: 'Split into single moves' }).click();
  await expect(count(page)).toHaveText('3 steps');
  await expect(rows(page).nth(2)).toContainText('Second'); // the title stays on the first part
  await expect(rows(page).nth(3)).toContainText(/Side 1 player \d+ moves/); // the other part gets a generated title (AC-S026-1)
  await page.getByTestId('undo').click(); // undo split
  await expect(count(page)).toHaveText('2 steps');
  await page.getByTestId('undo').click(); // undo the first merge
  await expect(count(page)).toHaveText('3 steps');
  await expect(rows(page).nth(1)).toContainText('Keep me');
});

test('AC-S022-4 a drop outside the court is clamped to the edge and recorded as one step', async ({ page }) => {
  await page.getByTestId('record').click();
  await dragBy(page, 's1-1', 3000, 0);
  await expect(count(page)).toHaveText('1 step');
  const board = await page.getByTestId('board').boundingBox();
  const c = await settled(page, 's1-1');
  expect(c.x).toBeLessThanOrEqual(board!.x + board!.width + 1);
  expect(c.x).toBeGreaterThan(board!.x + board!.width * 0.85);
});

test('AC-S029-1 a warning at 80 steps, the 101st drag is refused and the piece goes back; merging makes room', async ({ page }) => {
  test.setTimeout(180_000);
  await page.getByTestId('record').click();
  for (let i = 0; i < 80; i++) await dragBy(page, i % 2 === 0 ? 's1-1' : 's1-2', i % 4 < 2 ? 70 : -70, 0);
  await expect(count(page)).toHaveText('80 steps');
  await expect(page.getByText('Close to the limit: 80 of 100 steps.')).toBeVisible();
  for (let i = 80; i < 100; i++) await dragBy(page, i % 2 === 0 ? 's1-1' : 's1-2', i % 4 < 2 ? 70 : -70, 0);
  await expect(count(page)).toHaveText('100 steps');
  // AC-S023-2: with 100 steps a row answers a click in under 200 ms (median of 7, click to the next painted frame).
  const ms = await page.evaluate(async () => {
    const buttons = [...document.querySelectorAll<HTMLButtonElement>('[data-testid="step-list"] button')];
    const times: number[] = [];
    for (const i of [10, 90, 3, 99, 50, 1, 70]) {
      const t0 = performance.now();
      buttons[i]!.click();
      await new Promise<void>((r) => requestAnimationFrame(() => requestAnimationFrame(() => r())));
      times.push(performance.now() - t0);
    }
    return times.sort((a, b) => a - b)[3]!;
  });
  expect(ms).toBeLessThan(200);
  await rows(page).nth(100).click();
  const before = await settled(page, 's2-3');
  await dragBy(page, 's2-3', 90, 40);
  await expect(page.getByTestId('toast')).toContainText('full (100 steps)');
  await expect(count(page)).toHaveText('100 steps');
  await expect.poll(() => pieceMoved(page, 's2-3', before)).toBeLessThan(1); // the board equals the recorded state
  await rows(page).nth(100).click();
  await page.getByRole('button', { name: 'Merge with previous' }).click(); // s1-2 and s1-1 alternate: different pieces
  await expect(count(page)).toHaveText('99 steps');
  await dragBy(page, 's2-3', 90, 40);
  await expect(count(page)).toHaveText('100 steps');
});

test('AC-S031-7 playback loops: after the end it starts again, and Pause holds the time', async ({ page }) => {
  await page.getByTestId('record').click();
  await dragBy(page, 's1-1', 100, 0);
  await page.getByTestId('stop').click();
  await page.getByTestId('play').click();
  const slider = page.getByRole('slider', { name: 'Playback position' });
  const value = async () => Number(await slider.inputValue());
  // Watched inside the page, so a loaded machine that paints slowly cannot make the test miss the wrap: the position must climb past 1500 of 2000 ms and then fall back.
  const wrapped = await page.evaluate(
    () =>
      new Promise<boolean>((resolve) => {
        const el = document.querySelector<HTMLInputElement>('input[type="range"]')!;
        let max = 0;
        const t0 = performance.now();
        const id = setInterval(() => {
          const v = Number(el.value);
          if (v > max) max = v;
          if (max > 1500 && v < max - 1000) resolve(true);
          else if (performance.now() - t0 > 30_000) resolve(false);
          else return;
          clearInterval(id);
        }, 20);
      }),
  );
  expect(wrapped).toBe(true); // 2.0 s in total: it loops
  await page.getByTestId('play-toggle').click();
  const held = await value();
  await page.waitForTimeout(400);
  expect(await value()).toBe(held);
});

test('AC-S031-4 during playback Record, Reset and the court switch are unavailable and the step list stays', async ({ page }) => {
  await page.getByTestId('record').click();
  await dragBy(page, 's1-1', 100, 0);
  await page.getByTestId('stop').click();
  await page.getByTestId('play').click();
  await expect(page.getByTestId('record')).toBeDisabled();
  await expect(page.getByTestId('reset')).toHaveAttribute('aria-disabled', 'true');
  await expect(page.getByTestId('undo')).toHaveCount(0);
  await expect(page.getByTestId('open-settings')).toBeEnabled();
  await page.getByTestId('reset').click({ force: true }); // aria-disabled, so it can be pressed: it says why and does nothing
  await expect(page.getByTestId('toast')).toBeVisible();
  await expect(count(page)).toHaveText('1 step');
});

test('hostile: 40 rapid presses of Undo, Merge and Split in any order never break the board', async ({ page }) => {
  await page.getByTestId('record').click();
  for (let i = 0; i < 6; i++) await dragBy(page, i % 2 ? 's1-1' : 's2-2', 60 + i * 5, i % 3 * 10);
  await rows(page).nth(3).click();
  const merge = page.getByRole('button', { name: 'Merge with previous' });
  const split = page.getByRole('button', { name: 'Split into single moves' });
  const undo = page.getByTestId('undo');
  for (let i = 0; i < 40; i++) {
    const b = [undo, merge, split][i % 3]!;
    if (await b.isEnabled()) await b.click({ noWaitAfter: true, timeout: 1000 }).catch(() => undefined);
  }
  await expect(page.locator('[data-piece]')).toHaveCount(11);
  await expect(count(page)).toHaveText(/step/);
  const n = await rows(page).count();
  expect(n).toBeGreaterThanOrEqual(1);
  await page.reload(); // what is on screen is what was stored
  await expect(count(page)).toHaveText(/step/);
  expect(await rows(page).count()).toBe(n);
});

/** A page whose storage already holds `value` when the app starts (a reload would let the old page write its own state over it first). */
async function pageWith(context: BrowserContext, value: string): Promise<{ page: Page; problems: string[] }> {
  const page = await context.newPage();
  const problems: string[] = [];
  page.on('pageerror', (e) => problems.push(e.message));
  page.on('console', (m) => void (m.type() === 'error' && problems.push(m.text())));
  await page.addInitScript((v) => localStorage.setItem('futsal.board', v), value);
  await page.goto('/');
  await expect(page.getByTestId('board')).toBeVisible();
  return { page, problems };
}

test('hostile: a stored log of the maximum size opens at once; one more operation and the board falls back to the default', async ({ context }) => {
  const make = (n: number): string => {
    let s = reduce(initialSession(), { type: 'startRecording' });
    s = reduce(s, { type: 'move', id: 's1-1', to: { x: 900, y: 800 } });
    const stored = serialize(s);
    const ops: Op[] = Array.from({ length: n - 1 }, (_, i) => ({ type: 'move', piece: 's1-2', to: { x: 1000 + (i % 2) * 300, y: 500 }, mode: 'addToStep' }));
    return JSON.stringify({ ...stored, session: { ...stored.session, rec: { ...stored.session.rec!, ops: [stored.session.rec!.ops[0]!, ...ops] } } });
  };
  const t0 = Date.now();
  const full = await pageWith(context, make(2000));
  await expect(full.page.getByTestId('rec-indicator')).toBeVisible();
  await expect(count(full.page)).toHaveText('1 step');
  expect(Date.now() - t0).toBeLessThan(8000);
  await dragBy(full.page, 's2-3', -80, 0); // still responsive
  expect(full.problems).toEqual([]);
  const over = await pageWith(context, make(2001));
  await expect(over.page.locator('[data-piece]')).toHaveCount(11);
  await expect(over.page.getByTestId('rec-indicator')).toHaveCount(0);
  expect(over.problems).toEqual([]);
});

test('hostile: stored values of the wrong shape never crash the page and give the default board', async ({ context }) => {
  const bad = [
    'null', '[]', '0', '"x"', '{"schemaVersion":0}', '{"schemaVersion":0,"board":{},"session":{}}',
    '{"schemaVersion":1,"board":{},"session":{}}', '{"schemaVersion":0,"board":{"view":"half","full":null},"session":{"mode":"recording"}}',
    JSON.stringify({ schemaVersion: 0, board: { view: 'full', full: {}, half: null }, session: { mode: 'review', rec: { ops: 'x' } } }),
    '{"schemaVersion":0,"board":{"view":"full","full":{"s1-1":{"x":"1","y":2}}},"session":{"mode":"idle"}}',
  ];
  for (const v of bad) {
    const { page, problems } = await pageWith(context, v);
    await expect(page.locator('[data-piece]')).toHaveCount(11);
    await expect(page.getByTestId('rec-indicator')).toHaveCount(0);
    expect(Number.isFinite((await centre(page, 's1-1')).x)).toBe(true);
    expect(problems, v).toEqual([]);
    await page.close();
  }
});

test('hostile: Stop pressed 20 times on an empty recording, then Play, Pause, Previous and Next pressed 60 times, leave a sound board', async ({ page }) => {
  await page.getByTestId('record').click();
  for (let i = 0; i < 20; i++) await page.getByTestId('stop').click({ noWaitAfter: true }); // zero steps: refused every time, recording goes on
  await expect(page.getByTestId('rec-indicator')).toBeVisible();
  await expect(page.locator('[data-piece]')).toHaveCount(11);
  for (let i = 0; i < 4; i++) await dragBy(page, i % 2 ? 's1-2' : 's2-1', 70, i * 10);
  await page.getByTestId('stop').click();
  await page.getByTestId('play').click();
  const toggle = page.getByTestId('play-toggle');
  const prev = page.getByRole('button', { name: 'Previous step' });
  const next = page.getByRole('button', { name: 'Next step' });
  const slider = page.getByRole('slider', { name: 'Playback position' });
  for (let i = 0; i < 60; i++) await [toggle, next, prev, next][i % 4]!.click({ noWaitAfter: true, timeout: 2000 });
  const v = Number(await slider.inputValue());
  expect(v).toBeGreaterThanOrEqual(0);
  expect(v).toBeLessThanOrEqual(Number(await slider.getAttribute('max')));
  await page.getByTestId('play-toggle').click();
  await slider.fill(await slider.getAttribute('max') ?? '0');
  await page.getByTestId('play-close').click();
  await expect(page.getByTestId('step-count')).toHaveText('4 steps');
});

test('AC-S030-2 a tab that is killed without a chance to save: the next visit has the recording and its titles', async ({ context, page }) => {
  await page.getByTestId('record').click();
  await dragBy(page, 's1-1', 90, 20);
  await rows(page).nth(1).click();
  await page.getByTestId('step-title').fill('Kept');
  await dragBy(page, 's2-1', -90, 0);
  await expect(count(page)).toHaveText('2 steps');
  // Nothing may depend on pagehide: the snapshot is written after every change.
  await expect.poll(() => page.evaluate(() => (JSON.parse(localStorage.getItem('futsal.board') ?? '{}') as { session?: { rec?: { ops: unknown[] } } }).session?.rec?.ops.length)).toBe(3);
  await page.close({ runBeforeUnload: false });
  const next = await context.newPage();
  await next.goto('/');
  await expect(next.getByTestId('rec-indicator')).toBeVisible();
  await expect(next.getByTestId('step-count')).toHaveText('2 steps');
  await expect(next.getByTestId('step-list')).toContainText('Kept');
});
