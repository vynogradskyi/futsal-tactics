import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { isQuotaError, localBoardStore } from '@/adapters/boardStore';
import { localSettingsStore } from '@/adapters/settingsStore';
import { config } from '@/core/config';
import { parseStored, serialize } from '@/core/persist';
import { PIECE_IDS } from '@/core/pieces';
import { foldSteps, replay, type Op } from '@/core/recording';
import { displayedLayout, initialSession, reduce, stepsOf, type Intent, type SessionState } from '@/core/session';

const run = (s: SessionState, ...i: Intent[]) => i.reduce(reduce, s);
const mv = (id: (typeof PIECE_IDS)[number], x: number, y: number): Intent => ({ type: 'move', id, to: { x, y } });
const roundTrip = (s: SessionState) => parseStored(JSON.stringify(serialize(s)));

describe('guest persistence (AC-S011)', () => {
  it('AC-S011-1 board, recording and the add toggle return after a reload', () => {
    const s = run(initialSession(), mv('s1-1', 900, 800), { type: 'startRecording' }, mv('s1-2', 1300, 400), { type: 'toggleAdd' }, mv('s2-1', 3000, 900));
    const back = roundTrip(s)!;
    expect(back.mode).toBe('recording');
    expect(back.addToStep).toBe(true);
    expect(foldSteps(back.rec!)).toEqual(foldSteps(s.rec!));
    expect(displayedLayout(back)).toEqual(displayedLayout(s));
  });

  it('a finished recording returns in review; playback is never resumed', () => {
    const s = run(initialSession(), { type: 'startRecording' }, mv('s1-1', 1000, 900), { type: 'stop' }, { type: 'play' });
    const back = roundTrip(s)!;
    expect(back.mode).toBe('review');
    expect(stepsOf(back)).toHaveLength(1);
  });

  it('theme and piece style are not stored with the board', () => {
    expect(JSON.stringify(serialize(initialSession()))).not.toMatch(/theme|style/i);
  });

  it.each([
    ['null', null],
    ['empty', ''],
    ['not JSON', '{oops'],
    ['array', '[]'],
    ['old schema', JSON.stringify({ ...serialize(initialSession()), schemaVersion: -1 })],
    ['future schema', JSON.stringify({ ...serialize(initialSession()), schemaVersion: 99 })],
    ['missing board', JSON.stringify({ schemaVersion: config.schemaVersion })],
    ['float position', JSON.stringify({ ...serialize(initialSession()), board: { ...serialize(initialSession()).board, full: { ...serialize(initialSession()).board.full, ball: { x: 1.5, y: 2 } } } })],
    ['position out of bounds', JSON.stringify({ ...serialize(initialSession()), board: { ...serialize(initialSession()).board, full: { ...serialize(initialSession()).board.full, ball: { x: 99999, y: 2 } } } })],
  ])('AC-S011-5 corrupt or old stored value (%s) gives the default board', (_n, text) => {
    expect(parseStored(text)).toBeNull();
  });

  it('a recording whose log does not replay cleanly is dropped, the board is kept', () => {
    const s = run(initialSession(), { type: 'startRecording' }, mv('s1-1', 1000, 900));
    const stored = serialize(s);
    const bad = { ...stored, session: { ...stored.session, rec: { ...stored.session.rec!, ops: [{ type: 'merge', index: 7 }] } } };
    const back = parseStored(JSON.stringify(bad))!;
    expect(back.mode).toBe('idle');
    expect(back.rec).toBeNull();
  });

  it('round trip is exact for any sequence of drags (property)', () => {
    const point = fc.record({ x: fc.integer({ min: -200, max: 4200 }), y: fc.integer({ min: -200, max: 2200 }) });
    fc.assert(
      fc.property(fc.array(fc.record({ id: fc.constantFrom(...PIECE_IDS), to: point, rec: fc.boolean(), add: fc.boolean() }), { maxLength: 30 }), (moves) => {
        let s = initialSession();
        for (const m of moves) {
          if (m.rec && s.mode === 'idle') s = reduce(s, { type: 'startRecording' });
          if (m.add && s.mode === 'recording') s = reduce(s, { type: 'toggleAdd' });
          s = reduce(s, { type: 'move', id: m.id, to: m.to });
        }
        const back = roundTrip(s)!;
        expect(displayedLayout(back)).toEqual(displayedLayout(s));
        expect(stepsOf(back)).toEqual(stepsOf(s));
        expect(back.mode).toBe(s.mode);
      }),
      { numRuns: 100 },
    );
  });
});

