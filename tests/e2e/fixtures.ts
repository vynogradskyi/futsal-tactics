import { expect, test as base, type Page } from '@playwright/test';

/**
 * Guest-board guard (metric M4, AC-PERF-4): any request that leaves the app's own
 * origin fails the test, and so does any console error, page error or failed request.
 * Same-origin static fetches (service worker, version.json) are allowed.
 */
export const test = base.extend<{ guard: void }>({
  guard: [
    async ({ page, baseURL }, use) => {
      const origin = new URL(baseURL ?? 'http://localhost').origin;
      const problems: string[] = [];
      page.on('request', (r) => {
        const u = r.url();
        if (u.startsWith('data:') || u.startsWith('blob:')) return;
        if (new URL(u).origin !== origin) problems.push(`foreign request: ${u}`);
      });
      page.on('requestfailed', (r) => problems.push(`failed request: ${r.url()} ${r.failure()?.errorText ?? ''}`));
      page.on('console', (m) => {
        if (m.type() === 'error') problems.push(`console error: ${m.text()}`);
      });
      page.on('pageerror', (e) => problems.push(`page error: ${e.message}`));
      await use();
      expect(problems, 'no foreign requests, console errors or failed requests').toEqual([]);
    },
    { auto: true },
  ],
});
export { expect };

export async function centre(page: Page, id: string): Promise<{ x: number; y: number }> {
  const box = await page.locator(`[data-piece="${id}"]`).boundingBox();
  if (!box) throw new Error(`piece ${id} not visible`);
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
}

/**
 * Wait until a piece has stopped moving: panels appearing re-lay out the board asynchronously (ResizeObserver, then
 * a React render), so the piece's box must be identical for several consecutive animation frames. Frame based, no sleeping.
 */
export async function settled(page: Page, id: string): Promise<{ x: number; y: number }> {
  await page.evaluate(
    (pieceId) =>
      new Promise<void>((resolve) => {
        let prev = '';
        let same = 0;
        const tick = () => {
          const r = document.querySelector(`[data-piece="${pieceId}"]`)?.getBoundingClientRect();
          const key = r ? `${r.x},${r.y},${r.width},${r.height}` : '';
          same = key === prev ? same + 1 : 0;
          prev = key;
          if (same >= 3) resolve();
          else requestAnimationFrame(tick);
        };
        tick();
      }),
    id,
  );
  return centre(page, id);
}

/** Drag a piece by a pixel offset with the mouse, in a few steps. */
export async function dragBy(page: Page, id: string, dx: number, dy: number): Promise<void> {
  const c = await settled(page, id);
  await page.mouse.move(c.x, c.y);
  await page.mouse.down();
  await page.mouse.move(c.x + dx, c.y + dy, { steps: 6 });
  await page.mouse.up();
}

/**
 * Where a piece stands as a fraction of the drawn board: independent of the board's pixel size, so a panel appearing
 * does not matter. Board and piece are read in the same synchronous call, so a re-layout cannot fall between the two.
 */
export async function boardFraction(page: Page, id: string): Promise<{ fx: number; fy: number }> {
  const r = await page.evaluate((pieceId) => {
    const b = document.querySelector('[data-testid="board"]')?.getBoundingClientRect();
    const p = document.querySelector(`[data-piece="${pieceId}"]`)?.getBoundingClientRect();
    return b && p ? { fx: (p.x + p.width / 2 - b.x) / b.width, fy: (p.y + p.height / 2 - b.y) / b.height } : null;
  }, id);
  if (!r) throw new Error(`board or piece ${id} not visible`);
  return r;
}

/** Visible interactive elements (outside the board) whose box is smaller than 44 px in either direction. */
export async function smallTargets(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const out: string[] = [];
    const sel = 'button, a[href], input, textarea, select, [role="button"], [role="radio"], [role="slider"], summary';
    for (const el of document.querySelectorAll<HTMLElement>(sel)) {
      if (el.closest('[data-testid="board"]') || el.closest('[inert]')) continue;
      const cs = getComputedStyle(el);
      if (cs.display === 'none' || cs.visibility === 'hidden') continue;
      const r = el.getBoundingClientRect();
      if (r.width === 0 || r.height === 0) continue;
      if (r.width < 43.5 || r.height < 43.5) out.push(`${el.tagName.toLowerCase()} "${(el.getAttribute('aria-label') ?? el.textContent ?? '').trim().slice(0, 24)}" ${Math.round(r.width)}x${Math.round(r.height)}`);
    }
    return out;
  });
}

/** No horizontal page scroll and no vertical page scroll. */
export async function pageFits(page: Page): Promise<{ h: number; v: number }> {
  return page.evaluate(() => ({ h: document.documentElement.scrollWidth - document.documentElement.clientWidth, v: document.documentElement.scrollHeight - document.documentElement.clientHeight }));
}
