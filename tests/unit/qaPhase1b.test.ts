import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { DEFAULT_SETTINGS, parseSettings } from '@/adapters/settingsStore';
import { config } from '@/core/config';
import { DEFAULT_LAYOUTS } from '@/core/pieces';
import { parseStored, serialize } from '@/core/persist';
import { apply, compact, foldSteps, newRecording, undo, type Op, type Recording } from '@/core/recording';
import { keyframes } from '@/core/timeline';
import { initialSession, reduce, stepsOf, type Intent, type SessionState } from '@/core/session';
import { cleanMultiline, graphemeCount } from '@/core/text';
import type { PieceId } from '@/core/types';

/** QA pass 2 (STORY-013, 019, 022..037, 088): hostile and boundary cases found while verifying the acceptance criteria. */

const run = (s: SessionState, ...i: Intent[]) => i.reduce(reduce, s);
const mv = (id: PieceId, x: number, y: number): Intent => ({ type: 'move', id, to: { x, y } });
const start = (): SessionState => run(initialSession(), { type: 'startRecording' });
const reload = (s: SessionState): SessionState | null => parseStored(JSON.stringify(serialize(s)));

describe('a long recording survives a reload (STORY-011, 030; found in this pass)', () => {
  it('more drags than the stored-log limit are kept: same steps, same titles, still recording', () => {
    let s = run(start(), mv('s1-1', 900, 800), { type: 'text', index: 0, title: 'Opening', description: 'Line one\nLine two' }, { type: 'toggleAdd' });
    // Hundreds of replaced drags of one piece in add mode: every drag is one log entry, the step stays one step.
    for (let i = 0; i < config.recording.maxOps + 500; i++) s = reduce(s, mv('s1-2', 1000 + (i % 2) * 300, 500));
    expect(s.rec!.ops.length).toBeGreaterThan(config.recording.maxOps);
    const back = reload(s);
    expect(back?.mode).toBe('recording');
    expect(back?.addToStep).toBe(true);
    expect(stepsOf(back!)).toEqual(stepsOf(s));
    expect(stepsOf(back!)[0]!.title).toBe('Opening');
    expect(back!.rec!.ops.length).toBeLessThanOrEqual(config.recording.maxOps);
    // The reloaded recording is a normal one: it can be extended and undone.
    const more = run(back!, { type: 'toggleAdd' }, mv('s2-1', 3000, 900));
    expect(stepsOf(more)).toHaveLength(2);
    expect(stepsOf(run(more, { type: 'undo' }))).toHaveLength(1);
  });

  it('a log at the limit is stored as it is (undo history kept); a short log is never rewritten', () => {
    const s = run(start(), mv('s1-1', 900, 800), mv('s1-2', 1000, 500));
    expect(serialize(s).session.rec).toEqual(s.rec);
  });

  it('compact() folds to the same steps for any operation sequence (property), and is not longer than 12 ops per step', () => {
    const pieces: PieceId[] = ['s1-1', 's1-2', 's2-1', 'ball'];
    const opArb: fc.Arbitrary<Op> = fc.oneof(
      fc.record({ type: fc.constant('move' as const), piece: fc.constantFrom(...pieces), to: fc.record({ x: fc.integer({ min: 0, max: 4000 }), y: fc.integer({ min: 0, max: 2000 }) }), mode: fc.constantFrom('newStep' as const, 'addToStep' as const) }),
      fc.record({ type: fc.constant('merge' as const), index: fc.integer({ min: 0, max: 6 }) }),
      fc.record({ type: fc.constant('split' as const), index: fc.integer({ min: 0, max: 6 }) }),
      fc.record({ type: fc.constant('text' as const), index: fc.integer({ min: 0, max: 6 }), title: fc.string({ maxLength: 12 }), description: fc.string({ maxLength: 30 }) }),
    );
    fc.assert(
      fc.property(fc.array(opArb, { maxLength: 80 }), (ops) => {
        let r: Recording = newRecording('full', DEFAULT_LAYOUTS.full);
        for (const op of ops) r = apply(r, op).rec;
        const c = compact(r);
        expect(foldSteps(c)).toEqual(foldSteps(r));
        expect(c.ops.length).toBeLessThanOrEqual(foldSteps(r).length * (config.recording.maxActionsPerStep + 1));
        // The compact log replays through the stored-log parser as well.
        const sess = { ...initialSession(), mode: 'recording' as const, rec: c };
        expect(stepsOf(reload(sess)!)).toEqual(foldSteps(r));
      }),
      { numRuns: 300 },
    );
  });

  it('the longest legal recording (100 steps) fits the stored-log limit after compaction', () => {
    let s = start();
    s = run(s, mv('s1-1', 500, 500));
    for (let k = 1; k < config.recording.maxSteps; k++) s = reduce(s, mv('s1-1', 500 + (k % 2) * 40 + 200, 500));
    expect(stepsOf(s)).toHaveLength(100);
    expect(compact(s.rec!).ops.length).toBeLessThanOrEqual(config.recording.maxOps);
  });
});

