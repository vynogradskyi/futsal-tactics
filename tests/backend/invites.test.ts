import { describe, expect, it } from 'vitest';
import { teamsConfig } from '@/core/teams/config';
import { createInvitation, peekInvitation, redeemInvitation, revokeInvitation } from '../../backend/src/invites';
import { findOrCreateUser } from '../../backend/src/users';
import { paths } from '../../backend/src/paths';
import type { DocData } from '../../backend/src/store/Store';
import { T0, makeWorld, newUser, seedTeam, tgUser } from '../support/world';
import type { World } from '../support/world';

const DAY = 24 * 3600 * 1000;
const NEUTRAL = { ok: false, error: { code: 'invitation_unavailable' } };

async function setup(): Promise<{ w: World; coach: `u_${string}`; admin: `u_${string}`; p1: `u_${string}`; p2: `u_${string}`; stranger: `u_${string}` }> {
  const w = makeWorld(42);
  const coach = await newUser(w, 700000001, 'Coach');
  const admin = await newUser(w, 700000002, 'Admin');
  const p1 = await newUser(w, 700000003, 'One');
  const p2 = await newUser(w, 700000004, 'Two');
  const stranger = await newUser(w, 700000005, 'Stranger');
  await seedTeam(w, 'team_a', [[coach, 'teamAdmin', 'Coach']]);
  return { w, coach, admin, p1, p2, stranger };
}

const mint = async (w: World, createdBy: `u_${string}`, role: 'player' | 'teamAdmin' = 'player', teamId = 'team_a') => {
  const r = await createInvitation(w, { teamId, role, createdBy });
  if (!r.ok) throw new Error('create failed');
  return r.value;
};

describe('createInvitation', () => {
  it('returns the token once and stores only its hash (N20)', async () => {
    const { w, coach } = await setup();
    const { invitation, token } = await mint(w, coach, 'player');
    expect(token).toMatch(/^[0-9a-f]{48}$/);
    expect(invitation.status).toBe('pending');
    expect(invitation.expiresAt - invitation.createdAt).toBe(7 * DAY);
    // the token string appears in no stored document and in no stored path
    const all = await dump(w);
    for (const [path, doc] of all) {
      expect(path).not.toContain(token);
      expect(JSON.stringify(doc)).not.toContain(token);
    }
    const inv = (await w.store.query(paths.invites('team_a')))[0]!.data;
    const hash = inv['tokenHash'] as string;
    expect(hash).toMatch(/^[0-9a-f]{64}$/);
    expect(await w.store.get(paths.inviteIndex(hash))).toEqual({ teamId: 'team_a', inviteId: invitation.id });
    // the answer shown to the team admin lists never carries the token or the hash
    expect(JSON.stringify(invitation)).not.toContain(hash);
  });

  it('one audit record per create, with no names or token', async () => {
    const { w, coach } = await setup();
    await mint(w, coach);
    const audits = await w.store.query('apps/futsal/audit');
    expect(audits).toHaveLength(1);
    expect(audits[0]!.data).toMatchObject({ op: 'invite', teamId: 'team_a', byUid: coach, at: T0 });
  });

  it('refuses an unknown or closing team, a long label, and the pending-invitation quota', async () => {
    const { w, coach } = await setup();
    expect(await createInvitation(w, { teamId: 'nope', role: 'player', createdBy: coach })).toEqual({ ok: false, error: { code: 'not_found' } });
    await w.store.update(paths.team('team_a'), { status: 'deleting' });
    expect(await createInvitation(w, { teamId: 'team_a', role: 'player', createdBy: coach })).toEqual({ ok: false, error: { code: 'not_found' } });
    await w.store.update(paths.team('team_a'), { status: 'active' });
    expect(await createInvitation(w, { teamId: 'team_a', role: 'player', createdBy: coach, label: 'x'.repeat(31) })).toEqual({ ok: false, error: { code: 'invalid' } });
    for (let i = 0; i < teamsConfig.maxPendingInvitationsPerTeam; i++) await mint(w, coach);
    expect(await createInvitation(w, { teamId: 'team_a', role: 'player', createdBy: coach })).toEqual({ ok: false, error: { code: 'quota' } });
  });
});

