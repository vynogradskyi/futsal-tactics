import { describe, expect, it } from 'vitest';
import { currentLayout } from '@/core/board';
import { DEFAULT_LAYOUTS, PIECES } from '@/core/pieces';
import { builtinId, presetById, presetLayout } from '@/core/presets';
import { displayedLayout, initialSession, presetBlock, presetsLocked, reduce, stepsOf, type Intent, type SessionState } from '@/core/session';

const run = (s: SessionState, ...i: Intent[]) => i.reduce(reduce, s);
const apply = (id: Parameters<typeof presetById>[0], mirrored = false): Intent => ({ type: 'applyPreset', id: builtinId(id), mirrored });
const mv = (x: number, y: number): Intent => ({ type: 'move', id: 's1-1', to: { x, y } });

describe('applying a preset (STORY-109, 111)', () => {
  it('AC-S109-2 puts both sides and the ball on the preset layout and leaves the other court untouched', () => {
    const before = initialSession();
    const s = run(before, apply('startDefence'));
    expect(s.board.layouts.full).toEqual(presetById('startDefence').layout);
    expect(s.board.layouts.half).toBeNull();
    expect(s.board.view).toBe('full');
    expect(s.board.order).toBe(before.board.order);
  });

  it('AC-S109-3 a preset of the other court switches the court when idle, and one Undo restores court and positions', () => {
    const before = run(initialSession(), mv(1000, 900));
    const s = run(before, apply('corner'));
    expect(s.board.view).toBe('half');
    expect(currentLayout(s.board)).toEqual(presetById('corner').layout);
    expect(s.board.layouts.full).toBe(before.board.layouts.full); // untouched, same object
    const back = run(s, { type: 'undoOffer' });
    expect(back.board).toBe(before.board);
    expect(back.board.layouts.half).toBeNull(); // "not yet opened" again
    expect(back.offer).toBeNull();
  });

  it('AC-S109-3 when the half court already had its own layout, Undo brings that layout back', () => {
    const half = run(initialSession(), apply('corner'), apply('startAttack'));
    expect(half.board.view).toBe('full');
    const s = run(half, apply('out'));
    expect(s.board.layouts.half).toEqual(presetById('out').layout);
    expect(run(s, { type: 'undoOffer' }).board.layouts.half).toEqual(presetById('corner').layout);
  });

  it('AC-S109-6 creates no step and no action', () => {
    const s = run(initialSession(), { type: 'startRecording' }, apply('startAttack'));
    expect(stepsOf(s)).toHaveLength(0);
    expect(s.rec!.ops).toHaveLength(0);
  });

  it('AC-S109-4 offers one Undo that returns the previous positions exactly', () => {
    const before = run(initialSession(), mv(1000, 900));
    const s = run(before, apply('startAttack'));
    expect(s.offer?.kind === 'preset' && s.offer.preset).toEqual({ kind: 'builtin', id: 'startAttack' });
    expect(run(s, { type: 'undoOffer' }).board).toEqual(before.board);
  });

  it('drops the offered Undo as soon as anything else changes the board', () => {
    const s = run(initialSession(), apply('startAttack'));
    expect(run(s, mv(1500, 900)).offer).toBeNull();
    expect(run(s, { type: 'startRecording' }).offer).toBeNull();
    expect(run(s, { type: 'dismissOffer' }).offer).toBeNull();
    expect(run(s, { type: 'selectStep', index: -1 }).offer).not.toBeNull();
  });

  it('AC-S111-5 changes positions only: identity of the pieces is not part of the state a preset can touch', () => {
    const numbers = PIECES.map((p) => [p.id, p.number, p.gk, p.side]);
    run(initialSession(), apply('attack5'));
    expect(PIECES.map((p) => [p.id, p.number, p.gk, p.side])).toEqual(numbers);
    expect(Object.keys(presetById('attack5').layout)).toEqual(Object.keys(DEFAULT_LAYOUTS.full));
  });

  it('AC-S112-1/2 a mirrored Corner is the y-flip, and Undo returns the previous positions', () => {
    const s = run(initialSession(), apply('corner', true));
    expect(currentLayout(s.board)).toEqual(presetLayout(presetById('corner'), true));
    expect(currentLayout(s.board)['s1-gk'].y).toBe(2000 - presetById('corner').layout['s1-gk'].y);
    expect(run(s, { type: 'undoOffer' }).board).toEqual(initialSession().board);
    // a preset without the option ignores the flag
    expect(currentLayout(run(initialSession(), apply('startAttack', true)).board)).toEqual(presetById('startAttack').layout);
  });
});