describe('step text (AC-S028-1, 4; found in this pass)', () => {
  const withStep = () => run(start(), mv('s1-1', 900, 800));

  it('a description keeps its line breaks; CRLF and CR become LF; other control characters are stripped', () => {
    const s = run(withStep(), { type: 'text', index: 0, description: 'one\r\ntwo\rthree\nfour\u0000\u0007\u001b' });
    expect(stepsOf(s)[0]!.description).toBe('one\ntwo\nthree\nfour');
  });

  it('a title never holds a line break', () => {
    const s = run(withStep(), { type: 'text', index: 0, title: 'a\nb\r\nc' });
    expect(stepsOf(s)[0]!.title).not.toMatch(/[\n\r]/);
  });

  it('line breaks survive a reload and count against the 500 limit', () => {
    const s = run(withStep(), { type: 'text', index: 0, description: `${'x\n'.repeat(400)}` });
    expect(graphemeCount(stepsOf(s)[0]!.description)).toBe(config.recording.descriptionMax);
    expect(stepsOf(reload(s)!)[0]!.description).toBe(stepsOf(s)[0]!.description);
  });

  it('markup is kept as plain text, never interpreted (it is only ever rendered as text)', () => {
    const s = run(withStep(), { type: 'text', index: 0, title: '<img src=x onerror=alert(1)>', description: '<script>1</script>\n&amp;' });
    expect(stepsOf(s)[0]!.title).toBe('<img src=x onerror=alert(1)>');
    expect(stepsOf(s)[0]!.description).toBe('<script>1</script>\n&amp;');
  });

  it('RTL text is stored whole', () => {
    const s = run(withStep(), { type: 'text', index: 0, title: 'خطة الهجوم', description: 'שורה ראשונה\nשורה שנייה' });
    expect(stepsOf(s)[0]!.title).toBe('خطة الهجوم');
    expect(cleanMultiline('שורה\nשורה')).toBe('שורה\nשורה');
  });

  it('grapheme limits: an emoji family and a flag count as one each, nothing is cut inside a cluster', () => {
    const family = '\u{1F468}\u200D\u{1F469}\u200D\u{1F467}';
    const s = run(withStep(), { type: 'text', index: 0, title: family.repeat(config.recording.titleMax + 20) });
    expect(graphemeCount(stepsOf(s)[0]!.title)).toBe(config.recording.titleMax);
    expect(stepsOf(s)[0]!.title.endsWith(family)).toBe(true);
  });
});