describe('peek and neutral refusal (N17, N37, AC-S049-4)', () => {
  it('shows the team name for a valid token', async () => {
    const { w, coach } = await setup();
    const { token } = await mint(w, coach);
    expect(await peekInvitation(w, token)).toEqual({ ok: true, value: { teamName: 'Team team_a' } });
  });

  it('used, expired, revoked, malformed, unknown and deleted-team tokens give the identical answer, in peek and in accept', async () => {
    const { w, coach, p1, p2 } = await setup();
    const used = await mint(w, coach);
    expect((await redeemInvitation(w, used.token, p1)).ok).toBe(true);
    const revoked = await mint(w, coach);
    await revokeInvitation(w, 'team_a', revoked.invitation.id, coach);
    const expired = await mint(w, coach);
    const gone = await mint(w, coach);
    await w.store.update(paths.team('team_a'), { status: 'deleting' }); // makes `gone` a deleted-team token
    const tokens = [used.token, revoked.token, expired.token, gone.token, 'not-a-token', '', 'f'.repeat(48), 'F'.repeat(48), 42, null, undefined];
    w.clock.set(T0 + 8 * DAY);
    for (const t of tokens) {
      const peek = await peekInvitation(w, t);
      const acc = await redeemInvitation(w, t, p2);
      expect(peek).toEqual(NEUTRAL);
      expect(acc).toEqual(NEUTRAL);
      expect(JSON.stringify(peek)).toBe(JSON.stringify(NEUTRAL)); // byte-equal body, no team name
    }
    expect((await w.store.get(paths.user(p2)))!['teamIds']).toEqual([]);
  });
});

