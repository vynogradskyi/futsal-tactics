import { describe, expect, it } from 'vitest';
import { compact, recFingerprint } from '@/core/recording';
import { initialSession, reduce, type Intent, type SessionState } from '@/core/session';
import { localBoardStore } from '@/adapters/boardStore';
import { savedMarker } from '@/adapters/savedMarker';
import { boardAfterSavedGone } from '@/phase2/library/boardState';

/** BUG-006: what a delete of the saved tactic (or the loss of its team) does to the stored board and to the marker. Storage is in memory; no DOM, no request. */
const run = (s: SessionState, ...intents: Intent[]): SessionState => intents.reduce(reduce, s);
const recorded = (): SessionState =>
  run(initialSession(), { type: 'startRecording' }, { type: 'move', id: 's1-2', to: { x: 1500, y: 900 } }, { type: 'move', id: 's2-1', to: { x: 3000, y: 800 } }, { type: 'stop' });

function memory() {
  const m = new Map<string, string>();
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k), m };
}

function world(board: SessionState, ref: { tactic: string; team: string } | null) {
  const local = memory();
  const session = memory();
  const store = localBoardStore(local);
  store.save(board);
  if (board.rec) savedMarker.write(recFingerprint(board.rec), session, ref ?? undefined);
  return { store, session, local };
}

describe('the saved marker carries the tactic and team ids', () => {
  it('writes, reads and clears both together; a marker written without ids has none; a broken value is no ref', () => {
    const st = memory();
    savedMarker.write('fp', st, { tactic: 'tac_a', team: 'tm_a' });
    expect(savedMarker.readRef(st)).toEqual({ tactic: 'tac_a', team: 'tm_a' });
    savedMarker.write('fp2', st);
    expect(savedMarker.readRef(st)).toBeNull();
    st.setItem('futsal.saved.tactic', '{"tactic":1}');
    expect(savedMarker.readRef(st)).toBeNull();
    st.setItem('futsal.saved.tactic', 'not json');
    expect(savedMarker.readRef(st)).toBeNull();
    savedMarker.write('fp', st, { tactic: 'tac_a', team: 'tm_a' });
    savedMarker.clear(st);
    expect([savedMarker.read(st), savedMarker.readRef(st)]).toEqual([null, null]);
  });
});

describe('savedMarker.clearRef', () => {
  it('ends the tactic and team ids and keeps the fingerprint', () => {
    const st = memory();
    savedMarker.write('fp', st, { tactic: 'tac_a', team: 'tm_a' });
    savedMarker.clearRef(st);
    expect([savedMarker.read(st), savedMarker.readRef(st)]).toEqual(['fp', null]);
  });
});

describe('boardAfterSavedGone keeps the look', () => {
  it('Discard plus Reset: numbers, names, goalkeeper, colours and the court view stay; recording, layouts and stacking order go back to the start', () => {
    const custom = run(
      initialSession(),
      { type: 'editLabel', id: 's1-2', number: '9', name: 'Synthetic Nine' },
      { type: 'setColor', which: 'side1', hex: '#1166C4' },
      { type: 'setView', view: 'half' },
    );
    const s = run(custom, { type: 'startRecording' }, { type: 'move', id: 's1-2', to: { x: 1500, y: 900 } }, { type: 'move', id: 's2-1', to: { x: 3000, y: 800 } }, { type: 'stop' });
    const w = world(s, { tactic: 'tac_a', team: 'tm_a' });
    expect(boardAfterSavedGone({ tactic: 'tac_a' }, w.store, w.session)).toBe('cleared');
    const after = w.store.load();
    expect(after).not.toBeNull();
    expect(after!.rec).toBeNull();
    expect(after!.mode).toBe('idle');
    expect(after!.board.look).toEqual(s.board.look);
    expect(after!.board.look).not.toEqual(initialSession().board.look);
    expect(after!.board.view).toBe('half');
    expect(after!.board.layouts.full).toEqual(initialSession().board.layouts.full);
    expect(after!.board.layouts.half).not.toBeNull(); // the current (half) view is on its default slots
    expect(after!.board.order).toEqual(initialSession().board.order);
  });
});

describe('boardAfterSavedGone', () => {
  const ref = { tactic: 'tac_a', team: 'tm_a' };

  it('the board holds exactly the saved recording and its tactic is deleted: the stored board is cleared and the marker ends', () => {
    const w = world(recorded(), ref);
    expect(boardAfterSavedGone({ tactic: 'tac_a' }, w.store, w.session)).toBe('cleared');
    expect(w.store.load()).toMatchObject({ rec: null, mode: 'idle' }); // a board with no recording, at its starting layout
    expect([savedMarker.read(w.session), savedMarker.readRef(w.session)]).toEqual([null, null]);
  });

  it('a recording that is the stored compact form of the saved one is still the saved one (reload-proof)', () => {
    const s = recorded();
    const w = world(s, ref);
    w.store.save({ ...s, rec: compact(s.rec!) }); // a reload may store the compact form of the same recording
    expect(boardAfterSavedGone({ tactic: 'tac_a' }, w.store, w.session)).toBe('cleared');
  });

  it('the board changed since the save: it is NOT touched, the marker still ends (its tactic is gone)', () => {
    const changed = run(recorded(), { type: 'text', index: 0, title: 'Changed after the save' });
    const w = world(recorded(), ref);
    w.store.save(changed);
    const before = JSON.stringify(w.store.load());
    expect(boardAfterSavedGone({ tactic: 'tac_a' }, w.store, w.session)).toBe('forgot');
    expect(JSON.stringify(w.store.load())).toBe(before);
    expect(savedMarker.read(w.session)).toBeNull();
  });

  it('another tactic deleted (the marker points at the last copy): nothing changes', () => {
    const w = world(recorded(), ref);
    const before = JSON.stringify(w.store.load());
    expect(boardAfterSavedGone({ tactic: 'tac_other' }, w.store, w.session)).toBe('none');
    expect(JSON.stringify(w.store.load())).toBe(before);
    expect(savedMarker.readRef(w.session)).toEqual(ref);
  });

  it('no marker, or a marker with no ids (written by an older tab): nothing changes', () => {
    const w = world(recorded(), null);
    expect(boardAfterSavedGone({ tactic: 'tac_a' }, w.store, w.session)).toBe('none');
    expect(w.store.load()).not.toBeNull();
    const empty = world(initialSession(), null);
    expect(boardAfterSavedGone({ team: 'tm_a' }, empty.store, empty.session)).toBe('none');
  });

  it('the team is deleted or left: the same rule by team id', () => {
    const w = world(recorded(), ref);
    expect(boardAfterSavedGone({ team: 'tm_other' }, w.store, w.session)).toBe('none');
    expect(boardAfterSavedGone({ team: 'tm_a' }, w.store, w.session)).toBe('cleared');
    expect(w.store.load()).toMatchObject({ rec: null });
  });
});
