import { centre, dragBy, expect, settled, test } from './fixtures';

/** QA pass 3 (22.12.2026): touch cancellation and storage failures that a phone really produces. */

test.beforeEach(async ({ page }) => {
  page.on('dialog', (d) => void d.accept());
});

test('AC-S116-2 a system gesture (pointercancel) in the middle of a finger drag puts the piece back and the next drag works', async ({ page }) => {
  await page.goto('/');
  const start = await settled(page, 's1-1');
  const fire = (name: string, x: number, y: number, onPiece: boolean) =>
    page.evaluate(([n, px, py, on]) => {
      const el = on ? document.querySelector('[data-piece="s1-1"]') : window;
      el?.dispatchEvent(new PointerEvent(n as string, { bubbles: true, cancelable: true, composed: true, clientX: px as number, clientY: py as number, pointerId: 7, pointerType: 'touch', isPrimary: true, button: 0, buttons: n === 'pointercancel' ? 0 : 1 }));
    }, [name, x, y, onPiece] as const);
  await fire('pointerdown', start.x, start.y, true);
  await fire('pointermove', start.x + 40, start.y + 10, false);
  await fire('pointermove', start.x + 90, start.y + 20, false);
  await fire('pointercancel', start.x + 90, start.y + 20, false);
  await expect.poll(async () => { const c = await centre(page, 's1-1'); return Math.hypot(c.x - start.x, c.y - start.y); }).toBeLessThan(1.5);
  await dragBy(page, 's1-1', 70, 30); // nothing is stuck
  const c = await settled(page, 's1-1');
  expect(Math.hypot(c.x - start.x, c.y - start.y)).toBeGreaterThan(50);
});

test('AC-S120-1 every write failing (board and settings) gives ONE warning in the whole visit, and nothing is lost on screen', async ({ page }) => {
  await page.addInitScript(() => {
    Storage.prototype.setItem = () => {
      throw new DOMException('full', 'QuotaExceededError');
    };
  });
  await page.goto('/');
  const seen = new Set<string>();
  const note = async () => { for (const t of await page.getByTestId('toast').allTextContents()) seen.add(t); };
  await expect(page.getByTestId('toast')).toContainText('no room left'); // said at once
  await note();
  await dragBy(page, 's1-1', 60, 20);
  await note();
  await page.getByTestId('open-settings').click();
  await page.getByRole('radiogroup', { name: 'Board theme' }).getByRole('radio', { name: /White/ }).click();
  await note();
  await page.keyboard.press('Escape');
  await page.getByTestId('record').click();
  await dragBy(page, 's2-1', -60, 20);
  await note();
  await expect(page.getByTestId('step-count')).toHaveText('1 step');
  expect([...seen].filter((s) => /no room left/.test(s))).toHaveLength(1);
  expect([...seen].filter((s) => /storage|stored|blocked/i.test(s) && !/no room left/.test(s))).toEqual([]);
});

test('AC-S102-1 storage that throws on READ (blocked cookies) starts the default board without a crash', async ({ page }) => {
  await page.addInitScript(() => {
    Storage.prototype.getItem = () => {
      throw new DOMException('denied', 'SecurityError');
    };
  });
  await page.goto('/');
  await expect(page.locator('[data-piece]')).toHaveCount(11);
  await dragBy(page, 's1-1', 60, 20);
  await expect(page.getByText('Something went wrong')).toHaveCount(0);
});

test('AC-S011-5 a stored board with hostile but well-typed values (huge names, 300 steps of text, off-court points) never reaches the error screen', async ({ page }) => {
  await page.goto('/');
  await page.evaluate(() => {
    const full: Record<string, { x: number; y: number }> = {};
    for (const id of ['s1-gk', 's1-1', 's1-2', 's1-3', 's1-4', 's2-gk', 's2-1', 's2-2', 's2-3', 's2-4', 'ball']) full[id] = { x: 999999, y: -5 };
    localStorage.setItem('futsal.board', JSON.stringify({ schemaVersion: 0, board: { view: 'full', full, half: null, order: [], look: { pieces: [{ id: 's1-1', number: 'x'.repeat(5000), name: '<img src=x onerror=alert(1)>'.repeat(500), gk: true }], colors: { side1: 'red', side2: 5, gk: {} } } }, session: { mode: 'recording', rec: { view: 'full', initial: full, ops: [{ type: 'text', index: 4000000000, title: 't' }] }, addToStep: true, activeStep: -99 } }));
  });
  await page.reload();
  await expect(page.locator('[data-piece]')).toHaveCount(11);
  await expect(page.getByText('Something went wrong')).toHaveCount(0);
  await dragBy(page, 's1-1', 60, 20);
});

test('AC-S011-5 a stored board whose names are huge and valid is shown without breaking the layout', async ({ page }) => {
  await page.goto('/');
  const data = await page.evaluate(() => JSON.parse(localStorage.getItem('futsal.board') ?? 'null'));
  if (!data) await dragBy(page, 's1-1', 60, 20);
  await page.evaluate(() => {
    const raw = JSON.parse(localStorage.getItem('futsal.board')!);
    raw.board.look.pieces[1].name = 'W'.repeat(100000);
    raw.board.look.pieces[1].number = '9'.repeat(100000);
    localStorage.setItem('futsal.board', JSON.stringify(raw));
  });
  await page.reload();
  await expect(page.locator('[data-piece]')).toHaveCount(11);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
});
