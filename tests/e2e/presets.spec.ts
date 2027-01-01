import type { Page } from '@playwright/test';
import { config } from '@/core/config';
import { PRESETS, presetById, presetLayout, type BuiltinPresetId } from '@/core/presets';
import type { PieceId } from '@/core/types';
import { boardFraction, dragBy, expect, test } from './fixtures';
import { animationsDone } from './positionsHelpers';

const NAMES: Record<BuiltinPresetId, string> = {
  corner: 'Corner', out: 'Out', startAttack: 'Start attack', startDefence: 'Start defence', attack5: 'Attack 5 with GK', defence5: 'Defence against 5',
};

/** Fraction of the drawn board a canonical point maps to: Full is landscape or, on a tall board, rotated goal-up; Half has the goal at the top. */
function expected(view: 'full' | 'half', x: number, y: number, portrait = false): { fx: number; fy: number } {
  if (view === 'half') return { fx: (y + 120) / 2240, fy: (4160 - x) / 2240 };
  return portrait ? { fx: (y + 200) / 2400, fy: (4200 - x) / 4400 } : { fx: (x + 200) / 4400, fy: (y + 200) / 2400 };
}

async function expectPreset(page: Page, id: BuiltinPresetId, mirrored = false, except: readonly PieceId[] = []): Promise<void> {
  const p = presetById(id);
  const l = presetLayout(p, mirrored);
  const view = await page.getByTestId('board').getAttribute('data-view');
  expect(view).toBe(p.view);
  const box = (await page.getByTestId('board').boundingBox())!;
  const portrait = box.height > box.width;
  for (const piece of (Object.keys(l) as PieceId[]).filter((k) => !except.includes(k))) {
    const want = expected(p.view, l[piece].x, l[piece].y, portrait);
    await expect
      .poll(async () => {
        const got = await boardFraction(page, piece);
        return Math.max(Math.abs(got.fx - want.fx), Math.abs(got.fy - want.fy));
      }, { message: `${id} ${piece}` })
      .toBeLessThan(0.005); // within 0.5% of the court (AC-S109-2)
  }
}

const card = (page: Page, id: BuiltinPresetId) => page.getByTestId(`preset-${id}`);

