import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { config } from '@/core/config';
import { DEFAULT_LAYOUTS, PIECES, PIECE_IDS } from '@/core/pieces';
import { apply, compact, foldSteps, isUndoable, newRecording, replay, undo, type Op, type Recording } from '@/core/recording';
import { graphemeCount, isolate } from '@/core/text';
import type { PieceId } from '@/core/types';
import { effectiveTitle } from '@/features/board/stepTitle';

/** QA pass 4 over STORY-025, 026, 028: Undo after merge, split and generated titles, hostile titles, the 100-step cap. */

const fresh = () => newRecording('full', DEFAULT_LAYOUTS.full);
const mv = (piece: PieceId, x: number, mode: 'newStep' | 'addToStep' = 'newStep', y = 800): Op => ({ type: 'move', piece, to: { x, y }, mode });
const run = (rec: Recording, ...ops: Op[]) => ops.reduce((r, o) => apply(r, o).rec, rec);
const shape = (rec: Recording) => foldSteps(rec).map((s) => s.actions.map((a) => `${a.pieceId}@${a.to.x},${a.to.y}`));
const titles = (rec: Recording) => foldSteps(rec).map((s) => effectiveTitle(s, PIECES));

describe('Undo after merge, split and generated titles', () => {
  it('undoing a merge of two generated titles gives each step the title of its own piece again', () => {
    const merged = run(fresh(), mv('s1-1', 900), mv('s2-1', 900), { type: 'merge', index: 1 });
    expect(titles(merged)).toEqual(['Side 1 player 2 and Side 2 player 2 move']);
    expect(titles(undo(merged)!)).toEqual(['Side 1 player 2 moves', 'Side 2 player 2 moves']);
  });

  it('undoing a split gives back one step that keeps a typed title and description, and a generated title stays generated', () => {
    const typed = run(fresh(), mv('s1-1', 900), mv('s2-1', 900, 'addToStep'), { type: 'text', index: 0, title: 'Overload', description: 'Left side' }, { type: 'split', index: 0 });
    const back = undo(typed)!;
    expect(foldSteps(back).map((s) => [s.title, s.description, s.autoTitle === true])).toEqual([['Overload', 'Left side', false]]);
    const generated = run(fresh(), mv('s1-1', 900), mv('s2-1', 900, 'addToStep'), { type: 'split', index: 0 });
    expect(titles(generated)).toEqual(['Side 1 player 2 moves', 'Side 2 player 2 moves']);
    expect(titles(undo(generated)!)).toEqual(['Side 1 player 2 and Side 2 player 2 move']);
  });

  it('split, then merge, then undo twice returns to the original step with its text', () => {
    const start = run(fresh(), mv('s1-1', 900), mv('s2-1', 900, 'addToStep'), { type: 'text', index: 0, title: 'T', description: 'D' });
    const round = run(start, { type: 'split', index: 0 }, { type: 'merge', index: 1 });
    expect(foldSteps(round).map((s) => [s.title, s.description])).toEqual([['T', 'D']]);
    const back = undo(undo(round)!)!;
    expect(foldSteps(back).map((s) => [s.title, s.description])).toEqual([['T', 'D']]);
    expect(shape(back)).toEqual(shape(start));
  });

  it('a title typed after a merge sits on the merged (earlier) step and is not lost or moved by Undo of the merge', () => {
    const r = run(fresh(), mv('s1-1', 900), mv('s2-1', 900), mv('s1-2', 900), { type: 'merge', index: 1 }, { type: 'text', index: 0, title: 'Kept' }, { type: 'text', index: 1, title: 'Later step' });
    const back = undo(r)!; // undoes the merge; the title typed on step 2 (merged) was addressed to the merged step
    expect(foldSteps(back)).toHaveLength(3);
    expect(foldSteps(back).map((s) => s.title)).toEqual(['Kept', '', '']);
  });

  it('a hostile log (indexes past the end, repeated merges and splits) never makes Undo produce a log that does not replay', () => {
    fc.assert(
      fc.property(
        fc.array(
          fc.oneof(
            { weight: 5, arbitrary: fc.record({ type: fc.constant('move' as const), piece: fc.constantFrom(...PIECE_IDS), to: fc.record({ x: fc.integer({ min: 0, max: 4000 }), y: fc.integer({ min: 0, max: 2000 }) }), mode: fc.constantFrom('newStep' as const, 'addToStep' as const) }) },
            { weight: 3, arbitrary: fc.record({ type: fc.constant('merge' as const), index: fc.integer({ min: -1, max: 6 }) }) },
            { weight: 3, arbitrary: fc.record({ type: fc.constant('split' as const), index: fc.integer({ min: -1, max: 6 }) }) },
            { weight: 3, arbitrary: fc.record({ type: fc.constant('text' as const), index: fc.integer({ min: -1, max: 6 }), title: fc.option(fc.constantFrom('', 'x', 'A\u202EB', '\ud83d\udc68\u200d\ud83d\udc69\u200d\ud83d\udc67'.repeat(100)), { nil: undefined }), description: fc.option(fc.constantFrom('', 'a\nb'), { nil: undefined }) }, { requiredKeys: ['type', 'index'] }) },
            { weight: 3, arbitrary: fc.record({ type: fc.constant('text' as const), index: fc.integer({ min: 0, max: 6 }), autoTitle: fc.constant(true as const) }) },
            { weight: 4, arbitrary: fc.constant('undo' as const) },
          ),
          { maxLength: 60 },
        ),
        (items) => {
          let rec = fresh();
          for (const it of items) {
            if (it === 'undo') {
              const before = rec;
              const u = undo(rec);
              if (!u) continue;
              rec = u;
              // The undone log replays cleanly and its structure is the structure before the last structural op.
              expect(replay(rec.initial, rec.view, rec.ops).refused).toBeUndefined();
              const k = before.ops.map(isUndoable).lastIndexOf(true);
              expect(shape(rec)).toEqual(shape({ ...before, ops: before.ops.slice(0, k) }));
            } else {
              rec = apply(rec, it as Op).rec;
            }
            for (const s of foldSteps(rec)) {
              if (s.autoTitle) expect(s.title).toBe('');
              expect(graphemeCount(effectiveTitle(s, PIECES))).toBeLessThanOrEqual(config.recording.titleMax);
              expect(graphemeCount(s.description)).toBeLessThanOrEqual(config.recording.descriptionMax);
              expect(new Set(s.actions.map((a) => a.pieceId)).size).toBe(s.actions.length);
              expect(s.actions.length).toBeLessThanOrEqual(config.recording.maxActionsPerStep);
            }
            expect(foldSteps(rec).length).toBeLessThanOrEqual(config.recording.maxSteps);
          }
          // Compaction keeps every title mode and text.
          const flat = (r: Recording) => foldSteps(r).map((s) => [s.title, s.autoTitle === true, s.description, s.actions]);
          expect(flat(compact(rec))).toEqual(flat(rec));
        },
      ),
      { numRuns: 300 },
    );
  });
});

