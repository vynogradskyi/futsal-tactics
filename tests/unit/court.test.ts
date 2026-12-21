import { describe, expect, it } from 'vitest';
import { config } from '@/core/config';
import { courtShapes, penaltyArea } from '@/core/court';

const bbox = (pts: readonly { x: number; y: number }[]) => ({
  x0: Math.min(...pts.map((p) => p.x)), x1: Math.max(...pts.map((p) => p.x)),
  y0: Math.min(...pts.map((p) => p.y)), y1: Math.max(...pts.map((p) => p.y)),
});

describe('court model (AC-S001-2)', () => {
  const full = courtShapes('full');
  const lines = full.filter((s) => s.role === 'line');

  it('boundary is 40 x 20 m', () => {
    const b = bbox(lines[0]!.pts);
    expect([b.x0, b.x1, b.y0, b.y1]).toEqual([0, config.court.width, 0, config.court.height]);
  });

  it('halfway line at x = 20 m', () => {
    const half = lines.find((s) => !s.closed && s.pts.length === 2);
    expect(half?.pts.map((p) => p.x)).toEqual([2000, 2000]);
  });

  it('centre circle has r = 3 m within 1%', () => {
    const circle = lines.find((s) => s.closed && Math.abs(bbox(s.pts).x1 - bbox(s.pts).x0 - 600) < 6);
    expect(circle).toBeDefined();
    for (const p of circle!.pts) {
      const r = Math.hypot(p.x - 2000, p.y - 1000);
      expect(Math.abs(r - config.court.centreCircleRadius) / config.court.centreCircleRadius).toBeLessThan(0.01);
    }
  });

  it('penalty area: arcs r = 6 m around the posts, joined by a 3 m line', () => {
    const d = penaltyArea(true);
    const b = bbox(d);
    expect(b.x1).toBeCloseTo(4000, 6);
    expect(b.x0).toBeCloseTo(4000 - 600, 6);
    expect(b.y0).toBeCloseTo(1000 - 150 - 600, 6);
    expect(b.y1).toBeCloseTo(1000 + 150 + 600, 6);
    // The straight part at x = 3400 spans the 3 m between the posts.
    const straight = d.filter((p) => Math.abs(p.x - 3400) < 1e-6).map((p) => p.y);
    expect(Math.min(...straight)).toBeCloseTo(850, 6);
    expect(Math.max(...straight)).toBeCloseTo(1150, 6);
    for (const p of d.filter((q) => q.y < 850)) {
      expect(Math.hypot(p.x - 4000, p.y - 850)).toBeCloseTo(600, 6);
    }
  });

  it('penalty marks are 6 m and 10 m from the goal line midpoint', () => {
    const xs = full.filter((s) => s.role === 'mark').map((s) => (bbox(s.pts).x0 + bbox(s.pts).x1) / 2).sort((a, b) => a - b);
    expect(xs).toEqual([600, 1000, 2000, 3000, 3400]);
  });

  it('goals are 3 m wide and 0.8 m deep, outside the goal lines', () => {
    const goals = full.filter((s) => s.role === 'goal').map((s) => bbox(s.pts));
    expect(goals).toHaveLength(2);
    for (const g of goals) {
      expect(g.y1 - g.y0).toBe(config.court.goalWidth);
      expect(g.x1 - g.x0).toBe(config.court.goalDepth);
    }
  });

  it('half view draws only the attacked half', () => {
    const half = courtShapes('half');
    for (const s of half) for (const p of s.pts) expect(p.x).toBeGreaterThanOrEqual(config.half.courtXMin - 1e-9);
  });
});