test.describe('desktop 1280x720: persistent right panel', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/');
    await expect(page.getByTestId('board')).toBeVisible();
  });

  test('AC-S109-1/7 the panel is open by default, lists the six presets with their court pills and sits right of the board (STORY-149: was left)', async ({ page }) => {
    const panelEl = page.getByTestId('positions-panel');
    await expect(panelEl).toBeVisible();
    await expect(page.getByTestId('positions')).toHaveAttribute('aria-expanded', 'true');
    await expect(page.getByTestId('preset-list').getByRole('button')).toHaveCount(6);
    for (const p of PRESETS) {
      await expect(card(page, p.id)).toContainText(NAMES[p.id]);
      await expect(card(page, p.id)).toContainText(p.view === 'half' ? 'Half court' : 'Full court');
    }
    const r = await panelEl.boundingBox();
    const b = await page.getByTestId('board').boundingBox();
    expect(r!.width).toBeCloseTo(300, 0);
    expect(r!.x).toBeGreaterThanOrEqual(b!.x + b!.width);
    // The button collapses and reopens it, and the board refits.
    await page.getByTestId('positions').click();
    await expect(panelEl).toHaveCount(0);
    await expect(page.getByTestId('positions')).toHaveAttribute('aria-expanded', 'false');
    await page.getByTestId('positions').click();
    await expect(panelEl).toBeVisible();
    await page.getByTestId('positions-close').click();
    await expect(panelEl).toHaveCount(0);
    await expect(page.getByTestId('positions')).toBeFocused();
  });

  test('AC-S109-2/4 a one-tap preset puts the pieces on its layout; the snackbar Undo restores the previous positions', async ({ page }) => {
    await dragBy(page, 's1-1', 60, 20);
    const before = await boardFraction(page, 's1-1');
    await card(page, 'startAttack').click();
    await expectPreset(page, 'startAttack');
    await expect(page.getByRole('alertdialog')).toHaveCount(0); // no confirmation
    await expect(page.getByTestId('preset-snackbar')).toContainText('Preset applied.');
    await page.getByTestId('preset-undo').click();
    await expect(page.getByTestId('preset-snackbar')).toHaveCount(0);
    await expect
      .poll(async () => {
        const now = await boardFraction(page, 's1-1');
        return Math.hypot(now.fx - before.fx, now.fy - before.fy);
      })
      .toBeLessThan(0.002);
  });

  test('AC-S109-3 a preset of the other court switches the court and one Undo goes back', async ({ page }) => {
    await expect(page.getByTestId('board')).toHaveAttribute('data-view', 'full');
    await card(page, 'corner').click();
    await expectPreset(page, 'corner');
    await page.getByTestId('preset-undo').click();
    await expect(page.getByTestId('board')).toHaveAttribute('data-view', 'full');
    const gk = await boardFraction(page, 's1-gk');
    const home = expected('full', 120, 1000);
    expect(Math.abs(gk.fx - home.fx)).toBeLessThan(0.005);
  });

  test('Corner: the taker stands behind the ball in the margin, inside the drawn board, for Left and Right', async ({ page }) => {
    for (const mirrored of [false, true]) {
      await page.getByRole('radio', { name: mirrored ? 'Right' : 'Left' }).click();
      await card(page, 'corner').click();
      await expectPreset(page, 'corner', mirrored);
      const taker = await boardFraction(page, 's1-4');
      const ball = await boardFraction(page, 'ball');
      expect(taker.fx).toBeGreaterThan(0);
      expect(taker.fx).toBeLessThan(1);
      expect(taker.fy).toBeGreaterThan(0);
      // Behind the ball: past the goal line (higher on the screen, the goal is at the top) and past the corner on its side.
      expect(taker.fy).toBeLessThan(ball.fy);
      expect(mirrored ? taker.fx > ball.fx : taker.fx < ball.fx).toBe(true);
    }
  });

  test('AC-S109-4/5 the preset survives a reload; Full positions stay after a Half preset; nothing is recorded', async ({ page }) => {
    await card(page, 'startDefence').click();
    await expectPreset(page, 'startDefence');
    await card(page, 'attack5').click();
    await expectPreset(page, 'attack5');
    await card(page, 'defence5').click();
    await expectPreset(page, 'defence5');
    await expect(page.getByTestId('step-list')).toHaveCount(0);
    await page.reload();
    await expect(page.getByTestId('board')).toBeVisible();
    await expectPreset(page, 'defence5');
  });

  test('AC-S112-1/2 Left and Right mirror Corner and Out; arrows change the choice; Undo restores', async ({ page }) => {
    const left = page.getByRole('radio', { name: 'Left' });
    const right = page.getByRole('radio', { name: 'Right' });
    await expect(left).toHaveAttribute('aria-checked', 'true');
    await left.focus();
    await page.keyboard.press('ArrowRight');
    await expect(right).toHaveAttribute('aria-checked', 'true');
    await expect(right).toBeFocused();
    await card(page, 'corner').click();
    await expectPreset(page, 'corner', true);
    await page.getByTestId('preset-undo').click();
    await expect(page.getByTestId('board')).toHaveAttribute('data-view', 'full');
    await page.keyboard.press('Tab'); // leave the group, then come back: the selected radio is the one in the tab order
    await card(page, 'out').click();
    await expectPreset(page, 'out', true);
    await card(page, 'startAttack').click(); // not mirrorable: always the same layout
    await expectPreset(page, 'startAttack');
  });

  test('keyboard: a card applies with Enter and the snackbar Undo is reachable', async ({ page }) => {
    await card(page, 'startAttack').focus();
    await page.keyboard.press('Enter');
    await expectPreset(page, 'startAttack');
    await expect(page.getByTestId('preset-undo')).toBeVisible();
    await page.getByTestId('preset-undo').focus();
    await page.keyboard.press('Enter');
    await expect(page.getByTestId('preset-snackbar')).toHaveCount(0);
  });

  test('AC-S111-1/2/3 recording: the panel stays; a preset before the first step is the first frame; the first step swaps the step list into its place and the picker is closed until Undo (STORY-149 AC 4)', async ({ page }) => {
    await page.getByTestId('record').click();
    await expect(page.getByTestId('positions-panel')).toBeVisible(); // recording start keeps the panel in the one right slot (STORY-149; it used to collapse the panel)
    await expect(page.getByTestId('step-panel')).toHaveCount(0);
    await expect(page.getByTestId('positions-locked')).toHaveCount(0);

    // The other court is shown but disabled, and says why.
    await expect(card(page, 'corner')).toHaveAttribute('aria-disabled', 'true');
    await expect(card(page, 'corner')).toContainText('Stop recording to use');
    await card(page, 'corner').click({ force: true }); // aria-disabled, not removed: a tap explains itself
    await expect(page.getByTestId('toast')).toHaveText('Stop recording to use');
    await expect(page.getByTestId('board')).toHaveAttribute('data-view', 'full');

    await card(page, 'startAttack').click();
    await expectPreset(page, 'startAttack');
    await expect(page.getByTestId('step-count')).toHaveText('No steps yet'); // no step created

    await dragBy(page, 's1-1', 80, 20);
    await expect(page.getByTestId('step-count')).toHaveText('1 step');
    // The step list took the panel's place (the picker, and with it the locked line and the locked cards, is not on screen any more); the button says why it is closed.
    await expect(page.getByTestId('positions-panel')).toHaveCount(0);
    await expect(page.getByTestId('step-panel')).toBeVisible();
    await expect(page.getByTestId('positions')).toBeDisabled();
    await expect(page.getByTestId('positions')).toHaveAttribute('title', 'Presets can only be used before the first step');
    await page.getByTestId('positions').click({ force: true }); // aria-disabled, not removed: a press explains itself
    await expect(page.getByTestId('toast')).toHaveText('Presets can only be used before the first step'); // the same words as the button's title
    await expect(page.getByTestId('positions-panel')).toHaveCount(0);
    await expectPreset(page, 'startAttack', false, ['s1-1']); // unchanged apart from the piece that was moved

    await page.getByTestId('undo').click(); // removes the first step: the panel comes back in the same place
    await expect(page.getByTestId('step-count')).toHaveText('No steps yet');
    await expect(page.getByTestId('positions-panel')).toBeVisible();
    await expect(page.getByTestId('positions-locked')).toHaveCount(0);
    await expect(page.getByTestId('positions')).toBeEnabled();
    await card(page, 'startDefence').click();
    await expectPreset(page, 'startDefence');

    // Stop is refused with zero steps; after a step and Stop the menu is hidden in review.
    await dragBy(page, 's1-1', 80, 20);
    await page.getByTestId('stop').click();
    await expect(page.getByTestId('positions-panel')).toHaveCount(0);
    await expect(page.getByTestId('positions')).toBeDisabled();
    await page.getByTestId('discard').click();
    await page.getByRole('button', { name: 'Discard', exact: true }).click();
    await expect(page.getByTestId('positions-panel')).toBeVisible(); // leaving the recording restores the panel
  });

  test('AC-S111-1 playback frame 0 of the recording is the preset', async ({ page }) => {
    await page.getByTestId('record').click();
    await card(page, 'startAttack').click(); // the panel stays open while recording starts (STORY-149)
    await dragBy(page, 's1-1', 80, 20);
    await page.getByTestId('stop').click();
    await page.getByTestId('play').click();
    await page.getByTestId('play-toggle').click();
    await page.getByRole('slider', { name: 'Playback position' }).fill('0');
    const l = presetById('startAttack').layout['s2-gk'];
    const want = expected('full', l.x, l.y);
    await expect
      .poll(async () => {
        const got = await boardFraction(page, 's2-gk');
        return Math.abs(got.fx - want.fx);
      })
      .toBeLessThan(0.005);
  });

  test('AC-S109-7 at 1100 px the panel is collapsed by default and the court refits when it opens', async ({ page }) => {
    await page.setViewportSize({ width: 1100, height: 800 });
    await page.reload();
    await expect(page.getByTestId('board')).toBeVisible();
    await expect(page.getByTestId('positions-panel')).toHaveCount(0);
    const wide = (await page.getByTestId('board').boundingBox())!.width;
    await page.getByTestId('positions').click();
    await expect(page.getByTestId('positions-panel')).toBeVisible();
    await expect.poll(async () => (await page.getByTestId('board').boundingBox())!.width).toBeLessThan(wide);
    const r = (await page.getByTestId('positions-panel').boundingBox())!;
    const b = (await page.getByTestId('board').boundingBox())!;
    expect(r.x).toBeGreaterThanOrEqual(b.x + b.width);
  });
});

