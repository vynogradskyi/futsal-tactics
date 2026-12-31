import type { Page } from '@playwright/test';
import { dragBy, expect, test } from './fixtures';

test.beforeEach(async ({ page }) => {
  page.on('dialog', (d) => void d.accept());
  await page.goto('/');
  await expect(page.getByTestId('board')).toBeVisible();
});

const settings = (page: Page) => page.getByTestId('settings');

test('AC-S013-1 Settings opens from the gear, closes with Esc and with an outside tap, focus goes in and back', async ({ page }) => {
  const gear = page.getByTestId('open-settings');
  await gear.click();
  await expect(settings(page)).toBeVisible();
  await expect(page.locator('[data-close-settings]')).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(settings(page)).toHaveCount(0);
  await expect(gear).toBeFocused();
  await gear.click();
  await page.locator('.scrim').click({ position: { x: 5, y: 5 } });
  await expect(settings(page)).toHaveCount(0);
});

test('AC-S013-1 Settings is reachable during recording and playback', async ({ page }) => {
  const gear = page.getByTestId('open-settings');
  await page.getByTestId('record').click();
  await gear.click();
  await expect(settings(page)).toBeVisible();
  await page.keyboard.press('Escape');
  await dragBy(page, 's1-1', 80, 20);
  await page.getByTestId('stop').click();
  await page.getByTestId('play').click();
  await gear.click();
  await expect(settings(page)).toBeVisible();
  await page.keyboard.press('Escape');
});

test('AC-S013-2 Settings lists colours, ball line, labels, theme and piece style', async ({ page }) => {
  await page.getByTestId('open-settings').click();
  const s = settings(page);
  for (const name of ['Colours', 'Labels', 'Board theme', 'Piece style']) await expect(s.getByRole('heading', { name })).toBeVisible();
  await expect(s.getByTestId('ball-line')).toContainText('Ball:');
  for (const name of ['Side 1', 'Side 2', 'Goalkeeper colour']) await expect(s.getByRole('heading', { name })).toBeVisible();
});

test('AC-S019-1 Discs is the only piece style, Photos and Stickers are absent from the DOM', async ({ page }) => {
  await page.getByTestId('open-settings').click();
  const group = settings(page).getByRole('radiogroup', { name: 'Piece style' });
  await expect(group.getByRole('radio')).toHaveCount(1);
  await expect(group.getByRole('radio', { name: 'Discs' })).toHaveAttribute('aria-checked', 'true');
  const html = await page.content();
  expect(html).not.toMatch(/Photos|Stickers/);
});

test('AC-S019-2 piece style is a viewer setting kept outside the board snapshot', async ({ page }) => {
  await page.getByTestId('open-settings').click();
  await page.keyboard.press('Escape');
  const stored = await page.evaluate(() => ({ board: localStorage.getItem('futsal.board') ?? '', settings: localStorage.getItem('futsal.settings') ?? '' }));
  expect(stored.board).not.toMatch(/pieceStyle|discs/i);
});

test('AC-S013-3 no theme, colour or ball control exists outside Settings, in every mode', async ({ page }) => {
  const scan = async () => {
    expect(await page.locator('[role="radio"][data-theme], .swatch-btn, .theme-card, .ball-check').count()).toBe(0);
    expect(await page.getByRole('button', { name: /theme|colour|color|ball colour/i }).count()).toBe(0);
  };
  await scan();
  await page.getByTestId('record').click();
  await scan();
  await dragBy(page, 's1-1', 80, 20);
  await page.getByTestId('stop').click();
  await scan();
  await page.getByTestId('play').click();
  await scan();
});

test('AC-S013-5 while recording the colour section is locked with the reason and the theme stays available', async ({ page }) => {
  await page.getByTestId('record').click();
  await page.getByTestId('open-settings').click();
  await expect(page.getByTestId('colors-locked')).toBeVisible();
  const blue = page.getByRole('radiogroup', { name: 'Board theme' }).getByRole('radio', { name: /Blue/ });
  await blue.click();
  await expect(blue).toHaveAttribute('aria-checked', 'true');
});

for (const [w, h, name] of [[320, 568, '320'], [360, 640, '360'], [390, 844, '390'], [844, 390, 'landscape'], [1280, 720, 'desktop']] as const) {
  test(`AC-S013-6 Settings fits and scrolls at ${name}`, async ({ page }) => {
    await page.setViewportSize({ width: w, height: h });
    await page.getByTestId('open-settings').click();
    const box = (await settings(page).boundingBox())!;
    expect(box.x).toBeGreaterThanOrEqual(-0.5);
    expect(box.y).toBeGreaterThanOrEqual(-0.5);
    expect(box.x + box.width).toBeLessThanOrEqual(w + 0.5);
    expect(box.y + box.height).toBeLessThanOrEqual(h + 0.5);
    // STORY-153: in portrait below 1024 the groups scroll inside the sheet's body (the title row is pinned); elsewhere the panel scrolls as a whole.
    const scroller = page.getByTestId(w < 1024 && h > w ? 'settings-body' : 'settings');
    const scrolls = await scroller.evaluate((el) => el.scrollHeight > el.clientHeight);
    if (scrolls) {
      await scroller.evaluate((el) => el.scrollTo(0, el.scrollHeight));
      await expect(page.getByTestId('device-note')).toBeInViewport();
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
  });
}

test('AC-S013-1 on a portrait phone Settings is a bottom sheet, on desktop a right panel', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByTestId('open-settings').click();
  let box = (await settings(page).boundingBox())!;
  expect(Math.abs(box.y + box.height - 844)).toBeLessThan(1);
  expect(box.width).toBeGreaterThan(380);
  await page.keyboard.press('Escape');
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.getByTestId('open-settings').click();
  box = (await settings(page).boundingBox())!;
  expect(Math.abs(box.x + box.width - 1280)).toBeLessThan(1);
  expect(box.width).toBeLessThanOrEqual(400);
});

