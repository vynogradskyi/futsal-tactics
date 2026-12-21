import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { config, totalSeconds } from '@/core/config';
import { DEFAULT_LAYOUTS } from '@/core/pieces';
import { apply, foldSteps, newRecording, positionsAfter, type Op } from '@/core/recording';
import { frameSchedule, keyframes, positionsAt, stepIndexAt, stepWindow, totalMs } from '@/core/timeline';

const initial = DEFAULT_LAYOUTS.full;
const mv = (piece: 's1-1' | 's1-2' | 'ball', x: number, y: number, mode: 'newStep' | 'addToStep' = 'newStep'): Op => ({ type: 'move', piece, to: { x, y }, mode });
const build = (...ops: Op[]) => ops.reduce((r, o) => apply(r, o).rec, newRecording('full', initial));

describe('timeline (AC-S031-7)', () => {
  it('totals: n=1 2.0 s, n=2 3.5 s, n=30 45.5 s, n=39 59.0 s, n=40 60.5 s, n=100 150.5 s', () => {
    for (const [n, s] of [[1, 2], [2, 3.5], [30, 45.5], [39, 59], [40, 60.5], [100, 150.5]] as const) {
      expect(totalMs(n) / 1000).toBe(s);
      expect(totalSeconds(n)).toBe(s);
    }
  });

  it('GIF limit: 39 steps fit in 60 s, 40 do not (decision 21)', () => {
    expect(totalSeconds(config.gif.maxSteps)).toBeLessThanOrEqual(config.gif.maxSeconds);
    expect(totalSeconds(config.gif.maxSteps + 1)).toBeGreaterThan(config.gif.maxSeconds);
  });

  it('step k moves during [0.5 + 1.5(k-1), +1.0] and holds 0.5 s', () => {
    expect(stepWindow(0)).toEqual({ moveStart: 500, moveEnd: 1500, holdEnd: 2000 });
    expect(stepWindow(2)).toEqual({ moveStart: 3500, moveEnd: 4500, holdEnd: 5000 });
    expect(stepIndexAt(0, 3)).toBe(-1);
    expect(stepIndexAt(499, 3)).toBe(-1);
    expect(stepIndexAt(500, 3)).toBe(0);
    expect(stepIndexAt(1999, 3)).toBe(0);
    expect(stepIndexAt(2000, 3)).toBe(1);
    expect(stepIndexAt(99999, 3)).toBe(2);
  });
});

describe('positionsAt (AC-S031-1, 2, 5)', () => {
  const rec = build(mv('s1-1', 1000, 900), mv('s1-2', 1200, 400), mv('s1-1', 1400, 1100));
  const steps = foldSteps(rec);

  it('samples at 0, 25, 50, 75, 100% of a move are linear within 1 px, others stand still', () => {
    const from = positionsAfter(initial, steps, 0)['s1-1'];
    for (const u of [0, 0.25, 0.5, 0.75, 1]) {
      const p = positionsAt(initial, steps, 500 + u * config.playback.moveMs);
      expect(Math.abs(p['s1-1'].x - (from.x + (1000 - from.x) * u))).toBeLessThan(1);
      expect(Math.abs(p['s1-1'].y - (from.y + (900 - from.y) * u))).toBeLessThan(1);
      expect(p['s2-gk']).toEqual(initial['s2-gk']);
    }
  });

  it('holds between moves and at the end equals the recorded final positions exactly', () => {
    expect(positionsAt(initial, steps, 1800)['s1-1']).toEqual({ x: 1000, y: 900 });
    expect(positionsAt(initial, steps, totalMs(3))).toEqual(positionsAfter(initial, steps, 3));
  });

  it('no cumulative drift: at the end of each step playback equals the derived keyframe', () => {
    fc.assert(
      fc.property(fc.array(fc.record({ x: fc.integer({ min: -200, max: 4200 }), y: fc.integer({ min: -200, max: 2200 }) }), { minLength: 1, maxLength: 100 }), (pts) => {
        const r = pts.reduce((acc, p) => apply(acc, mv('s1-1', p.x, p.y)).rec, newRecording('full', initial));
        const s = foldSteps(r);
        const kf = keyframes(initial, s);
        for (let i = 0; i < s.length; i++) expect(positionsAt(initial, s, stepWindow(i).moveEnd)).toEqual(kf[i + 1]);
      }),
      { numRuns: 50 },
    );
  });

  it('all actions of a step move in parallel over the same second', () => {
    const r = build(mv('s1-1', 1000, 900, 'addToStep'), mv('ball', 2400, 1200, 'addToStep'));
    const s = foldSteps(r);
    const p = positionsAt(initial, s, 1000); // half way
    expect(p['s1-1'].x).toBeCloseTo((initial['s1-1'].x + 1000) / 2, 6);
    expect(p['ball'].x).toBeCloseTo((initial['ball'].x + 2400) / 2, 6);
  });
});

describe('frameSchedule (AC-S035-3)', () => {
  it('delays sum to the total duration exactly and frames are 1 + 11n at 10 fps', () => {
    for (const n of [0, 1, 2, 30, 39]) {
      const f = frameSchedule(n, config.gif.fps);
      expect(f.reduce((a, x) => a + x.delayCs, 0) * 10).toBe(totalMs(n));
      expect(f).toHaveLength(1 + 11 * n);
    }
  });

  it('every hold is one frame of the exact length; the first frame is the opening hold', () => {
    const f = frameSchedule(2, 10);
    expect(f[0]).toEqual({ t: 50, delayCs: 50 });
    // step 1: ten moving frames of 10 cs, then a 50 cs hold
    expect(f.slice(1, 11).every((x) => x.delayCs === 10)).toBe(true);
    expect(f[11]!.delayCs).toBe(50);
  });

  it('moving frames sample the interval midpoints inside the move window', () => {
    const f = frameSchedule(1, 10);
    expect(f[1]!.t).toBe(550);
    expect(f[10]!.t).toBe(1450);
    expect(f[11]!.t).toBeGreaterThanOrEqual(stepWindow(0).moveEnd);
  });
});
