import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { config } from '@/core/config';
import { DEFAULT_LAYOUTS, PIECE_IDS } from '@/core/pieces';
import { apply, canUndo, foldSteps, newRecording, positionsAfter, undo, type Op, type Recording } from '@/core/recording';
import type { PieceId, Point } from '@/core/types';

const initial = DEFAULT_LAYOUTS.full;
const fresh = () => newRecording('full', initial);
const mv = (piece: PieceId, x: number, y: number, mode: 'newStep' | 'addToStep' = 'newStep'): Op => ({ type: 'move', piece, to: { x, y }, mode });
const run = (rec: Recording, ...ops: Op[]) => ops.reduce((r, o) => apply(r, o).rec, rec);

describe('recording model', () => {
  it('AC-S022-2 one drag appends one step with one action in integer cm', () => {
    const r = run(fresh(), mv('s1-1', 1000, 900));
    const steps = foldSteps(r);
    expect(steps).toHaveLength(1);
    expect(steps[0]!.actions).toEqual([{ pieceId: 's1-1', to: { x: 1000, y: 900 } }]);
  });

  it('keyframes and from are never stored: the log holds only ops', () => {
    const r = run(fresh(), mv('s1-1', 1000, 900), mv('ball', 2100, 1000));
    expect(JSON.stringify(r)).not.toMatch(/"from"|"after"|keyframe/);
    expect(positionsAfter(r.initial, foldSteps(r), 2)['ball']).toEqual({ x: 2100, y: 1000 });
  });

  it('AC-S024-1/2 add mode puts drags into the last step; first drag creates the step', () => {
    const r = run(fresh(), mv('s1-1', 1000, 900, 'addToStep'), mv('s1-2', 1200, 400, 'addToStep'));
    const steps = foldSteps(r);
    expect(steps).toHaveLength(1);
    expect(steps[0]!.actions.map((a) => a.pieceId)).toEqual(['s1-1', 's1-2']);
  });

  it('AC-S024-3 a second drag of the same piece replaces its end, one action per piece', () => {
    const r = run(fresh(), mv('s1-1', 1000, 900), mv('s1-1', 1100, 950, 'addToStep'));
    const steps = foldSteps(r);
    expect(steps[0]!.actions).toEqual([{ pieceId: 's1-1', to: { x: 1100, y: 950 } }]);
  });

  it('AC-S024-4 landing on the step start removes the action; an empty step disappears', () => {
    const start = initial['s1-1'];
    const r = run(fresh(), mv('s1-1', 1000, 900), mv('s1-1', start.x, start.y, 'addToStep'));
    expect(foldSteps(r)).toHaveLength(0);
    const r2 = run(fresh(), mv('s1-2', 1200, 400), mv('s1-1', 1000, 900, 'addToStep'), mv('s1-1', start.x, start.y, 'addToStep'));
    expect(foldSteps(r2)[0]!.actions.map((a) => a.pieceId)).toEqual(['s1-2']);
  });

  it('AC-S024-5/6 the 11-action cap is never exceeded and the ball can move with players', () => {
    let r = fresh();
    PIECE_IDS.forEach((id, i) => (r = run(r, mv(id, 500 + i * 100, 500, 'addToStep'))));
    expect(foldSteps(r)[0]!.actions).toHaveLength(config.recording.maxActionsPerStep);
    expect(foldSteps(r)[0]!.actions.some((a) => a.pieceId === 'ball')).toBe(true);
    const again = apply(r, mv('s1-1', 600, 600, 'addToStep'));
    expect(again.refused).toBeUndefined(); // replacing an existing action is allowed at the cap
    expect(foldSteps(again.rec)[0]!.actions).toHaveLength(11);
  });

  it('AC-S029-1/2 the 100-step cap refuses a new step, merging frees room', () => {
    let r = fresh();
    for (let i = 0; i < config.recording.maxSteps; i++) r = run(r, mv('s1-1', 100 + i, 900));
    expect(foldSteps(r)).toHaveLength(config.recording.maxSteps);
    const refused = apply(r, mv('s1-2', 1200, 400));
    expect(refused.refused).toBe('stepCap');
    expect(refused.rec).toBe(r);
    // add mode still works at the cap (AC-S024-8)
    expect(apply(r, mv('s1-2', 1200, 400, 'addToStep')).refused).toBeUndefined();
    // merge of two steps by different pieces frees a slot
    const r2 = run(fresh(), mv('s1-1', 1000, 900), mv('s1-2', 1200, 400), { type: 'merge', index: 1 });
    expect(foldSteps(r2)).toHaveLength(1);
  });

  it('AC-S025 merge refuses a shared piece; previous title wins', () => {
    let r = run(fresh(), mv('s1-1', 1000, 900), mv('s1-1', 1100, 900), mv('s1-2', 1200, 400));
    expect(apply(r, { type: 'merge', index: 1 }).refused).toBe('mergeSharedPiece');
    r = run(r, { type: 'text', index: 1, title: 'first' }, { type: 'text', index: 2, title: 'second' }, { type: 'merge', index: 2 });
    const steps = foldSteps(r);
    expect(steps).toHaveLength(2);
    expect(steps[1]!.title).toBe('first');
    expect(steps[1]!.actions).toHaveLength(2);
  });

  it('AC-S026 split makes one step per action in order; title stays on the first', () => {
    const r = run(fresh(), mv('s1-1', 1000, 900, 'addToStep'), mv('s1-2', 1200, 400, 'addToStep'), mv('s1-3', 1300, 1500, 'addToStep'), { type: 'text', index: 0, title: 'Attack' }, { type: 'split', index: 0 });
    const steps = foldSteps(r);
    expect(steps.map((s) => s.actions.map((a) => a.pieceId))).toEqual([['s1-1'], ['s1-2'], ['s1-3']]);
    expect(steps.map((s) => s.title)).toEqual(['Attack', '', '']);
  });

  it('AC-S028 text is cut to the grapheme limits and stripped of control characters', () => {
    const r = run(fresh(), mv('s1-1', 1000, 900), { type: 'text', index: 0, title: 'a\u0000b'.repeat(100), description: '\u{1F600}'.repeat(600) });
    const s = foldSteps(r)[0]!;
    expect(Array.from(s.title).length).toBeLessThanOrEqual(config.recording.titleMax);
    expect(s.title.includes('\u0000')).toBe(false);
    expect(Array.from(s.description).length).toBe(config.recording.descriptionMax);
  });

  it('AC-S027-4 nothing to undo; undo of a new step removes it and the piece goes back', () => {
    expect(canUndo(fresh())).toBe(false);
    expect(undo(fresh())).toBeNull();
    const r = run(fresh(), mv('s1-1', 1000, 900));
    const u = undo(r)!;
    expect(foldSteps(u)).toHaveLength(0);
    expect(positionsAfter(u.initial, foldSteps(u), 0)['s1-1']).toEqual(initial['s1-1']);
  });

  it('text edits are off the undo stack', () => {
    const r = run(fresh(), mv('s1-1', 1000, 900), mv('s1-2', 1200, 400), { type: 'text', index: 0, title: 'Keep' });
    const u = undo(r)!;
    expect(foldSteps(u)).toHaveLength(1);
    expect(foldSteps(u)[0]!.title).toBe('Keep');
  });
});