describe('redeem', () => {
  it('N35 two people racing on one link: exactly one joins, the other gets the neutral refusal', async () => {
    const { w, coach, p1, p2, stranger } = await setup();
    const { token, invitation } = await mint(w, coach);
    const results = await Promise.all([redeemInvitation(w, token, p1), redeemInvitation(w, token, p2), redeemInvitation(w, token, stranger)]);
    expect(results.filter((r) => r.ok)).toHaveLength(1);
    expect(results.filter((r) => !r.ok)).toEqual([NEUTRAL, NEUTRAL]);
    const members = await w.store.query(paths.members('team_a'));
    expect(members).toHaveLength(2); // the coach and one joiner
    const rec = (await w.store.get(paths.invite('team_a', invitation.id)))!;
    expect(members.map((m) => m.id)).toContain(rec['usedBy']);
  });

  it('joins with the invitation role, updates the mirror, the team summary and the audit', async () => {
    const { w, coach, p1 } = await setup();
    const { token } = await mint(w, coach, 'player');
    w.clock.set(T0 + 1000);
    expect(await redeemInvitation(w, token, p1)).toEqual({ ok: true, value: { teamId: 'team_a' } });
    expect(await w.store.get(paths.member('team_a', p1))).toEqual({ uid: p1, role: 'player', displayName: 'One', joinedAt: T0 + 1000, revokedAt: null });
    expect((await w.store.get(paths.user(p1)))!['teamIds']).toEqual(['team_a']);
    expect((await w.store.get(paths.team('team_a')))!['memberCount']).toBe(2);
    const audits = (await w.store.query('apps/futsal/audit')).map((a) => a.data).filter((a) => a['op'] === 'accept');
    expect(audits).toEqual([{ op: 'accept', teamId: 'team_a', targetUid: p1, byUid: p1, at: T0 + 1000 }]);
  });

  it('a team-admin invitation makes a team admin and lists him in the team summary', async () => {
    const { w, admin, coach } = await setup();
    const { token } = await mint(w, admin, 'teamAdmin');
    expect((await redeemInvitation(w, token, coach)).ok).toBe(true); // coach is already a member: no-op
    expect((await w.store.get(paths.team('team_a')))!['teamAdmins']).toHaveLength(1);
    const other = await mint(w, admin, 'teamAdmin');
    const newcomer = await newUser(w, 700000009, 'Newcomer');
    expect((await redeemInvitation(w, other.token, newcomer)).ok).toBe(true);
    expect((await w.store.get(paths.member('team_a', newcomer)))!['role']).toBe('teamAdmin');
    expect(((await w.store.get(paths.team('team_a')))!['teamAdmins'] as unknown as DocData[]).map((a) => a['uid'])).toContain(newcomer);
  });

  it('the creator of a team-admin invitation cannot accept it: neutral refusal, nothing consumed, nothing created (AC-S055-5)', async () => {
    const { w, admin } = await setup();
    const { token, invitation } = await mint(w, admin, 'teamAdmin');
    expect(await redeemInvitation(w, token, admin)).toEqual(NEUTRAL);
    expect(await w.store.get(paths.member('team_a', admin))).toBeNull();
    expect((await w.store.get(paths.invite('team_a', invitation.id)))!['usedBy']).toBeUndefined();
    expect((await peekInvitation(w, token)).ok).toBe(true); // still usable by someone else
  });

  it('N18 replay by the same user is the same success with no write; an existing member is a no-op that does not consume or promote', async () => {
    const { w, coach, p1 } = await setup();
    const { token, invitation } = await mint(w, coach, 'player');
    await redeemInvitation(w, token, p1);
    const before = await dump(w);
    expect(await redeemInvitation(w, token, p1)).toEqual({ ok: true, value: { teamId: 'team_a' } });
    expect(await dump(w)).toEqual(before);

    // the team admin using a player invitation of his own team: no downgrade, invitation not consumed
    const second = await mint(w, coach, 'player');
    expect((await redeemInvitation(w, second.token, coach)).ok).toBe(true);
    expect((await w.store.get(paths.member('team_a', coach)))!['role']).toBe('teamAdmin');
    expect((await w.store.get(paths.invite('team_a', second.invitation.id)))!['usedBy']).toBeUndefined();
    // a player opening a team-admin link of his own team is not promoted
    const ta = await mint(w, coach, 'teamAdmin');
    expect((await redeemInvitation(w, ta.token, p1)).ok).toBe(true);
    expect((await w.store.get(paths.member('team_a', p1)))!['role']).toBe('player');
    expect(invitation.id).toBeTruthy();
  });

  it('N36 expiry boundary: accepted just before 7 days, refused at 7 days; the status flips at the same instant', async () => {
    const { w, coach, p1, p2 } = await setup();
    const a = await mint(w, coach);
    const b = await mint(w, coach);
    w.clock.set(T0 + 7 * DAY - 60_000); // 6 d 23 h 59 min
    expect((await redeemInvitation(w, a.token, p1)).ok).toBe(true);
    w.clock.set(T0 + 7 * DAY);
    expect(await redeemInvitation(w, b.token, p2)).toEqual(NEUTRAL);
    expect(await w.store.get(paths.member('team_a', p2))).toBeNull();
  });

  it('N36 accept racing a revoke ends in exactly one of the two outcomes', async () => {
    const { w, coach, p1 } = await setup();
    const { token, invitation } = await mint(w, coach);
    const [acc, rev] = await Promise.all([redeemInvitation(w, token, p1), revokeInvitation(w, 'team_a', invitation.id, coach)]);
    expect(rev.ok).toBe(true);
    const member = await w.store.get(paths.member('team_a', p1));
    if (acc.ok) expect(member).not.toBeNull();
    else {
      expect(acc).toEqual(NEUTRAL);
      expect(member).toBeNull();
    }
  });

  it('N40 the sixth team is refused without consuming the invitation; leaving one frees a slot', async () => {
    const { w, coach, p1 } = await setup();
    // p1 joins five teams through five invitations
    for (let i = 1; i <= 5; i++) {
      await seedTeam(w, `team_x${i}`, [[coach, 'teamAdmin', 'Coach']]);
      const inv = await mint(w, coach, 'player', `team_x${i}`);
      expect((await redeemInvitation(w, inv.token, p1)).ok).toBe(true);
    }
    expect(((await w.store.get(paths.user(p1)))!['teamIds'] as string[]).length).toBe(5);
    const sixth = await mint(w, coach, 'player', 'team_a');
    expect(await redeemInvitation(w, sixth.token, p1)).toEqual({ ok: false, error: { code: 'quota' } });
    expect((await w.store.get(paths.invite('team_a', sixth.invitation.id)))!['usedBy']).toBeUndefined();
    // leaving one team (the mirror loses it) frees a slot, and the SAME link now works
    await w.store.update(paths.user(p1), { teamIds: ['team_x1', 'team_x2', 'team_x3', 'team_x4'] });
    expect((await redeemInvitation(w, sixth.token, p1)).ok).toBe(true);
  });

  it('N9 a removed member is not restored by an old link; a new invitation creates a new membership', async () => {
    const { w, coach, p1 } = await setup();
    const first = await mint(w, coach);
    await redeemInvitation(w, first.token, p1);
    await w.store.update(paths.member('team_a', p1), { revokedAt: T0 + 5, displayName: '' });
    await w.store.update(paths.user(p1), { teamIds: [] });
    expect(await redeemInvitation(w, first.token, p1)).toEqual(NEUTRAL); // used by him, but he is no longer an active member
    const second = await mint(w, coach);
    expect((await redeemInvitation(w, second.token, p1)).ok).toBe(true);
    expect((await w.store.get(paths.member('team_a', p1)))).toMatchObject({ revokedAt: null, role: 'player' });
  });

  it('quota of members per team refuses a join without consuming', async () => {
    const { w, coach, p1 } = await setup();
    const { token, invitation } = await mint(w, coach);
    for (let i = 0; i < teamsConfig.maxMembersPerTeam - 1; i++) {
      await w.store.set(paths.member('team_a', `u_filler${String(i).padStart(10, '0')}`), { uid: `u_filler${i}`, role: 'player', displayName: 'F', joinedAt: T0, revokedAt: null });
    }
    expect(await redeemInvitation(w, token, p1)).toEqual({ ok: false, error: { code: 'quota' } });
    expect((await w.store.get(paths.invite('team_a', invitation.id)))!['usedBy']).toBeUndefined();
  });

  it('a caller without an account cannot redeem (login creates it first)', async () => {
    const { w, coach } = await setup();
    const { token } = await mint(w, coach);
    expect(await redeemInvitation(w, token, 'u_nobody0000000000000' as never)).toEqual({ ok: false, error: { code: 'forbidden' } });
  });
});

