import { describe, expect, it } from 'vitest';
import { createFakeBackend, createFakeClient, TEAM_A_NAME, TEAM_B_NAME } from '@/adapters/fake';
import { WORLD_KEY } from '@/adapters/fake/backend';
import { TOKEN_KEY } from '@/adapters/fake/client';
import { tacticContent } from '@/contract/fixtures';
import type { ApiError, Member, Result, Services, Session, TacticSummary, Team } from '@/core/ports';

class Mem {
  private m = new Map<string, string>();
  getItem = (k: string) => this.m.get(k) ?? null;
  setItem = (k: string, v: string) => void this.m.set(k, v);
  removeItem = (k: string) => void this.m.delete(k);
}

const waitFor = async (cond: () => boolean, what: string): Promise<void> => {
  for (let i = 0; i < 200; i++) {
    if (cond()) return;
    await new Promise((r) => setTimeout(r, 5));
  }
  throw new Error(`timed out waiting for ${what}`);
};
const settleTicks = () => new Promise((r) => setTimeout(r, 60));

async function world() {
  const storage = new Mem();
  const backend = await createFakeBackend({ storage });
  const client = (): Services => createFakeClient(backend, { storage: new Mem() });
  const login = async (c: Services, persona: string, invite?: string): Promise<Result<Session>> => c.auth.signInWithTelegram(await c.dev!.loginPayload(persona, invite));
  const as = async (persona: string): Promise<{ c: Services; session: Session }> => {
    const c = client();
    const r = await login(c, persona);
    if (!r.ok) throw new Error(`login ${persona}: ${r.error.code}`);
    return { c, session: r.value };
  };
  return { storage, backend, client, login, as };
}

describe('the fake backend runs the real handlers over a seeded world', () => {
  it('seeds an Admin, two team admins, three players, a former member and a stranger with no account', async () => {
    const w = await world();
    const admin = await w.as('admin');
    expect(admin.session.isAdmin).toBe(true);
    expect(admin.session.teamIds).toEqual([]);
    const a = await w.as('coachA');
    const b = await w.as('coachB');
    expect(a.session.teamIds).toHaveLength(1);
    expect(b.session.teamIds).toHaveLength(1);
    expect(a.session.teamIds[0]).not.toBe(b.session.teamIds[0]);
    for (const p of ['playerA1', 'playerA2', 'playerB1']) expect((await w.as(p)).session.teamIds).toHaveLength(1);
    const former = await w.as('former');
    expect(former.session.teamIds).toEqual([]);
    expect(former.session.isAdmin).toBe(false);
    expect(await w.backend.uidOf('stranger')).toBeNull();
    expect(w.client().dev!.personas().map((p) => p.id)).toEqual(['admin', 'coachA', 'coachB', 'playerA1', 'playerA2', 'playerB1', 'former', 'stranger']);
  });

  it('AC-S054-2 a stranger is refused with invitation_required and nothing is written', async () => {
    const w = await world();
    const before = JSON.stringify(await w.backend.store.snapshot());
    const c = w.client();
    const r = await w.login(c, 'stranger');
    expect(r).toEqual({ ok: false, error: { code: 'invitation_required' } });
    expect(JSON.stringify(await w.backend.store.snapshot())).toBe(before);
    const seen: (Session | null)[] = [];
    c.auth.watchSession((s) => seen.push(s));
    await waitFor(() => seen.length > 0, 'first session callback');
    expect(seen).toEqual([null]);
  });

  it('AC-S040-9 a tampered or stale payload is refused with one generic answer', async () => {
    const w = await world();
    const c = w.client();
    const good = await c.dev!.loginPayload('playerA1');
    const tampered = { fields: { ...good.fields, id: '910000099' } };
    expect(await c.auth.signInWithTelegram(tampered)).toEqual({ ok: false, error: { code: 'invalid' } });
    const stale = { fields: { ...good.fields, auth_date: String(Number(good.fields['auth_date']) - 3600) } };
    expect(await c.auth.signInWithTelegram(stale)).toEqual({ ok: false, error: { code: 'invalid' } });
    expect(await c.auth.signInWithTelegram({ fields: { id: '1' } })).toEqual({ ok: false, error: { code: 'invalid' } });
  });

  it('AC-S042-2 the token lives in the tab storage; a new client with it restores the session; a token that no longer works is an expired session (STORY-042)', async () => {
    const w = await world();
    const tab = new Mem();
    const c1 = createFakeClient(w.backend, { storage: tab });
    expect((await w.login(c1, 'playerA1')).ok).toBe(true);
    expect(tab.getItem(TOKEN_KEY)).toMatch(/^ft1\./);
    const c2 = createFakeClient(w.backend, { storage: tab });
    const seen: (Session | null)[] = [];
    c2.auth.watchSession((s) => seen.push(s));
    await waitFor(() => seen.length > 0, 'restore');
    expect(seen[0]?.profile.displayName).toBe('Eli Player');
    tab.setItem(TOKEN_KEY, 'ft1.u_aaaaaaaaaaaa.1.f.' + '0'.repeat(64));
    const c3 = createFakeClient(w.backend, { storage: tab });
    const seen3: (Session | null)[] = [];
    const expired3: boolean[] = [];
    c3.auth.watchExpiry((e) => expired3.push(e));
    c3.auth.watchSession((s) => seen3.push(s));
    await waitFor(() => seen3.length > 0, 'bad token');
    expect(seen3).toEqual([null]);
    expect(expired3).toEqual([true]); // not a guest: this tab had a session, and it is over; the token is left until he signs in or out
    expect(tab.getItem(TOKEN_KEY)).not.toBeNull();
  });

  it('persists the world in the tab storage, so a reload keeps it and does not seed again', async () => {
    const storage = new Mem();
    const b1 = await createFakeBackend({ storage });
    const uid1 = await b1.uidOf('coachA');
    expect(storage.getItem(WORLD_KEY)).toContain('apps/futsal/teams/');
    const b2 = await createFakeBackend({ storage });
    expect(await b2.uidOf('coachA')).toBe(uid1);
    expect(Object.keys(await b2.store.snapshot()).length).toBe(Object.keys(await b1.store.snapshot()).length);
    // A tab with nothing stored gets a fresh world with other random ids.
    expect(await (await createFakeBackend({ storage: new Mem() })).uidOf('coachA')).not.toBe(uid1);
  });
});

