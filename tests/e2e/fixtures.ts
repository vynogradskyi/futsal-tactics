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

/** Wait until a piece stops moving between two reads: panels appearing re-lay out the board asynchronously. */
export async function settled(page: Page, id: string): Promise<{ x: number; y: number }> {
  let prev = await centre(page, id);
  for (let i = 0; i < 40; i++) {
    await page.waitForTimeout(40);
    const now = await centre(page, id);
    if (Math.hypot(now.x - prev.x, now.y - prev.y) < 0.01) return now;
    prev = now;
  }
  return prev;
}

/** Drag a piece by a pixel offset with the mouse, in a few steps. */
export async function dragBy(page: Page, id: string, dx: number, dy: number): Promise<void> {
  const c = await settled(page, id);
  await page.mouse.move(c.x, c.y);
  await page.mouse.down();
  await page.mouse.move(c.x + dx, c.y + dy, { steps: 6 });
  await page.mouse.up();
}
