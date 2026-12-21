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