describe('watch subscriptions are filtered like the rules and follow every write', () => {
  it('a member sees his team; the Admin sees every team; nobody sees the Telegram data', async () => {
    const w = await world();
    const a = await w.as('coachA');
    const admin = await w.as('admin');
    let mine: readonly Team[] | undefined;
    let all: readonly Team[] | undefined;
    a.c.teams.watchTeams((d) => (mine = d), () => undefined);
    admin.c.teams.watchTeams((d) => (all = d), () => undefined);
    await waitFor(() => mine !== undefined && all !== undefined, 'teams');
    expect(mine!.map((t) => t.name)).toEqual([TEAM_A_NAME]);
    expect(all!.map((t) => t.name).sort()).toEqual([TEAM_A_NAME, TEAM_B_NAME].sort());
    const text = JSON.stringify([mine, all]);
    expect(text).not.toMatch(/9100000\d\d/);
    expect(text).not.toMatch(/telegram|username|t\.me/i);
  });

  it('a lost answer and a retry with the same key make one tactic and one team; without a key it makes two (STORY-141)', async () => {
    const w = await world();
    const coach = await w.as('coachA');
    const teamId = coach.session.teamIds[0]!;
    const input = { title: 'Corner play', tags: [], visibility: 'team' as const, content: structuredClone(tacticContent) };
    const key = 'req_synthetic_key_0001';
    const one = await coach.c.tactics.saveTactic(teamId, input, key);
    const two = await coach.c.tactics.saveTactic(teamId, input, key);
    expect(one.ok && two.ok && one.value.id === two.value.id).toBe(true);
    const loose = await coach.c.tactics.saveTactic(teamId, input);
    expect(loose.ok && one.ok && loose.value.id !== one.value.id).toBe(true);
    expect(await coach.c.tactics.saveTactic(teamId, { ...input, title: 'Other' }, key)).toEqual({ ok: false, error: { code: 'invalid' } });

    const admin = await w.as('admin');
    const t1 = await admin.c.teams.createTeam('Synthetic Kites', 'req_synthetic_key_0002');
    const t2 = await admin.c.teams.createTeam('Synthetic Kites', 'req_synthetic_key_0002');
    expect(t1.ok && t2.ok && t1.value.id === t2.value.id).toBe(true);
    expect(await admin.c.teams.createTeam('Synthetic Kites')).toEqual({ ok: false, error: { code: 'invalid' } });
  });

  it('a comment is edited by its author only, with a version and an edited mark; tags are normalised on save (STORY-066, 062)', async () => {
    const w = await world();
    const coach = await w.as('coachA');
    const player = await w.as('playerA1');
    const teamId = coach.session.teamIds[0]!;
    const saved = await coach.c.tactics.saveTactic(teamId, { title: 'Corner play', tags: [' Corner ', 'PRESSING', 'corner'], visibility: 'team', content: structuredClone(tacticContent) });
    expect(saved.ok && saved.value.tags).toEqual(['corner', 'pressing']);
    expect(await coach.c.tactics.saveTactic(teamId, { title: 'Bad tag', tags: ['no!'], visibility: 'team', content: structuredClone(tacticContent) })).toEqual({ ok: false, error: { code: 'invalid' } });
    if (!saved.ok) return;
    const c = await player.c.comments.addComment(teamId, saved.value.id, 'First');
    if (!c.ok) throw new Error('comment');
    expect(c.value.version).toBeUndefined();
    expect(await coach.c.comments.updateComment(teamId, saved.value.id, c.value.id, 'Hijack', 1)).toEqual({ ok: false, error: { code: 'forbidden' } });
    const edited = await player.c.comments.updateComment(teamId, saved.value.id, c.value.id, 'Second', 1);
    expect(edited).toMatchObject({ ok: true, value: { body: 'Second', version: 2 } });
    expect(edited.ok && typeof edited.value.editedAt).toBe('number');
    expect(await player.c.comments.updateComment(teamId, saved.value.id, c.value.id, 'Third', 1)).toEqual({ ok: false, error: { code: 'invalid' } });
  });

  it('re-notifies on every write: a shared tactic reaches the other member, a draft does not', async () => {
    const w = await world();
    const coach = await w.as('coachA');
    const player = await w.as('playerA1');
    const teamId = coach.session.teamIds[0]!;
    const seen: TacticSummary[][] = [];
    player.c.tactics.watchTactics(teamId, {}, (d) => seen.push([...d]), () => undefined);
    await waitFor(() => seen.length === 1, 'first snapshot');
    expect(seen[0]).toEqual([]);
    const shared = await coach.c.tactics.saveTactic(teamId, { title: 'Corner play', tags: [], visibility: 'team', content: structuredClone(tacticContent) });
    const draft = await coach.c.tactics.saveTactic(teamId, { title: 'Secret draft', tags: [], visibility: 'private', content: structuredClone(tacticContent) });
    expect(shared.ok && draft.ok).toBe(true);
    await waitFor(() => seen.some((s) => s.length === 1), 'the shared tactic');
    await settleTicks();
    const last = seen[seen.length - 1]!;
    expect(last.map((t) => t.title)).toEqual(['Corner play']);
    expect(JSON.stringify(seen)).not.toContain('Secret draft');
    // The author sees his own draft.
    let own: readonly TacticSummary[] = [];
    coach.c.tactics.watchTactics(teamId, { visibility: 'private' }, (d) => (own = d), () => undefined);
    await waitFor(() => own.length === 1, 'own draft');
    expect(own[0]!.title).toBe('Secret draft');
  });

  it('AC-S055-1 admin blindness: the Admin who is no member gets forbidden on every content listener', async () => {
    const w = await world();
    const coach = await w.as('coachA');
    const admin = await w.as('admin');
    const teamId = coach.session.teamIds[0]!;
    const errors: ApiError[] = [];
    admin.c.tactics.watchTactics(teamId, {}, () => errors.push({ code: 'invalid' }), (e) => errors.push(e));
    await waitFor(() => errors.length > 0, 'error');
    expect(errors).toEqual([{ code: 'forbidden' }]);
    const members: Member[][] = [];
    admin.c.teams.watchMembers(teamId, (d) => members.push([...d]), () => undefined);
    await waitFor(() => members.length > 0, 'members');
    expect(members[0]!.map((m) => m.displayName).sort()).toEqual(['Casey Coach', 'Eli Player', 'Fran Player']);
  });

  it('a stranger to the team gets forbidden, never a different answer for "no such team"', async () => {
    const w = await world();
    const a = await w.as('coachA');
    const b = await w.as('coachB');
    const errs: ApiError[] = [];
    b.c.teams.watchMembers(a.session.teamIds[0]!, () => undefined, (e) => errs.push(e));
    b.c.teams.watchMembers('t_missing', () => undefined, (e) => errs.push(e));
    await waitFor(() => errs.length === 2, 'two errors');
    expect(errs).toEqual([{ code: 'forbidden' }, { code: 'forbidden' }]);
  });

  it('N9 removing a member errors HIS listeners with forbidden within a tick, updates his session, and leaves the others alone', async () => {
    const w = await world();
    const coach = await w.as('coachA');
    const victim = await w.as('playerA1');
    const other = await w.as('playerA2');
    const teamId = coach.session.teamIds[0]!;
    const victimErrors: ApiError[] = [];
    const otherErrors: ApiError[] = [];
    const otherData: Member[][] = [];
    victim.c.teams.watchMembers(teamId, () => undefined, (e) => victimErrors.push(e));
    other.c.teams.watchMembers(teamId, (d) => otherData.push([...d]), (e) => otherErrors.push(e));
    const sessions: (Session | null)[] = [];
    victim.c.auth.watchSession((s) => sessions.push(s));
    await waitFor(() => otherData.length === 1 && sessions.length === 1, 'initial');
    const r = await coach.c.teams.removeMember(teamId, victim.session.uid);
    expect(r.ok).toBe(true);
    await waitFor(() => victimErrors.length === 1, 'victim error');
    expect(victimErrors).toEqual([{ code: 'forbidden' }]);
    await waitFor(() => sessions.length === 2, 'victim session update');
    expect(sessions[1]!.teamIds).toEqual([]);
    await waitFor(() => otherData.length === 2, 'others see the new list');
    expect(otherData[1]!.map((m) => m.displayName)).not.toContain('Eli Player');
    expect(otherErrors).toEqual([]);
  });

  it('AC-S042-3 logout ends every listener of that client and announces null', async () => {
    const w = await world();
    const coach = await w.as('coachA');
    const player = await w.as('playerA1');
    const teamId = coach.session.teamIds[0]!;
    let calls = 0;
    const sessions: (Session | null)[] = [];
    player.c.teams.watchMembers(teamId, () => calls++, () => undefined);
    player.c.auth.watchSession((s) => sessions.push(s));
    await waitFor(() => calls === 1 && sessions.length === 1, 'initial');
    expect((await player.c.auth.signOut()).ok).toBe(true);
    expect(sessions[sessions.length - 1]).toBeNull();
    await coach.c.teams.createInvitation(teamId, { role: 'player' });
    await coach.c.teams.renameTeam(teamId, 'Renamed Falcons');
    await settleTicks();
    expect(calls).toBe(1);
  });
});

