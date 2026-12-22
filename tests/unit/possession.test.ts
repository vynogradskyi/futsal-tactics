import { describe, expect, it } from 'vitest';
import { enterView, initialBoard } from '@/core/board';
import { config } from '@/core/config';
import { parseStored, serialize } from '@/core/persist';
import { DEFAULT_LAYOUTS } from '@/core/pieces';
import { positionsAt, timeAfterStep, stepWindow } from '@/core/timeline';
import { foldSteps } from '@/core/recording';
import { initialSession, displayedLayout, reduce, type Intent, type SessionState } from '@/core/session';
import type { Layout, Spot } from '@/core/types';
import { createViewport, type Viewport } from '@/core/viewport';
import { drawnLayout, keyBall, playerRadius, releaseGapPx, snapBall } from '@/render/scene/possession';

const phone = createViewport({ view: 'full', areaWidth: 360, areaHeight: 640 });
const desktop = createViewport({ view: 'full', areaWidth: 1100, areaHeight: 600 });
const half = createViewport({ view: 'half', areaWidth: 360, areaHeight: 640 });
const full = DEFAULT_LAYOUTS.full;
const held = (l: Layout, by: 's1-4' | 's2-4' = 's1-4', angle = 0): Layout => ({ ...l, ball: { ...l.ball, hold: { by, angle } } });

/** Gap in px between the drawn ball and the holder's disc. */
const ballRadius = (vp: Viewport) => (playerRadius(vp, 's1-4') * 17.65 * config.piece.ballRatio) / 22.75;
const gap = (vp: Viewport, l: Layout, by: 's1-4' | 's2-4' = 's1-4') => {
  const a = vp.toScreen(drawnLayout(vp, l).ball);
  const b = vp.toScreen(l[by]);
  return Math.hypot(a.x - b.x, a.y - b.y) - playerRadius(vp, by) - ballRadius(vp);
};
/** A screen point for the ball at this gap to the right of a player. */
const beside = (vp: Viewport, l: Layout, px: number) => {
  const c = vp.toScreen(l['s1-4']);
  return { x: c.x + playerRadius(vp, 's1-4') + ballRadius(vp) + px, y: c.y };
};
const run = (s: SessionState, ...intents: Intent[]) => intents.reduce(reduce, s);
const carry: Spot = { x: 2000, y: 1000, hold: { by: 's1-4', angle: 0 } };

describe('possession geometry', () => {
  it('sticks within the attach gap and not beyond it', () => {
    expect(snapBall(phone, full, beside(phone, full, config.possession.attachGapPx - 0.5), null)?.hold?.by).toBe('s1-4');
    expect(snapBall(phone, full, beside(phone, full, config.possession.attachGapPx + 0.5), null)).toBeNull();
  });

  it('lets go only beyond the wider release gap, which is at least the move threshold', () => {
    expect(releaseGapPx(phone)).toBeGreaterThanOrEqual(phone.moveThreshold());
    expect(snapBall(phone, full, beside(phone, full, releaseGapPx(phone) - 0.5), 's1-4')?.hold?.by).toBe('s1-4');
    expect(snapBall(phone, full, beside(phone, full, releaseGapPx(phone) + 0.5), 's1-4')).toBeNull();
  });

  it('gives the ball to the nearest player, the topmost on a tie', () => {
    const l = { ...full, 's2-4': full['s1-4'] };
    const at = beside(phone, l, 0);
    expect(snapBall(phone, l, at, null, undefined, ['s1-4', 's2-4'])?.hold?.by).toBe('s2-4');
    expect(snapBall(phone, l, at, null, undefined, ['s2-4', 's1-4'])?.hold?.by).toBe('s1-4');
  });

  it('draws a held ball touching its holder on phone, desktop and the stretched half court, on every side', () => {
    for (const vp of [phone, desktop, half]) {
      const base = vp === half ? DEFAULT_LAYOUTS.half : full;
      for (const angle of [0, 45, 90, 200, 315]) expect(gap(vp, held(base, 's1-4', angle))).toBeCloseTo(0, 5);
    }
  });

  it('keeps the side the ball arrived from', () => {
    const c = phone.toScreen(full['s1-4']);
    const spot = snapBall(phone, full, { x: c.x, y: c.y + playerRadius(phone, 's1-4') + ballRadius(phone) }, null)!;
    const b = phone.toScreen(spot);
    expect(b.x).toBeCloseTo(c.x, 0);
    expect(b.y).toBeGreaterThan(c.y);
  });

  it('an arrow key releases a held ball beyond the release gap', () => {
    const spot = keyBall(phone, held(full), { x: 1, y: 0 }, 5);
    expect(spot.hold).toBeUndefined();
    const b = phone.toScreen(spot);
    const c = phone.toScreen(full['s1-4']);
    expect(Math.hypot(b.x - c.x, b.y - c.y) - playerRadius(phone, 's1-4') - ballRadius(phone)).toBeGreaterThan(releaseGapPx(phone));
  });
});

