import { describe, expect, it } from 'vitest';
import { DEFAULT_LAYOUTS, PIECES } from '@/core/pieces';
import { apply, compact, foldSteps, newRecording, type Op, type Recording } from '@/core/recording';
import { parseStored, serialize } from '@/core/persist';
import { initialSession } from '@/core/session';
import type { PieceId } from '@/core/types';
import { autoTitle, effectiveTitle, stepName } from '@/features/board/stepTitle';

const fresh = () => newRecording('full', DEFAULT_LAYOUTS.full);
const mv = (piece: PieceId, x: number, mode: 'newStep' | 'addToStep' = 'newStep'): Op => ({ type: 'move', piece, to: { x, y: 800 }, mode });
const run = (rec: Recording, ...ops: Op[]) => ops.reduce((r, o) => apply(r, o).rec, rec);
const titleOf = (rec: Recording, i = 0) => effectiveTitle(foldSteps(rec)[i]!, PIECES);

describe('AC-S028-2/3 generated step titles', () => {
  it('names one piece, two pieces, and counts three or more', () => {
    const one = run(fresh(), mv('s1-1', 900));
    expect(titleOf(one)).toBe('Side 1 player 2 moves');
    const two = run(one, mv('s1-2', 900, 'addToStep'));
    expect(titleOf(two)).toBe('Side 1 player 2 and Side 1 player 3 move');
    const three = run(two, mv('ball', 900, 'addToStep'));
    expect(titleOf(three)).toBe('3 pieces move');
  });

  it('uses the name of a piece when it has one', () => {
    const named = PIECES.map((p) => (p.id === 's1-1' ? { ...p, name: 'Alex' } : p));
    const step = foldSteps(run(fresh(), mv('s1-1', 900)))[0]!;
    expect(autoTitle(step, named)).toBe('Alex moves');
  });

  it('regenerates when the actions change, until the user edits the title', () => {
    let r = run(fresh(), mv('s1-1', 900));
    expect(titleOf(r)).toBe('Side 1 player 2 moves');
    r = run(r, mv('s1-2', 900, 'addToStep'));
    expect(titleOf(r)).toContain(' and ');
    r = run(r, { type: 'text', index: 0, title: 'Pass to the pivot' }, mv('ball', 900, 'addToStep'));
    expect(titleOf(r)).toBe('Pass to the pivot'); // an edited title is never overwritten
  });

  it('a title the user cleared stays empty (no caption) and reads Step n in lists', () => {
    const r = run(fresh(), mv('s1-1', 900), { type: 'text', index: 0, title: '' });
    const step = foldSteps(r)[0]!;
    expect(effectiveTitle(step, PIECES)).toBe('');
    expect(stepName(step, 0, PIECES)).toBe('Step 1');
  });

  it('autoTitle on a text op gives the title back to the generator, and typing replaces it', () => {
    let r = run(fresh(), mv('s1-1', 900), { type: 'text', index: 0, title: 'Mine' }, { type: 'text', index: 0, autoTitle: true });
    expect(titleOf(r)).toBe('Side 1 player 2 moves');
    r = run(r, { type: 'text', index: 0, autoTitle: true }, { type: 'text', index: 0, title: 'Typed' });
    expect(foldSteps(r)[0]!.autoTitle).toBeUndefined();
    expect(titleOf(r)).toBe('Typed');
    expect(r.ops.filter((o) => o.type === 'text')).toHaveLength(1); // one edit in the log
  });

  it('the merged step keeps the previous step title mode, so a generated title follows the merged actions', () => {
    const r = run(fresh(), mv('s1-1', 900), mv('s1-2', 900), { type: 'merge', index: 1 });
    expect(titleOf(r)).toContain(' and ');
  });

  it('survives compaction and a stored round trip', () => {
    const r = run(fresh(), mv('s1-1', 900), mv('s1-2', 900), { type: 'text', index: 1, title: 'Own' });
    expect(foldSteps(compact(r)).map((s) => [s.title, s.autoTitle === true])).toEqual(foldSteps(r).map((s) => [s.title, s.autoTitle === true]));
    const session = { ...initialSession(), mode: 'review' as const, rec: r, activeStep: 1 };
    const back = parseStored(JSON.stringify(serialize(session)));
    expect(foldSteps(back!.rec!).map((s) => [s.title, s.autoTitle === true])).toEqual([['', true], ['Own', false]]);
  });
});

describe('AC-S026-1 split suggests titles for the other parts', () => {
  const three = (...extra: Op[]) =>
    run(fresh(), mv('s1-1', 900), mv('s1-2', 900, 'addToStep'), mv('s2-1', 900, 'addToStep'), ...extra, { type: 'split', index: 0 });

  it('a typed title stays on the first part, the others get generated titles of their own piece', () => {
    const steps = foldSteps(three({ type: 'text', index: 0, title: 'Attack', description: 'Why' }));
    expect(steps.map((s) => effectiveTitle(s, PIECES))).toEqual(['Attack', 'Side 1 player 3 moves', 'Side 2 player 2 moves']);
    expect(steps.map((s) => s.description)).toEqual(['Why', '', '']);
  });

  it('a generated title on the split step is regenerated for the first part as well', () => {
    const steps = foldSteps(three());
    expect(steps.map((s) => effectiveTitle(s, PIECES))).toEqual(['Side 1 player 2 moves', 'Side 1 player 3 moves', 'Side 2 player 2 moves']);
  });

  it('a split step survives compaction with the same titles', () => {
    const r = three({ type: 'text', index: 0, title: 'Attack' });
    expect(foldSteps(compact(r)).map((s) => effectiveTitle(s, PIECES))).toEqual(foldSteps(r).map((s) => effectiveTitle(s, PIECES)));
  });
});
