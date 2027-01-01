import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { builtinId } from '@/core/presets';
import { defaultLook, editLabel, normalizeName, normalizeNumber, setGoalkeeper } from '@/core/look';
import { parseStored, serialize } from '@/core/persist';
import { PIECE_IDS } from '@/core/pieces';
import { initialSession, reduce, type Intent, type SessionState } from '@/core/session';
import { graphemeCount } from '@/core/text';
import type { LabelMode, PieceId } from '@/core/types';
import { DEFAULT_SETTINGS, parseSettings } from '@/adapters/settingsStore';
import { createViewport } from '@/core/viewport';
import { DEFAULT_LAYOUTS } from '@/core/pieces';
import { buildScene } from '@/render/scene/buildScene';
import type { Item } from '@/render/scene/types';

const run = (s: SessionState, ...i: Intent[]) => i.reduce(reduce, s);
const info = (look: ReturnType<typeof defaultLook>, id: PieceId) => look.pieces.find((p) => p.id === id)!;
// eslint-disable-next-line no-control-regex
const CONTROL = /[\u0000-\u001f\u007f]/;

describe('label text rules (STORY-009)', () => {
  it('AC-S009-2 a number of up to 3 characters and a name of up to 12 are kept; more is cut', () => {
    const l = editLabel(defaultLook(), 's1-1', { number: '12', name: 'Pat' });
    expect(info(l, 's1-1')).toMatchObject({ number: '12', name: 'Pat' });
    expect(normalizeNumber('12345', 's1-1')).toBe('123');
    expect(normalizeName('abcdefghijklmnop')).toBe('abcdefghijkl');
  });

  it('AC-S009-3 empty or whitespace-only gives the default number back; a name may be empty', () => {
    const l = editLabel(editLabel(defaultLook(), 's1-3', { number: '9' }), 's1-3', { number: '   ' });
    expect(info(l, 's1-3').number).toBe(defaultLook().pieces.find((p) => p.id === 's1-3')!.number);
    expect(normalizeNumber('', 's2-gk')).toBe('1');
    expect(editLabel(editLabel(defaultLook(), 's1-1', { name: 'Pat' }), 's1-1', { name: '  ' }).pieces.find((p) => p.id === 's1-1')!.name).toBe('');
  });

  it('AC-S009-4 length counts grapheme clusters: a ZWJ family emoji and combining marks are one character each', () => {
    const family = '👨‍👩‍👧‍👦';
    expect(graphemeCount(family)).toBe(1);
    expect(normalizeNumber(`${family}${family}${family}${family}`, 's1-1')).toBe(`${family}${family}${family}`);
    expect(graphemeCount(normalizeName('e\u0301'.repeat(20)))).toBe(12);
  });

  it('AC-S009-4 hostile strings stay literal text: control characters are stripped, markup is kept as characters', () => {
    expect(normalizeName('<b>x</b>')).toBe('<b>x</b>');
    expect(normalizeName('javascript:1')).toBe('javascript:1');
    expect(normalizeName('a\u0000b\u001fc\u007fd')).toBe('abcd');
    expect(normalizeName('\u05e9\u05dc\u05d5\u05dd')).toBe('\u05e9\u05dc\u05d5\u05dd'); // RTL kept as is
  });

  it('property: any input gives a number of 1..3 graphemes and a name of at most 12, with no control characters', () => {
    fc.assert(
      fc.property(fc.string({ unit: 'binary' }), fc.constantFrom(...PIECE_IDS.filter((p) => p !== 'ball')), (raw, id) => {
        const n = normalizeNumber(raw, id);
        const m = normalizeName(raw);
        expect(graphemeCount(n)).toBeGreaterThanOrEqual(1);
        expect(graphemeCount(n)).toBeLessThanOrEqual(3);
        expect(graphemeCount(m)).toBeLessThanOrEqual(12);
        expect(CONTROL.test(n) || CONTROL.test(m)).toBe(false);
      }),
    );
  });

  it('the ball has no number and no name', () => {
    const l = editLabel(defaultLook(), 'ball', { number: '7', name: 'x' });
    expect(info(l, 'ball')).toMatchObject({ number: '', name: '' });
  });
});

describe('goalkeeper role (STORY-009)', () => {
  it('moves to the chosen piece of that side and the old goalkeeper becomes a field player', () => {
    const l = setGoalkeeper(defaultLook(), 's1-2');
    expect(info(l, 's1-2').gk).toBe(true);
    expect(info(l, 's1-gk').gk).toBe(false);
    expect(info(l, 's2-gk').gk).toBe(true); // the other side is untouched
  });

  it('property: after any sequence of toggles every side has exactly one goalkeeper', () => {
    fc.assert(
      fc.property(fc.array(fc.constantFrom(...PIECE_IDS), { maxLength: 30 }), (ids) => {
        const l = ids.reduce((acc, id) => setGoalkeeper(acc, id), defaultLook());
        for (const side of [1, 2]) expect(l.pieces.filter((p) => p.side === side && p.gk)).toHaveLength(1);
        expect(info(l, 'ball').gk).toBe(false);
      }),
    );
  });
});

