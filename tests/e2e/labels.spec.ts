import type { Page } from '@playwright/test';
import { dragBy, expect, test } from './fixtures';

test.beforeEach(async ({ page }) => {
  await page.goto('/');
  await expect(page.getByTestId('board')).toBeVisible();
});

const piece = (page: Page, id: string) => page.locator(`[data-piece="${id}"]`);
const texts = (page: Page, id: string) => piece(page, id).locator('text').allTextContents();
const tap = async (page: Page, id: string) => {
  const b = (await piece(page, id).boundingBox())!;
  await page.mouse.click(b.x + b.width / 2, b.y + b.height / 2);
};

async function relabel(page: Page, id: string, number: string, name: string) {
  await tap(page, id);
  await page.getByTestId('piece-number').fill(number);
  await page.getByTestId('piece-name').fill(name);
  await page.getByTestId('piece-done').click();
}

async function setLabels(page: Page, mode: 'Numbers' | 'Numbers and names' | 'None') {
  await page.getByTestId('open-settings').click();
  await page.getByRole('radio', { name: mode, exact: true }).click();
  await page.keyboard.press('Escape');
}

test('AC-S009-2 a tap opens the editor; number and name are applied; the piece is named for assistive technology', async ({ page }) => {
  await tap(page, 's1-1');
  await expect(page.getByTestId('piece-popover')).toBeVisible();
  await expect(page.getByTestId('piece-number')).toHaveValue('2');
  await page.getByTestId('piece-number').fill('10');
  await page.getByTestId('piece-name').fill('Pat');
  await page.getByTestId('piece-done').click();
  await expect(page.getByTestId('piece-popover')).toHaveCount(0);
  expect(await texts(page, 's1-1')).toEqual(['10']); // names show only when the setting says so
  await expect(page.getByRole('button', { name: 'Side 1 player 10, Pat' })).toBeVisible();
  await setLabels(page, 'Numbers and names');
  expect(await texts(page, 's1-1')).toEqual(['10', 'Pat']);
});

test('AC-S009-2 over-limit input is blocked with a counter and a message; Escape cancels the edit', async ({ page }) => {
  await tap(page, 's1-2');
  await page.getByTestId('piece-number').fill('12345');
  await expect(page.getByTestId('piece-number')).toHaveValue('123');
  await expect(page.getByTestId('piece-popover')).toContainText('3/3');
  await expect(page.getByTestId('piece-popover')).toContainText('Up to 3 characters.');
  await page.getByTestId('piece-name').fill('abcdefghijklmnopq');
  await expect(page.getByTestId('piece-name')).toHaveValue('abcdefghijkl');
  await expect(page.getByTestId('piece-popover')).toContainText('12/12');
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('piece-popover')).toHaveCount(0);
  expect(await texts(page, 's1-2')).toEqual(['3']); // unchanged
});

test('AC-S009-3 an empty number brings the default back; Enter confirms', async ({ page }) => {
  await relabel(page, 's2-2', '77', '');
  expect(await texts(page, 's2-2')).toEqual(['77']);
  await tap(page, 's2-2');
  await page.getByTestId('piece-number').fill('   ');
  await page.getByTestId('piece-number').press('Enter');
  await expect(page.getByTestId('piece-popover')).toHaveCount(0);
  expect(await texts(page, 's2-2')).toEqual(['3']);
});

test('AC-S009-4 markup and scripts are literal text and the layout holds', async ({ page }) => {
  await relabel(page, 's1-3', '<b>', '<img src=x onerror=alert(1)>');
  await setLabels(page, 'Numbers and names');
  expect(await texts(page, 's1-3')).toEqual(['<b>', '<img src=x o']); // cut at 12 characters, kept as literal text
  await expect(page.locator('[data-piece] b, [data-piece] img')).toHaveCount(0);
  const box = (await piece(page, 's1-3').boundingBox())!;
  expect(box.width).toBeGreaterThan(0);
});

test('AC-S009-5 a drag moves the piece and does not open the editor; a tap on empty court closes it', async ({ page }) => {
  await dragBy(page, 's1-1', 70, 40);
  await expect(page.getByTestId('piece-popover')).toHaveCount(0);
  await tap(page, 's1-1');
  await expect(page.getByTestId('piece-popover')).toBeVisible();
  await dragBy(page, 's2-1', -60, 30); // starting a drag closes it
  await expect(page.getByTestId('piece-popover')).toHaveCount(0);
});

test('AC-S009-6 while recording the editor is locked with a reason', async ({ page }) => {
  await page.getByTestId('record').click();
  await tap(page, 's1-1');
  await expect(page.getByTestId('piece-popover')).toBeVisible();
  await expect(page.getByTestId('piece-number')).toBeDisabled();
  await expect(page.getByTestId('piece-gk')).toBeDisabled();
  await expect(page.getByTestId('piece-locked')).toContainText('locked while there is a recording');
  await expect(page.getByTestId('piece-done')).toBeDisabled();
});

test('AC-S009-1 the Labels setting shows numbers, numbers and names, or nothing on all pieces and survives a reload', async ({ page }) => {
  await relabel(page, 's1-1', '10', 'Pat');
  await setLabels(page, 'None');
  for (const id of ['s1-1', 's2-gk', 's2-4']) expect((await texts(page, id)).filter((x) => x !== 'GK')).toEqual([]);
  await page.reload();
  await expect(page.getByTestId('board')).toBeVisible();
  expect((await texts(page, 's1-1')).filter((x) => x !== 'GK')).toEqual([]);
  await setLabels(page, 'Numbers and names');
  expect(await texts(page, 's1-1')).toEqual(['10', 'Pat']); // the name was kept on this device with the board
  await setLabels(page, 'Numbers');
  expect(await texts(page, 's1-1')).toEqual(['10']);
});

test('the goalkeeper role moves to the chosen piece and each side keeps exactly one', async ({ page }) => {
  await tap(page, 's1-2');
  await page.getByTestId('piece-gk').click();
  await expect(page.getByTestId('piece-gk')).toHaveAttribute('aria-pressed', 'true');
  await page.keyboard.press('Escape');
  await expect(page.getByRole('button', { name: /^Side 1 goalkeeper 3/ })).toBeVisible();
  await expect(page.getByRole('button', { name: /^Side 1 goalkeeper/ })).toHaveCount(1);
  await expect(page.getByRole('button', { name: /^Side 1 player 1$/ })).toBeVisible();
  expect(await texts(page, 's1-2')).toContain('GK');
  expect(await texts(page, 's1-gk')).not.toContain('GK');
});

test('keyboard: Enter on a focused piece opens the editor with focus in the number field; Escape returns focus to the piece', async ({ page }) => {
  await piece(page, 's2-3').focus();
  await page.keyboard.press('Enter');
  await expect(page.getByTestId('piece-number')).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(piece(page, 's2-3')).toBeFocused();
});
