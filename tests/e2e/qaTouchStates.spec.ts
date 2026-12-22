import { dragBy, expect, pageFits, smallTargets, test } from './fixtures';

/** QA pass 3 (22.12.2026): AC-S117-1 in the states touch.spec.ts does not enter (sheet open with its editor, snackbars, GIF dialog, Settings on a phone). */
for (const [w, h] of [[390, 844], [360, 640], [844, 390], [820, 1180], [1180, 820]] as const) {
  test(`AC-S117-1 ${w}x${h}: targets of 44 px with the step editor open, a preset snackbar, Settings, Positions and the GIF dialog`, async ({ page }) => {
    page.on('dialog', (d) => void d.accept());
    await page.setViewportSize({ width: w, height: h });
    await page.goto('/');
    await expect(page.getByTestId('board')).toBeVisible();
    const scan = async (name: string) => {
      expect(await smallTargets(page), name).toEqual([]);
      expect((await pageFits(page)).h, `${name}: sideways scroll`).toBeLessThanOrEqual(0);
    };
    // Preset snackbar (the rail is open by default from 1280 px, a collapsed rail or a sheet below that).
    await page.getByTestId('positions').click();
    await scan('positions menu');
    await page.getByTestId('preset-startAttack').click();
    await expect(page.getByTestId('preset-snackbar')).toBeVisible();
    await scan('preset snackbar');
    await page.getByTestId('record').click();
    await dragBy(page, 's1-1', 60, 20);
    await dragBy(page, 's2-1', -60, 20);
    if (w < 600 && h > 600) await page.getByTestId('sheet-handle').click();
    await scan('recording with the step editor');
    await page.getByTestId('open-settings').click();
    await scan('settings');
    await page.keyboard.press('Escape');
    await page.getByTestId('stop').click();
    await scan('review');
    await page.getByTestId('gif-button').click();
    await expect(page.getByRole('dialog').first()).toBeVisible();
    await scan('GIF dialog');
  });
}

/** AC-S085-1: +40% text (letter spacing as a stand-in) in the states a11y.spec.ts does not enter. */
for (const w of [360, 320]) {
  test(`AC-S085-1 +40% text at ${w} px in the Positions sheet, the preset snackbar, the step editor and the GIF dialog: no sideways scroll, nothing spills out`, async ({ page }) => {
    await page.setViewportSize({ width: w, height: 700 });
    await page.goto('/');
    await page.addStyleTag({ content: '* { letter-spacing: 0.2em !important; }' });
    const check = async (name: string) => {
      expect((await pageFits(page)).h, `${name}: sideways scroll`).toBeLessThanOrEqual(0);
      const spill = await page.evaluate(() =>
        [...document.querySelectorAll<HTMLElement>('button, .count, .note, .warn, h2, h3, .preset-name, .preset-idea, .preset-pill, .preset-reason, .snackbar span, label span, small')]
          .filter((e) => !e.closest('.step-name') && !e.closest('[inert]') && e.getBoundingClientRect().width > 2)
          .filter((e) => e.scrollWidth > e.clientWidth + 1)
          .map((e) => `${e.tagName} ${(e.textContent ?? '').trim().slice(0, 24)}`),
      );
      expect(spill, name).toEqual([]);
      // Nothing may extend outside the screen to the right.
      const out = await page.evaluate((vw) => [...document.querySelectorAll<HTMLElement>('button, .snackbar, .preset-card, input, textarea')].filter((e) => !e.closest('[inert]') && e.getBoundingClientRect().width > 0 && e.getBoundingClientRect().right > vw + 1).map((e) => `${e.tagName} ${(e.textContent ?? '').trim().slice(0, 20)}`), w);
      expect(out, `${name}: outside the screen`).toEqual([]);
    };
    await page.getByTestId('positions').click();
    await check('positions sheet');
    await page.getByTestId('preset-startAttack').click();
    await check('preset snackbar');
    await page.getByTestId('record').click();
    await dragBy(page, 's1-1', 40, 20);
    await check('recording');
    if (w < 600) await page.getByTestId('sheet-handle').click();
    await check('step editor open');
    await page.getByTestId('stop').click();
    await page.getByTestId('gif-button').click();
    await expect(page.getByRole('dialog').first()).toBeVisible();
    await check('GIF dialog');
  });
}