describe('labels in the session (AC-S009-6, AC-S008-4)', () => {
  it('are edited when idle and locked while a recording exists, with a message', () => {
    const idle = run(initialSession(), { type: 'editLabel', id: 's1-1', number: '10', name: 'Pat' }, { type: 'setGoalkeeper', id: 's1-2' });
    expect(info(idle.board.look, 's1-1')).toMatchObject({ number: '10', name: 'Pat' });
    expect(info(idle.board.look, 's1-2').gk).toBe(true);
    const rec = run(idle, { type: 'startRecording' });
    for (const intent of [{ type: 'editLabel', id: 's1-1', number: '99' }, { type: 'setGoalkeeper', id: 's1-3' }] as const) {
      const after = run(rec, intent);
      expect(after.board.look).toBe(rec.board.look);
      expect(after.notice).toEqual({ kind: 'labelsLocked' });
    }
  });

  it('AC-S008-4 Reset, a preset and switching the court never change numbers, names or the goalkeeper', () => {
    const s = run(initialSession(), { type: 'editLabel', id: 's1-1', number: '10', name: 'Pat' }, { type: 'setGoalkeeper', id: 's2-2' });
    const look = s.board.look;
    expect(run(s, { type: 'reset' }).board.look).toBe(look);
    expect(run(s, { type: 'applyPreset', id: builtinId('corner'), mirrored: false }).board.look).toBe(look);
    expect(run(s, { type: 'setView', view: 'half' }, { type: 'reset' }).board.look).toBe(look);
  });

  it('survive a reload (round trip) and a corrupt look falls back field by field', () => {
    const s = run(initialSession(), { type: 'editLabel', id: 's2-3', number: 'A7', name: 'Sam' }, { type: 'setGoalkeeper', id: 's1-4' });
    const back = parseStored(JSON.stringify(serialize(s)))!;
    expect(back.board.look.pieces).toEqual(s.board.look.pieces);
    const raw = JSON.parse(JSON.stringify(serialize(s))) as { board: { look?: unknown } };
    raw.board.look = { pieces: [{ id: 's1-1', number: 12345, name: ['x'], gk: 'yes' }, { id: 's1-gk', gk: true }, { id: 's1-2', gk: true }, { id: 'zzz' }] };
    const fixed = parseStored(JSON.stringify(raw))!.board.look;
    for (const side of [1, 2]) expect(fixed.pieces.filter((p) => p.side === side && p.gk)).toHaveLength(1);
    expect(info(fixed, 's1-1').number).toBe('2'); // not a string: the default
    delete raw.board.look;
    expect(parseStored(JSON.stringify(raw))!.board.look.pieces).toEqual(defaultLook().pieces); // an older snapshot
  });
});

describe('label display (viewer preference) and the scene', () => {
  const scene = (labels: LabelMode, look = editLabel(defaultLook(), 's1-1', { name: 'Pat' }), area = 800) =>
    buildScene({
      viewport: createViewport({ view: 'full', areaWidth: area, areaHeight: 450 }), theme: 'wood', layout: DEFAULT_LAYOUTS.full,
      pieces: look.pieces, labels, gkBadge: 'GK',
    });
  const texts = (s: ReturnType<typeof scene>, id: PieceId) =>
    s.pieces.find((p) => p.id === id)!.items.filter((i): i is Extract<Item, { t: 'text' }> => i.t === 'text').map((i) => i.text);

  it('AC-S009-1 numbers, numbers and names, or none: every piece follows the one setting', () => {
    expect(texts(scene('numbers'), 's1-1')).toEqual(['2']); // number only
    expect(texts(scene('numbers'), 's1-1')).not.toContain('Pat');
    expect(texts(scene('numbersNames'), 's1-1')).toEqual(['2', 'Pat']);
    expect(texts(scene('none'), 's1-1')).toEqual([]);
    expect(texts(scene('none'), 's1-gk')).toEqual(['GK']); // the goalkeeper badge is a role marker, not a label
    for (const mode of ['numbers', 'numbersNames', 'none'] as const) expect(texts(scene(mode), 'ball')).toEqual([]);
  });

  it('a name pill is never wider than 72 and an over-wide name is squeezed, not cut', () => {
    const wide = editLabel(defaultLook(), 's1-1', { name: '\u4e2d\u6587\u540d\u5b57\u4e2d\u6587\u540d\u5b57\u4e2d\u6587\u540d' });
    const items = scene('numbersNames', wide).pieces.find((p) => p.id === 's1-1')!.items;
    const pill = items.find((i): i is Extract<Item, { t: 'rect' }> => i.t === 'rect')!;
    expect(pill.w).toBeLessThanOrEqual(72);
    const text = items.filter((i): i is Extract<Item, { t: 'text' }> => i.t === 'text').pop()!;
    expect(text.maxWidth).toBeDefined();
    expect(text.maxWidth!).toBeLessThanOrEqual(pill.w);
    const short = scene('numbersNames').pieces.find((p) => p.id === 's1-1')!.items.filter((i): i is Extract<Item, { t: 'text' }> => i.t === 'text').pop()!;
    expect(short.maxWidth).toBeUndefined();
  });

  it('labels never change geometry or hit areas', () => {
    const a = scene('numbers');
    const b = scene('numbersNames');
    expect(b.pieces.map((p) => [p.id, p.x, p.y, p.scale, p.hitRadius])).toEqual(a.pieces.map((p) => [p.id, p.x, p.y, p.scale, p.hitRadius]));
  });

  it('the setting is stored per viewer and a bad value falls back', () => {
    expect(parseSettings(JSON.stringify({ theme: 'blue', labels: 'none' }))).toEqual({ theme: 'blue', labels: 'none', pieceStyle: 'discs', language: 'en' });
    expect(parseSettings(JSON.stringify({ theme: 'blue', labels: 'bogus' })).labels).toBe(DEFAULT_SETTINGS.labels);
    expect(parseSettings(JSON.stringify({ theme: 'blue' })).labels).toBe('numbers');
  });
});
