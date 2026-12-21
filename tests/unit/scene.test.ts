import { describe, expect, it } from 'vitest';
import { DEFAULT_LAYOUTS, PIECE_IDS } from '@/core/pieces';
import type { ThemeKey, ViewKind } from '@/core/types';
import { createViewport } from '@/core/viewport';
import { pieceDiameter } from '@/core/viewport';
import { buildScene } from '@/render/scene/buildScene';
import { THEMES, TOKENS } from '@/render/tokens';

const scene = (view: ViewKind, theme: ThemeKey, w = 800, h = 450, selected: null | 's1-1' = null) =>
  buildScene({ viewport: createViewport({ view, areaWidth: w, areaHeight: h }), theme, layout: DEFAULT_LAYOUTS[view], selected, gkBadge: 'GK' });

describe('buildScene runs in plain Node (coarse structure)', () => {
  it('AC-S002-1 has 11 piece nodes, ball last and on top', () => {
    const s = scene('full', 'wood');
    expect(s.pieces).toHaveLength(11);
    expect(s.pieces.map((p) => p.id).sort()).toEqual([...PIECE_IDS].sort());
    expect(s.pieces[10]!.id).toBe('ball');
  });

  it('AC-S002-3 goalkeepers carry a badge and a side ring, field players do not', () => {
    const s = scene('full', 'white');
    const texts = (id: string) => s.pieces.find((p) => p.id === id)!.items.filter((i) => i.t === 'text').map((i) => (i.t === 'text' ? i.text : ''));
    expect(texts('s1-gk')).toContain('GK');
    expect(texts('s2-gk')).toContain('GK');
    expect(texts('s1-1')).not.toContain('GK');
    const rings = (id: string) => s.pieces.find((p) => p.id === id)!.items.filter((i) => i.t === 'circle').length;
    expect(rings('s1-gk')).toBeGreaterThan(rings('s1-1'));
  });

  it('theme changes colours only, never geometry (DS 2.6)', () => {
    const geom = (s: ReturnType<typeof scene>) =>
      s.court.filter((i) => i.t === 'poly' && i.stroke !== undefined && i.stroke !== THEMES.wood.keyline).map((i) => (i.t === 'poly' ? i.pts : []));
    expect(geom(scene('full', 'white'))).toEqual(geom(scene('full', 'blue')));
    expect(scene('full', 'wood').background).toBe(THEMES.wood.margin);
  });

  it('wood draws a keyline under every white line, other themes do not', () => {
    const keylines = (t: ThemeKey) => scene('full', t).court.filter((i) => i.t === 'poly' && i.stroke === THEMES.wood.keyline).length;
    expect(keylines('wood')).toBeGreaterThan(0);
    expect(keylines('white')).toBe(0);
    expect(keylines('blue')).toBe(0);
  });

  it('pieces are drawn the same on every stretch: only the position depends on the half court area (AC-S006-1)', () => {
    const a = scene('half', 'wood', 1500, 700);
    const b = scene('half', 'wood', 1400, 800);
    // Same piece diameter in both areas (both clamp to the 56 px maximum), so the items must be identical: no distortion.
    expect(pieceDiameter(700)).toBe(pieceDiameter(800));
    for (const p of a.pieces) {
      const q = b.pieces.find((n) => n.id === p.id)!;
      expect(q.items).toEqual(p.items);
      expect(q.scale).toBe(p.scale);
      for (const it of p.items) if (it.t === 'circle') expect(it.r).toBeGreaterThan(0);
    }
    // ...while the court polygon is stretched differently.
    expect(a.court).not.toEqual(b.court);
  });

  it('selected piece gets an accent ring', () => {
    const s = scene('full', 'wood', 800, 450, 's1-1');
    const p = s.pieces.find((n) => n.id === 's1-1')!;
    expect(p.selected).toBe(true);
    expect(p.items.some((i) => i.t === 'circle' && i.stroke === TOKENS.accent)).toBe(true);
    expect(s.pieces.filter((n) => n.selected)).toHaveLength(1);
  });

  it('every piece centre falls inside the drawn board', () => {
    for (const view of ['full', 'half'] as const) {
      const s = scene(view, 'wood', 700, 500);
      for (const p of s.pieces) {
        expect(p.x).toBeGreaterThanOrEqual(-0.001);
        expect(p.x).toBeLessThanOrEqual(s.width + 0.001);
        expect(p.y).toBeGreaterThanOrEqual(-0.001);
        expect(p.y).toBeLessThanOrEqual(s.height + 0.001);
      }
    }
  });
});
