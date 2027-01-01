import type { Page } from '@playwright/test';
import { config } from '../../src/core/config';

/** Shared by the guest and the phase 2 specs of STORY-149 (the Positions panel in the right slot). The numbers come from config, never typed here. */
export const L = config.layout;

export interface Rect { readonly x: number; readonly y: number; readonly width: number; readonly height: number; readonly right: number; readonly bottom: number }

/** One rectangle, read in ONE synchronous call (never between two layout passes). `null` when the element is not in the page. */
export function rectOf(page: Page, selector: string): Promise<Rect | null> {
  return page.evaluate((sel) => {
    const el = document.querySelector(sel);
    if (!el) return null;
    const r = el.getBoundingClientRect();
    return { x: r.x, y: r.y, width: r.width, height: r.height, right: r.right, bottom: r.bottom };
  }, selector);
}

/** The court, the board column, the right slot's occupant and the viewport width, read together. */
export function columns(page: Page): Promise<{ court: Rect; col: Rect; panel: Rect | null; steps: Rect | null; vw: number }> {
  return page.evaluate(() => {
    const q = (s: string) => {
      const el = document.querySelector(s);
      if (!el) return null;
      const r = el.getBoundingClientRect();
      return { x: r.x, y: r.y, width: r.width, height: r.height, right: r.right, bottom: r.bottom };
    };
    return { court: q('[data-testid="board"]')!, col: q('.main-col')!, panel: q('[data-testid="positions-panel"]'), steps: q('[data-testid="step-panel"]'), vw: window.innerWidth };
  });
}

/** Wait until the court's rectangle is the same for several animation frames (a panel appearing re-lays the board out through a ResizeObserver). */
export async function settledCourt(page: Page): Promise<Rect> {
  return page.evaluate(
    () =>
      new Promise<Rect>((resolve) => {
        let prev = '';
        let same = 0;
        const tick = () => {
          const r = document.querySelector('[data-testid="board"]')?.getBoundingClientRect();
          const key = r ? `${r.x},${r.y},${r.width},${r.height}` : '';
          same = key === prev ? same + 1 : 0;
          prev = key;
          if (same >= 4 && r) resolve({ x: r.x, y: r.y, width: r.width, height: r.height, right: r.right, bottom: r.bottom });
          else requestAnimationFrame(tick);
        };
        tick();
      }),
  );
}

/** The share of the court that is visible left of an overlay's left edge. */
export const visibleShare = (court: Rect, overlayLeft: number): number => (Math.min(court.right, overlayLeft) - court.x) / court.width;

/** Wait until every running animation has finished (the drawer slides in for 150 ms: a rectangle read before that is mid-slide). */
export const animationsDone = (page: Page): Promise<void> =>
  page.evaluate(async () => {
    await Promise.all(document.getAnimations().map((a) => a.finished.catch(() => undefined)));
  });

/** The height of the header (the toolbar may wrap to a second row while recording at 1024 to 1279 px, which moves a centred court by half the growth). */
export const topbarHeight = (page: Page): Promise<number> => page.evaluate(() => document.querySelector('.topbar')!.getBoundingClientRect().height);
