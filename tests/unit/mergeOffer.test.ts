import { describe, expect, it } from 'vitest';
import { initialSession, reduce, stepsOf, type Intent, type SessionState } from '@/core/session';
import type { PieceId } from '@/core/types';
import { PIECES } from '@/core/pieces';
import { noticeText } from '@/features/board/Toast';

const mv = (id: PieceId, x: number): Intent => ({ type: 'move', id, to: { x, y: 800 } });
const run = (s: SessionState, ...is: Intent[]) => is.reduce(reduce, s);
const rec = () => run(initialSession(), { type: 'startRecording' });

describe('AC-S025-3 the merge refusal names the piece', () => {
  it('carries the pieces that move in both steps and says their names', () => {
    const one = run(rec(), mv('s1-1', 900), mv('s2-1', 900), mv('s1-1', 1000), { type: 'merge', index: 2 });
    expect(one.notice).toBeNull(); // step 3 (s1-1) and step 2 (s2-1) share nothing, so it merged
    const both = run(rec(), { type: 'toggleAdd' }, mv('s1-1', 900), mv('s2-1', 900), { type: 'toggleAdd' }, mv('s1-1', 1000), { type: 'toggleAdd' }, mv('s2-1', 1000), { type: 'merge', index: 1 });
    expect(both.notice).toEqual({ kind: 'refused', why: 'mergeSharedPiece', pieces: ['s1-1', 's2-1'] });
    expect(noticeText(both.notice!, PIECES)).toMatch(/^Cannot merge: .* move in both steps/);
    expect(stepsOf(both)).toHaveLength(2); // nothing changed
  });

  it('names a piece by its name when it has one', () => {
    const named = PIECES.map((p) => (p.id === 's1-1' ? { ...p, name: 'Alex' } : p));
    const s = run(rec(), mv('s1-1', 900), mv('s1-1', 1000), { type: 'merge', index: 1 });
    expect(noticeText(s.notice!, named)).toBe('Cannot merge: \u2068Alex\u2069 moves in both steps, and the middle position would be lost. Move on or split first.');
  });
});

describe('AC-S025-2 a merge offers Undo that names what was dropped', () => {
  const two = () => run(rec(), mv('s1-1', 900), mv('s2-1', 900));

  it('quotes the later step own title and description; a generated title is not quoted', () => {
    const s = run(two(), { type: 'text', index: 1, title: 'Late', description: 'Details' }, { type: 'merge', index: 1 });
    expect(s.offer).toMatchObject({ kind: 'merge', title: 'Late', description: 'Details' });
    const plain = run(two(), { type: 'merge', index: 1 });
    expect(plain.offer).toMatchObject({ kind: 'merge', title: '', description: '' });
  });

  it('the Undo restores both steps with their own texts; any other change drops the offer', () => {
    const merged = run(two(), { type: 'text', index: 1, title: 'Late' }, { type: 'merge', index: 1 });
    expect(stepsOf(merged)).toHaveLength(1);
    const back = reduce(merged, { type: 'undoOffer' });
    expect(stepsOf(back).map((x) => x.title)).toEqual(['', 'Late']);
    expect(back.offer).toBeNull();
    expect(reduce(merged, { type: 'text', index: 0, title: 'x' }).offer).toBeNull();
  });

  it('works in review, and a refused merge makes no offer', () => {
    const review = run(two(), { type: 'stop' }, { type: 'merge', index: 1 });
    expect(review.mode).toBe('review');
    expect(review.offer?.kind).toBe('merge');
    const same = run(rec(), mv('s1-1', 900), mv('s1-1', 1000), { type: 'merge', index: 1 });
    expect(same.offer).toBeNull();
  });
});