describe('undo through every kind of operation (AC-S027-1..5; session level)', () => {
  it('new step, add, replace, net-zero removal, merge, split and text: undo walks back through each, text edits are not on the stack', () => {
    const snaps: string[] = [];
    const shape = (s: SessionState) => JSON.stringify(stepsOf(s).map((x) => x.actions.map((a) => [a.pieceId, a.to.x, a.to.y])));
    let s = start();
    snaps.push(shape(s));
    const structural: Intent[] = [
      mv('s1-1', 900, 800), // new step
      { type: 'toggleAdd' },
      mv('s1-2', 1300, 500), // add action
      mv('s1-2', 1500, 600), // replace action
      mv('s2-1', 3000, 700), // add action
      { type: 'toggleAdd' },
      mv('ball', 2100, 1100), // new step 2
      mv('s1-3', 1700, 1500), // new step 3
      { type: 'merge', index: 2 }, // steps 2 and 3 become one
      { type: 'split', index: 0 }, // step 1 (3 actions) -> 3 steps
      { type: 'toggleAdd' },
      mv('s1-3', 1800, 1400), // add mode: replaces the action of this piece in its step
    ];
    for (const i of structural) {
      const before = shape(s);
      const next = reduce(s, i);
      if (i.type === 'toggleAdd') {
        s = next;
        continue;
      }
      if (shape(next) !== before || (next.rec?.ops.length ?? 0) !== (s.rec?.ops.length ?? 0)) {
        snaps.push(shape(next));
      }
      s = next;
      if (i.type === 'merge') s = reduce(s, { type: 'text', index: 0, title: 'after merge' });
    }
    s = reduce(s, { type: 'stop' });
    expect(s.mode).toBe('review');
    for (let k = snaps.length - 2; k >= 0; k--) {
      s = reduce(s, { type: 'undo' });
      expect(shape(s)).toBe(snaps[k]);
      expect(s.notice).toBeNull();
    }
    // Back at the start of the recording: recording again, nothing more to undo, no redo.
    expect(stepsOf(s)).toHaveLength(0);
    expect(s.mode).toBe('recording');
    const again = reduce(s, { type: 'undo' });
    expect(again.notice).toEqual({ kind: 'nothingToUndo' });
    expect(undo(s.rec!)).toBeNull();
  });

  it('a rapid burst of 60 undo and merge/split intents never throws and keeps every invariant', () => {
    let s = start();
    for (let i = 0; i < 12; i++) s = reduce(s, mv(i % 2 ? 's1-1' : 's1-2', 500 + i * 120, 400 + (i % 3) * 200));
    const burst: Intent[] = [];
    for (let i = 0; i < 60; i++) burst.push(i % 3 === 0 ? { type: 'undo' } : i % 3 === 1 ? { type: 'merge', index: i % 7 } : { type: 'split', index: i % 5 });
    s = run(s, ...burst);
    const steps = stepsOf(s);
    expect(steps.length).toBeLessThanOrEqual(config.recording.maxSteps);
    for (const st of steps) {
      expect(st.actions.length).toBeGreaterThan(0);
      expect(new Set(st.actions.map((a) => a.pieceId)).size).toBe(st.actions.length);
    }
    expect(s.activeStep).toBeGreaterThanOrEqual(-1);
    expect(s.activeStep).toBeLessThan(Math.max(1, steps.length));
    expect(stepsOf(reload(s)!)).toEqual(steps);
  });
});

describe('recording limits (AC-S029-1..3)', () => {
  it('step 100 is the last; the 101st drag is refused with a notice and the log is unchanged; add mode still works at the cap', () => {
    let s = start();
    for (let k = 0; k < config.recording.maxSteps; k++) s = reduce(s, mv('s1-1', 500 + (k % 2) * 100, 500));
    expect(stepsOf(s)).toHaveLength(100);
    const ops = s.rec!.ops.length;
    const refused = reduce(s, mv('s1-2', 1300, 800));
    expect(stepsOf(refused)).toHaveLength(100);
    expect(refused.rec!.ops).toHaveLength(ops);
    expect(refused.notice).toEqual({ kind: 'refused', why: 'stepCap' });
    const added = run(s, { type: 'toggleAdd' }, mv('s1-2', 1300, 800));
    expect(stepsOf(added)).toHaveLength(100);
    expect(stepsOf(added)[99]!.actions).toHaveLength(2);
    const merged = run(s, { type: 'merge', index: 99 });
    // Steps 99 and 100 move the same piece, so merging them is refused; a different piece makes room.
    expect(merged.notice).toMatchObject({ kind: 'refused', why: 'mergeSharedPiece' });
    const room = run(s, { type: 'toggleAdd' }, mv('s1-2', 1300, 800), { type: 'toggleAdd' }, { type: 'split', index: 99 });
    expect(stepsOf(room)).toHaveLength(config.recording.maxSteps);
    expect(room.notice).toEqual({ kind: 'refused', why: 'stepCap' }); // AC-S026-4: a split past the cap is refused
  });
});

