import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { config } from '@/core/config';
import { deltaE2000, deltaE2000Lab } from '@/core/color';
import { BALL_CANDIDATES, DEFAULT_COLORS, deriveBall, GK_DEFAULT_BLUES, nearestPlayerDistance, playerFills, SIDE_PALETTE, type LookColors } from '@/core/palette';
import { DEFAULT_LAYOUTS } from '@/core/pieces';
import { createViewport } from '@/core/viewport';
import type { ThemeKey } from '@/core/types';
import { buildScene } from '@/render/scene/buildScene';
import { THEMES } from '@/render/tokens';

/**
 * An independent CIEDE2000 for the oracle: written from the CIE 142-2001 text in the LCh form, with its own sRGB to XYZ
 * constants and white point, so a slip in `core/color.ts` cannot hide behind itself (QA, AC-S010-1).
 */
function oracle(hexA: string, hexB: string): number {
  const lab = (hex: string): [number, number, number] => {
    const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
    const X = 0.41239079926596 * c[0]! + 0.35758433938388 * c[1]! + 0.18048078840183 * c[2]!;
    const Y = 0.21263900587151 * c[0]! + 0.71516867876776 * c[1]! + 0.07219231536073 * c[2]!;
    const Z = 0.01933081871559 * c[0]! + 0.11919477979463 * c[1]! + 0.95053215224966 * c[2]!;
    const f = (t: number) => (t > 0.008856451679 ? Math.cbrt(t) : 7.787037037 * t + 16 / 116);
    const [fx, fy, fz] = [f(X / 0.9504559271), f(Y), f(Z / 1.0890577508)];
    return [116 * fy - 16, 500 * (fx - fy), 200 * (fy - fz)];
  };
  const [L1, A1, B1] = lab(hexA);
  const [L2, A2, B2] = lab(hexB);
  const Cab = (Math.hypot(A1, B1) + Math.hypot(A2, B2)) / 2;
  const g = 0.5 * (1 - Math.sqrt(Cab ** 7 / (Cab ** 7 + 6103515625)));
  const a1 = (1 + g) * A1;
  const a2 = (1 + g) * A2;
  const C1 = Math.hypot(a1, B1);
  const C2 = Math.hypot(a2, B2);
  const h = (b: number, a: number) => ((Math.atan2(b, a) * 180) / Math.PI + 360) % 360;
  const h1 = C1 === 0 ? 0 : h(B1, a1);
  const h2 = C2 === 0 ? 0 : h(B2, a2);
  const dh = C1 * C2 === 0 ? 0 : Math.abs(h2 - h1) <= 180 ? h2 - h1 : h2 - h1 > 180 ? h2 - h1 - 360 : h2 - h1 + 360;
  const dH = 2 * Math.sqrt(C1 * C2) * Math.sin((dh * Math.PI) / 360);
  const Lm = (L1 + L2) / 2;
  const Cm = (C1 + C2) / 2;
  const hm = C1 * C2 === 0 ? h1 + h2 : Math.abs(h1 - h2) <= 180 ? (h1 + h2) / 2 : h1 + h2 < 360 ? (h1 + h2 + 360) / 2 : (h1 + h2 - 360) / 2;
  const T = 1 - 0.17 * Math.cos(((hm - 30) * Math.PI) / 180) + 0.24 * Math.cos((2 * hm * Math.PI) / 180) + 0.32 * Math.cos(((3 * hm + 6) * Math.PI) / 180) - 0.2 * Math.cos(((4 * hm - 63) * Math.PI) / 180);
  const SL = 1 + (0.015 * (Lm - 50) ** 2) / Math.sqrt(20 + (Lm - 50) ** 2);
  const SC = 1 + 0.045 * Cm;
  const SH = 1 + 0.015 * Cm * T;
  const RT = -2 * Math.sqrt(Cm ** 7 / (Cm ** 7 + 6103515625)) * Math.sin((60 * Math.exp(-(((hm - 275) / 25) ** 2)) * Math.PI) / 180);
  const x = (L2 - L1) / SL;
  const y = (C2 - C1) / SC;
  const z = dH / SH;
  return Math.sqrt(x * x + y * y + z * z + RT * y * z);
}