test.describe('below 1024 px: a modal drawer or sheet', () => {
  test('AC-S109-7 iPad portrait (820x1180): a right drawer with a scrim; Esc closes and focus returns; apply closes it', async ({ page }) => {
    await page.setViewportSize({ width: 820, height: 1180 });
    await page.goto('/');
    await expect(page.getByTestId('board')).toBeVisible();
    await expect(page.getByTestId('positions-panel')).toHaveCount(0);
    const btn = page.getByTestId('positions');
    await btn.click();
    const dlg = page.getByRole('dialog', { name: 'Positions' });
    await expect(dlg).toBeVisible();
    await expect(dlg).toHaveAttribute('aria-modal', 'true');
    await expect(page.getByTestId('positions-close')).toBeFocused();
    await animationsDone(page); // it slides in for 150 ms
    const box = (await dlg.boundingBox())!;
    expect(box.x + box.width).toBe(820); // the right edge (STORY-149: was the left edge, 360 wide)
    expect(box.width).toBeCloseTo(config.layout.positionsDrawerWidth, 0);
    await page.keyboard.press('Escape');
    await expect(dlg).toHaveCount(0);
    await expect(btn).toBeFocused();

    await btn.click();
    await card(page, 'startAttack').click();
    await expect(dlg).toHaveCount(0);
    await expect(btn).toBeFocused();
    await expectPreset(page, 'startAttack');
    await expect(page.getByTestId('preset-snackbar')).toBeVisible();
  });

  test('AC-S109-7 the dialog keeps Tab inside, and a scrim tap closes it', async ({ page }) => {
    await page.setViewportSize({ width: 820, height: 1180 });
    await page.goto('/');
    await page.getByTestId('positions').click();
    await expect(page.getByTestId('positions-close')).toBeFocused();
    for (let i = 0; i < 14; i++) await page.keyboard.press('Tab');
    expect(await page.evaluate(() => !!document.activeElement?.closest('[role="dialog"]'))).toBe(true);
    await page.mouse.click(100, 600); // the scrim, left of the right drawer (it was right of the left drawer)
    await expect(page.getByRole('dialog', { name: 'Positions' })).toHaveCount(0);
  });

  test('AC-S109-7 phone portrait (390x844): a bottom sheet over the full width', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/');
    await expect(page.getByTestId('board')).toBeVisible();
    await page.getByTestId('positions').click();
    const box = (await page.getByRole('dialog', { name: 'Positions' }).boundingBox())!;
    expect(box.x).toBe(0);
    expect(box.width).toBe(390);
    expect(Math.round(box.y + box.height)).toBe(844);
    expect(box.height).toBeLessThanOrEqual(844 * 0.8 + 1);
    // Every target is at least 44 px.
    for (const b of await page.getByRole('dialog', { name: 'Positions' }).getByRole('button').all()) {
      const bb = (await b.boundingBox())!;
      expect(bb.height).toBeGreaterThanOrEqual(43.5);
      expect(bb.width).toBeGreaterThanOrEqual(43.5);
    }
  });

  test('AC-S109-7 phone landscape (844x390): a right drawer', async ({ page }) => {
    await page.setViewportSize({ width: 844, height: 390 });
    await page.goto('/');
    await expect(page.getByTestId('board')).toBeVisible();
    await page.getByTestId('positions').click();
    await expect(page.getByRole('dialog', { name: 'Positions' })).toBeVisible();
    await animationsDone(page);
    const box = (await page.getByRole('dialog', { name: 'Positions' }).boundingBox())!;
    expect(box.x + box.width).toBe(844);
    expect(box.width).toBeCloseTo(config.layout.positionsDrawerWidth, 0);
    expect(box.height).toBeCloseTo(390, 0);
  });

  test('AC-S111-2 with a step the picker explains itself with a toast and stays shut', async ({ page }) => {
    await page.setViewportSize({ width: 820, height: 1180 });
    await page.goto('/');
    await page.getByTestId('record').click();
    await dragBy(page, 's1-1', 60, 20);
    await page.getByTestId('positions').click({ force: true });
    await expect(page.getByTestId('toast')).toHaveText('Presets can only be used before the first step');
    await expect(page.getByRole('dialog', { name: 'Positions' })).toHaveCount(0);
  });
});

