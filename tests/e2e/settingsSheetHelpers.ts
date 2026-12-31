import type { Page } from '@playwright/test';
import { config } from '../../src/core/config';

/** Shared by the guest and the phase 2 specs of STORY-153 (the short Settings sheet on a phone in portrait). The numbers come from config, never typed here. */
export const SHEET = config.layout;

/** The sheet's height cap in px at a viewport: the low cap at a height of `settingsSheetLowHeight` or less. */
export const capPx = (h: number): number => (h * (h <= SHEET.settingsSheetLowHeight ? SHEET.settingsSheetMaxVhLow : SHEET.settingsSheetMaxVh)) / 100;

export interface SheetGeometry {
  readonly sheetTop: number;
  readonly sheetHeight: number;
  readonly headTop: number;
  readonly headHeight: number;
  readonly bodyScroll: number;
  readonly courtTop: number;
  readonly courtBottom: number;
}

/** Rectangles read in ONE synchronous call. `court` is the test id of the court's element (the board, or the tactic stage). */
export function sheetGeometry(page: Page, court: string): Promise<SheetGeometry> {
  return page.evaluate((id) => {
    const q = (s: string): HTMLElement => document.querySelector<HTMLElement>(s)!;
    const s = q('[data-testid="settings"]').getBoundingClientRect();
    const h = q('[data-testid="settings-head"]').getBoundingClientRect();
    const c = q(`[data-testid="${id}"]`).getBoundingClientRect();
    return { sheetTop: s.top, sheetHeight: s.height, headTop: h.top, headHeight: h.height, bodyScroll: q('[data-testid="settings-body"]').scrollTop, courtTop: c.top, courtBottom: c.bottom };
  }, court);
}

/** The court's fill (the first rect of the board's SVG): what a theme change repaints. */
export const courtFill = (page: Page): Promise<string> => page.evaluate(() => getComputedStyle(document.querySelector('[data-testid="board"] rect')!).fill);

/** Controls of the open sheet that are drawn and smaller than 44 x 44 (the body's hidden parts are skipped). */
export function smallInSheet(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const out: string[] = [];
    for (const el of document.querySelectorAll<HTMLElement>('[data-testid="settings"] button, [data-testid="settings"] a[href]')) {
      const cs = getComputedStyle(el);
      if (cs.display === 'none' || cs.visibility === 'hidden') continue;
      const r = el.getBoundingClientRect();
      if (r.width < 43.5 || r.height < 43.5) out.push(`${el.tagName.toLowerCase()} "${(el.getAttribute('aria-label') ?? el.textContent ?? '').trim().slice(0, 24)}" ${Math.round(r.width)}x${Math.round(r.height)}`);
    }
    return out;
  });
}

/** The sheet is settled when its height stops changing (the 150 ms height transition of a collapse or an expand). */
export async function settledHeight(page: Page): Promise<number> {
  let last = -1;
  for (let i = 0; i < 40; i += 1) {
    const h = await page.evaluate(() => document.querySelector('[data-testid="settings"]')!.getBoundingClientRect().height);
    if (h === last) return h;
    last = h;
    await page.waitForTimeout(60);
  }
  return last;
}

export interface Rect { readonly x: number; readonly y: number; readonly width: number; readonly height: number }

/** The court's rectangle once its layout has settled (the board measures its area after the first paint, so it can move for a frame or two at load). */
export async function settledRect(page: Page, court: string): Promise<Rect> {
  const read = (): Promise<Rect> => page.evaluate((id) => { const r = document.querySelector(`[data-testid="${id}"]`)!.getBoundingClientRect(); return { x: r.x, y: r.y, width: r.width, height: r.height }; }, court);
  let last = await read();
  for (let i = 0; i < 40; i += 1) {
    await page.waitForTimeout(50);
    const now = await read();
    if (JSON.stringify(now) === JSON.stringify(last) && i >= 2) return now;
    last = now;
  }
  return last;
}

/** The court's rectangle now, exact (0 px of difference is asserted by the callers). */
export const rectNow = (page: Page, court: string): Promise<Rect> =>
  page.evaluate((id) => { const r = document.querySelector(`[data-testid="${id}"]`)!.getBoundingClientRect(); return { x: r.x, y: r.y, width: r.width, height: r.height }; }, court);

/** Pieces (data-piece ids) whose rectangle reaches below `top`: what a row that starts at `top` lies over. */
export const piecesBelow = (page: Page, top: number): Promise<string[]> =>
  page.evaluate((t) => [...document.querySelectorAll<SVGElement>('[data-piece]')].filter((e) => e.getBoundingClientRect().bottom > t).map((e) => e.getAttribute('data-piece')!), top);

export const LANGS = ['en', 'ru', 'uk'] as const;
export type Lang = (typeof LANGS)[number];

/**
 * The court floor of AC 1 (PD-40, PD-41): 35% of its height above the sheet. In the phase 2 build, where the account header is taller in RU and UK (BUG-004):
 * 33% at 360 px width and 30% at 320 px width in RU and UK. The production (off) build, EN and wider screens keep 35%.
 */
export const courtFloor = (lang: Lang, width: number, phase2 = false): number => {
  if (!phase2 || lang === 'en') return 0.35;
  return width <= 320 ? 0.3 : width === 360 ? 0.33 : 0.35;
};

/** Stores the viewer's language the way Settings does and reloads, so the whole page is drawn in it. */
export async function useLanguage(page: Page, lang: Lang): Promise<void> {
  await page.evaluate((l) => localStorage.setItem('futsal.settings', JSON.stringify({ language: l })), lang);
  await page.reload();
  await page.locator('html').evaluate((el, l) => (el.getAttribute('lang') === l ? true : Promise.reject(new Error('lang'))), lang).catch(() => undefined);
}

export const TITLES: Record<Lang, string> = { en: 'Settings', ru: 'Настройки', uk: 'Налаштування' };

/**
 * The title row of the open sheet (AC 11): how many lines the title's glyphs occupy (a word split across two lines gives two), whether its text is cut
 * (scrollWidth over clientWidth), its text, and whether Collapse and Close are 44 x 44 and inside the row.
 */
export function titleReport(page: Page): Promise<{ lines: number; cut: boolean; text: string; targetsOk: boolean; rowHeight: number }> {
  return page.evaluate(() => {
    const h = document.querySelector<HTMLElement>('#settings-title')!;
    const range = document.createRange();
    range.selectNodeContents(h);
    const tops = new Set([...range.getClientRects()].filter((r) => r.width > 0).map((r) => Math.round(r.top)));
    const row = document.querySelector('[data-testid="settings-head"]')!.getBoundingClientRect();
    const ok = (sel: string): boolean => {
      const r = document.querySelector(sel)!.getBoundingClientRect();
      return r.width >= 43.5 && r.height >= 43.5 && r.left >= row.left - 0.5 && r.right <= row.right + 0.5 && r.top >= row.top - 0.5 && r.bottom <= row.bottom + 0.5;
    };
    return { lines: tops.size, cut: h.scrollWidth > h.clientWidth, text: h.textContent ?? '', targetsOk: ok('[data-testid="settings-collapse"]') && ok('[data-close-settings]'), rowHeight: row.height };
  });
}
