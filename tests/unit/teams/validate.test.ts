import { describe, expect, it } from 'vitest';
import * as fc from 'fast-check';
import { config } from '@/core/config';
import { teamsConfig } from '@/core/teams/config';
import { USER_ID_RE, checkTag, cleanLine, newEntityId, newUserId, normalizeTags, parseTag, randomChars, validateComment, validateInvitationLabel, validateTactic, validateTacticContent, validateTags, validateTeamName } from '@/core/teams';
import * as s from '@/contract/schemas';
import * as f from '@/contract/fixtures';
import { seededRand } from '../../support/rand';

const input = (over: Record<string, unknown> = {}): unknown => ({ title: 'Corner', tags: ['Corner'], visibility: 'team', content: f.tacticContent, ...over });
const step = (extra: Record<string, unknown> = {}) => ({ title: '', description: '', actions: [{ pieceId: 'ball', to: { x: 10, y: 10 } }], ...extra });
const content = (patch: Record<string, unknown> = {}): unknown => ({ ...f.tacticContent, ...patch });

describe('validateTactic', () => {
  it('accepts the synthetic fixture and normalises name and tags', () => {
    const r = validateTactic(input({ title: '  Corner   kick ', tags: [' Corner ', 'corner', 'Set Piece'] }));
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.value.title).toBe('Corner kick');
      expect(r.value.tags).toEqual(['corner', 'set piece']);
    }
  });
  it('refuses empty and over-long names, bad tags and visibility, unknown keys', () => {
    expect(validateTactic(input({ title: '   ' })).ok).toBe(false);
    expect(validateTactic(input({ title: 'x'.repeat(teamsConfig.tacticTitleMax + 1) })).ok).toBe(false);
    expect(validateTactic(input({ tags: Array.from({ length: teamsConfig.tagsMax + 1 }, (_, i) => `t${i}`) })).ok).toBe(false);
    expect(validateTactic(input({ tags: ['x'.repeat(teamsConfig.tagMax + 1)] })).ok).toBe(false);
    expect(validateTactic(input({ visibility: 'public' })).ok).toBe(false);
    expect(validateTactic(input({ authorUid: 'u_x' })).ok).toBe(false);
    expect(validateTactic(null).ok).toBe(false);
    expect(validateTactic([]).ok).toBe(false);
  });
  it('refuses keyframes (from, after), names and images inside a tactic (N42)', () => {
    expect(validateTacticContent(content({ steps: [step({ actions: [{ pieceId: 'ball', to: { x: 1, y: 1 }, from: { x: 0, y: 0 } }] })] })).length).toBeGreaterThan(0);
    expect(validateTacticContent(content({ steps: [step({ after: [] })] })).length).toBeGreaterThan(0);
    expect(validateTacticContent(content({ pieces: [{ id: 'a', side: 1, kind: 'player', name: 'Real Name' }], initial: { a: { x: 1, y: 1 } } })).length).toBeGreaterThan(0);
    expect(validateTacticContent(content({ pieces: [{ id: 'a', side: 1, kind: 'player', image: 'data:image/webp;base64,AAAA' }], initial: { a: { x: 1, y: 1 } } })).length).toBeGreaterThan(0);
    expect(validateTacticContent(content({ theme: 'wood' })).length).toBeGreaterThan(0);
  });
  it('checks the cross references, integer centimetres and limits', () => {
    expect(validateTacticContent(f.tacticContent)).toEqual([]);
    expect(validateTacticContent(content({ initial: { 's1-1': { x: 1.5, y: 1 }, ball: { x: 0, y: 0 } } })).length).toBeGreaterThan(0);
    expect(validateTacticContent(content({ initial: { 's1-1': { x: 1, y: 1 } } })).length).toBeGreaterThan(0);
    expect(validateTacticContent(content({ steps: [step({ actions: [{ pieceId: 'ghost', to: { x: 1, y: 1 } }] })] })).length).toBeGreaterThan(0);
    expect(validateTacticContent(content({ steps: Array.from({ length: config.recording.maxSteps + 1 }, () => step()) })).length).toBeGreaterThan(0);
    expect(validateTacticContent(content({ steps: Array.from({ length: config.recording.maxSteps }, () => step()) }))).toEqual([]);
  });

  it('identifiers and the shirt number are strict, in the validator and in the contract alike', () => {
    const base = (): Record<string, any> => structuredClone(f.tacticContent) as unknown as Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
    const cases: Array<[string, (t: Record<string, any>) => void]> = [ // eslint-disable-line @typescript-eslint/no-explicit-any
      ['piece id with a slash', (t) => { t['pieces'][0].id = 'a/b'; t['initial']['a/b'] = t['initial']['s1-1']; delete t['initial']['s1-1']; t['steps'][0].actions[0].pieceId = 'ball'; }],
      ['piece id with a bidi mark', (t) => { t['pieces'][0].id = 'a\u202Eb'; t['initial']['a\u202Eb'] = t['initial']['s1-1']; delete t['initial']['s1-1']; }],
      ['piece id with a space', (t) => { t['pieces'][0].id = 'a b'; t['initial']['a b'] = t['initial']['s1-1']; delete t['initial']['s1-1']; }],
      ['number with a letter', (t) => { t['pieces'][0].number = '7a'; }],
      ['number with markup', (t) => { t['pieces'][0].number = '<b>'; }],
      ['number with a zero-width space', (t) => { t['pieces'][0].number = '7\u200B'; }],
      ['rosterId with a slash', (t) => { t['pieces'][0].rosterId = 'ros/1'; }],
      ['stickerId with a space', (t) => { t['pieces'][0].stickerId = 'stk 1'; }],
      ['empty rosterId', (t) => { t['pieces'][0].rosterId = ''; }],
      ['hold.by unsafe', (t) => { t['initial']['ball'].hold = { by: 'x/y', angle: 0 }; }],
      ['hold.by names no piece', (t) => { t['initial']['ball'].hold = { by: 'ghost', angle: 0 }; }],
      ['hold.by in a step names no piece', (t) => { t['steps'][0].actions[0].to.hold = { by: 'ghost', angle: 10 }; }],
    ];
    for (const [label, mutate] of cases) {
      const t = base();
      mutate(t);
      expect(validateTacticContent(t).length, label).toBeGreaterThan(0);
      expect(s.tacticContent.safeParse(t).success, `${label} (contract)`).toBe(false);
    }
    const good = base();
    good['pieces'][0].number = '10';
    good['pieces'][0].rosterId = 'ros_1';
    good['pieces'][0].stickerId = 'stk-1';
    good['initial']['ball'].hold = { by: 's1-1', angle: 90 };
    expect(validateTacticContent(good)).toEqual([]);
    expect(s.tacticContent.safeParse(good).success).toBe(true);
  });

  // The hand-written validator and the contract's zod schema must agree on content: mutate a good tactic and compare.
  it('agrees with the contract schema on mutated tactics (property)', () => {
    const mutate = fc.oneof(
      fc.record({ k: fc.constant('x'), v: fc.oneof(fc.integer({ min: -400, max: 4400 }), fc.double({ noNaN: false })) }),
      fc.record({ k: fc.constant('y'), v: fc.oneof(fc.integer({ min: -400, max: 2400 }), fc.double({ noNaN: false })) }),
      fc.record({ k: fc.constant('extra'), v: fc.constantFrom('from', 'after', 'name', 'x2') }),
      fc.record({ k: fc.constant('title'), v: fc.nat(120) }),
      fc.record({ k: fc.constant('pieceId'), v: fc.constantFrom('ball', 's1-1', 'ghost', '') }),
      fc.record({ k: fc.constant('number'), v: fc.nat(6) }),
      fc.record({ k: fc.constant('color'), v: fc.constantFrom('#C93A36', '#12', 'red', '#GGGGGG') }),
    );
    fc.assert(
      fc.property(mutate, (m) => {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const t = structuredClone(f.tacticContent) as unknown as Record<string, any>;
        switch (m.k) {
          case 'x': t['initial']['ball'].x = m.v; break;
          case 'y': t['initial']['ball'].y = m.v; break;
          case 'extra': t['steps'][0].actions[0][m.v as string] = 1; break;
          case 'title': t['steps'][0].title = 'x'.repeat(m.v as number); break;
          case 'pieceId': t['steps'][0].actions[0].pieceId = m.v; break;
          case 'number': t['pieces'][0].number = '9'.repeat(m.v as number); break;
          case 'color': t['sideColors'].s1 = m.v; break;
        }
        const mine = validateTacticContent(t).length === 0;
        const zod = s.tacticContent.safeParse(t).success;
        return mine === zod;
      }),
      { numRuns: 400 },
    );
  });
});

