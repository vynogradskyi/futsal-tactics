import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { config } from '@/core/config';
import { boundsOf, clampToView, DEFAULT_LAYOUTS, PIECE_IDS } from '@/core/pieces';
import { createViewport, keyboardStepPx, moveThreshold, pieceDiameter } from '@/core/viewport';
import type { ViewKind } from '@/core/types';

const sizes = [
  [360, 640], [390, 844], [768, 1024], [844, 390], [1280, 720], [1920, 1080], [320, 568],
] as const;

describe('viewport', () => {
  it.each(sizes)('AC-S001-1 full court keeps 2.0 aspect and equal scale at %ix%i', (w, h) => {
    const vp = createViewport({ view: 'full', areaWidth: w, areaHeight: h });
    expect(vp.sx).toBe(vp.sy);
    // Court (without margin) aspect after rotation.
    const a = vp.toScreen({ x: 0, y: 0 });
    const b = vp.toScreen({ x: config.court.width, y: config.court.height });
    const cw = Math.abs(b.x - a.x);
    const ch = Math.abs(b.y - a.y);
    const long = Math.max(cw, ch);
    const short = Math.min(cw, ch);
    expect(long / short).toBeCloseTo(2, 6);
    expect(vp.portrait).toBe(h > w && w < config.layout.rotateBelowAreaWidth); // only a narrow, tall area turns the court upright
    expect(vp.width).toBeLessThanOrEqual(w);
    expect(vp.height).toBeLessThanOrEqual(h);
  });

  it('AC-S115-1 a tall tablet area keeps the wide court so it fills the width; a phone area turns it upright', () => {
    const tablet = createViewport({ view: 'full', areaWidth: 740, areaHeight: 900 });
    expect(tablet.portrait).toBe(false);
    expect(tablet.width).toBeGreaterThanOrEqual(Math.floor(740 * 0.9));
    const phone = createViewport({ view: 'full', areaWidth: 360, areaHeight: 500 });
    expect(phone.portrait).toBe(true);
    const edge = config.layout.rotateBelowAreaWidth;
    expect(createViewport({ view: 'full', areaWidth: edge - 1, areaHeight: edge + 200 }).portrait).toBe(true);
    expect(createViewport({ view: 'full', areaWidth: edge, areaHeight: edge + 200 }).portrait).toBe(false);
  });

  it('AC-S001-3 round trip within 0.001 px for any size and view', () => {
    fc.assert(
      fc.property(
        fc.constantFrom<ViewKind>('full', 'half'),
        fc.integer({ min: 200, max: 2400 }),
        fc.integer({ min: 200, max: 2400 }),
        fc.integer({ min: -200, max: 4200 }),
        fc.integer({ min: -200, max: 2200 }),
        (view, w, h, x, y) => {
          const vp = createViewport({ view, areaWidth: w, areaHeight: h });
          const s = vp.toScreen({ x, y });
          const c = vp.toCourt(s.x, s.y);
          // Screen round trip in cm is within 0.001 px worth of cm.
          expect(Math.abs(c.x - x) * Math.max(vp.sx, vp.sy)).toBeLessThan(0.001);
          expect(Math.abs(c.y - y) * Math.max(vp.sx, vp.sy)).toBeLessThan(0.001);
        },
      ),
    );
  });

  it('half court has the goal at the top and is capped at 2.2:1', () => {
    const vp = createViewport({ view: 'half', areaWidth: 1000, areaHeight: 200 });
    expect(vp.width / vp.height).toBeLessThanOrEqual(config.half.stretchCap + 0.01);
    const goal = vp.toScreen({ x: 4000, y: 1000 });
    const half = vp.toScreen({ x: 2000, y: 1000 });
    expect(goal.y).toBeLessThan(half.y);
  });

  it('thresholds match the worked numbers of DS 3.6', () => {
    expect(moveThreshold(934)).toBeCloseTo(14.01, 2);
    expect(moveThreshold(800)).toBe(12);
    expect(moveThreshold(850)).toBeCloseTo(12.75, 2);
    expect(keyboardStepPx(934, false)).toBeCloseTo(11.675, 3);
    expect(keyboardStepPx(934, true)).toBeCloseTo(46.7, 1);
  });

  it('piece diameter is clamped 36..56', () => {
    expect(pieceDiameter(100)).toBe(config.piece.minDiameter);
    expect(pieceDiameter(5000)).toBe(config.piece.maxDiameter);
  });
});

describe('layouts', () => {
  it.each(['full', 'half'] as const)('AC-S002-1 default %s layout has 11 integer pieces inside bounds', (view) => {
    expect(PIECE_IDS).toHaveLength(11);
    const b = boundsOf(view);
    for (const id of PIECE_IDS) {
      const p = DEFAULT_LAYOUTS[view][id];
      expect(Number.isInteger(p.x) && Number.isInteger(p.y)).toBe(true);
      expect(p.x).toBeGreaterThanOrEqual(b.xMin);
      expect(p.x).toBeLessThanOrEqual(b.xMax);
      expect(p.y).toBeGreaterThanOrEqual(b.yMin);
      expect(p.y).toBeLessThanOrEqual(b.yMax);
    }
  });

  it('clamp is idempotent and integer', () => {
    fc.assert(
      fc.property(fc.constantFrom<ViewKind>('full', 'half'), fc.double({ min: -9999, max: 9999, noNaN: true }), fc.double({ min: -9999, max: 9999, noNaN: true }), (v, x, y) => {
        const a = clampToView(v, { x, y });
        expect(clampToView(v, a)).toEqual(a);
        expect(Number.isInteger(a.x)).toBe(true);
      }),
    );
  });
});