const pieceArb = fc.constantFrom(...PIECE_IDS);
const pointArb: fc.Arbitrary<Point> = fc.record({ x: fc.integer({ min: -200, max: 4200 }), y: fc.integer({ min: -200, max: 2200 }) });
const opArb: fc.Arbitrary<Op> = fc.oneof(
  { weight: 6, arbitrary: fc.record({ type: fc.constant('move' as const), piece: pieceArb, to: pointArb, mode: fc.constantFrom('newStep' as const, 'addToStep' as const) }) },
  { weight: 2, arbitrary: fc.record({ type: fc.constant('merge' as const), index: fc.integer({ min: 0, max: 8 }) }) },
  { weight: 2, arbitrary: fc.record({ type: fc.constant('split' as const), index: fc.integer({ min: 0, max: 8 }) }) },
  { weight: 1, arbitrary: fc.record({ type: fc.constant('text' as const), index: fc.integer({ min: 0, max: 8 }), title: fc.string({ maxLength: 120 }) }) },
);

describe('text edits and undo (review 2)', () => {
  const mv = (piece: PieceId, x: number, y: number): Op => ({ type: 'move', piece, to: { x, y }, mode: 'newStep' });
  const add = (r: Recording, o: Op): Recording => {
    const res = apply(r, o);
    expect(res.refused).toBeUndefined();
    return res.rec;
  };

  it('consecutive text edits of one step coalesce into one op', () => {
    let r = add(fresh(), mv('s1-1', 100, 100));
    for (const ch of ['a', 'ab', 'abc']) r = add(r, { type: 'text', index: 0, title: ch });
    r = add(r, { type: 'text', index: 0, description: 'd' });
    expect(r.ops).toHaveLength(2);
    expect(foldSteps(r)[0]).toMatchObject({ title: 'abc', description: 'd' });
  });

  it('a title typed after a merge does not land on another step when the merge is undone', () => {
    let r = fresh();
    r = add(r, mv('s1-1', 100, 100));
    r = add(r, mv('s1-2', 200, 200));
    r = add(r, mv('s1-3', 300, 300));
    r = add(r, { type: 'merge', index: 1 });
    r = add(r, { type: 'text', index: 1, title: 'X' });
    const back = undo(r)!;
    expect(foldSteps(back).map((s) => s.title)).toEqual(['', '', '']);
  });

  it('undo after a text edit still replays cleanly and keeps older titles', () => {
    let r = fresh();
    r = add(r, mv('s1-1', 100, 100));
    r = add(r, { type: 'text', index: 0, title: 'keep' });
    r = add(r, mv('s1-2', 200, 200));
    r = add(r, { type: 'text', index: 1, title: 'gone' });
    const back = undo(r)!;
    expect(foldSteps(back).map((s) => s.title)).toEqual(['keep']);
    let replay = fresh();
    for (const o of back.ops) replay = add(replay, o);
    expect(foldSteps(replay)).toEqual(foldSteps(back));
  });

  it('every undo of any sequence with text edits replays without a refusal', () => {
    fc.assert(
      fc.property(fc.array(opArb, { maxLength: 40 }), fc.integer({ min: 0, max: 10 }), (ops, times) => {
        let r = fresh();
        for (const o of ops) r = apply(r, o).rec;
        for (let k = 0; k < times; k++) r = undo(r) ?? r;
        let replay = fresh();
        for (const o of r.ops) {
          const res = apply(replay, o);
          expect(res.refused).toBeUndefined();
          replay = res.rec;
        }
      }),
      { numRuns: 300 },
    );
  });
});