describe('profile and invitations through the ports', () => {
  it('AC-S043-1 changing the name and language announces the new profile and shows in the team list', async () => {
    const w = await world();
    const coach = await w.as('coachA');
    const p = await w.as('playerA1');
    const sessions: (Session | null)[] = [];
    p.c.auth.watchSession((s) => sessions.push(s));
    await waitFor(() => sessions.length === 1, 'session');
    const r = await p.c.auth.updateProfile({ displayName: 'Eli P.', language: 'uk' });
    expect(r).toEqual({ ok: true, value: expect.objectContaining({ displayName: 'Eli P.', language: 'uk' }) });
    expect(sessions[sessions.length - 1]!.profile).toMatchObject({ displayName: 'Eli P.', language: 'uk' });
    let members: readonly Member[] = [];
    coach.c.teams.watchMembers(coach.session.teamIds[0]!, (d) => (members = d), () => undefined);
    await waitFor(() => members.length > 0, 'members');
    expect(members.map((m) => m.displayName)).toContain('Eli P.');
    expect(await p.c.auth.updateProfile({ displayName: 'Eli\u202EX' })).toEqual({ ok: false, error: { code: 'invalid' } });
    expect(await p.c.auth.updateProfile({ displayName: '' })).toEqual({ ok: false, error: { code: 'invalid' } });
  });

  it('AC-S041-1d the dev link: peek names the team without a login, a stranger logs in with it, accepts, and the link is spent', async () => {
    const w = await world();
    const guest = w.client();
    const made = await guest.dev!.createInvitationLink('coachB', (await guest.dev!.teams()).find((t) => t.name === TEAM_B_NAME)!.id, 'player');
    expect(made.ok).toBe(true);
    const link = (made as { value: string }).value;
    expect(link).toMatch(/^\/join#[0-9a-f]{40,}$/);
    const token = link.split('#')[1]!;
    expect(await guest.auth.peekInvitation(token)).toEqual({ ok: true, value: { teamName: TEAM_B_NAME } });
    const stranger = w.client();
    const login = await w.login(stranger, 'stranger', token);
    expect(login.ok).toBe(true);
    expect((login as { value: Session }).value.teamIds).toEqual([]);
    const joined = await stranger.auth.acceptInvitation(token);
    expect(joined.ok).toBe(true);
    const sessions: (Session | null)[] = [];
    stranger.auth.watchSession((s) => sessions.push(s));
    await waitFor(() => sessions.length > 0, 'session');
    expect(sessions[0]!.teamIds).toHaveLength(1);
    expect(await guest.auth.peekInvitation(token)).toEqual({ ok: false, error: { code: 'invitation_unavailable' } });
  });

  it('a player may not create a link as a team admin; the dev tool says forbidden instead of making one', async () => {
    const w = await world();
    const c = w.client();
    const team = (await c.dev!.teams())[0]!;
    expect((await c.dev!.createInvitationLink('playerA1', team.id, 'player')).ok).toBe(false);
    expect((await c.dev!.createInvitationLink('coachA', team.id, 'teamAdmin')).ok).toBe(false);
    expect((await c.dev!.createInvitationLink('nobody', team.id, 'player')).ok).toBe(false);
  });
});

describe('delete my account (STORY-043, 080, 081)', () => {
  it('a sole team admin is refused with the team named, a last Admin is refused, nothing is deleted and the session stays', async () => {
    const w = await world();
    const coach = await w.as('coachA');
    const sessions: (Session | null)[] = [];
    coach.c.auth.watchSession((s) => sessions.push(s));
    await waitFor(() => sessions.length > 0, 'session');
    const r = await coach.c.auth.deleteAccount({ deleteContent: true });
    expect(r).toEqual({ ok: false, error: { code: 'invalid', blockingTeams: [{ id: coach.session.teamIds[0], name: TEAM_A_NAME }] } });
    expect(sessions[sessions.length - 1]).not.toBeNull();
    expect(await w.backend.uidOf('coachA')).toBe(coach.session.uid);
    const admin = await w.as('admin');
    expect(await admin.c.auth.deleteAccount({ deleteContent: false })).toEqual({ ok: false, error: { code: 'invalid', lastAdmin: true } });
  });

  it('success ends the session like a logout, removes the account (a new login needs an invitation), and the shared tactic stays without an author', async () => {
    const w = await world();
    const player = await w.as('playerA1');
    const teamId = player.session.teamIds[0]!;
    const saved = await player.c.tactics.saveTactic(teamId, { title: 'Eli shared plan', visibility: 'team', tags: [], content: tacticContent });
    expect(saved.ok).toBe(true);
    const sessions: (Session | null)[] = [];
    player.c.auth.watchSession((s) => sessions.push(s));
    await waitFor(() => sessions.length > 0, 'session');
    expect(await player.c.auth.deleteAccount({ deleteContent: false })).toEqual({ ok: true, value: undefined });
    expect(sessions[sessions.length - 1]).toBeNull();
    expect(await w.backend.uidOf('playerA1')).toBeNull();
    const again = await w.login(w.client(), 'playerA1');
    expect(again).toEqual({ ok: false, error: { code: 'invitation_required' } });
    const coach = await w.as('coachA');
    const list = await new Promise<readonly TacticSummary[]>((res) => coach.c.tactics.watchTactics(teamId, {}, res, () => undefined));
    expect(list.map((t) => [t.title, t.authorUid])).toEqual([['Eli shared plan', null]]);
  });

  it('with deleteContent the shared tactic is gone', async () => {
    const w = await world();
    const player = await w.as('playerA1');
    const teamId = player.session.teamIds[0]!;
    await player.c.tactics.saveTactic(teamId, { title: 'Eli shared plan', visibility: 'team', tags: [], content: tacticContent });
    expect(await player.c.auth.deleteAccount({ deleteContent: true })).toEqual({ ok: true, value: undefined });
    const coach = await w.as('coachA');
    const list = await new Promise<readonly TacticSummary[]>((res) => coach.c.tactics.watchTactics(teamId, {}, res, () => undefined));
    expect(list).toEqual([]);
  });
});

describe('privacy notice acknowledgement (STORY-079)', () => {
  it('a new person has none; acknowledging stores the version with the server time; a repeat or a lower version changes nothing; a higher one replaces it', async () => {
    const w = await world();
    const eli = await w.as('playerA1');
    expect(await eli.c.auth.getPrivacyAck()).toEqual({ ok: true, value: null });
    const first = await eli.c.auth.acknowledgePrivacy(2);
    expect(first.ok && first.value.version).toBe(2);
    const at = first.ok ? first.value.at : 0;
    expect(at).toBeGreaterThan(0);
    expect(await eli.c.auth.getPrivacyAck()).toEqual({ ok: true, value: { version: 2, at } });
    expect(await eli.c.auth.acknowledgePrivacy(2)).toEqual({ ok: true, value: { version: 2, at } });
    expect(await eli.c.auth.acknowledgePrivacy(1)).toEqual({ ok: true, value: { version: 2, at } });
    const higher = await eli.c.auth.acknowledgePrivacy(3);
    expect(higher.ok && higher.value.version).toBe(3);
    expect(await eli.c.auth.acknowledgePrivacy(0)).toEqual({ ok: false, error: { code: 'invalid' } });
    expect(await eli.c.auth.acknowledgePrivacy(1001)).toEqual({ ok: false, error: { code: 'invalid' } });
  });

  it('is per person; a second browser of the same person sees it; a signed-out client is refused; a deleted account that registers again has none', async () => {
    const w = await world();
    const eli = await w.as('playerA1');
    await eli.c.auth.acknowledgePrivacy(1);
    const fran = await w.as('playerA2');
    expect(await fran.c.auth.getPrivacyAck()).toEqual({ ok: true, value: null });
    const again = w.client();
    expect((await w.login(again, 'playerA1')).ok).toBe(true);
    const seen = await again.auth.getPrivacyAck();
    expect(seen.ok && seen.value?.version).toBe(1);
    expect(await w.client().auth.getPrivacyAck()).toEqual({ ok: false, error: { code: 'forbidden' } });
    expect((await eli.c.auth.deleteAccount({ deleteContent: false })).ok).toBe(true);
    const inv = await w.backend.call<{ token: string }>((await w.backend.uidOf('coachA'))!, 'invitations.create', { params: { teamId: (await w.as('coachA')).session.teamIds[0]! }, body: { role: 'player' } });
    expect(inv.ok).toBe(true);
    const fresh = w.client();
    const back = await w.login(fresh, 'playerA1', inv.ok ? inv.value.token : undefined);
    expect(back.ok).toBe(true);
    expect(await fresh.auth.getPrivacyAck()).toEqual({ ok: true, value: null });
  });
});
