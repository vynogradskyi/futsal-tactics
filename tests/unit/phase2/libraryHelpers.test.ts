import { describe, expect, it } from 'vitest';
import { compact, recFingerprint } from '@/core/recording';
import { initialSession, reduce, type Intent, type SessionState } from '@/core/session';
import { previewOf, toTacticContent } from '@/core/teams';
import { tacticSummary, tactic as tacticSchema } from '@/contract/schemas';
import { toSummary, toTactic } from '../../../backend/src/dto';
import type { TacticDoc } from '../../../backend/src/model';
import { savedMarker } from '@/adapters/savedMarker';
import { boardContent } from '@/phase2/library/boardState';
import { saveStep } from '@/phase2/library/SaveFlow';
import { lookupTactic, TACTIC_ID_RE } from '@/phase2/library/lookup';
import type { ApiErrorCode, Team, TacticsRepo } from '@/core/ports';

const run = (s: SessionState, ...intents: Intent[]): SessionState => intents.reduce(reduce, s);
const recorded = (): SessionState =>
  run(
    initialSession(),
    { type: 'editLabel', id: 's1-2', number: '9', name: 'Secret Name' },
    { type: 'startRecording' },
    { type: 'move', id: 's1-2', to: { x: 1500, y: 900 } },
    { type: 'move', id: 's2-1', to: { x: 3000, y: 800 } },
    { type: 'stop' },
  );

describe('recFingerprint', () => {
  it('is the same for a log and its compact form (a reload may store either), and changes with any edit', () => {
    const s = recorded();
    expect(recFingerprint(compact(s.rec!))).toBe(recFingerprint(s.rec!));
    const edited = run(s, { type: 'text', index: 0, description: 'More' });
    expect(recFingerprint(edited.rec!)).not.toBe(recFingerprint(s.rec!));
  });
});

describe('boardContent: what "Edit a copy" would replace', () => {
  it('nothing stored, or the board as it starts, is empty', () => {
    expect(boardContent(null, null)).toEqual({ kind: 'empty' });
    expect(boardContent(initialSession(), null)).toEqual({ kind: 'empty' });
  });

  it('any change of the board is custom: a moved piece, a label, a colour, the court, a recording with no step yet', () => {
    const changes: Intent[][] = [
      [{ type: 'move', id: 's1-2', to: { x: 1500, y: 900 } }],
      [{ type: 'editLabel', id: 's1-2', number: '7' }],
      [{ type: 'setColor', which: 'side1', hex: '#1166C4' }],
      [{ type: 'setView', view: 'half' }],
      [{ type: 'startRecording' }],
    ];
    for (const c of changes) expect(boardContent(run(initialSession(), ...c), null)).toEqual({ kind: 'custom' });
  });

  it('a recording with steps says how many, and whether it is the one that was saved (reload-proof)', () => {
    const s = recorded();
    expect(boardContent(s, null)).toEqual({ kind: 'recording', steps: 2, saved: false });
    expect(boardContent(s, recFingerprint(s.rec!))).toEqual({ kind: 'recording', steps: 2, saved: true });
    const reloaded = { ...s, rec: compact(s.rec!) };
    expect(boardContent(reloaded, recFingerprint(s.rec!))).toEqual({ kind: 'recording', steps: 2, saved: true });
    expect(boardContent(run(s, { type: 'text', index: 1, title: 'x' }), recFingerprint(s.rec!))).toMatchObject({ saved: false });
  });
});

describe('the saved marker', () => {
  it('is kept in the given storage, survives a read, and is cleared', () => {
    const mem = new Map<string, string>();
    const st = { getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => void mem.set(k, v), removeItem: (k: string) => void mem.delete(k) };
    expect(savedMarker.read(st)).toBeNull();
    savedMarker.write('fp', st);
    expect(savedMarker.read(st)).toBe('fp');
    savedMarker.clear(st);
    expect(savedMarker.read(st)).toBeNull();
  });
  it('treats storage that throws as empty', () => {
    const bad = { getItem: () => { throw new Error('blocked'); }, setItem: () => { throw new Error('blocked'); }, removeItem: () => { throw new Error('blocked'); } };
    expect(savedMarker.read(bad)).toBeNull();
    expect(() => savedMarker.write('x', bad)).not.toThrow();
    expect(() => savedMarker.clear(bad)).not.toThrow();
  });
});

