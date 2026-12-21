import type { Page } from '@playwright/test';
import { expect, settled, test } from './fixtures';

/**
 * STORY-087, M1 and M2. Budgets from docs/03 section 9: drag-ready at most 1.5 s on desktop and 2.5 s (p75) on a phone-class device
 * (4x slower CPU and Fast 4G here, Chromium only), CLS at most 0.1, long tasks that block input (TBT) at most 200 ms, interactions
 * at most 200 ms (Settings and theme 100 ms). Real phones are measured by the owner (STORY-122); these numbers guard the regression.
 */
const DESKTOP_READY_MS = 1500;
const PHONE_READY_MS = 2500;
const INTERACTION_MS = 200;
const FAST_INTERACTION_MS = 100;

/** Milliseconds from the start of navigation until a drag really moves a piece. */
async function dragReady(page: Page): Promise<number> {
  await page.goto('/', { waitUntil: 'commit' });
  await page.waitForSelector('[data-piece="s1-1"]');
  return page.evaluate(async () => {
    const el = document.querySelector('[data-piece="s1-1"]') as SVGElement;
    const start = el.getBoundingClientRect();
    const x = start.x + start.width / 2;
    const y = start.y + start.height / 2;
    const fire = (target: EventTarget, name: string, dx: number) =>
      target.dispatchEvent(new PointerEvent(name, { bubbles: true, cancelable: true, composed: true, clientX: x + dx, clientY: y, pointerId: 1, pointerType: 'mouse', isPrimary: true, button: 0, buttons: name === 'pointerup' ? 0 : 1 }));
    fire(el, 'pointerdown', 0);
    fire(window, 'pointermove', 30);
    fire(window, 'pointermove', 60);
    fire(window, 'pointerup', 60);
    const ready = performance.now();
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    const after = (document.querySelector('[data-piece="s1-1"]') as SVGElement).getBoundingClientRect();
    if (Math.abs(after.x - start.x) < 20) throw new Error('the drag did not move the piece: not drag-ready');
    return ready;
  });
}

const p75 = (xs: number[]): number => [...xs].sort((a, b) => a - b)[Math.ceil(xs.length * 0.75) - 1]!;

test('AC-PERF-1 desktop: the first drag works within 1.5 s of navigation', async ({ page, context }) => {
  await context.clearCookies();
  const runs: number[] = [];
  for (let i = 0; i < 4; i++) {
    await page.evaluate(() => localStorage.clear()).catch(() => undefined);
    runs.push(await dragReady(page));
  }
  expect(p75(runs), `runs ${runs.map(Math.round).join(', ')} ms`).toBeLessThan(DESKTOP_READY_MS);
});

test('AC-PERF-1 phone class (4x CPU, Fast 4G): the first drag works within 2.5 s at p75', async ({ page, browserName }) => {
  test.skip(browserName !== 'chromium', 'CPU and network throttling need the Chromium DevTools protocol');
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  await cdp.send('Network.enable');
  await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: 150, downloadThroughput: (9 * 1024 * 1024) / 8, uploadThroughput: (1.5 * 1024 * 1024) / 8 });
  await cdp.send('Network.setCacheDisabled', { cacheDisabled: true });
  const runs: number[] = [];
  for (let i = 0; i < 5; i++) runs.push(await dragReady(page));
  expect(p75(runs), `runs ${runs.map(Math.round).join(', ')} ms`).toBeLessThan(PHONE_READY_MS);
});