describe('the 100-step cap with merge and split', () => {
  const hundred = () => {
    let r = fresh();
    for (let i = 0; i < config.recording.maxSteps; i++) r = run(r, mv(i % 2 ? 's1-2' : 's1-1', 600 + (i % 7) * 50 + (i % 2) * 7, 'newStep', 300 + i * 10));
    return r;
  };

  it('is exactly 100 steps, the 101st is refused, a split that would pass it is refused, and a merge frees room', () => {
    const r = hundred();
    expect(foldSteps(r)).toHaveLength(100);
    expect(apply(r, mv('s2-1', 1200)).refused).toBe('stepCap');
    // The 99th step gets 2 more actions, a 100th step gets 1: a split of either would pass 100 steps, so it is refused and nothing changes.
    const wide = run(fresh(), ...r.ops.slice(0, 99), mv('s2-1', 1200, 'addToStep'), mv('s2-2', 1300, 'addToStep'));
    expect(foldSteps(wide)).toHaveLength(99);
    const last = run(wide, mv('s1-1', 2000, 'newStep', 100));
    expect(foldSteps(last)).toHaveLength(100);
    const two = run(last, mv('s2-3', 1500, 'addToStep'));
    expect(foldSteps(two)[99]!.actions).toHaveLength(2);
    expect(apply(two, { type: 'split', index: 99 }).refused).toBe('stepCap');
    expect(apply(two, { type: 'split', index: 98 }).refused).toBe('stepCap'); // 3 actions: 100 - 1 + 3 = 102
  });

  it('merge at 100 frees a step, Undo of the merge returns to 100 with every title, and 100 Undo presses reach an empty recording', () => {
    const r = hundred();
    const merged = run(r, { type: 'merge', index: 99 });
    expect(foldSteps(merged).length === 100).toBe(false); // the last two steps move different pieces (s1-1 / s1-2), so it merged
    expect(foldSteps(merged)).toHaveLength(99);
    const back = undo(merged)!;
    expect(titles(back)).toEqual(titles(r));
    let cur: Recording | null = r;
    let presses = 0;
    while (cur && foldSteps(cur).length > 0) {
      cur = undo(cur);
      presses++;
      if (presses > 200) throw new Error('Undo does not terminate');
    }
    expect(presses).toBe(100);
  });
});

describe('hostile texts', () => {
  it('a generated title for two long names is cut to 80 graphemes without splitting a cluster', () => {
    const family = '\ud83d\udc68\u200d\ud83d\udc69\u200d\ud83d\udc67';
    const named = PIECES.map((p) => (p.id === 's1-1' || p.id === 's2-1' ? { ...p, name: family.repeat(60) } : p));
    const step = foldSteps(run(fresh(), mv('s1-1', 900), mv('s2-1', 900, 'addToStep')))[0]!;
    const title = effectiveTitle(step, named);
    expect(graphemeCount(title)).toBe(config.recording.titleMax);
    expect(title.endsWith(family)).toBe(true); // a whole cluster at the cut, never half of one
  });

  it('isolate wraps a quote in FSI and PDI, so an unterminated override typed by the user cannot reorder the message', () => {
    expect(isolate('x')).toBe('\u2068x\u2069');
  });
});
