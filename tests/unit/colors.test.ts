import { builtinId } from '@/core/presets';
import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { contrast, deltaE2000 } from '@/core/color';
import { colorBlindContrast, goalkeeperWarnings, labelContrast, lowContrastThemes, sideWarnings } from '@/core/colorCheck';
import { chooseColor } from '@/core/look';
import { parseStored, serialize } from '@/core/persist';
import { DEFAULT_COLORS, GK_DEFAULT_BLUES, SIDE_PALETTE, type LookColors } from '@/core/palette';
import { DEFAULT_LAYOUTS } from '@/core/pieces';
import { initialSession, reduce, type Intent, type SessionState } from '@/core/session';
import { createViewport } from '@/core/viewport';
import { buildScene } from '@/render/scene/buildScene';
import { THEME_KEYS, THEMES } from '@/render/tokens';

const run = (s: SessionState, ...i: Intent[]) => i.reduce(reduce, s);
const hex = (id: string) => SIDE_PALETTE.find((c) => c.id === id)!.hex;
const surfaces = Object.fromEntries(THEME_KEYS.map((k) => [k, { court: THEMES[k].court, key: THEMES[k].key_ }])) as Record<'wood' | 'white' | 'blue', { court: string; key: string }>;

describe('choosing side and goalkeeper colours (STORY-014)', () => {
  it('AC-S014-1 the palette has ten colours; a pick changes every piece of that group at once and nothing else', () => {
    expect(SIDE_PALETTE).toHaveLength(10);
    const s = run(initialSession(), { type: 'setColor', which: 'side1', hex: hex('green') }, { type: 'setColor', which: 'gk', hex: hex('purple') });
    expect(s.board.look.colors).toEqual({ side1: hex('green'), side2: DEFAULT_COLORS.side2, gk: hex('purple') });
    const scene = buildScene({ viewport: createViewport({ view: 'full', areaWidth: 800, areaHeight: 450 }), theme: 'wood', layout: DEFAULT_LAYOUTS.full, colors: s.board.look.colors, gkBadge: 'GK' });
    const fill = (id: string) => {
      const c = scene.pieces.find((p) => p.id === id)!.items.find((i) => i.t === 'circle' && i.r === 20 && i.fill !== undefined);
      return c && c.t === 'circle' ? c.fill : undefined;
    };
    for (const id of ['s1-1', 's1-2', 's1-3', 's1-4']) expect(fill(id)).toBe(hex('green'));
    for (const id of ['s2-1', 's2-2', 's2-3', 's2-4']) expect(fill(id)).toBe(DEFAULT_COLORS.side2);
    for (const id of ['s1-gk', 's2-gk']) expect(fill(id)).toBe(hex('purple'));
  });

  it('AC-S014-1 the goalkeeper can go back to "follow the board"', () => {
    const s = run(initialSession(), { type: 'setColor', which: 'gk', hex: hex('purple') }, { type: 'setColor', which: 'gk', hex: null });
    expect(s.board.look.colors.gk).toBeNull();
  });

  it('AC-S014-2 the same colour on both sides is blocked with a reason, from either side', () => {
    const s = initialSession();
    const a = run(s, { type: 'setColor', which: 'side2', hex: DEFAULT_COLORS.side1 });
    expect(a.board.look).toBe(s.board.look);
    expect(a.notice).toEqual({ kind: 'sameColor' });
    const b = run(s, { type: 'setColor', which: 'side1', hex: DEFAULT_COLORS.side2.toLowerCase() });
    expect(b.board.look).toBe(s.board.look);
    expect(b.notice).toEqual({ kind: 'sameColor' });
    expect(run(s, { type: 'colorRefused', why: 'taken' }).notice).toEqual({ kind: 'sameColor' });
  });

  it('only palette colours are accepted (a palette, not a colour wheel); a null side colour is invalid', () => {
    const look = initialSession().board.look;
    expect(chooseColor(look, 'side1', '#123456')).toBe('invalid');
    expect(chooseColor(look, 'side1', 'red')).toBe('invalid');
    expect(chooseColor(look, 'side1', null)).toBe('invalid');
    expect(chooseColor(look, 'gk', '#123456')).toBe('invalid');
    expect(chooseColor(look, 'side1', hex('green')) === 'invalid').toBe(false);
    expect(chooseColor(look, 'side1', DEFAULT_COLORS.side1)).toBe(look);
  });

  it('property: after any sequence of picks the two sides never share a colour', () => {
    const pick = fc.record({ which: fc.constantFrom('side1', 'side2', 'gk'), hex: fc.option(fc.constantFrom(...SIDE_PALETTE.map((c) => c.hex)), { nil: null }) });
    fc.assert(
      fc.property(fc.array(pick, { maxLength: 40 }), (picks) => {
        const s = picks.reduce((acc, p) => reduce(acc, { type: 'setColor', which: p.which, hex: p.hex }), initialSession());
        const c = s.board.look.colors;
        expect(c.side1).not.toBe(c.side2);
      }),
    );
  });

  it('AC-S008-4 Reset, presets and switching the court keep the colours', () => {
    const s = run(initialSession(), { type: 'setColor', which: 'side2', hex: hex('cyan') });
    const colors = s.board.look.colors;
    expect(run(s, { type: 'reset' }).board.look.colors).toBe(colors);
    expect(run(s, { type: 'applyPreset', id: builtinId('corner'), mirrored: false }).board.look.colors).toBe(colors);
    expect(run(s, { type: 'setView', view: 'half' }).board.look.colors).toBe(colors);
  });

  it('AC-S014-6 colours reach the stored board and survive a reload; an invalid stored colour falls back', () => {
    const s = run(initialSession(), { type: 'setColor', which: 'side1', hex: hex('orange') }, { type: 'setColor', which: 'gk', hex: hex('black') });
    expect(parseStored(JSON.stringify(serialize(s)))!.board.look.colors).toEqual(s.board.look.colors);
    const raw = JSON.parse(JSON.stringify(serialize(s))) as { board: { look: { colors: LookColors } } };
    raw.board.look.colors = { side1: '#ABCDEF', side2: hex('orange'), gk: 'nonsense' };
    const fixed = parseStored(JSON.stringify(raw))!.board.look.colors;
    expect(fixed.side1).toBe(DEFAULT_COLORS.side1);
    expect(fixed.side2).toBe(hex('orange'));
    expect(fixed.gk).toBeNull();
    raw.board.look.colors = { side1: hex('red'), side2: hex('red'), gk: null };
    const repaired = parseStored(JSON.stringify(raw))!.board.look.colors;
    expect(repaired.side1).not.toBe(repaired.side2);
  });
});

