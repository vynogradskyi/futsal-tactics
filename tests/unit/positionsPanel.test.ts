import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { config } from '@/core/config';
import { builtinId, mirrorLayout, PRESETS, presetById, presetOf, type PresetId } from '@/core/presets';
import { initialSession, presetBlock, reduce, type Intent } from '@/core/session';
import { currentLayout } from '@/core/board';

/**
 * STORY-149 (design-rules N7): the numbers of the right slot, the CSS that cannot read config, the removal of the left rail and `PresetId`
 * as `{kind, id}`. Synthetic data only.
 */
const css = readFileSync('src/styles.css', 'utf8');
const L = config.layout;
const run = (...intents: Intent[]) => intents.reduce(reduce, initialSession());

/** The board column's width: the viewport minus the menu (strip or panel) minus the right slot when it is open (N7 a). */
const boardColumn = (vw: number, menu: 'none' | 'strip' | 'expanded', slotOpen: boolean): number =>
  vw - (menu === 'none' ? 0 : menu === 'strip' ? L.menuStripWidth : L.menuWidth) - (slotOpen ? L.sideSlotWidth : 0);

describe('the right slot numbers (N7 a, TC-STORY-149-01, 14)', () => {
  it('are the agreed config values', () => {
    expect([L.sideSlotWidth, L.railOpenMinWidth, L.positionsDrawerWidth, L.positionsDrawerMaxVw]).toEqual([300, 1280, 320, 62]);
  });
  it('give the board columns of the table (strip 56, expanded 232)', () => {
    expect(boardColumn(1024, 'strip', true)).toBe(668); // accepted, OQ-2, PD-42
    expect(boardColumn(1100, 'strip', true)).toBe(744);
    expect(boardColumn(1280, 'strip', true)).toBe(924);
    expect(boardColumn(1280, 'expanded', true)).toBe(748);
    expect(boardColumn(1366, 'expanded', true)).toBe(834);
    expect(boardColumn(1366, 'strip', true)).toBe(1010);
    expect(boardColumn(1440, 'expanded', true)).toBe(908);
    expect(boardColumn(1920, 'expanded', true)).toBe(1388);
    expect([1024, 1280].map((w) => boardColumn(w, 'strip', false))).toEqual([968, 1224]);
    expect(boardColumn(1440, 'expanded', false)).toBe(1208);
  });
  it('keep the floor of 724 from the width where the panel opens by itself, in every state the menu allows there', () => {
    for (const vw of [L.railOpenMinWidth, 1366, L.menuOpenMinWidth, 1920]) {
      for (const menu of ['strip', 'expanded'] as const) expect(boardColumn(vw, menu, true)).toBeGreaterThanOrEqual(724);
    }
    // below it an expanded menu is not allowed with the slot open (the menu goes to the strip), so the only figure there is the strip's
    expect(boardColumn(L.railOpenMinWidth - 1, 'strip', true)).toBeGreaterThanOrEqual(668);
  });
});

describe('the CSS reads the slot and drawer widths from config through custom properties (TC-STORY-149-01, 12)', () => {
  const rule = (selector: string): string => {
    const i = css.indexOf(`${selector} {`);
    expect(i, selector).toBeGreaterThan(-1);
    return css.slice(i, css.indexOf('}', i));
  };
  it('the step list and the panel share ONE width, the variable the board sets from config.layout.sideSlotWidth', () => {
    expect(css).toMatch(/\.steps \{ width: var\(--slot-w, 300px\)/);
    expect(rule('.positions-aside')).toContain('width: var(--slot-w, 300px)');
    const board = readFileSync('src/features/board/BoardScreen.tsx', 'utf8');
    expect(board).toContain("'--slot-w': `${sideSlotWidth}px`");
    expect(board).toContain("'--drawer-w': `${positionsDrawerWidth}px`");
    expect(board).toContain("'--drawer-vw': positionsDrawerMaxVw");
  });
  it('the drawer is min(--drawer-w, --drawer-vw vw) plus the right safe area, at the right edge', () => {
    const r = rule('.positions-overlay');
    expect(r).toContain('right: 0');
    expect(r).toContain('min(var(--drawer-w, 320px), calc(var(--drawer-vw, 62) * 1vw)) + var(--safe-right)');
  });
  it('the fallback literals in the CSS equal the config values', () => {
    expect(L.sideSlotWidth).toBe(300);
    expect(L.positionsDrawerWidth).toBe(320);
    expect(L.positionsDrawerMaxVw).toBe(62);
  });
});

describe('the left rail is gone (AC 12, TC-STORY-149-12)', () => {
  const files = ['src/styles.css', 'src/phase2/phase2.css', 'src/features/shell/account.css', 'src/features/board/BoardScreen.tsx', 'src/features/presets/PositionsPanel.tsx', 'src/core/config.ts', 'src/phase2/menu/useMenuLayout.ts', 'src/phase2/menu/SideMenu.tsx', 'src/features/shell/menuBridge.ts'];
  it.each(files)('%s has no --rail-w, railWidth, positions-rail, railOpen, closeRail, railForced or a 244', (f) => {
    const src = readFileSync(f, 'utf8');
    for (const word of ['--rail-w', 'railWidth', 'positions-rail', 'railOpen:', 'closeRail', 'railForced']) expect(src, word).not.toContain(word);
    expect(src).not.toMatch(/\b244\b/);
  });
});

describe('PresetId is {kind, id} (AC 9, TC-STORY-149-09)', () => {
  it('a built-in reference applies the same layout as before, in one undoable operation', () => {
    const ref: PresetId = builtinId('startAttack');
    expect(ref).toEqual({ kind: 'builtin', id: 'startAttack' });
    const before = run({ type: 'move', id: 's1-1', to: { x: 1000, y: 900 } });
    const s = run({ type: 'move', id: 's1-1', to: { x: 1000, y: 900 } }, { type: 'applyPreset', id: ref, mirrored: false });
    expect(currentLayout(s.board)).toEqual(presetById('startAttack').layout);
    expect(s.offer?.kind === 'preset' && s.offer.preset).toEqual(ref);
    expect(currentLayout(reduce(s, { type: 'undoOffer' }).board)).toEqual(currentLayout(before.board));
  });
  it('the Left/Right mirror applies to Corner and Out only', () => {
    for (const p of PRESETS) {
      const s = run({ type: 'applyPreset', id: builtinId(p.id), mirrored: true });
      expect(currentLayout(s.board)).toEqual(p.mirrorable ? mirrorLayout(p.layout) : p.layout);
    }
  });
  it('a team reference has no source yet: it resolves to nothing and changes nothing (STORY-113 will fill it)', () => {
    const team: PresetId = { kind: 'team', id: 'p_1' };
    expect(presetOf(team)).toBeUndefined();
    const s = initialSession();
    expect(reduce(s, { type: 'applyPreset', id: team, mirrored: false })).toBe(s);
    expect(presetBlock(s, presetOf(builtinId('corner'))!)).toBeNull();
  });
});

describe('the team slot and the guest bundle (AC 9, TC-STORY-149-09)', () => {
  const panel = readFileSync('src/features/presets/PositionsPanel.tsx', 'utf8');
  it('the panel has the empty slot element and nothing of the account code', () => {
    expect(panel).toContain('data-slot="team-positions"');
    expect(panel).not.toMatch(/from '(@\/phase2|\.\.\/\.\.\/phase2|@\/contract|@\/adapters)/);
    expect(css).toContain('.team-slot:empty { display: none; }');
  });
});
