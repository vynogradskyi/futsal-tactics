import { readFile } from 'node:fs/promises';
import type { Page } from '@playwright/test';
import { GifReader } from 'omggif';
import { clippedIn, dragBy, expect, pageFits, test } from './fixtures';

/**
 * STORY-142, AC1.1 to AC1.6: the language switch of the guest board. Russian and Ukrainian are lazy chunks; English is the default;
 * the choice is a viewer setting. The shared fixture fails a test on any request outside the app's origin and on a console or page error.
 */
const open = async (page: Page) => {
  await page.getByTestId('open-settings').click();
  await expect(page.getByTestId('settings')).toBeVisible();
};
const pick = (page: Page, l: 'en' | 'ru' | 'uk') => page.locator(`[data-language="${l}"]`);

test('AC1.1 English is the default, with no language chosen and nothing stored; the switch shows three languages in their own names', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  expect(await page.evaluate(() => localStorage.getItem('futsal.settings'))).toBeNull();
  await open(page);
  const group = page.getByRole('radiogroup', { name: 'Language' });
  await expect(group.getByRole('radio')).toHaveText(['English', 'Русский', 'Українська']);
  await expect(pick(page, 'en')).toHaveAttribute('aria-checked', 'true');
  await expect(page.getByTestId('language-note')).toHaveText('');
});

test('AC1.1 AC1.4 a language applies at once, keeps focus, the board and the recording, and is stored in the settings only', async ({ page }) => {
  await page.goto('/');
  await page.getByTestId('record').click();
  await dragBy(page, 's1-1', 80, 20);
  await expect(page.getByTestId('step-count')).toHaveText('1 step');
  await open(page);
  await pick(page, 'ru').click();
  await expect(page.getByRole('heading', { name: 'Настройки' })).toBeVisible();
  await expect(page.locator('html')).toHaveAttribute('lang', 'ru');
  await expect(page.getByTestId('language-note')).toHaveText('Перевод ещё не проверен');
  await expect(pick(page, 'ru')).toHaveAttribute('aria-checked', 'true');
  await expect(pick(page, 'ru')).toBeFocused();
  await expect(page).toHaveTitle('Futsal Tactics Board');
  await pick(page, 'uk').click();
  await expect(page.getByRole('heading', { name: 'Налаштування' })).toBeVisible();
  await expect(page.locator('html')).toHaveAttribute('lang', 'uk');
  await expect(page.getByTestId('language-note')).toHaveText('Переклад ще не перевірено');
  await pick(page, 'en').click();
  await expect(page.getByTestId('language-note')).toHaveText('');
  await pick(page, 'ru').click();
  await page.keyboard.press('Escape');
  // the recording is still there, in Russian
  await expect(page.getByTestId('step-count')).toHaveText('1 шаг');
  await expect(page.getByTestId('open-settings')).toBeFocused();
  const stored = await page.evaluate(() => ({ settings: localStorage.getItem('futsal.settings') ?? '', board: localStorage.getItem('futsal.board') ?? '' }));
  expect(JSON.parse(stored.settings).language).toBe('ru');
  expect(stored.board).not.toMatch(/[А-Яа-я]|"language"/); // the board and its generated titles hold no translated text and no language
});

test('AC1.2 the choice survives a reload and the document language follows; no browser-language detection', async ({ page }) => {
  await page.goto('/');
  await open(page);
  await pick(page, 'uk').click();
  await expect(page.getByRole('heading', { name: 'Налаштування' })).toBeVisible();
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('lang', 'uk');
  await expect(page.getByTestId('record')).toHaveText('Записати');
  await expect(page.getByTestId('open-settings')).toHaveAttribute('aria-label', 'Відкрити налаштування');
});

test('AC1.2 a browser set to Russian still starts in English', async ({ browser, baseURL }) => {
  const ctx = await browser.newContext({ locale: 'ru-RU', ...(baseURL ? { baseURL } : {}) });
  const page = await ctx.newPage();
  await page.goto('/');
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  await expect(page.getByTestId('record')).toHaveText('Record');
  await ctx.close();
});