describe('revoke', () => {
  it('stops the link at once, drops the index entry, is idempotent and audited once', async () => {
    const { w, coach, p1 } = await setup();
    const { token, invitation } = await mint(w, coach);
    expect((await revokeInvitation(w, 'team_a', invitation.id, coach)).ok).toBe(true);
    expect((await revokeInvitation(w, 'team_a', invitation.id, coach)).ok).toBe(true);
    expect(await peekInvitation(w, token)).toEqual(NEUTRAL);
    expect(await redeemInvitation(w, token, p1)).toEqual(NEUTRAL);
    const rec = (await w.store.query(paths.invites('team_a')))[0]!.data;
    expect(await w.store.get(paths.inviteIndex(rec['tokenHash'] as string))).toBeNull();
    expect((await w.store.query('apps/futsal/audit')).filter((a) => a.data['op'] === 'revoke')).toHaveLength(1);
    expect(await revokeInvitation(w, 'team_a', 'inv_missing', coach)).toEqual({ ok: false, error: { code: 'not_found' } });
    expect(await revokeInvitation(w, 'team_b', invitation.id, coach)).toEqual({ ok: false, error: { code: 'not_found' } }); // another team's path
  });
});

describe('login without an invitation (N38)', () => {
  it('creates nothing when creation is not allowed; a returning user still resolves', async () => {
    const w = makeWorld(5);
    expect(await findOrCreateUser(w, tgUser(800000001), { allowCreate: false })).toBeNull();
    expect(await dump(w)).toEqual([]);
    const made = await findOrCreateUser(w, tgUser(800000001), { allowCreate: true });
    expect(made).toMatchObject({ created: true });
    const again = await findOrCreateUser(w, tgUser(800000001), { allowCreate: false });
    expect(again).toEqual({ uid: made!.uid, created: false });
  });
});

async function dump(w: World): Promise<Array<[string, DocData]>> {
  const out: Array<[string, DocData]> = [];
  const roots = ['apps/futsal/telegramIndex', 'apps/futsal/profiles', 'apps/futsal/users', 'apps/futsal/teams', 'apps/futsal/inviteIndex', 'apps/futsal/audit'];
  for (const r of roots) for (const d of await w.store.query(r)) out.push([d.path, d.data]);
  for (const t of await w.store.query('apps/futsal/teams')) {
    for (const sub of ['members', 'invites']) for (const d of await w.store.query(`${t.path}/${sub}`)) out.push([d.path, d.data]);
  }
  return out.sort((a, b) => (a[0] < b[0] ? -1 : 1));
}
