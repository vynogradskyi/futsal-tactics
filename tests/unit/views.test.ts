import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { currentLayout } from '@/core/board';
import { parseStored, serialize } from '@/core/persist';
import { boundsOf, DEFAULT_LAYOUTS, PIECE_IDS } from '@/core/pieces';
import { builtinId, PRESETS } from '@/core/presets';
import { initialSession, reduce, stepsOf, type Intent, type SessionState } from '@/core/session';
import type { Layout, PieceId, Point } from '@/core/types';

const run = (s: SessionState, ...i: Intent[]) => i.reduce(reduce, s);
const mv = (id: PieceId, x: number, y: number): Intent => ({ type: 'move', id, to: { x, y } });
const toHalf: Intent = { type: 'setView', view: 'half' };
const toFull: Intent = { type: 'setView', view: 'full' };
const inHalf = (p: Point) => {
  const b = boundsOf('half');
  return p.x >= b.xMin && p.x <= b.xMax && p.y >= b.yMin && p.y <= b.yMax;
};

describe('per-view state and the first entry into Half (STORY-007)', () => {
  it('AC-S007-1 Full positions are exactly the same after Half and back, including pieces outside the Half view', () => {
    const before = run(initialSession(), mv('s1-1', 1000, 900), mv('s1-gk', 50, 1200), mv('ball', 3000, 400));
    const s = run(before, toHalf, mv('s2-1', 3100, 700), toFull);
    expect(s.board.layouts.full).toEqual(before.board.layouts.full);
    expect(s.board.view).toBe('full');
  });

  it('AC-S007-2 on first entry pieces inside the half keep their position, the others go to the Half default slots, and an Undo is offered', () => {
    const before = run(initialSession(), mv('s1-1', 3000, 900), mv('s2-1', 500, 500));
    const s = run(before, toHalf);
    const half = currentLayout(s.board);
    for (const id of PIECE_IDS) {
      const from = before.board.layouts.full[id];
      expect(half[id]).toEqual(inHalf(from) ? from : DEFAULT_LAYOUTS.half[id]);
    }
    expect(half['s1-1']).toEqual({ x: 3000, y: 900 });
    expect(half['s2-1']).toEqual(DEFAULT_LAYOUTS.half['s2-1']);
    const outside = PIECE_IDS.filter((id) => !inHalf(before.board.layouts.full[id])).length;
    expect(s.offer).toMatchObject({ kind: 'view', moved: outside });
    expect(outside).toBeGreaterThan(0);
    // No later switch places or offers anything.
    const again = run(s, { type: 'dismissOffer' }, toFull, toHalf);
    expect(again.board.layouts.half).toEqual(s.board.layouts.half);
    expect(again.offer).toBeNull();
  });

  it('AC-S007-2 property: after the first entry every piece is on its Full position when that is visible, else on its default slot, and inside the Half area', () => {
    const point = fc.record({ x: fc.integer({ min: -200, max: 4200 }), y: fc.integer({ min: -200, max: 2200 }) });
    fc.assert(
      fc.property(fc.array(point, { minLength: 11, maxLength: 11 }), (pts) => {
        const full = Object.fromEntries(PIECE_IDS.map((id, i) => [id, pts[i]!])) as Layout;
        const start = { ...initialSession(), board: { ...initialSession().board, layouts: { full, half: null } } };
        const s = run(start, toHalf);
        const half = currentLayout(s.board);
        let moved = 0;
        for (const id of PIECE_IDS) {
          expect(inHalf(half[id])).toBe(true);
          if (inHalf(full[id])) expect(half[id]).toEqual(full[id]);
          else {
            expect(half[id]).toEqual(DEFAULT_LAYOUTS.half[id]);
            moved++;
          }
        }
        expect(s.board.layouts.full).toBe(full);
        expect(s.offer === null ? 0 : s.offer.kind === 'view' ? s.offer.moved : -1).toBe(moved);
      }),
    );
  });

  it('AC-S007-3 Undo returns to Full and Half is "not yet opened": the next entry repeats the same placement', () => {
    const start = run(initialSession(), mv('s1-1', 1200, 900));
    const entered = run(start, toHalf);
    const back = run(entered, { type: 'undoOffer' });
    expect(back.board.view).toBe('full');
    expect(back.board.layouts.half).toBeNull();
    expect(back.board).toEqual(start.board);
    expect(back.offer).toBeNull();
    expect(run(back, toHalf).board.layouts.half).toEqual(entered.board.layouts.half);
  });

  it('AC-S007-2 no Undo toast when nothing had to move', () => {
    const inside: Layout = Object.fromEntries(PIECE_IDS.map((id) => [id, { x: 3000, y: 1000 }])) as Layout;
    const s = run({ ...initialSession(), board: { ...initialSession().board, layouts: { full: inside, half: null } } }, toHalf);
    expect(s.offer).toBeNull();
    expect(s.board.view).toBe('half');
  });

  it('AC-S007-4/5 each view keeps its own layout and a move in one never changes the other', () => {
    let s = run(initialSession(), toHalf, mv('s1-3', 3100, 500));
    const half1 = currentLayout(s.board);
    s = run(s, toFull);
    expect(s.board.layouts.half).toEqual(half1);
    const fullBefore = s.board.layouts.full;
    s = run(s, mv('s1-2', 1300, 1200), toHalf);
    expect(currentLayout(s.board)).toEqual(half1); // Half as I left it, not the default, and not touched by the Full move
    expect(s.board.layouts.full['s1-2']).toEqual({ x: 1300, y: 1200 });
    expect(fullBefore['s1-2']).not.toEqual({ x: 1300, y: 1200 });
  });

  it('AC-S007-6 both layouts survive a reload', () => {
    const s = run(initialSession(), mv('s1-1', 1000, 800), toHalf, mv('s1-3', 3100, 500));
    const back = parseStored(JSON.stringify(serialize(s)))!;
    expect(back.board.layouts).toEqual(s.board.layouts);
    expect(back.board.view).toBe('half');
  });

  it('AC-S007-7 the first-entry Undo is a different offer from the recording Undo and from the preset Undo', () => {
    const entered = run(initialSession(), toHalf);
    expect(entered.offer?.kind).toBe('view');
    expect(run(initialSession(), { type: 'applyPreset', id: builtinId('startAttack'), mirrored: false }).offer?.kind).toBe('preset');
    // The first-entry offer is gone as soon as anything else happens, so the two Undos never act on each other.
    expect(run(entered, mv('s1-1', 3000, 900)).offer).toBeNull();
    expect(run(entered, { type: 'startRecording' }).offer).toBeNull();
  });
});

