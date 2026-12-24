import { describe, expect, it } from 'vitest';
import { DELETE_WORD, deletePhase, failureOf, setDeletePhase, typedOk } from '@/phase2/accountDelete';

describe('delete my account: the dialog logic', () => {
  it('only exactly DELETE enables the button', () => {
    expect(DELETE_WORD).toBe('DELETE');
    expect(typedOk('DELETE')).toBe(true);
    for (const wrong of ['', 'delete', 'Delete', 'DELETE ', ' DELETE', 'DELET', 'DELETEE']) expect(typedOk(wrong), wrong).toBe(false);
  });

  it('a refusal names the blocking teams, the last Admin has its own message, everything else is "try again"', () => {
    expect(failureOf({ code: 'invalid', blockingTeams: [{ id: 't_1', name: 'Alpha' }, { id: 't_2', name: 'Beta' }] })).toEqual({ kind: 'blocked', teams: ['Alpha', 'Beta'] });
    expect(failureOf({ code: 'invalid', lastAdmin: true })).toEqual({ kind: 'lastAdmin' });
    expect(failureOf({ code: 'invalid' })).toEqual({ kind: 'retry' });
    expect(failureOf({ code: 'invalid', blockingTeams: [] })).toEqual({ kind: 'retry' });
    expect(failureOf({ code: 'forbidden' })).toEqual({ kind: 'retry' });
    expect(failureOf({ code: 'rate_limited' })).toEqual({ kind: 'retry' });
  });

  it('the phase is memory only', () => {
    expect(deletePhase()).toBeNull();
    setDeletePhase('done');
    expect(deletePhase()).toBe('done');
    setDeletePhase(null);
  });
});