test('AC1.5 a language chunk is fetched only after the choice (or when it is stored), and only from the app origin', async ({ page }) => {
  const chunks: string[] = [];
  page.on('request', (r) => {
    if (/\/assets\/(ru|uk)(\.phase2)?-[\w-]+\.js$/.test(new URL(r.url()).pathname)) chunks.push(new URL(r.url()).pathname);
  });
  await page.goto('/');
  await expect(page.getByTestId('board')).toBeVisible();
  await open(page);
  expect(chunks).toEqual([]); // opening Settings loads nothing
  await pick(page, 'ru').click();
  await expect(page.getByRole('heading', { name: 'Настройки' })).toBeVisible();
  expect(chunks).toHaveLength(1);
  expect(chunks[0]).toMatch(/\/assets\/ru-/);
  await pick(page, 'en').click();
  await pick(page, 'ru').click(); // already loaded: not fetched twice
  expect(chunks).toHaveLength(1);
});

test('AC1.5 after the first load a chosen language works offline, with the board kept', async ({ page, context }) => {
  await page.goto('/');
  await expect(page.getByTestId('board')).toBeVisible();
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
    if (!navigator.serviceWorker.controller) await new Promise<void>((r) => navigator.serviceWorker.addEventListener('controllerchange', () => r(), { once: true }));
  });
  await open(page);
  await pick(page, 'uk').click();
  await expect(page.getByRole('heading', { name: 'Налаштування' })).toBeVisible();
  await context.setOffline(true);
  await page.reload();
  await expect(page.locator('[data-piece]')).toHaveCount(11);
  await expect(page.locator('html')).toHaveAttribute('lang', 'uk');
  await expect(page.getByTestId('record')).toHaveText('Записати');
  await context.setOffline(false);
});

test('AC1.1 arrow keys move through the languages like the other choices', async ({ page }) => {
  await page.goto('/');
  await open(page);
  await pick(page, 'en').focus();
  await page.keyboard.press('ArrowRight');
  await expect(pick(page, 'ru')).toHaveAttribute('aria-checked', 'true');
  await expect(pick(page, 'ru')).toBeFocused();
});

for (const lang of ['ru', 'uk'] as const) {
  test(`AC1.3 ${lang}: the board toolbar, steps, positions and Settings fit 360 px with no clipped text`, async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 740 });
    await page.goto('/');
    await open(page);
    await pick(page, lang).click();
    await expect(page.locator('html')).toHaveAttribute('lang', lang);
    expect(await clippedIn(page, '[data-testid="settings"]')).toEqual([]);
    await page.keyboard.press('Escape');
    await page.getByRole('button', { name: lang === 'ru' ? 'Расстановки' : 'Розстановки' }).first().click();
    expect(await clippedIn(page, '#root')).toEqual([]);
    expect((await pageFits(page)).h).toBeLessThanOrEqual(0);
    await page.keyboard.press('Escape');
    await page.getByTestId('record').click();
    await dragBy(page, 's1-1', 60, 20);
    await dragBy(page, 's2-1', 60, 20);
    expect(await clippedIn(page, '#root')).toEqual([]);
    expect((await pageFits(page)).h).toBeLessThanOrEqual(0);
    await page.getByTestId('stop').click();
    expect(await clippedIn(page, '#root')).toEqual([]);
    expect((await pageFits(page)).h).toBeLessThanOrEqual(0);
  });
}

for (const lang of ['ru', 'uk'] as const) {
  test(`AC1.4 ${lang}: the caption of a GIF made in this language draws its generated Cyrillic title`, async ({ page }, info) => {
    test.setTimeout(90_000);
    await page.goto('/');
    await open(page);
    await pick(page, lang).click();
    await expect(page.locator('html')).toHaveAttribute('lang', lang);
    await page.keyboard.press('Escape');
    await page.getByTestId('record').click();
    await dragBy(page, 's1-1', 80, 20);
    await page.getByTestId('stop').click();
    await expect(page.getByTestId('step-list')).toContainText(lang === 'ru' ? 'Движется: Игрок 2, сторона 1' : 'Рухається: Гравець 2, сторона 1');
    await page.getByTestId('gif-button').click();
    const [download] = await Promise.all([page.waitForEvent('download'), page.getByTestId('gif-save').click({ timeout: 60_000 })]);
    const path = info.outputPath(`${lang}.gif`);
    await download.saveAs(path);
    const rd = new GifReader(await readFile(path));
    const canvas = new Uint8Array(640 * 378 * 4);
    rd.decodeAndBlitFrameRGBA(rd.numFrames() - 1, canvas);
    let dark = 0;
    for (let y = 325; y < 350; y++) for (let x = 0; x < 300; x++) if (canvas[(y * 640 + x) * 4]! < 100) dark++;
    expect(dark).toBeGreaterThan(150); // the same threshold as the Cyrillic golden of AC-S035-12
  });
}