describe('presets and recording (AC-S111)', () => {
  it('AC-S111-1 with zero steps the preset becomes the first frame of the recording', () => {
    const rec = run(initialSession(), { type: 'startRecording' });
    const s = run(rec, apply('startAttack'));
    expect(s.rec!.initial).toEqual(presetById('startAttack').layout);
    expect(displayedLayout(s)).toEqual(presetById('startAttack').layout);
    expect(stepsOf(run(s, mv(1000, 900)))).toHaveLength(1);
    expect(run(s, mv(1000, 900)).rec!.initial).toEqual(presetById('startAttack').layout);
  });

  it('AC-S111-1 the Undo offer works until the first step exists, and restores the old first frame', () => {
    const rec = run(initialSession(), { type: 'startRecording' });
    const s = run(rec, apply('startAttack'));
    const back = run(s, { type: 'undoOffer' });
    expect(back.rec).toBe(rec.rec);
    expect(back.mode).toBe('recording');
    expect(run(s, mv(1000, 900)).offer).toBeNull(); // the first step removes the offer
  });

  it('AC-S111-1 leftover net-zero operations do not leak into the new first frame', () => {
    const start = run(initialSession(), { type: 'startRecording' });
    const home = start.rec!.initial['s1-1'];
    const noop = run(start, { type: 'toggleAdd' }, { type: 'move', id: 's1-1', to: home });
    const s = run(noop, apply('startAttack'));
    expect(s.rec!.ops).toHaveLength(0);
    expect(stepsOf(s)).toHaveLength(0);
  });

  it('AC-S111-2 once a step exists presets are refused and nothing moves', () => {
    const s = run(initialSession(), { type: 'startRecording' }, mv(1000, 900));
    const after = run(s, apply('startAttack'));
    expect(after.rec).toBe(s.rec);
    expect(after.board).toBe(s.board);
    expect(after.notice).toEqual({ kind: 'presetAfterStep' });
    expect(presetsLocked(s)).toBe(true);
  });

  it('AC-S111-3 undoing the first step makes presets available again', () => {
    const s = run(initialSession(), { type: 'startRecording' }, mv(1000, 900), { type: 'undo' });
    expect(presetsLocked(s)).toBe(false);
    expect(presetBlock(s, presetById('startAttack'))).toBeNull();
  });

  it('AC-S111-4 a finished recording and playback refuse presets', () => {
    const review = run(initialSession(), { type: 'startRecording' }, mv(1000, 900), { type: 'stop' });
    expect(run(review, apply('startAttack')).rec).toBe(review.rec);
    expect(presetsLocked(review)).toBe(true);
    const playing = run(review, { type: 'play' });
    expect(presetsLocked(playing)).toBe(true);
    expect(run(playing, apply('startAttack')).board).toBe(playing.board);
  });

  it('AC-S109-3 while recording, a preset of the other court is refused with "Stop recording to use"', () => {
    const s = run(initialSession(), { type: 'startRecording' });
    expect(presetBlock(s, presetById('corner'))).toBe('otherCourt');
    const after = run(s, apply('corner'));
    expect(after.rec).toBe(s.rec);
    expect(after.board.view).toBe('full');
    expect(after.notice).toEqual({ kind: 'presetOtherCourt' });
  });

  it('AC-S111-6 after a Half preset the Full positions are unchanged', () => {
    const full = run(initialSession(), mv(1000, 900));
    const s = run(full, apply('corner'));
    expect(s.board.layouts.full).toBe(full.board.layouts.full);
  });
});