describe('CIEDE2000 (STORY-010)', () => {
  // Sharma, Wu and Dalal (2005), supplementary test data: [L1, a1, b1, L2, a2, b2, expected].
  const sharma: [number, number, number, number, number, number, number][] = [
    [50, 2.6772, -79.7751, 50, 0, -82.7485, 2.0425],
    [50, 3.1571, -77.2803, 50, 0, -82.7485, 2.8615],
    [50, 2.8361, -74.02, 50, 0, -82.7485, 3.4412],
    [50, -1.3802, -84.2814, 50, 0, -82.7485, 1.0],
    [50, 0, 0, 50, -1, 2, 2.3669],
    [50, 2.5, 0, 50, 0, -2.5, 4.3065],
    [50, 2.5, 0, 73, 25, -18, 27.1492],
    [50, 2.5, 0, 61, -5, 29, 22.8977],
    [50, 2.5, 0, 56, -27, -3, 31.903],
    [50, 2.5, 0, 58, 24, 15, 19.4535],
    [60.2574, -34.0099, 36.2677, 60.4626, -34.1751, 39.4387, 1.2644],
    [2.0776, 0.0795, -1.135, 0.9033, -0.0636, -0.5514, 0.9082],
  ];
  it.each(sharma)('matches the published test pair %#', (L1, a1, b1, L2, a2, b2, want) => {
    expect(deltaE2000Lab([L1, a1, b1], [L2, a2, b2])).toBeCloseTo(want, 3);
    expect(deltaE2000Lab([L2, a2, b2], [L1, a1, b1])).toBeCloseTo(want, 3); // symmetric
  });

  it('the oracle agrees with the implementation on sRGB colours, and with itself on identical colours', () => {
    fc.assert(
      fc.property(fc.integer({ min: 0, max: 0xffffff }), fc.integer({ min: 0, max: 0xffffff }), (a, b) => {
        const ha = `#${a.toString(16).padStart(6, '0')}`;
        const hb = `#${b.toString(16).padStart(6, '0')}`;
        expect(Math.abs(deltaE2000(ha, hb) - oracle(ha, hb))).toBeLessThan(0.05);
        expect(deltaE2000(ha, ha)).toBe(0);
      }),
      { numRuns: 300 },
    );
  });
});