describe('possession in a session', () => {
  it('a run with the ball is one step with one action; Undo brings both back', () => {
    const s = run(initialSession(), { type: 'move', id: 'ball', to: carry }, { type: 'startRecording' }, { type: 'move', id: 's1-4', to: { x: 3000, y: 500 } });
    const steps = foldSteps(s.rec!);
    expect(steps).toHaveLength(1);
    expect(steps[0]!.actions).toEqual([{ pieceId: 's1-4', to: { x: 3000, y: 500 } }]);
    expect(displayedLayout(s).ball.hold?.by).toBe('s1-4');
    expect(gap(phone, displayedLayout(s))).toBeCloseTo(0, 5);
    const u = run(s, { type: 'undo' });
    expect(displayedLayout(u)['s1-4']).toEqual(full['s1-4']);
    expect(gap(phone, displayedLayout(u))).toBeCloseTo(0, 5);
  });

  it('dropping the ball back on the same holder and side records nothing', () => {
    const s = run(initialSession(), { type: 'move', id: 'ball', to: carry }, { type: 'startRecording' }, { type: 'move', id: 'ball', to: { ...carry, x: 100 } });
    expect(foldSteps(s.rec!)).toHaveLength(0);
  });

  it('playback: the carried ball stays on its holder, and a pass lands where the receiver ends', () => {
    let s = run(initialSession(), { type: 'move', id: 'ball', to: carry }, { type: 'startRecording' }, { type: 'move', id: 's1-4', to: { x: 3000, y: 500 } });
    s = run(s, { type: 'move', id: 'ball', to: { x: 2000, y: 1000, hold: { by: 's2-4', angle: 180 } } }, { type: 'toggleAdd' }, { type: 'move', id: 's2-4', to: { x: 2400, y: 1700 } });
    const steps = foldSteps(s.rec!);
    expect(steps).toHaveLength(2);
    const at = (t: number) => positionsAt(s.rec!.initial, steps, t, (l) => drawnLayout(phone, l));
    const mid = at(stepWindow(0).moveStart + config.playback.moveMs / 2);
    expect(gap(phone, { ...mid, ball: mid.ball })).toBeCloseTo(0, 5);
    const c = phone.toScreen(mid['s1-4']);
    const b = phone.toScreen(mid.ball);
    expect(Math.hypot(b.x - c.x, b.y - c.y)).toBeCloseTo(playerRadius(phone, 's1-4') + ballRadius(phone), 5);
    const end = at(timeAfterStep(1));
    const r = phone.toScreen(end['s2-4']);
    const b2 = phone.toScreen(end.ball);
    expect(Math.hypot(b2.x - r.x, b2.y - r.y)).toBeCloseTo(playerRadius(phone, 's2-4') + ballRadius(phone), 5);
    expect(end.ball.hold).toBeUndefined();
  });

  it('survives a reload, and a broken holder is refused', () => {
    const s = run(initialSession(), { type: 'move', id: 'ball', to: carry }, { type: 'startRecording' }, { type: 'move', id: 'ball', to: { x: 100, y: 100 } });
    const back = parseStored(JSON.stringify(serialize(s)))!;
    expect(back.board.layouts.full.ball.hold).toEqual(carry.hold);
    expect(back.rec).toEqual(s.rec);
    const bad = JSON.parse(JSON.stringify(serialize(s)));
    bad.board.full.ball.hold = { by: 'ball', angle: 0 };
    expect(parseStored(JSON.stringify(bad))).toBeNull();
  });

  it('a held ball stays with its holder on the first entry into Half', () => {
    const b = initialBoard();
    const { board } = enterView({ ...b, layouts: { ...b.layouts, full: held(full) } }, 'half');
    expect(board.layouts.half!.ball.hold?.by).toBe('s1-4');
  });

  it('Reset gives a free ball', () => {
    const s = run(initialSession(), { type: 'move', id: 'ball', to: carry }, { type: 'reset' });
    expect(s.board.layouts.full.ball.hold).toBeUndefined();
  });
});
