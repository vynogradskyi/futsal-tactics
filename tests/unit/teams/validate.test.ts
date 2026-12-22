import { describe, expect, it } from 'vitest';
import * as fc from 'fast-check';
import { config } from '@/core/config';
import { teamsConfig } from '@/core/teams/config';
import { USER_ID_RE, cleanLine, newEntityId, newUserId, normalizeTags, randomChars, validateComment, validateInvitationLabel, validateTactic, validateTacticContent, validateTeamName } from '@/core/teams';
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