describe('text validators', () => {
  it('team name 3 to 40 after cleaning', () => {
    expect(validateTeamName('  Demo   Team ')).toEqual({ ok: true, value: 'Demo Team' });
    expect(validateTeamName('ab').ok).toBe(false);
    expect(validateTeamName('x'.repeat(41)).ok).toBe(false);
    expect(validateTeamName('x'.repeat(40)).ok).toBe(true);
    expect(validateTeamName(5).ok).toBe(false);
  });
  it('comment is plain text up to 500, no control characters', () => {
    expect(validateComment('Good line.\nSecond line').ok).toBe(true);
    expect(validateComment('   ').ok).toBe(false);
    expect(validateComment('x'.repeat(501)).ok).toBe(false);
    expect(validateComment('a\u0000b').ok).toBe(false);
    expect(validateComment('<script>alert(1)</script>').ok).toBe(true); // stored inert; rendering is text-only
  });
  it('invitation label is optional, 30 at most', () => {
    expect(validateInvitationLabel(undefined)).toEqual({ ok: true, value: undefined });
    expect(validateInvitationLabel('  ').ok).toBe(true);
    expect(validateInvitationLabel('x'.repeat(31)).ok).toBe(false);
    expect(cleanLine(' a \n b ')).toBe('a b');
    expect(normalizeTags(['A', 'a', ' ', 'B'])).toEqual(['a', 'b']);
  });
});