describe('stores survive hostile storage (AC-S011-2, AC-S011-3)', () => {
  const throwing = {
    getItem: () => { throw new Error('SecurityError'); },
    setItem: () => { throw new Error('QuotaExceededError'); },
    removeItem: () => { throw new Error('SecurityError'); },
  };

  it('board store never throws and reports a failed save', () => {
    const store = localBoardStore(throwing);
    expect(store.load()).toBeNull();
    expect(store.save(initialSession())).toBe('blocked');
    expect(() => store.clear()).not.toThrow();
  });

  it('AC-S120-1 a quota error is told apart from blocked storage, whatever the engine calls it', () => {
    const failing = (e: unknown) => ({ getItem: () => null, setItem: () => { throw e; }, removeItem: () => undefined });
    expect(localBoardStore(failing(new DOMException('full', 'QuotaExceededError'))).save(initialSession())).toBe('full');
    expect(localBoardStore(failing({ name: 'NS_ERROR_DOM_QUOTA_REACHED' })).save(initialSession())).toBe('full');
    expect(localBoardStore(failing({ code: 22 })).save(initialSession())).toBe('full');
    expect(localBoardStore(failing(new DOMException('no', 'SecurityError'))).save(initialSession())).toBe('blocked');
    expect(isQuotaError(null)).toBe(false);
  });

  it('settings store falls back to the defaults', () => {
    const store = localSettingsStore(throwing);
    expect(store.load().theme).toBe('wood');
    expect(() => store.save({ theme: 'blue', labels: 'numbers', pieceStyle: 'discs', language: 'en' })).not.toThrow();
  });

  it('board store round trips through a working storage', () => {
    const mem = new Map<string, string>();
    const store = localBoardStore({ getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => void mem.set(k, v), removeItem: (k) => void mem.delete(k) });
    const s = run(initialSession(), mv('s1-1', 900, 800));
    expect(store.save(s)).toBe('ok');
    expect(store.load()!.board.layouts.full['s1-1']).toEqual({ x: 900, y: 800 });
    store.clear();
    expect(store.load()).toBeNull();
  });
});

describe('replay cost of a persisted log', () => {
  const layout = initialSession().board.layouts.full;
  const ops = (n: number): Op[] =>
    Array.from({ length: n }, (_, i): Op => ({ type: 'move', piece: 's1-1', to: { x: 500 + (i % 2) * 40, y: 800 }, mode: 'addToStep' }));

  it('replays each operation once: reads of the log are linear, not quadratic', () => {
    let reads = 0;
    const counted = new Proxy(ops(config.recording.maxOps), {
      get(target, key, recv) {
        if (typeof key === 'string' && /^\d+$/.test(key)) reads++;
        return Reflect.get(target, key, recv) as unknown;
      },
    });
    const out = replay(layout, 'full', counted);
    expect(out.refused).toBeUndefined();
    expect(reads).toBeLessThanOrEqual(config.recording.maxOps * 2);
  });

  it('a hostile log of the maximum size parses; one op more is rejected without replay', () => {
    const snap = (n: number) => {
      const s = run(initialSession(), { type: 'startRecording' }, mv('s1-1', 900, 800));
      const stored = serialize(s);
      return JSON.stringify({ ...stored, session: { ...stored.session, rec: { ...stored.session.rec!, ops: ops(n) } } });
    };
    expect(parseStored(snap(config.recording.maxOps))).not.toBeNull();
    expect(parseStored(snap(config.recording.maxOps + 1))?.mode).toBe('idle');
  });
});
