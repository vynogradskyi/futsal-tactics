import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { config } from '@/core/config';
import { DEFAULT_LAYOUTS } from '@/core/pieces';
import { initialSession, reduce, viewSwitchable, type Intent, type SessionState } from '@/core/session';
import type { ThemeKey } from '@/core/types';
import { createViewport, pieceDiameter } from '@/core/viewport';
import { paintScene, type Ctx2D } from '@/render/canvas/paintScene';
import { buildScene } from '@/render/scene/buildScene';
import type { Item } from '@/render/scene/types';
import { frameHeight, renderFrame, type GifJob } from '@/gif/frame';

const run = (s: SessionState, ...i: Intent[]) => i.reduce(reduce, s);
const half = (w: number, h: number, theme: ThemeKey = 'wood') =>
  buildScene({ viewport: createViewport({ view: 'half', areaWidth: w, areaHeight: h }), theme, layout: DEFAULT_LAYOUTS.half, gkBadge: 'GK' });

describe('Half court geometry (STORY-006, decision 15 and 16)', () => {
  it('AC-S006-1 the goal is at the top and the court fills the board width while the stretch is within the cap', () => {
    for (const [w, h] of [[1000, 500], [368, 523], [900, 600], [700, 700]] as const) {
      const vp = createViewport({ view: 'half', areaWidth: w, areaHeight: h });
      expect(vp.width).toBe(w);
      expect(vp.height).toBe(h);
      expect(vp.toScreen({ x: 4000, y: 1000 }).y).toBeLessThan(vp.toScreen({ x: 2000, y: 1000 }).y);
      expect(vp.toScreen({ x: 4000, y: 1000 }).x).toBeCloseTo(vp.toScreen({ x: 2000, y: 1000 }).x, 6); // the long axis is vertical on screen
    }
  });

  it('AC-S006-2 for any board shape the stretch stays within [1/2.2, 2.2] and the court is centred by the caller', () => {
    fc.assert(
      fc.property(fc.integer({ min: 120, max: 3000 }), fc.integer({ min: 120, max: 3000 }), (w, h) => {
        const vp = createViewport({ view: 'half', areaWidth: w, areaHeight: h });
        const stretch = vp.sx / vp.sy;
        expect(stretch).toBeLessThanOrEqual(config.half.stretchCap + 0.01);
        expect(stretch).toBeGreaterThanOrEqual(1 / config.half.stretchCap - 0.01);
        expect(vp.width).toBeLessThanOrEqual(w);
        expect(vp.height).toBeLessThanOrEqual(h);
      }),
    );
  });

  it('AC-S006-4 the Full court is never stretched', () => {
    fc.assert(
      fc.property(fc.integer({ min: 120, max: 3000 }), fc.integer({ min: 120, max: 3000 }), (w, h) => {
        const vp = createViewport({ view: 'full', areaWidth: w, areaHeight: h });
        expect(vp.sx).toBe(vp.sy);
      }),
    );
  });

  it('AC-S006-5 pieces and the ball are the same circles whatever the stretch; spots stay round; line widths do not scale', () => {
    fc.assert(
      fc.property(fc.integer({ min: 200, max: 2400 }), fc.integer({ min: 200, max: 2400 }), fc.constantFrom<ThemeKey>('wood', 'white', 'blue'), (w, h, theme) => {
        const s = half(w, h, theme);
        const disc = pieceDiameter(Math.min(s.width, s.height));
        for (const p of s.pieces) {
          const ring = p.items.find((i): i is Extract<Item, { t: 'circle' }> => i.t === 'circle' && i.fill !== undefined && i.fill !== '#000000');
          expect(ring).toBeDefined();
          // One scalar scales the whole piece: a circle of design radius r is a circle of radius r * scale on screen.
          const expectRadius = p.id === 'ball' ? 14 * (disc / 40) * config.piece.ballRatio : 20 * (disc / 40);
          expect(ring!.r * p.scale).toBeCloseTo(expectRadius, 6);
        }
        for (const it of s.court) {
          if (it.t === 'poly' && it.stroke !== undefined) expect([2.5, 4.5, 1.5, 0.5]).toContain(it.width);
        }
        const spots = s.court.filter((i): i is Extract<Item, { t: 'circle' }> => i.t === 'circle');
        expect(spots.length).toBeGreaterThanOrEqual(2); // the two penalty marks are true circles
        for (const c of spots) expect(c.r).toBeGreaterThan(0);
      }),
    );
  });

  it('the court polygons are stretched but the piece items are identical at two different stretches (same disc size)', () => {
    const a = half(1500, 700);
    const b = half(1400, 800);
    expect(a.court).not.toEqual(b.court);
    for (const p of a.pieces) expect(b.pieces.find((q) => q.id === p.id)!.items).toEqual(p.items);
  });
});