describe('viewer settings read back from hostile storage (AC-S013, AC-S019-2)', () => {
  it.each([
    'null', '[]', '0', '"x"', 'true', '{', '', '{"theme":"neon"}', '{"theme":["wood"]}', '{"labels":"all"}', '{"__proto__":{"theme":"blue"}}',
    '{"theme":"wood","pieceStyle":"photos"}', '{"pieceStyle":"stickers","theme":"white"}',
  ])('%s gives known values only, and the piece style is always Discs', (raw) => {
    const s = parseSettings(raw);
    expect(['wood', 'white', 'blue']).toContain(s.theme);
    expect(['numbers', 'numbersNames', 'none']).toContain(s.labels);
    expect(s.pieceStyle).toBe('discs');
  });

  it('a valid stored choice is kept, and an empty store gives the defaults', () => {
    expect(parseSettings('{"theme":"blue","labels":"none","pieceStyle":"photos"}')).toEqual({ theme: 'blue', labels: 'none', pieceStyle: 'discs', language: 'en' });
    expect(parseSettings(null)).toEqual(DEFAULT_SETTINGS);
  });

  it('settings are never part of the board snapshot (a tactic never carries them)', () => {
    const json = JSON.stringify(serialize(initialSession()));
    expect(json).not.toMatch(/theme|pieceStyle|labels/);
  });
});

describe('split and merge keep where everything ends (AC-S025-7, AC-S026-3, AC-S032-1)', () => {
  const build = () => run(start(), mv('s1-1', 900, 800), { type: 'toggleAdd' }, mv('s1-2', 1300, 500), mv('s2-1', 3000, 700), mv('ball', 2100, 1100), { type: 'toggleAdd' }, mv('s1-3', 1700, 1500));

  it('after a split the last keyframe equals the unsplit one, and the actions keep their order', () => {
    const s = build();
    const split = run(s, { type: 'split', index: 0 });
    expect(stepsOf(split)).toHaveLength(5);
    expect(stepsOf(split).slice(0, 4).map((x) => x.actions[0]!.pieceId)).toEqual(['s1-1', 's1-2', 's2-1', 'ball']);
    const last = <T,>(a: readonly T[]): T | undefined => a[a.length - 1];
    const end = (x: SessionState) => last(keyframes(x.rec!.initial, stepsOf(x)));
    expect(end(split)).toEqual(end(s));
  });

  it('after a merge the end positions equal the later original step (no position lost)', () => {
    const s = build();
    const merged = run(s, { type: 'merge', index: 1 });
    expect(stepsOf(merged)).toHaveLength(1);
    expect(stepsOf(merged)[0]!.actions).toHaveLength(5);
    const frames = (x: SessionState) => keyframes(x.rec!.initial, stepsOf(x));
    expect(frames(merged)[frames(merged).length - 1]).toEqual(frames(s)[frames(s).length - 1]);
  });

  it('AC-S025-1 a step cannot be merged into nothing, and no step is ever beyond 11 actions', () => {
    const s = build();
    expect(run(s, { type: 'merge', index: 0 }).notice).toEqual({ kind: 'refused', why: 'noPrevious' });
    for (const st of stepsOf(s)) expect(st.actions.length).toBeLessThanOrEqual(config.recording.maxActionsPerStep);
  });
});
