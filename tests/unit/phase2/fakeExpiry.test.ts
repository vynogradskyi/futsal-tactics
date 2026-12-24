import { describe, expect, it } from 'vitest';
import { createFakeBackend, createFakeClient } from '@/adapters/fake';
import type { Services, Session } from '@/core/ports';

class Mem {
  private m = new Map<string, string>();
  getItem = (k: string) => this.m.get(k) ?? null;
  setItem = (k: string, v: string) => void this.m.set(k, v);
  removeItem = (k: string) => void this.m.delete(k);
}
const settle = () => new Promise((r) => setTimeout(r, 80));

async function signedIn(persona = 'playerA1') {
  const backend = await createFakeBackend({ storage: new Mem() });
  const c: Services = createFakeClient(backend, { storage: new Mem() });
  const expired: boolean[] = [];
  const sessions: (Session | null)[] = [];
  c.auth.watchExpiry((e) => expired.push(e));
  c.auth.watchSession((s) => sessions.push(s));
  const r = await c.auth.signInWithTelegram(await c.dev!.loginPayload(persona));
  if (!r.ok) throw new Error('login');
  await settle();
  return { backend, c, expired, sessions, session: r.value };
}

describe('STORY-042 the fake adapter raises the session-end signal', () => {
  it('AC4.1 the token passes its expiry (the fake world clock moves): the signal, nothing is signed out', async () => {
    const w = await signedIn();
    expect(w.expired).toEqual([]);
    w.backend.advanceClock(9 * 3_600_000);
    await settle();
    expect(w.expired).toEqual([true]);
    expect(w.sessions.slice(1).filter((s) => s === null)).toEqual([]); // no automatic sign-out (the first entry is the guest state before the login)
  });

  it('AC4.1 the account is deleted elsewhere: the next call answers revoked and the check agrees: the signal', async () => {
    const w = await signedIn('playerA2');
    const r = await w.backend.call(w.session.uid, 'account.delete', { body: { deleteContent: false } });
    expect(r.ok).toBe(true);
    await settle();
    expect(w.expired).toEqual([true]);
  });

  it('a plain permission refusal and a removed member never raise it', async () => {
    const w = await signedIn('playerA1');
    const other = await w.c.teams.createTeam('X'); // a player may not create a team: forbidden, the session check is fine
    expect(other.ok).toBe(false);
    await settle();
    expect(w.expired).toEqual([]);
    const coach = createFakeClient(w.backend, { storage: new Mem() });
    const cs = await coach.auth.signInWithTelegram(await coach.dev!.loginPayload('coachA'));
    if (!cs.ok) throw new Error('coach');
    const team = cs.value.teamIds[0]!;
    await coach.teams.removeMember(team, w.session.uid);
    await settle();
    const saved = await w.c.tactics.saveTactic(team, { title: 'T', tags: [], visibility: 'private', content: { schemaVersion: 0 } as never }, undefined);
    expect(saved.ok).toBe(false); // revoked or invalid: either way a team refusal, the session is fine
    await settle();
    expect(w.expired).toEqual([]);
  });

  it('a new login clears it; a deliberate logout never raises it; a guest client never raises it', async () => {
    const w = await signedIn();
    w.backend.advanceClock(9 * 3_600_000);
    await settle();
    expect(w.expired).toEqual([true]);
    const again = await w.c.auth.signInWithTelegram(await w.c.dev!.loginPayload('playerA1'));
    expect(again.ok).toBe(true);
    await settle();
    expect(w.expired).toEqual([true, false]);
    await w.c.auth.signOut();
    await settle();
    expect(w.expired).toEqual([true, false]);

    const backend = await createFakeBackend({ storage: new Mem() });
    const guest = createFakeClient(backend, { storage: new Mem() });
    const seen: boolean[] = [];
    guest.auth.watchExpiry((e) => seen.push(e));
    guest.auth.watchSession(() => undefined);
    backend.advanceClock(9 * 3_600_000);
    await settle();
    expect(seen).toEqual([]);
  });

  it('deleting my own account is not an expiry', async () => {
    const w = await signedIn('playerB1');
    const r = await w.c.auth.deleteAccount({ deleteContent: false });
    expect(r.ok).toBe(true);
    await settle();
    expect(w.expired).toEqual([]);
  });
});