test.describe('preset overlaps: the ball never sits on a disc', () => {
  /** Centre distance in px between the ball and a piece, against the touching distance (player radius plus ball radius). */
  async function clearance(page: Page, id: PieceId): Promise<{ dist: number; need: number }> {
    return page.evaluate(({ pieceId, minD, maxD, ratio, ballRatio }) => {
      const b = document.querySelector('[data-testid="board"]')!.getBoundingClientRect();
      const c = (sel: string) => {
        const r = document.querySelector(sel)!.getBoundingClientRect();
        return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
      };
      const d = Math.min(maxD, Math.max(minD, ratio * Math.min(b.width, b.height)));
      const p = c(`[data-piece="${pieceId}"]`);
      const ball = c('[data-piece="ball"]');
      return { dist: Math.hypot(p.x - ball.x, p.y - ball.y), need: d / 2 + (d * ballRatio) / 2 };
    }, { pieceId: id, minD: 36, maxD: 56, ratio: 0.085, ballRatio: 0.6 });
  }

  const CASES: readonly { name: string; id: BuiltinPresetId; piece: PieceId; mirrored?: boolean }[] = [
    { name: 'Out taker', id: 'out', piece: 's1-3' },
    { name: 'Out taker, Right', id: 'out', piece: 's1-3', mirrored: true },
    { name: 'Start attack goalkeeper', id: 'startAttack', piece: 's1-gk' },
    { name: 'Corner taker', id: 'corner', piece: 's1-4' },
    { name: 'Corner taker, Right', id: 'corner', piece: 's1-4', mirrored: true },
    { name: 'Start defence Side 1 pivot', id: 'startDefence', piece: 's1-4' },
    { name: 'Start defence Side 2 pivot', id: 'startDefence', piece: 's2-4' },
  ];

  test('desktop 1280x720: the Out and Corner takers, the Start attack goalkeeper and the Start defence pivots are clear of the ball', async ({ page }) => {
    await page.goto('/');
    await expect(page.getByTestId('board')).toBeVisible();
    for (const c of CASES) {
      await page.getByRole('radio', { name: c.mirrored ? 'Right' : 'Left' }).click();
      await card(page, c.id).click();
      await expectPreset(page, c.id, !!c.mirrored);
      const { dist, need } = await clearance(page, c.piece);
      expect(dist, c.name).toBeGreaterThanOrEqual(need);
    }
  });

  test('phone 360x740: the Out and Corner takers, the Start attack goalkeeper and the Start defence pivots are clear of the ball', async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 740 });
    await page.goto('/');
    await expect(page.getByTestId('board')).toBeVisible();
    for (const c of CASES) {
      await page.getByTestId('positions').click();
      await page.getByRole('radio', { name: c.mirrored ? 'Right' : 'Left' }).click();
      await card(page, c.id).click();
      await expectPreset(page, c.id, !!c.mirrored);
      const { dist, need } = await clearance(page, c.piece);
      expect(dist, c.name).toBeGreaterThanOrEqual(need);
    }
  });
});