test('AC-S030-1 leaving a recording asks: Keep recording keeps it, Discard drops it', async ({ page }) => {
  await page.getByTestId('record').click();
  await dragBy(page, 's1-1', 80, 20);
  await page.getByTestId('stop').click();
  await page.getByTestId('record').click(); // a finished recording exists: confirm first
  const dialog = page.getByRole('alertdialog');
  await expect(dialog).toContainText('1 step');
  await dialog.getByRole('button', { name: 'Keep recording' }).click();
  await expect(page.getByTestId('step-count')).toHaveText('1 step');
  await page.getByTestId('discard').click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Keep recording' }).click();
  await expect(page.getByTestId('step-count')).toHaveText('1 step');
  await page.getByTestId('discard').click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Discard', exact: true }).click();
  await expect(page.getByTestId('step-count')).toHaveCount(0);
});

test('AC-S030-2/3 after the page is left and reopened the recording is back, both views kept', async ({ page }) => {
  await page.getByTestId('record').click();
  await dragBy(page, 's1-1', 80, 20);
  await page.goto('about:blank');
  await page.goBack(); // browser Back to the board
  await expect(page.getByTestId('rec-indicator')).toBeVisible();
  await expect(page.getByTestId('step-count')).toHaveText('1 step');
});

test('AC-S033-1 the playback caption shows the title and the description of the current step', async ({ page }) => {
  await page.getByTestId('record').click();
  await dragBy(page, 's1-1', 90, 20);
  await page.getByTestId('step-title').fill('Press high');
  await page.locator('.step-editor textarea').fill('Side 1 closes the passing lane.');
  await dragBy(page, 's2-1', -90, 20);
  await page.getByTestId('stop').click();
  await page.getByTestId('play').click();
  await page.getByRole('button', { name: 'Pause' }).click();
  const title = page.getByTestId('play-caption-title');
  await expect(title).toHaveText('Start position');
  await page.getByRole('button', { name: 'Next step' }).click();
  await expect(title).toHaveText('Press high');
  await expect(page.getByTestId('play-caption-text')).toHaveText('Side 1 closes the passing lane.');
  await page.getByRole('button', { name: 'Next step' }).click();
  await expect(title).toHaveText(/^Side 2 player \d+ moves$/); // no title typed: the generated one (STORY-028)
  await expect(page.getByTestId('play-caption-text')).toHaveCount(0);
  await page.getByRole('button', { name: 'Previous step' }).click();
  await expect(title).toHaveText('Press high');
});

test('AC-S033-1 a long description keeps four lines and scrolls inside the caption', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByTestId('record').click();
  await dragBy(page, 's1-1', 90, 20);
  await page.getByTestId('sheet-handle').click(); // on a phone the step editor is in the expanded sheet
  await page.locator('.step-editor textarea').fill(Array.from({ length: 40 }, (_, i) => `wordsmith${i + 1}`).join(' '));
  await page.getByTestId('stop').click();
  await page.getByTestId('play').click();
  await page.getByRole('button', { name: 'Pause' }).click();
  await page.getByRole('button', { name: 'Next step' }).click();
  const text = page.getByTestId('play-caption-text');
  const m = await text.evaluate((el) => ({ h: el.clientHeight, sh: el.scrollHeight, lh: parseFloat(getComputedStyle(el).lineHeight) }));
  expect(m.sh).toBeGreaterThan(m.h);
  expect(m.h).toBeLessThanOrEqual(m.lh * 4 + 1);
});

test('AC-S033-2 playback controls work from the keyboard and are at least 44 px', async ({ page }) => {
  await page.getByTestId('record').click();
  await dragBy(page, 's1-1', 90, 20);
  await page.getByTestId('stop').click();
  await page.getByTestId('play').click();
  const controls = page.getByRole('group', { name: 'Playback controls' });
  for (const el of await controls.locator('button, input[type="range"]').all()) {
    const b = (await el.boundingBox())!;
    expect(b.height).toBeGreaterThanOrEqual(43.5);
    expect(b.width).toBeGreaterThanOrEqual(43.5);
  }
  const next = controls.getByRole('button', { name: 'Next step' });
  await next.focus();
  await page.keyboard.press('Enter');
  await expect(page.getByTestId('play-caption-title')).toHaveText(/^Side 1 player \d+ moves$/);
  const slider = controls.getByRole('slider', { name: 'Playback position' });
  await slider.focus();
  await page.keyboard.press('Home');
  await expect(slider).toHaveValue('0');
});
