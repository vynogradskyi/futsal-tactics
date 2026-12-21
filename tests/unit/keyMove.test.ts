import { describe, expect, it } from 'vitest';
import { config } from '@/core/config';
import { DEFAULT_LAYOUTS } from '@/core/pieces';
import { initialSession, reduce, stepsOf, type Intent, type SessionState } from '@/core/session';
import { keyboardStepPx } from '@/core/viewport';

const run = (s: SessionState, ...is: Intent[]) => is.reduce(reduce, s);
const rec = () => run(initialSession(), { type: 'startRecording' });
const key = (to: { x: number; y: number }, at: number, id: 's1-1' | 's2-1' = 's1-1'): Intent => ({ type: 'keyMove', id, to, at });
const start = DEFAULT_LAYOUTS.full['s1-1'];

describe('keyboard moves (AC-S004)', () => {
  it('uses 1.25% of the drawn court width, 5% with Shift', () => {
    expect(keyboardStepPx(800, false)).toBeCloseTo(10, 6);
    expect(keyboardStepPx(800, true)).toBeCloseTo(40, 6);
    expect(config.keyboard.mergeWindowMs).toBe(600);
  });

  it('AC-S004-2 presses on one piece inside 600 ms are one action, a press after 600 ms is a new action', () => {
    let s = run(rec(), key({ x: start.x + 50, y: start.y }, 1000), key({ x: start.x + 100, y: start.y }, 1500));
    expect(stepsOf(s)).toHaveLength(1);
    expect(stepsOf(s)[0]!.actions).toEqual([{ pieceId: 's1-1', to: { x: start.x + 100, y: start.y } }]);
    // The window slides: each press is measured from the previous one.
    s = run(s, key({ x: start.x + 150, y: start.y }, 2100));
    expect(stepsOf(s)).toHaveLength(1);
    s = run(s, key({ x: start.x + 200, y: start.y }, 2701));
    expect(stepsOf(s)).toHaveLength(2);
  });

  it('exactly 600 ms still merges', () => {
    const s = run(rec(), key({ x: start.x + 50, y: start.y }, 0), key({ x: start.x + 100, y: start.y }, 600));
    expect(stepsOf(s)).toHaveLength(1);
  });

  it('another piece, or any other intent in between, ends the run', () => {
    const other = DEFAULT_LAYOUTS.full['s2-1'];
    let s = run(rec(), key({ x: start.x + 50, y: start.y }, 0), key({ x: other.x - 50, y: other.y }, 100, 's2-1'));
    expect(stepsOf(s)).toHaveLength(2);
    s = run(rec(), key({ x: start.x + 50, y: start.y }, 0), { type: 'text', index: 0, title: 'x' }, key({ x: start.x + 100, y: start.y }, 100));
    expect(stepsOf(s)).toHaveLength(2);
  });

  it('arrowing back to the start inside the run removes the action again', () => {
    const s = run(rec(), key({ x: start.x + 50, y: start.y }, 0), key({ x: start.x, y: start.y }, 100));
    expect(stepsOf(s)).toHaveLength(0);
  });

  it('in add mode every press stays in the one step', () => {
    const s = run(rec(), key({ x: start.x + 50, y: start.y }, 0), { type: 'toggleAdd' }, key({ x: start.x + 100, y: start.y }, 5000));
    expect(stepsOf(s)).toHaveLength(1);
  });

  it('outside recording a key move just moves the piece, and review or playback ignore it', () => {
    const idle = run(initialSession(), key({ x: start.x + 50.4, y: start.y }, 0));
    expect(idle.board.layouts.full['s1-1']).toEqual({ x: start.x + 50, y: start.y });
    const review = run(rec(), key({ x: start.x + 50, y: start.y }, 0), { type: 'stop' });
    expect(run(review, key({ x: start.x + 90, y: start.y }, 9000))).toBe(review);
  });

  it('is clamped to the court plus margin and rounded to integer centimetres', () => {
    const s = run(initialSession(), key({ x: -9999, y: 1000.6 }, 0));
    expect(s.board.layouts.full['s1-1']).toEqual({ x: -200, y: 1001 });
  });
});
