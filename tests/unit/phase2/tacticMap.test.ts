import { describe, expect, it } from 'vitest';
import { foldSteps } from '@/core/recording';
import { initialSession, reduce, stepsOf as sessionSteps, type Intent, type SessionState } from '@/core/session';
import { piecesOf, sessionFromContent, stepsOf, toTacticContent, validateTactic, SHIRT_LABEL_RE, colorsOf, layoutOf } from '@/core/teams';
import { tacticInput } from '@/contract/schemas';

const run = (s: SessionState, ...intents: Intent[]): SessionState => intents.reduce(reduce, s);

function recorded(): SessionState {
  let s = run(initialSession(), { type: 'editLabel', id: 's1-2', number: 'A1', name: 'Secret Name' }, { type: 'editLabel', id: 's1-3', number: '12' });
  s = run(
    s,
    { type: 'setColor', which: 'side1', hex: '#1166C4' },
    { type: 'startRecording' },
    { type: 'move', id: 's1-4', to: { x: 2000, y: 700 } },
    { type: 'move', id: 'ball', to: { x: 2100, y: 900 } },
    { type: 'toggleAdd' },
    { type: 'move', id: 's2-1', to: { x: 3000, y: 800 } },
    { type: 'text', index: 0, title: 'Press high', description: 'Line goes up' },
    { type: 'stop' },
  );
  return s;
}

const wrap = (s: SessionState, visibility: 'private' | 'team' = 'private') => {
  const m = toTacticContent(s)!;
  return { title: 'Corner', tags: [], visibility, content: m.content };
};

describe('board to saved tactic (STORY-057)', () => {
  it('maps a finished recording and passes the strict contract and the domain validator', () => {
    const input = wrap(recorded());
    expect(validateTactic(input).ok).toBe(true);
    expect(tacticInput.safeParse(input).success).toBe(true);
    expect(input.content.steps).toHaveLength(2);
    expect(input.content.courtType).toBe('full');
    expect(input.content.sideColors.s1).toBe('#1166C4');
  });

  it('has no keyframes, names, images, theme or piece style', () => {
    const json = JSON.stringify(wrap(recorded()));
    expect(json).not.toContain('"from"');
    expect(json).not.toContain('"after"');
    expect(json).not.toContain('Secret');
    expect(json).not.toMatch(/theme|pieceStyle|image|photo|"name"|"gk":/i);
    // the step titles are the user's typed one or empty: a generated title (it names pieces) is never stored
    const titles = wrap(recorded()).content.steps.map((s) => s.title);
    expect(titles).toEqual(['Press high', '']);
  });

  it('stores 1 to 3 digits as the number and any other label as no number, never stripped', () => {
    expect(SHIRT_LABEL_RE.test('7')).toBe(true);
    expect(SHIRT_LABEL_RE.test('123')).toBe(true);
    expect(SHIRT_LABEL_RE.test('A1')).toBe(false);
    expect(SHIRT_LABEL_RE.test('1234')).toBe(false);
    const m = toTacticContent(recorded())!;
    const by = (id: string) => m.content.pieces.find((p) => p.id === id)!;
    expect(by('s1-2')).not.toHaveProperty('number'); // "A1" is NOT "1"
    expect(by('s1-3').number).toBe('12');
    expect(by('s1-4').number).toBe('5');
    expect(by('ball')).not.toHaveProperty('number');
    expect(m.numberless).toBe(1);
  });

  it('marks the goalkeeper and the ball and keeps integer centimetres', () => {
    const c = toTacticContent(recorded())!.content;
    expect(c.pieces.filter((p) => p.kind === 'gk').map((p) => p.id).sort()).toEqual(['s1-gk', 's2-gk']);
    expect(c.pieces.filter((p) => p.kind === 'ball')).toHaveLength(1);
    for (const s of Object.values(c.initial)) expect(Number.isInteger(s.x) && Number.isInteger(s.y)).toBe(true);
    expect(Object.keys(c.initial)).toHaveLength(11);
  });

  it('has nothing to save without a recording with steps', () => {
    expect(toTacticContent(initialSession())).toBeNull();
    expect(toTacticContent(run(initialSession(), { type: 'startRecording' }))).toBeNull();
  });

  it('round trip: the saved steps fold to the recorded ones, and re-saving a copy gives the same content', () => {
    const s = recorded();
    const m = toTacticContent(s)!;
    const back = stepsOf(m.content);
    const orig = sessionSteps(s);
    expect(back.map((b) => b.actions)).toEqual(orig.map((o) => o.actions));
    expect(back.map((b) => b.description)).toEqual(orig.map((o) => o.description));
    const copy = sessionFromContent(m.content)!;
    expect(copy.mode).toBe('review');
    expect(foldSteps(copy.rec!).map((x) => x.actions)).toEqual(orig.map((o) => o.actions));
    expect(layoutOf(m.content)).toEqual(s.rec!.initial);
    const again = toTacticContent(copy)!;
    expect(again.content.steps).toEqual(m.content.steps);
    expect(again.content.initial).toEqual(m.content.initial);
    expect(again.content.sideColors).toEqual(m.content.sideColors);
  });

  it('a half-court tactic reopens on the half court', () => {
    let s = run(initialSession(), { type: 'setView', view: 'half' }, { type: 'startRecording' }, { type: 'move', id: 's1-4', to: { x: 3000, y: 900 } }, { type: 'stop' });
    const m = toTacticContent(s)!;
    expect(m.content.courtType).toBe('half');
    expect(validateTactic({ title: 'Half', tags: [], visibility: 'private', content: m.content }).ok).toBe(true);
    s = sessionFromContent(m.content)!;
    expect(s.board.view).toBe('half');
    expect(s.rec!.view).toBe('half');
  });

  it('draws numbers from the tactic and never a name; colours are the side colours only', () => {
    const c = toTacticContent(recorded())!.content;
    const ps = piecesOf(c);
    expect(ps.every((p) => p.name === '')).toBe(true);
    expect(ps.find((p) => p.id === 's1-3')!.number).toBe('12');
    expect(colorsOf(c)).toMatchObject({ side1: '#1166C4', gk: null });
  });

  it('keeps the carried ball (possession) through the round trip', () => {
    const s = run(
      initialSession(),
      { type: 'startRecording' },
      { type: 'move', id: 'ball', to: { x: 700, y: 1000, hold: { by: 's1-1', angle: 90 } } },
      { type: 'stop' },
    );
    const m = toTacticContent(s)!;
    expect(m.content.steps[0]!.actions[0]!.to.hold).toEqual({ by: 's1-1', angle: 90 });
    expect(validateTactic({ title: 'Carry', tags: [], visibility: 'private', content: m.content }).ok).toBe(true);
    expect(stepsOf(m.content)[0]!.actions[0]!.to.hold?.by).toBe('s1-1');
  });
});