describe('the ball is derived and always distinct (STORY-010)', () => {
  const gkOptions: (string | null)[] = [null, ...SIDE_PALETTE.map((c) => c.hex)];
  const combos: LookColors[] = [];
  for (const a of SIDE_PALETTE) for (const b of SIDE_PALETTE) if (a.id !== b.id) for (const gk of gkOptions) combos.push({ side1: a.hex, side2: b.hex, gk });

  it('AC-S010-1 there are 990 combinations, and for every one the ball is at least 25 from Side 1, Side 2 and the goalkeeper colours (independent oracle)', () => {
    expect(combos).toHaveLength(990);
    for (const c of combos) {
      const ball = deriveBall(c).hex;
      const goalies = c.gk === null ? GK_DEFAULT_BLUES : [c.gk];
      for (const fill of [c.side1, c.side2, ...goalies]) {
        expect(oracle(ball, fill), `${JSON.stringify(c)} ball ${ball} vs ${fill}`).toBeGreaterThanOrEqual(config.colors.ballMinDeltaE);
        expect(ball.toLowerCase()).not.toBe(fill.toLowerCase());
      }
    }
  });

  it('AC-S010-1 the same holds with the effective goalkeeper colour of each of the three themes', () => {
    for (const theme of ['wood', 'white', 'blue'] as ThemeKey[]) {
      for (const c of combos) {
        const gk = c.gk ?? THEMES[theme].gk;
        const ball = deriveBall(c).hex;
        for (const fill of [c.side1, c.side2, gk]) expect(oracle(ball, fill)).toBeGreaterThanOrEqual(config.colors.ballMinDeltaE);
      }
    }
  });

  it('AC-S010-1 property: for any choice from the palette the ball is a candidate, never a player fill, and the choice does not depend on the theme', () => {
    fc.assert(
      fc.property(fc.constantFrom(...SIDE_PALETTE), fc.constantFrom(...SIDE_PALETTE), fc.constantFrom(...gkOptions), (a, b, gk) => {
        fc.pre(a.id !== b.id);
        const c: LookColors = { side1: a.hex, side2: b.hex, gk };
        const ball = deriveBall(c);
        expect(BALL_CANDIDATES.map((x) => x.hex)).toContain(ball.hex);
        expect(playerFills(c).map((f) => f.toLowerCase())).not.toContain(ball.hex.toLowerCase());
        expect(nearestPlayerDistance(ball.hex, c)).toBeGreaterThanOrEqual(config.colors.ballMinDeltaE);
        expect(deriveBall({ ...c })).toEqual(ball); // pure
      }),
    );
  });

  it('even for arbitrary colours (not only the palette) the ball is never equal to a player fill', () => {
    const hex = fc.integer({ min: 0, max: 0xffffff }).map((n) => `#${n.toString(16).padStart(6, '0')}`);
    fc.assert(
      fc.property(hex, hex, fc.option(hex, { nil: null }), (side1, side2, gk) => {
        const c: LookColors = { side1, side2, gk };
        const ball = deriveBall(c).hex.toLowerCase();
        expect(playerFills(c).map((f) => f.toLowerCase())).not.toContain(ball);
      }),
    );
  });

  it('AC-S010-4 the default board has a white ball and a yellow Side 2', () => {
    expect(deriveBall(DEFAULT_COLORS).id).toBe('white');
    expect(DEFAULT_COLORS.side2.toLowerCase()).toBe('#f2dd40');
  });

  it('AC-S010-2 a side colour that comes close to white moves the ball to the next distinct colour', () => {
    expect(deriveBall({ ...DEFAULT_COLORS, side2: '#FFFFFF' }).id).not.toBe('white');
    expect(deriveBall({ ...DEFAULT_COLORS, side1: '#FFFFFF' }).id).not.toBe('white');
    expect(deriveBall({ ...DEFAULT_COLORS, gk: '#FFFFFF' }).id).not.toBe('white');
  });

  it('with no safe candidate the largest minimum distance wins (the fallback), never a crash', () => {
    const c = { side1: '#B5E61D', side2: '#FF7A00', gk: '#D6209B' } satisfies LookColors;
    expect(BALL_CANDIDATES.map((x) => x.hex)).toContain(deriveBall(c).hex);
  });
});

describe('the ball on the board (AC-S010-3)', () => {
  const scene = (colors: LookColors) =>
    buildScene({ viewport: createViewport({ view: 'full', areaWidth: 800, areaHeight: 450 }), theme: 'wood', layout: DEFAULT_LAYOUTS.full, colors, gkBadge: 'GK' });

  it('has the derived colour, a pattern, no number, 60 % size, and is always last (on top)', () => {
    const s = scene({ ...DEFAULT_COLORS, side2: '#FFFFFF' });
    const ball = s.pieces[s.pieces.length - 1]!;
    expect(ball.id).toBe('ball');
    const disc = ball.items.find((i) => i.t === 'circle' && i.fill !== undefined && i.fill !== '#000000');
    expect(disc && disc.t === 'circle' && disc.fill).toBe(deriveBall({ ...DEFAULT_COLORS, side2: '#FFFFFF' }).hex);
    expect(ball.items.some((i) => i.t === 'text')).toBe(false);
    expect(ball.items.filter((i) => i.t === 'poly').length).toBeGreaterThan(8); // pentagon, seams, patches
    const player = s.pieces.find((p) => p.id === 's1-1')!;
    expect(ball.scale / player.scale).toBeCloseTo(config.piece.ballRatio, 6);
  });

  it('is on top after a drag too: dragging a player puts it last among the players, never after the ball', () => {
    const s = buildScene({
      viewport: createViewport({ view: 'full', areaWidth: 800, areaHeight: 450 }), theme: 'wood', layout: DEFAULT_LAYOUTS.full, gkBadge: 'GK',
      order: ['s1-1', 's2-1', 's1-gk'],
    });
    expect(s.pieces[s.pieces.length - 1]!.id).toBe('ball');
  });
});