describe('colour checks (STORY-014, DS 2.5)', () => {
  it('AC-S014-3 two colours closer than CIEDE2000 25 give a warning with a suggestion that is itself far enough from the other side', () => {
    const c: LookColors = { side1: hex('blue'), side2: hex('purple'), gk: null };
    expect(deltaE2000(c.side1, c.side2)).toBeLessThan(25);
    const w = sideWarnings('side2', c, THEMES.wood.gk).find((x) => x.kind === 'similar');
    expect(w).toBeDefined();
    if (w?.kind === 'similar' && w.suggest) {
      const alt = hex(w.suggest);
      expect(deltaE2000(alt, c.side1)).toBeGreaterThanOrEqual(25);
    }
  });

  it('AC-S014-3 colours that differ in hue but not in luminance for a colour-blind viewer are flagged too', () => {
    const c: LookColors = { side1: hex('green'), side2: hex('orange'), gk: null };
    expect(deltaE2000(c.side1, c.side2)).toBeGreaterThan(25);
    expect(colorBlindContrast(c.side1, c.side2)).toBeLessThan(1.5);
    expect(sideWarnings('side1', c, THEMES.wood.gk).some((x) => x.kind === 'similar')).toBe(true);
  });

  it('AC-S014-3 the default red and yellow raise no similarity warning', () => {
    expect(sideWarnings('side1', DEFAULT_COLORS, THEMES.wood.gk).filter((x) => x.kind === 'similar')).toEqual([]);
    expect(sideWarnings('side2', DEFAULT_COLORS, THEMES.wood.gk).filter((x) => x.kind === 'similar')).toEqual([]);
  });

  it('AC-S014-3 a side colour close to the goalkeeper blue gets the goalkeeper warning, and so does a goalkeeper colour close to a side', () => {
    const c: LookColors = { side1: hex('blue'), side2: DEFAULT_COLORS.side2, gk: null };
    expect(sideWarnings('side1', c, THEMES.wood.gk).some((x) => x.kind === 'nearGoalkeeper')).toBe(true);
    expect(goalkeeperWarnings({ ...DEFAULT_COLORS, gk: hex('red') })).toEqual([{ kind: 'nearGoalkeeper' }]);
    expect(goalkeeperWarnings(DEFAULT_COLORS)).toEqual([]);
  });

  it('AC-S014-4 a fill with under 1.5:1 contrast to the court or key area names the themes where that happens', () => {
    expect(lowContrastThemes('#FFFFFF', surfaces)).toEqual(['white']);
    for (const c of SIDE_PALETTE) {
      const low = lowContrastThemes(c.hex, surfaces);
      for (const k of THEME_KEYS) {
        const worst = Math.min(contrast(c.hex, THEMES[k].court), contrast(c.hex, THEMES[k].key_));
        expect(low.includes(k)).toBe(worst < 1.5);
      }
    }
  });

  it('AC-S014-5 the number text reaches 4.5:1 on every palette colour and both default goalkeeper blues, so no halo is needed', () => {
    for (const fill of [...SIDE_PALETTE.map((c) => c.hex), ...GK_DEFAULT_BLUES]) {
      const r = labelContrast(fill);
      expect(r.ratio, fill).toBeGreaterThanOrEqual(4.5);
      expect(r.needsHalo).toBe(false);
    }
  });
});