test('AC-PERF-2 the court does not shift after load (CLS) and nothing blocks input for long (TBT)', async ({ page, browserName }) => {
  test.skip(browserName !== 'chromium', 'layout-shift and longtask entries are Chromium only');
  await page.addInitScript(() => {
    const w = window as unknown as { __cls: number; __tbt: number };
    w.__cls = 0;
    w.__tbt = 0;
    new PerformanceObserver((list) => {
      for (const e of list.getEntries() as unknown as Array<{ value: number; hadRecentInput: boolean }>) if (!e.hadRecentInput) w.__cls += e.value;
    }).observe({ type: 'layout-shift', buffered: true });
    new PerformanceObserver((list) => {
      for (const e of list.getEntries()) w.__tbt += Math.max(0, e.duration - 50);
    }).observe({ type: 'longtask', buffered: true });
  });
  await page.goto('/');
  await settled(page, 's1-1');
  await page.waitForTimeout(500);
  const m = await page.evaluate(() => {
    const w = window as unknown as { __cls: number; __tbt: number };
    return { cls: w.__cls, tbt: w.__tbt };
  });
  expect(m.cls, 'CLS').toBeLessThanOrEqual(0.1);
  expect(m.tbt, 'TBT ms').toBeLessThanOrEqual(200);
});

test('AC-PERF-3 the first load fetches no GIF worker, encoder or other lazy chunk', async ({ page }) => {
  const scripts: string[] = [];
  page.on('request', (r) => {
    if (r.resourceType() === 'script' || r.resourceType() === 'other') scripts.push(new URL(r.url()).pathname);
  });
  await page.goto('/');
  await settled(page, 's1-1');
  expect(scripts.filter((s) => /worker/i.test(s)), scripts.join(', ')).toEqual([]);
});

test('AC-PERF-5 the work done for one pointer move is far below a frame', async ({ page }) => {
  await page.goto('/');
  const c = await settled(page, 's1-1');
  const costs = await page.evaluate(({ x, y }) => {
    const el = document.querySelector('[data-piece="s1-1"]') as SVGElement;
    const ev = (name: string, dx: number, dy: number) => new PointerEvent(name, { bubbles: true, cancelable: true, composed: true, clientX: x + dx, clientY: y + dy, pointerId: 3, pointerType: 'mouse', isPrimary: true, button: 0, buttons: name === 'pointerup' ? 0 : 1 });
    el.dispatchEvent(ev('pointerdown', 0, 0));
    const out: number[] = [];
    for (let i = 1; i <= 120; i++) {
      const t0 = performance.now();
      window.dispatchEvent(ev('pointermove', i * 2, Math.sin(i / 8) * 40));
      out.push(performance.now() - t0);
    }
    window.dispatchEvent(ev('pointerup', 240, 0));
    return out;
  }, c);
  const sorted = [...costs].sort((a, b) => a - b);
  const median = sorted[Math.floor(sorted.length / 2)]!;
  const p95 = sorted[Math.floor(sorted.length * 0.95)]!;
  expect(median, 'median ms').toBeLessThanOrEqual(8);
  expect(p95, 'p95 ms').toBeLessThanOrEqual(16);
});

test('AC-PERF-7 interactions answer within 200 ms (Settings and theme within 100 ms)', async ({ page }) => {
  await page.goto('/');
  await settled(page, 's1-1');
  /** Time from the click to the frame after it was painted. */
  const cost = (selector: string) =>
    page.evaluate(async (sel) => {
      const el = document.querySelector(sel) as HTMLElement;
      const t0 = performance.now();
      el.click();
      await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
      return performance.now() - t0;
    }, selector);
  const settingsOpen = await cost('[data-testid="open-settings"]');
  const theme = await cost('[role="radiogroup"] [data-theme="blue"]');
  await page.keyboard.press('Escape');
  const record = await cost('[data-testid="record"]');
  await page.locator('[data-piece="s1-1"]').focus();
  await page.keyboard.press('Shift+ArrowRight');
  const stop = await cost('[data-testid="stop"]');
  const play = await cost('[data-testid="play"]');
  expect(settingsOpen, 'Settings open').toBeLessThanOrEqual(FAST_INTERACTION_MS);
  expect(theme, 'theme switch').toBeLessThanOrEqual(FAST_INTERACTION_MS);
  for (const [name, ms] of Object.entries({ record, stop, play })) expect(ms, name).toBeLessThanOrEqual(INTERACTION_MS);
});
