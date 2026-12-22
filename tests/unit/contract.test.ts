import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { config } from '@/core/config';
import * as s from '@/contract/schemas';
import { routes } from '@/contract/routes';
import { contractJsonText } from '@/contract/export';
import * as f from '@/contract/fixtures';

const content = (patch: Record<string, unknown> = {}): unknown => ({ ...f.tacticContent, ...patch });
const step = (extra: Record<string, unknown> = {}): unknown => ({ title: '', description: '', actions: [{ pieceId: 'ball', to: { x: 10, y: 10 } }], ...extra });

describe('contract fixtures are valid synthetic data', () => {
  it('every fixture parses with its schema', () => {
    expect(s.tacticContent.safeParse(f.tacticContent).success).toBe(true);
    expect(s.tactic.safeParse(f.tactic).success).toBe(true);
    expect(s.team.safeParse(f.team).success).toBe(true);
    for (const m of f.members) expect(s.member.safeParse(m).success).toBe(true);
    for (const p of f.profiles) expect(s.profile.safeParse(p).success).toBe(true);
    expect(s.invitation.safeParse(f.invitation).success).toBe(true);
    expect(s.comment.safeParse(f.comment).success).toBe(true);
  });
});

describe('tactic schema', () => {
  it('rejects keyframes: from, after and any unknown key', () => {
    const bad = (a: Record<string, unknown>) => s.tacticContent.safeParse(content({ steps: [step({ actions: [{ pieceId: 'ball', to: { x: 1, y: 1 }, ...a }] })] })).success;
    expect(bad({})).toBe(true);
    expect(bad({ from: { x: 0, y: 0 } })).toBe(false);
    expect(s.tacticContent.safeParse(content({ steps: [step({ after: [1, 2] })] })).success).toBe(false);
    expect(s.tacticContent.safeParse(content({ name: 'x' })).success).toBe(false);
    expect(s.tacticContent.safeParse(content({ pieces: [{ id: 'a', side: 1, kind: 'player', name: 'No names' }] })).success).toBe(false);
  });

  it('coordinates are integer centimetres inside the board bounds', () => {
    const at = (x: number, y: number) => s.tacticContent.safeParse(content({ initial: { 's1-1': { x, y }, ball: { x: 0, y: 0 } } })).success;
    expect(at(0, 0)).toBe(true);
    expect(at(config.court.width, config.court.height)).toBe(true);
    expect(at(-config.court.margin, config.court.height + config.court.margin)).toBe(true);
    expect(at(10.5, 0)).toBe(false);
    expect(at(config.court.width + config.court.margin + 1, 0)).toBe(false);
    expect(at(0, -config.court.margin - 1)).toBe(false);
    expect(at(Number.NaN, 0)).toBe(false);
  });

  it('enforces the recording limits from config', () => {
    const many = (n: number) => Array.from({ length: n }, () => step());
    expect(s.tacticContent.safeParse(content({ steps: many(config.recording.maxSteps) })).success).toBe(true);
    expect(s.tacticContent.safeParse(content({ steps: many(config.recording.maxSteps + 1) })).success).toBe(false);
    expect(s.tacticContent.safeParse(content({ steps: [step({ title: 'x'.repeat(config.recording.titleMax + 1) })] })).success).toBe(false);
    expect(s.tacticContent.safeParse(content({ steps: [step({ description: 'x'.repeat(config.recording.descriptionMax + 1) })] })).success).toBe(false);
    expect(s.tacticContent.safeParse(content({ steps: [step({ actions: [] })] })).success).toBe(false);
  });

  it('keeps pieces and actions consistent', () => {
    expect(s.tacticContent.safeParse(content({ steps: [step({ actions: [{ pieceId: 'zzz', to: { x: 1, y: 1 } }] })] })).success).toBe(false);
    const twice = { pieceId: 'ball', to: { x: 1, y: 1 } };
    expect(s.tacticContent.safeParse(content({ steps: [step({ actions: [twice, twice] })] })).success).toBe(false);
    expect(s.tacticContent.safeParse(content({ initial: { ball: { x: 1, y: 1 } } })).success).toBe(false);
    expect(s.tacticContent.safeParse(content({ initial: { ...f.tacticContent.initial, ghost: { x: 1, y: 1 } } })).success).toBe(false);
  });
});

describe('identity shapes', () => {
  it('user ids are opaque u_ ids; a numeric Telegram id is not one', () => {
    expect(s.userId.safeParse('u_abc12345').success).toBe(true);
    expect(s.userId.safeParse('123456789').success).toBe(false);
    expect(s.userId.safeParse('u_123').success).toBe(false);
  });

  it('team, member and profile schemas carry no Telegram id or username field', () => {
    expect(s.member.safeParse({ ...f.members[0], telegramId: 1 }).success).toBe(false);
    expect(s.profile.safeParse({ ...f.profiles[0], username: 'x' }).success).toBe(false);
  });

  it('error bodies are a closed code and nothing else', () => {
    expect(s.apiError.safeParse({ code: 'forbidden' }).success).toBe(true);
    expect(s.apiError.safeParse({ code: 'nope' }).success).toBe(false);
    expect(s.apiError.safeParse({ code: 'forbidden', message: 'Team Foo' }).success).toBe(false);
  });
});

describe('route table', () => {
  it('ids and method+path pairs are unique; params exist', () => {
    expect(new Set(routes.map((r) => r.id)).size).toBe(routes.length);
    expect(new Set(routes.map((r) => `${r.method} ${r.path}`)).size).toBe(routes.length);
    for (const r of routes) expect(r.path.startsWith('/')).toBe(true);
  });

  it('every route has a closed set of known error codes', () => {
    const known = s.apiError.shape.code.options;
    for (const r of routes) for (const e of r.errors) expect(known).toContain(e);
  });

  it('only the login and the neutral invitation check are public', () => {
    expect(routes.filter((r) => r.auth === 'public').map((r) => r.id).sort()).toEqual(['auth.telegram', 'invitations.peek']);
  });
});

describe('JSON Schema export', () => {
  it('docs/contract/contract.json is current (run `npm run contract:export`)', () => {
    expect(readFileSync('docs/contract/contract.json', 'utf8')).toBe(contractJsonText());
  });
});