describe('Reset per view (STORY-008)', () => {
  it('AC-S008-1 returns only the current view to its default slots, offers an Undo, and leaves the other view alone', () => {
    const s0 = run(initialSession(), mv('s1-1', 1000, 800), toHalf, mv('s1-3', 3100, 500));
    const half0 = s0.board.layouts.half;
    const s = run(s0, toFull, { type: 'reset' });
    expect(s.board.layouts.full).toEqual(DEFAULT_LAYOUTS.full);
    expect(s.board.layouts.half).toEqual(half0);
    expect(s.offer?.kind).toBe('reset');
    const back = run(s, { type: 'undoOffer' });
    expect(back.board).toEqual(run(s0, toFull).board);
  });

  it('AC-S008-5 Reset on Half uses the Half default and leaves Full unchanged', () => {
    const s0 = run(initialSession(), mv('s1-1', 1000, 800), toHalf, mv('s1-3', 3100, 500));
    const s = run(s0, { type: 'reset' });
    expect(s.board.layouts.half).toEqual(DEFAULT_LAYOUTS.half);
    expect(s.board.layouts.full).toBe(s0.board.layouts.full);
    expect(s.board.view).toBe('half');
  });

  it('AC-S008-2 with finished steps Reset drops the recording; Undo brings positions and steps back in review', () => {
    const rev = run(initialSession(), { type: 'startRecording' }, mv('s1-1', 1000, 900), mv('s1-2', 1300, 500), { type: 'stop' });
    expect(stepsOf(rev)).toHaveLength(2);
    const s = run(rev, { type: 'reset' });
    expect(s.mode).toBe('idle');
    expect(s.rec).toBeNull();
    expect(currentLayout(s.board)).toEqual(DEFAULT_LAYOUTS.full);
    const back = run(s, { type: 'undoOffer' });
    expect(back.mode).toBe('review');
    expect(stepsOf(back)).toHaveLength(2);
    expect(back.rec).toBe(rev.rec);
    expect(back.activeStep).toBe(rev.activeStep);
  });

  it('AC-S008-3/6 recording and playback refuse Reset with a reason and change nothing', () => {
    const rec = run(initialSession(), { type: 'startRecording' }, mv('s1-1', 1000, 900));
    const a = run(rec, { type: 'reset' });
    expect(a.notice).toEqual({ kind: 'resetBlocked', why: 'recording' });
    expect(a.rec).toBe(rec.rec);
    expect(a.board).toBe(rec.board);
    const play = run(rec, { type: 'stop' }, { type: 'play' });
    expect(run(play, { type: 'reset' }).notice).toEqual({ kind: 'resetBlocked', why: 'playing' });
    expect(run(play, { type: 'reset' }).mode).toBe('playing');
  });

  it('AC-S109-5 Reset after any preset returns the default formation of the view, not the preset', () => {
    for (const p of PRESETS) {
      const s = run(initialSession(), { type: 'applyPreset', id: builtinId(p.id), mirrored: false }, { type: 'reset' });
      expect(s.board.view).toBe(p.view);
      expect(currentLayout(s.board)).toEqual(DEFAULT_LAYOUTS[p.view]);
    }
  });
});
