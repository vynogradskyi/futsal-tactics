import { afterEach, describe, expect, it } from 'vitest';
import type { UserId } from '@/core/ports';
import { defaultServerConfig } from '../../backend/src/config';
import { paths } from '../../backend/src/paths';
import { addPlayer, bootstrapAdmin, buildTeam, makeApi, tacticInput } from '../support/api';
import type { Api } from '../support/api';

/**
 * Phase 2 QA pass (22.12.2026): acceptance criteria that the API suites covered only under an N-number, or not at all.
 * Synthetic people only. Open defects found by the same pass are in `qaOpenDefects.test.ts`.
 */

const NOT_FOUND = { ok: false, error: { code: 'not_found' } };
const FORBIDDEN = { ok: false, error: { code: 'forbidden' } };

describe('Phase 2 QA gaps (API)', () => {
  const open: Api[] = [];
  const make = async (config?: typeof defaultServerConfig): Promise<Api> => {
    const a = await makeApi(undefined, config ? { config } : {});
    open.push(a);
    return a;
  };
  afterEach(async () => {
    for (const a of open.splice(0)) await a.cleanup();
  });

  it('AC-DEL-1 a team of 600 tactics and 1200 comments is removed in default batches: nothing under the path, no index entry, no mirror', async () => {
    const a = await make();
    const admin = await bootstrapAdmin(a);
    const { teamId, coach } = await buildTeam(a, admin, 'Falcons', 850_000_001);
    const pat = await addPlayer(a, teamId, coach, 850_000_002, 'Pat');
    const keep = await buildTeam(a, admin, 'Eagles', 850_000_003, 'Keeper');
    const kept = (await a.call<{ id: string }>(keep.coach, 'tactics.save', { params: { teamId: keep.teamId }, body: tacticInput('Keep me') })) as { value: { id: string } };
    const link = (await a.call<{ token: string }>(coach, 'invitations.create', { params: { teamId }, body: { role: 'player' } })) as { value: { token: string } };
    for (let i = 0; i < 600; i++) {
      const id = `tac_bulk${String(i).padStart(4, '0')}`;
      await a.store.set(paths.tactic(teamId, id), { id, teamId, authorUid: i % 2 ? coach : pat, visibility: i % 3 ? 'team' : 'private', title: `Bulk ${i}` });
      for (let c = 0; c < 2; c++) await a.store.set(paths.comment(teamId, id, `com_${i}_${c}`), { id: `com_${i}_${c}`, tacticId: id, authorUid: pat, body: 'x' });
    }
    expect(await a.call(admin, 'teams.delete', { params: { teamId }, body: { confirmName: 'Falcons' } })).toEqual({ ok: true, value: {} });
    const left = Object.keys(await (a.store as unknown as { snapshot(): Promise<Record<string, unknown>> }).snapshot()).filter((k) => k.includes(teamId));
    expect(left).toEqual([]);
    const index = Object.values(await (a.store as unknown as { snapshot(): Promise<Record<string, Record<string, unknown>>> }).snapshot()).filter((d) => d['teamId'] === teamId);
    expect(index.filter((d) => d['op'] !== 'teamDelete')).toEqual([]); // the one closed teamDelete record is all that names the team
    expect((await a.store.get(paths.user(coach)))!['teamIds']).toEqual([]);
    expect((await a.store.get(paths.user(pat)))!['teamIds']).toEqual([]);
    // the link of the deleted team is the neutral "not available", the other team is untouched
    const j = await a.login(850_000_009, 'Late', link.value.token);
    expect(j.ok).toBe(false);
    expect(await a.call(keep.coach, 'tactics.get', { params: { teamId: keep.teamId, tacticId: kept.value.id } })).toMatchObject({ ok: true });
  });

  it('AC-S049-7 creating links is rate limited per person: the 21st in a minute is refused, creates nothing, and the window slides', async () => {
    const a = await make(defaultServerConfig);
    const admin = await bootstrapAdmin(a);
    const { teamId, coach } = await buildTeam(a, admin, 'Falcons', 850_000_011);
    const before = await a.call<unknown[]>(coach, 'invitations.list', { params: { teamId } });
    const results: boolean[] = [];
    for (let i = 0; i < 25; i++) {
      // a link is revoked at once so the quota of pending links (30) cannot be what refuses
      const r = await a.call<{ id: string }>(coach, 'invitations.create', { params: { teamId }, body: { role: 'player' } });
      results.push(r.ok);
      if (r.ok) await a.call(coach, 'invitations.revoke', { params: { teamId, invitationId: r.value.id } });
      else expect(r).toEqual({ ok: false, error: { code: 'rate_limited' } });
    }
    expect(results.filter(Boolean).length).toBeLessThanOrEqual(20);
    expect(results[results.length - 1]).toBe(false);
    expect(before.ok && before.value.length).toBe(0);
    a.clock.set(a.clock.now() + 61_000);
    expect((await a.call(coach, 'invitations.create', { params: { teamId }, body: { role: 'player' } })).ok).toBe(true);
  });

  it('AC-S054-4 100 logins without an invitation: the first are 403, the rest are rate limited, and the store is byte-identical afterwards', async () => {
    const a = await make(defaultServerConfig);
    const admin = await bootstrapAdmin(a);
    await buildTeam(a, admin, 'Falcons', 850_000_021);
    const snap = async (): Promise<string> => JSON.stringify(await (a.store as unknown as { snapshot(): Promise<unknown> }).snapshot());
    const before = await snap();
    const codes = new Set<string>();
    for (let i = 0; i < 100; i++) {
      const r = await a.login(860_000_000 + i, 'Stranger', undefined, 'one-client');
      expect(r.ok).toBe(false);
      if (!r.ok) codes.add(r.error.code);
    }
    expect([...codes].sort()).toEqual(['invitation_required', 'rate_limited']);
    expect(await snap()).toBe(before); // no Auth user, no profile, no index, no counter, no quota record
    // another client address is limited on its own and also creates nothing
    const other = await a.login(860_000_999, 'Stranger', undefined, 'other-client');
    expect(other).toMatchObject({ ok: false, error: { code: 'invitation_required' } });
    expect(await snap()).toBe(before);
  });

  it('AC-S055-6 a different Admin who accepts a team-admin link becomes team admin of THAT team only: shared tactics yes, others\' drafts and other teams no', async () => {
    const a = await make();
    const admin = await bootstrapAdmin(a);
    const falcons = await buildTeam(a, admin, 'Falcons', 850_000_031);
    const owls = await buildTeam(a, admin, 'Owls', 850_000_032, 'Owl Coach');
    const pat = await addPlayer(a, falcons.teamId, falcons.coach, 850_000_033, 'Pat');
    const shared = (await a.call<{ id: string }>(pat, 'tactics.save', { params: { teamId: falcons.teamId }, body: tacticInput('Pat shared') })) as { value: { id: string } };
    const draft = (await a.call<{ id: string }>(pat, 'tactics.save', { params: { teamId: falcons.teamId }, body: tacticInput('Pat draft', 'private') })) as { value: { id: string } };
    const owlsTactic = (await a.call<{ id: string }>(owls.coach, 'tactics.save', { params: { teamId: owls.teamId }, body: tacticInput('Owls plan') })) as { value: { id: string } };
    // A2: a second platform Admin (made by hand, as the first one is) logs in through the link the first Admin made.
    const a2 = await bootstrapAdmin(a, 850_000_034, 'Second Admin');
    const link = (await a.call<{ token: string }>(admin, 'invitations.create', { params: { teamId: falcons.teamId }, body: { role: 'teamAdmin' } })) as { value: { token: string } };
    expect(await a.call(admin, 'invitations.accept', { body: { token: link.value.token } })).toMatchObject({ ok: false }); // the creator cannot (S055-5)
    expect(await a.call(a2, 'tactics.get', { params: { teamId: falcons.teamId, tacticId: shared.value.id } })).toEqual(NOT_FOUND); // blind before
    expect(await a.call(a2, 'invitations.accept', { body: { token: link.value.token } })).toEqual({ ok: true, value: { teamId: falcons.teamId } });
    expect(await a.call(a2, 'tactics.get', { params: { teamId: falcons.teamId, tacticId: shared.value.id } })).toMatchObject({ ok: true }); // by design
    expect(await a.call(a2, 'tactics.get', { params: { teamId: falcons.teamId, tacticId: draft.value.id } })).toEqual(NOT_FOUND);
    expect(await a.call(a2, 'tactics.get', { params: { teamId: owls.teamId, tacticId: owlsTactic.value.id } })).toEqual(NOT_FOUND);
    const list = await a.call<Array<{ id: string }>>(a2, 'tactics.list', { params: { teamId: falcons.teamId } });
    expect(list.ok && list.value.map((t) => t.id)).toEqual([shared.value.id]);
    // every member sees who the team admins are, him included
    const team = await a.call<Array<{ id: string; teamAdmins: Array<{ displayName: string }> }>>(pat, 'teams.list');
    expect(team.ok && team.value[0]!.teamAdmins.map((t) => t.displayName).sort()).toEqual(['Coach', 'Second Admin']);
  });

  it('AC-S047-2 AC-ISO-1 two roles in one account: team admin of A and player of B hold each role in its own team only', async () => {
    const a = await make();
    const admin = await bootstrapAdmin(a);
    const falcons = await buildTeam(a, admin, 'Falcons', 850_000_041);
    const owls = await buildTeam(a, admin, 'Owls', 850_000_042, 'Owl Coach');
    const link = (await a.call<{ token: string }>(owls.coach, 'invitations.create', { params: { teamId: owls.teamId }, body: { role: 'player' } })) as { value: { token: string } };
    expect(await a.call(falcons.coach, 'invitations.accept', { body: { token: link.value.token } })).toEqual({ ok: true, value: { teamId: owls.teamId } });
    const owlPlayer = await addPlayer(a, owls.teamId, owls.coach, 850_000_043, 'Owl Player');
    const draftOfOwl = (await a.call<{ id: string }>(owlPlayer, 'tactics.save', { params: { teamId: owls.teamId }, body: tacticInput('Owl draft', 'private') })) as { value: { id: string } };
    // As team admin of Falcons he can invite and remove there ...
    expect((await a.call(falcons.coach, 'invitations.create', { params: { teamId: falcons.teamId }, body: { role: 'player' } })).ok).toBe(true);
    // ... and as a player of Owls he can do none of it, nor read a draft, nor see the audit.
    expect(await a.call(falcons.coach, 'invitations.create', { params: { teamId: owls.teamId }, body: { role: 'player' } })).toEqual(FORBIDDEN);
    expect(await a.call(falcons.coach, 'members.remove', { params: { teamId: owls.teamId, uid: owlPlayer } })).toEqual(FORBIDDEN);
    expect(await a.call(falcons.coach, 'members.promote', { params: { teamId: owls.teamId, uid: owlPlayer } })).toEqual(FORBIDDEN);
    expect(await a.call(falcons.coach, 'tactics.get', { params: { teamId: owls.teamId, tacticId: draftOfOwl.value.id } })).toEqual(NOT_FOUND);
    expect(await a.call(falcons.coach, 'invitations.list', { params: { teamId: owls.teamId } })).toEqual(FORBIDDEN);
    expect(await a.call(falcons.coach, 'audit.list', { params: { teamId: owls.teamId } })).toEqual(FORBIDDEN);
    // Leaving Owls (he is not its last team admin question: he is a player there) leaves Falcons untouched.
    expect((await a.call(falcons.coach, 'members.leave', { params: { teamId: owls.teamId } })).ok).toBe(true);
    const mine = await a.call<Array<{ id: string }>>(falcons.coach, 'teams.list');
    expect(mine.ok && mine.value.map((t) => t.id)).toEqual([falcons.teamId]);
    expect((await a.call(falcons.coach, 'invitations.create', { params: { teamId: falcons.teamId }, body: { role: 'player' } })).ok).toBe(true);
  });

  it('AC-S055-2 AC-ID-3 what the Admin reads of a team is the whitelist: name, status, member names and roles; no content counts, no ids of Telegram', async () => {
    const a = await make();
    const admin = await bootstrapAdmin(a);
    const { teamId, coach } = await buildTeam(a, admin, 'Falcons', 850_000_051);
    const pat = await addPlayer(a, teamId, coach, 850_000_052, 'Pat');
    for (let i = 0; i < 3; i++) {
      const t = (await a.call<{ id: string }>(pat, 'tactics.save', { params: { teamId }, body: tacticInput(`T${i}`) })) as { value: { id: string } };
      await a.call(pat, 'comments.add', { params: { teamId, tacticId: t.value.id }, body: { body: `c${i}` } });
    }
    await a.call(pat, 'tactics.save', { params: { teamId }, body: tacticInput('Draft', 'private') });
    const teams = await a.call<Array<Record<string, unknown>>>(admin, 'teams.list');
    const members = await a.call<Array<Record<string, unknown>>>(admin, 'members.list', { params: { teamId } });
    expect(teams.ok && Object.keys(teams.value[0]!).sort()).toEqual(['id', 'memberCount', 'name', 'status', 'teamAdmins']);
    expect(members.ok && members.value.map((m) => Object.keys(m).sort())).toEqual([['displayName', 'joinedAt', 'role', 'uid'], ['displayName', 'joinedAt', 'role', 'uid']]);
    const text = JSON.stringify([teams, members]);
    expect(text).not.toMatch(/tactic|comment|draft|T[012]\b|"count|size|bytes/i);
    expect(text).not.toMatch(/85000005\d/);
    // and the content endpoints say nothing, not even that the team has any
    for (const route of ['tactics.list', 'audit.list'] as const) expect(await a.call(admin, route, { params: { teamId } }), route).toMatchObject({ ok: false });
    expect(await a.call(admin, 'tactics.list', { params: { teamId } })).toEqual(NOT_FOUND);
    // the Admin's own list of links is the team-admin links only (N39): a team of player links shows him an empty list, never the players' links
    expect(await a.call(admin, 'invitations.list', { params: { teamId } })).toEqual({ ok: true, value: [] });
  });

  it('AC-ID-7 the own username and Telegram id are in no answer to anyone, also not to their owner', async () => {
    const a = await make();
    const admin = await bootstrapAdmin(a);
    const { teamId, coach } = await buildTeam(a, admin, 'Falcons', 850_000_061);
    const pat = await addPlayer(a, teamId, coach, 850_000_062, 'Pat');
    await a.call(pat, 'profile.update', { body: { displayName: 'Patricia' } });
    const asSelf = [await a.call(pat, 'profile.get'), await a.call(pat, 'members.list', { params: { teamId } })];
    const asOthers = [await a.call(coach, 'members.list', { params: { teamId } }), await a.call(admin, 'members.list', { params: { teamId } }), await a.call(admin, 'teams.list')];
    for (const r of [...asSelf, ...asOthers]) expect(JSON.stringify(r)).not.toMatch(/850000062|"username"|t\.me|@\w{3,}/);
    expect(asSelf[0]).toMatchObject({ ok: true });
    const uids = new Set<UserId>();
    for (const r of asOthers.slice(0, 2)) if (r.ok) for (const m of r.value as Array<{ uid: UserId }>) uids.add(m.uid);
    for (const u of uids) expect(u).toMatch(/^u_[a-z0-9]{20}$/);
  });
});