describe('the list summary carries the first position', () => {
  const doc = (): TacticDoc => {
    const content = toTacticContent(recorded())!.content;
    return { id: 'tac_abc', teamId: 'team_1', title: 'T', tags: [], visibility: 'team', authorUid: 'u_aaaaaaaaaaaa', stepCount: 2, version: 1, createdAt: 1, updatedAt: 2, content };
  };
  it('has a compact preview equal to the content\'s first position, no steps and no names', () => {
    const d = doc();
    const sum = toSummary(d);
    expect(sum.preview).toEqual(previewOf(d.content));
    expect(Object.keys(sum.preview).sort()).toEqual(['courtType', 'initial', 'pieces', 'sideColors']);
    expect(JSON.stringify(sum)).not.toMatch(/Secret|"steps"|"from"|"after"/);
    expect(tacticSummary.safeParse(sum).success).toBe(true);
    expect(tacticSummary.safeParse({ ...sum, preview: { ...sum.preview, steps: [] } }).success).toBe(false);
  });
  it('is not repeated in the full tactic', () => {
    const full = toTactic(doc());
    expect(full).not.toHaveProperty('preview');
    expect(tacticSchema.safeParse(full).success).toBe(true);
  });
});

describe('the address of a tactic', () => {
  it('only a plain token of 1 to 64 characters is worth a request', () => {
    for (const ok of ['tac_abc123', 'A-b_9']) expect(TACTIC_ID_RE.test(ok)).toBe(true);
    for (const bad of ['', 'a/b', 'a b', '..', 'tac%2F', 'x'.repeat(65), 'tac\u200b1']) expect(TACTIC_ID_RE.test(bad)).toBe(false);
  });
});

describe('lookupTactic: transient errors are not "not found"', () => {
  const team = (id: string): Team => ({ id, name: id, status: 'active', memberCount: 1, teamAdmins: [] });
  const teams = [team('team_a'), team('team_b')];
  const repo = (answers: Record<string, ApiErrorCode | 'throw' | 'ok'>): { repo: Pick<TacticsRepo, 'getTactic'>; calls: string[] } => {
    const calls: string[] = [];
    return {
      calls,
      repo: {
        getTactic: async (teamId: string) => {
          calls.push(teamId);
          const a = answers[teamId]!;
          if (a === 'throw') throw new Error('offline');
          if (a === 'ok') return { ok: true, value: { id: 'tac_x', teamId } as never };
          return { ok: false, error: { code: a } };
        },
      },
    };
  };

  it('every answer not_found or forbidden is missing', async () => {
    expect(await lookupTactic(repo({ team_a: 'not_found', team_b: 'forbidden' }).repo, teams, 'tac_x')).toBe('missing');
  });
  it('one rate_limited, invalid, revoked or thrown answer makes it an error to retry, not missing', async () => {
    for (const a of ['rate_limited', 'invalid', 'revoked', 'quota', 'throw'] as const) {
      expect(await lookupTactic(repo({ team_a: 'not_found', team_b: a }).repo, teams, 'tac_x')).toBe('error');
    }
  });
  it('a hit wins over an earlier transient failure', async () => {
    const r = await lookupTactic(repo({ team_a: 'throw', team_b: 'ok' }).repo, teams, 'tac_x');
    expect(r).toMatchObject({ team: { id: 'team_b' } });
  });
  it('a malformed id makes no request', async () => {
    const { repo: r, calls } = repo({ team_a: 'ok', team_b: 'ok' });
    expect(await lookupTactic(r, teams, 'a/../b')).toBe('missing');
    expect(calls).toEqual([]);
  });
  it('stops when the page left', async () => {
    expect(await lookupTactic(repo({ team_a: 'not_found', team_b: 'ok' }).repo, teams, 'tac_x', () => false)).toBeNull();
  });
});

describe('saveStep: when a pending Save acts', () => {
  it('waits while the account loads, whatever the page', () => {
    expect(saveStep({ status: 'loading', path: '/', sawLogin: false })).toBe('wait');
    expect(saveStep({ status: 'loading', path: '/tactics', sawLogin: false })).toBe('wait');
  });
  it('sends a guest to login once, and ends the request when the login dialog was closed', () => {
    expect(saveStep({ status: 'out', path: '/', sawLogin: false })).toBe('login');
    expect(saveStep({ status: 'out', path: '/login', sawLogin: false })).toBe('markLogin');
    expect(saveStep({ status: 'out', path: '/', sawLogin: true })).toBe('cancel');
  });
  it('opens the dialog for a signed-in person on the board only', () => {
    expect(saveStep({ status: 'in', path: '/', sawLogin: true })).toBe('open');
    expect(saveStep({ status: 'in', path: '/login', sawLogin: true })).toBe('wait');
  });
  it('is over as soon as the person is anywhere else (no dialog opens late), signed in or not', () => {
    for (const status of ['in', 'out'] as const) for (const path of ['/tactics', '/teams/x', '/join', '/profile']) expect(saveStep({ status, path, sawLogin: false })).toBe('cancel');
  });
});