describe('recording properties', () => {
  it('AC-S027-1 undo k times equals the state after operation n-k (structure and positions)', () => {
    fc.assert(
      fc.property(fc.array(opArb, { maxLength: 40 }), (ops) => {
        const shape = (r: Recording) => foldSteps(r).map((s) => s.actions);
        const snapshots: ReturnType<typeof shape>[] = [shape(fresh())];
        let r = fresh();
        for (const op of ops) {
          const res = apply(r, op);
          if (res.refused || op.type === 'text') continue; // refused ops and text edits are not on the stack
          r = res.rec;
          snapshots.push(shape(r));
        }
        let back: Recording | null = r;
        for (let k = snapshots.length - 2; k >= 0; k--) {
          back = undo(back!);
          expect(back).not.toBeNull();
          expect(shape(back!)).toEqual(snapshots[k]);
        }
        expect(undo(back!)).toBeNull();
      }),
      { numRuns: 200 },
    );
  });

  it('invariants hold for any operation sequence: one action per piece per step, caps, no empty step, folding is deterministic', () => {
    fc.assert(
      fc.property(fc.array(opArb, { maxLength: 60 }), (ops) => {
        let r = fresh();
        for (const op of ops) r = apply(r, op).rec;
        const steps = foldSteps(r);
        expect(steps.length).toBeLessThanOrEqual(config.recording.maxSteps);
        for (const s of steps) {
          expect(s.actions.length).toBeGreaterThan(0);
          expect(s.actions.length).toBeLessThanOrEqual(config.recording.maxActionsPerStep);
          expect(new Set(s.actions.map((a) => a.pieceId)).size).toBe(s.actions.length);
          for (const a of s.actions) expect(Number.isInteger(a.to.x) && Number.isInteger(a.to.y)).toBe(true);
        }
        expect(foldSteps(JSON.parse(JSON.stringify(r)) as Recording)).toEqual(steps);
      }),
      { numRuns: 200 },
    );
  });
});