describe('colour lock while recording (STORY-021)', () => {
  const pick: Intent = { type: 'setColor', which: 'side1', hex: hex('green') };

  it('AC-S021-1 once Record is pressed a colour pick is refused with a message and changes nothing', () => {
    const rec = run(initialSession(), { type: 'startRecording' });
    for (const intent of [pick, { type: 'setColor', which: 'gk', hex: hex('purple') }, { type: 'setColor', which: 'gk', hex: null }] as Intent[]) {
      const after = run(rec, intent);
      expect(after.board.look).toBe(rec.board.look);
      expect(after.notice).toEqual({ kind: 'colorsLocked' });
    }
    expect(run(rec, { type: 'colorRefused', why: 'locked' }).notice).toEqual({ kind: 'colorsLocked' });
  });

  it('AC-S021-1 after Stop (review), after Discard and before Record they change freely', () => {
    expect(run(initialSession(), pick).board.look.colors.side1).toBe(hex('green'));
    const review = run(initialSession(), { type: 'startRecording' }, { type: 'move', id: 's1-1', to: { x: 1000, y: 900 } }, { type: 'stop' });
    expect(run(review, pick).board.look.colors.side1).toBe(hex('green'));
    expect(run(review, { type: 'discard' }, pick).board.look.colors.side1).toBe(hex('green'));
  });

  it('colours picked before Record stay for the whole recording', () => {
    const s = run(initialSession(), pick, { type: 'startRecording' }, { type: 'move', id: 's1-1', to: { x: 1000, y: 900 } }, { type: 'setColor', which: 'side1', hex: hex('cyan') });
    expect(s.board.look.colors.side1).toBe(hex('green'));
  });
});
