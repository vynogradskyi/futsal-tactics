import { describe, expect, it } from 'vitest';
import { currentLayout } from '@/core/board';
import { DEFAULT_LAYOUTS } from '@/core/pieces';
import { displayedLayout, initialSession, reduce, stepsOf, type Intent, type SessionState } from '@/core/session';

const run = (s: SessionState, ...i: Intent[]) => i.reduce(reduce, s);
const mv = (id: 's1-1' | 's1-2' | 'ball', x: number, y: number): Intent => ({ type: 'move', id, to: { x, y } });

describe('session (AC-S022)', () => {
  it('AC-S022-7 outside recording a drag moves the board and records nothing', () => {
    const s = run(initialSession(), mv('s1-1', 1000, 900));
    expect(s.rec).toBeNull();
    expect(currentLayout(s.board)['s1-1']).toEqual({ x: 1000, y: 900 });
  });

  it('AC-S022-1/2 Record captures the current layout; each drag adds a step', () => {
    let s = run(initialSession(), mv('s1-1', 1000, 900), { type: 'startRecording' });
    expect(s.rec!.initial['s1-1']).toEqual({ x: 1000, y: 900 });
    s = run(s, mv('s1-1', 1200, 900), mv('s1-2', 1300, 500));
    expect(stepsOf(s)).toHaveLength(2);
    expect(displayedLayout(s)['s1-2']).toEqual({ x: 1300, y: 500 });
  });

  it('AC-S022-5 Stop with zero steps shows the message and recording continues', () => {
    const s = run(initialSession(), { type: 'startRecording' }, { type: 'stop' });
    expect(s.mode).toBe('recording');
    expect(s.notice).toEqual({ kind: 'needSteps' });
  });

  it('AC-S022-6 Stop with steps keeps them for review; the add toggle resets (AC-S024-7)', () => {
    const s = run(initialSession(), { type: 'startRecording' }, { type: 'toggleAdd' }, mv('s1-1', 1000, 900), { type: 'stop' });
    expect(s.mode).toBe('review');
    expect(s.addToStep).toBe(false);
    expect(stepsOf(s)).toHaveLength(1);
  });

  it('AC-S024-1 the toggle is off at the start of every recording', () => {
    let s = run(initialSession(), { type: 'startRecording' }, { type: 'toggleAdd' }, mv('s1-1', 1000, 900), { type: 'stop' }, { type: 'startRecording' });
    expect(s.addToStep).toBe(false);
    s = run(s, { type: 'toggleAdd' });
    expect(s.addToStep).toBe(true);
  });

  it('AC-S022-4 a release outside the bounds records the clamped position', () => {
    const s = run(initialSession(), { type: 'startRecording' }, mv('s1-1', 99999, -99999));
    expect(stepsOf(s)[0]!.actions[0]!.to).toEqual({ x: 4200, y: -200 });
  });

  it('review: pieces cannot be dragged, undo still works (AC-S027-5)', () => {
    let s = run(initialSession(), { type: 'startRecording' }, mv('s1-1', 1000, 900), mv('s1-2', 1300, 500), { type: 'stop' });
    expect(stepsOf(run(s, mv('ball', 5, 5)))).toHaveLength(2);
    s = run(s, { type: 'undo' });
    expect(stepsOf(s)).toHaveLength(1);
    expect(s.mode).toBe('review');
  });

  it('AC-S022-9 discard leaves the board where the pieces stand; a later recording starts from there', () => {
    const s = run(initialSession(), { type: 'startRecording' }, mv('s1-1', 1000, 900), { type: 'stop' }, { type: 'discard' });
    expect(s.mode).toBe('idle');
    expect(s.rec).toBeNull();
    expect(currentLayout(s.board)['s1-1']).toEqual({ x: 1000, y: 900 });
  });

  it('refused moves carry a notice and change nothing', () => {
    const s = run(initialSession(), { type: 'startRecording' }, { type: 'merge', index: 3 });
    expect(s.notice).toEqual({ kind: 'refused', why: 'badIndex' });
    expect(stepsOf(s)).toHaveLength(0);
  });

  it('selecting a step shows the state after it', () => {
    let s = run(initialSession(), { type: 'startRecording' }, mv('s1-1', 1000, 900), mv('s1-1', 1500, 900), { type: 'stop' });
    s = run(s, { type: 'selectStep', index: 0 });
    expect(displayedLayout(s)['s1-1']).toEqual({ x: 1000, y: 900 });
    s = run(s, { type: 'selectStep', index: -1 });
    expect(displayedLayout(s)['s1-1']).toEqual(DEFAULT_LAYOUTS.full['s1-1']);
  });

  it('playback only starts from review and closes back to review', () => {
    const idle = run(initialSession(), { type: 'play' });
    expect(idle.mode).toBe('idle');
    let s = run(initialSession(), { type: 'startRecording' }, mv('s1-1', 1000, 900), { type: 'stop' }, { type: 'play' });
    expect(s.mode).toBe('playing');
    s = run(s, { type: 'closePlayback' });
    expect(s.mode).toBe('review');
  });
});
