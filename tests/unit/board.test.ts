import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { commitMove, currentLayout, initialBoard } from '@/core/board';
import { boundsOf, PIECE_IDS } from '@/core/pieces';

describe('board state', () => {
  it('AC-S002-1 starts with 11 pieces in the full view', () => {
    const b = initialBoard();
    expect(b.view).toBe('full');
    expect(Object.keys(currentLayout(b))).toHaveLength(11);
    expect(b.order).toHaveLength(10);
    expect(b.order).not.toContain('ball');
  });

  it('commit rounds once to integers and clamps into the view (AC-S003-1)', () => {
    fc.assert(
      fc.property(fc.constantFrom(...PIECE_IDS), fc.double({ min: -9000, max: 9000, noNaN: true }), fc.double({ min: -9000, max: 9000, noNaN: true }), (id, x, y) => {
        const next = commitMove(initialBoard(), id, { x, y });
        const p = currentLayout(next)[id];
        const b = boundsOf('full');
        expect(Number.isInteger(p.x) && Number.isInteger(p.y)).toBe(true);
        expect(p.x >= b.xMin && p.x <= b.xMax && p.y >= b.yMin && p.y <= b.yMax).toBe(true);
      }),
    );
  });

  it('moved piece goes on top of the others but never above the ball', () => {
    const next = commitMove(initialBoard(), 's1-1', { x: 1000, y: 1000 });
    expect(next.order[next.order.length - 1]).toBe('s1-1');
    expect(commitMove(initialBoard(), 'ball', { x: 5, y: 5 }).order).toEqual(initialBoard().order);
  });

  it('other pieces are untouched', () => {
    const b = initialBoard();
    const next = commitMove(b, 's2-gk', { x: 3000, y: 900 });
    for (const id of PIECE_IDS.filter((i) => i !== 's2-gk')) expect(currentLayout(next)[id]).toEqual(currentLayout(b)[id]);
  });
});