describe('switching the court (STORY-006)', () => {
  it('AC-S006-6 switching works only when no recording exists', () => {
    let s = run(initialSession(), { type: 'setView', view: 'half' });
    expect(s.board.view).toBe('half');
    expect(viewSwitchable(s)).toBe(true);
    s = run(s, { type: 'startRecording' }, { type: 'setView', view: 'full' });
    expect(s.board.view).toBe('half');
    expect(viewSwitchable(s)).toBe(false);
    expect(run(s, { type: 'viewRefused' }).notice).toEqual({ kind: 'viewBlocked' });
  });
});

/** A canvas stand-in that tracks the transform and records every arc and polygon point in SCREEN space with the scale it was drawn at. */
function recordingCtx(): { ctx: Ctx2D; arcs: { x: number; y: number; r: number; sx: number; sy: number }[]; points: { x: number; y: number }[] } {
  const stack: number[][] = [];
  let m = [1, 0, 0, 1, 0, 0]; // a, b, c, d, e, f without rotation: x' = a x + e, y' = d y + f
  const arcs: { x: number; y: number; r: number; sx: number; sy: number }[] = [];
  const points: { x: number; y: number }[] = [];
  const at = (x: number, y: number) => ({ x: m[0]! * x + m[4]!, y: m[3]! * y + m[5]! });
  const noop = () => undefined;
  const ctx = {
    save: () => void stack.push([...m]),
    restore: () => void (m = stack.pop() ?? m),
    translate: (x: number, y: number) => void (m = [m[0]!, 0, 0, m[3]!, m[4]! + m[0]! * x, m[5]! + m[3]! * y]),
    scale: (x: number, y: number) => void (m = [m[0]! * x, 0, 0, m[3]! * y, m[4]!, m[5]!]),
    beginPath: noop, closePath: noop, fill: noop, stroke: noop, setLineDash: noop, fillText: noop, arcTo: noop,
    measureText: () => ({ width: 10 }),
    fillRect: noop,
    moveTo: (x: number, y: number) => points.push(at(x, y)),
    lineTo: (x: number, y: number) => points.push(at(x, y)),
    arc: (x: number, y: number, r: number) => {
      const c = at(x, y);
      arcs.push({ x: c.x, y: c.y, r, sx: m[0]!, sy: m[3]! });
    },
  } as unknown as Ctx2D;
  return { ctx, arcs, points };
}

describe('Half court in the GIF frame (STORY-006, AC-S006-7)', () => {
  const job: GifJob = {
    view: 'half', theme: 'wood', initial: DEFAULT_LAYOUTS.half, steps: [{ title: 'T', description: '', actions: [{ pieceId: 's1-1', to: { x: 3400, y: 700 } }] }],
    gkBadge: 'GK',
  };

  it('uses the one 640 x 320 court area: the court fills it, every piece is round and inside it', () => {
    const { ctx, arcs, points } = recordingCtx();
    renderFrame(ctx, job, 1.2);
    expect(frameHeight()).toBe(config.gif.courtHeight + config.gif.captionHeight);
    for (const a of arcs) expect(a.sx).toBeCloseTo(a.sy, 9); // never a non-uniform scale on a circle
    const court = points.filter((p) => p.y <= config.gif.courtHeight + 1e-6);
    // The 224 x 224 unit area is stretched exactly 2:1 onto 640 x 320: the court (2240 cm wide with 1.2 m margins) sits centred and spans the width up to its margins.
    const left = Math.min(...court.map((p) => p.x));
    const right = Math.max(...court.map((p) => p.x));
    expect(left + right).toBeCloseTo(config.gif.width, 3);
    expect(right - left).toBeCloseTo((config.gif.width * 2000) / 2240, 3);
    expect(Math.max(...court.map((p) => p.y))).toBeLessThanOrEqual(config.gif.courtHeight);
    // 11 pieces: the centre of each piece disc lies inside the court area.
    const discs = arcs.filter((a) => a.sx !== 1);
    expect(discs.length).toBeGreaterThan(11);
    for (const d of discs) {
      expect(d.x).toBeGreaterThan(0);
      expect(d.x).toBeLessThan(config.gif.width);
      expect(d.y).toBeGreaterThan(0);
      expect(d.y).toBeLessThan(config.gif.courtHeight);
    }
  });

  it('the Half scene painted with Canvas2D never applies a non-uniform transform', () => {
    const { ctx, arcs } = recordingCtx();
    paintScene(ctx, half(640, 320));
    for (const a of arcs) expect(a.sx).toBe(a.sy);
  });
});