describe('opaque ids', () => {
  it('user ids are u_ plus 20 [a-z0-9], unique, from the injected source', () => {
    const r = seededRand(11);
    const ids = Array.from({ length: 1000 }, () => newUserId(r));
    for (const id of ids) expect(id).toMatch(USER_ID_RE);
    expect(new Set(ids).size).toBe(1000);
    expect(newUserId(seededRand(5))).toBe(newUserId(seededRand(5)));
  });
  it('characters are close to uniform (no modulo bias)', () => {
    const r = seededRand(3);
    const counts = new Map<string, number>();
    for (const ch of randomChars(r, 36 * 4000)) counts.set(ch, (counts.get(ch) ?? 0) + 1);
    expect(counts.size).toBe(36);
    for (const n of counts.values()) expect(Math.abs(n - 4000)).toBeLessThan(400);
  });
  it('entity ids carry a prefix', () => {
    expect(newEntityId('team', seededRand(1))).toMatch(/^team_[a-z0-9]{20}$/);
  });
});

describe('tags (PM ruling 5, STORY-062)', () => {
  const ok = (v: unknown, keep?: readonly string[]) => validateTags(v, keep);
  it('a tag is NFC, trimmed, collapsed and lower-cased; 1 to 20 code points of letters, digits, space, - _ /', () => {
    expect(parseTag('  Set   Piece ')).toBe('set piece');
    expect(parseTag('CORNER')).toBe('corner');
    expect(parseTag('Caf\u0065\u0301')).toBe('caf\u00e9'); // decomposed input becomes NFC
    expect(parseTag('Угловой')).toBe('угловой');
    expect(parseTag('Кутовий/3-2_a')).toBe('кутовий/3-2_a');
    expect(parseTag('x'.repeat(20))).toBe('x'.repeat(20));
    expect(parseTag('x'.repeat(21))).toBeNull();
    expect(parseTag('\u{1F600}'.repeat(2))).toBeNull(); // symbols are not letters
    expect(parseTag('a'.repeat(19) + '\u{10400}')).not.toBeNull(); // 20 code points (40 UTF-16 units) still fit
    for (const bad of ['', '   ', 'a#b', 'a.b', 'a,b', 'a\tb', 'a\nb', 'a\u200Bb', 'a\u202Eb', 'a\uD800', '<b>', 'a:b', 'a@b', 5, null, undefined]) expect(parseTag(bad), String(bad)).toBeNull();
  });
  it('combining marks are allowed after a letter (stress, Indic and Arabic signs), the Turkish capital dotted I works, and a refusal says why', () => {
    expect(parseTag('Углово\u0301й')).toBe('углово\u0301й'.normalize('NFC')); // Russian stress mark kept
    expect(parseTag('Кутови\u0301й')).toBe('кутови\u0301й');
    expect(parseTag('हिन्दी')).toBe('हिन्दी'); // Devanagari vowel signs and virama are marks
    expect(parseTag('كَتَبَ')).toBe('كَتَبَ'); // Arabic harakat
    expect(parseTag('\u0130stanbul')).toBe('i\u0307stanbul'); // lower-cased first (i and a dot above), then NFC: the dot is a kept mark
    expect(parseTag('Caf\u0065\u0301')).toBe('caf\u00e9');
    expect(parseTag('\u0301a')).toBeNull(); // a mark cannot start a tag
    expect(parseTag('x\u0301\u0301\u0301\u0301\u0301')).toBeNull(); // more than 4 marks in a row
    expect(parseTag('x\u0301\u0301\u0301\u0301')).not.toBeNull();
    expect(parseTag('a\uFE0F')).toBeNull(); // a variation selector is invisible
    expect(parseTag('a\u200Cb')).toBeNull(); // a zero width non-joiner is still refused
    expect(parseTag('x'.repeat(20) + '\u0301')).toBeNull(); // marks count as characters
    expect(parseTag('\u0130'.repeat(13))).toBeNull(); // 26 code points after lower-casing
    expect(checkTag('bad#tag')).toEqual({ ok: false, refusal: { reason: 'char', char: '#' } });
    expect(checkTag('x'.repeat(21))).toEqual({ ok: false, refusal: { reason: 'long' } });
    expect(checkTag('a\u200Bb')).toEqual({ ok: false, refusal: { reason: 'unsafe' } });
    expect(checkTag('\u0301a')).toEqual({ ok: false, refusal: { reason: 'marks' } });
    expect(checkTag('  ')).toEqual({ ok: false, refusal: { reason: 'empty' } });
    expect(checkTag('ok')).toEqual({ ok: true, tag: 'ok' });
  });
  it('NBSP and other white space between words is one space', () => {
    expect(parseTag('set\u00A0\u00A0piece')).toBe('set piece');
  });
  it('at most 5 tags; duplicates are dropped silently (after normalising, first one wins); one invalid tag refuses the whole list', () => {
    expect(ok([])).toEqual({ ok: true, value: [] });
    expect(ok(['b', 'A', 'a', 'B ', 'c'])).toEqual({ ok: true, value: ['b', 'a', 'c'] });
    expect(ok(['1', '2', '3', '4', '5'])).toMatchObject({ ok: true });
    expect(ok(['1', '2', '3', '4', '5', '6']).ok).toBe(false);
    expect(ok(['good', 'bad!']).ok).toBe(false);
    expect(ok(['good', '']).ok).toBe(false);
    expect(ok('corner').ok).toBe(false);
    expect(ok(undefined).ok).toBe(false);
  });
  it('the stored tags, sent back unchanged, are accepted as they are (an older, looser tactic stays editable); a changed list is checked strictly', () => {
    const legacy = ['Old Tag!', 'x'.repeat(24), 'a', 'b', 'c', 'd', 'e', 'f'];
    expect(ok(legacy, legacy)).toEqual({ ok: true, value: legacy });
    expect(ok(legacy.slice(1), legacy).ok).toBe(false); // changed: strict
    expect(ok(['new'], legacy)).toEqual({ ok: true, value: ['new'] });
    expect(ok(['Old Tag!'], ['Old Tag!'])).toEqual({ ok: true, value: ['Old Tag!'] });
  });
  it('validateTactic uses the same rules, with and without the stored tags', () => {
    const base = { title: 'T', visibility: 'private', content: structuredClone(f.tacticContent) };
    expect(validateTactic({ ...base, tags: ['  Corner ', 'corner'] })).toMatchObject({ ok: true, value: { tags: ['corner'] } });
    expect(validateTactic({ ...base, tags: ['x!'] }).ok).toBe(false);
    expect(validateTactic({ ...base, tags: ['x!'] }, { keepTags: ['x!'] })).toMatchObject({ ok: true, value: { tags: ['x!'] } });
  });
});
