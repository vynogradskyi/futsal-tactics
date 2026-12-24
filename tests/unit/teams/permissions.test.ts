import { describe, expect, it } from 'vitest';
import * as fc from 'fast-check';
import { ACTIONS, CONTENT_ACTIONS, can, isAction, isSelfPromotion } from '@/core/teams';
import type { Actor, Membership, PermissionContext } from '@/core/teams';

const U = (n: string) => `u_${n}00000000` as const;
const admin: Actor = { uid: U('admin'), isAdmin: true };
const coach: Actor = { uid: U('coach'), isAdmin: false };
const player: Actor = { uid: U('player'), isAdmin: false };
const other: Actor = { uid: U('other'), isAdmin: false };
const open = { status: 'active' } as const;
const closed = { status: 'deleting' } as const;
const asAdmin: Membership = { role: 'teamAdmin', active: true };
const asPlayer: Membership = { role: 'player', active: true };
const revoked: Membership = { role: 'teamAdmin', active: false };
const shared = { authorUid: U('player'), visibility: 'team' } as const;
const draft = { authorUid: U('player'), visibility: 'private' } as const;
const former = { authorUid: null, visibility: 'team' } as const;

const ctx = (m: Membership | undefined, extra: Partial<PermissionContext> = {}): PermissionContext => ({ team: open, membership: m, ...extra });

describe('can(): teams', () => {
  it('only the Admin creates, renames and deletes teams', () => {
    for (const a of [coach, player, other]) {
      expect(can(a, 'team.create')).toBe(false);
      expect(can(a, 'team.rename', ctx(asAdmin))).toBe(false);
      expect(can(a, 'team.delete', ctx(asAdmin))).toBe(false);
    }
    expect(can(admin, 'team.create')).toBe(true);
    expect(can(admin, 'team.rename', ctx(undefined))).toBe(true);
    expect(can(admin, 'team.delete', ctx(undefined))).toBe(true);
    expect(can(admin, 'team.delete', { team: closed })).toBe(true); // a repeated delete finishes the job
    expect(can(admin, 'team.rename', { team: closed })).toBe(false);
    expect(can(admin, 'team.rename', {})).toBe(false); // unknown team
  });

  it('the member list is for members and for the Admin (names only), also while deleting for the Admin', () => {
    expect(can(admin, 'team.read-members', { team: open })).toBe(true);
    expect(can(admin, 'team.read-members', { team: closed })).toBe(true);
    expect(can(player, 'team.read-members', ctx(asPlayer))).toBe(true);
    expect(can(player, 'team.read-members', { team: closed, membership: asPlayer })).toBe(false);
    expect(can(player, 'team.read-members', ctx(revoked))).toBe(false);
    expect(can(other, 'team.read-members', ctx(undefined))).toBe(false);
  });
});

describe('can(): invitations (N39)', () => {
  const inv = (role: 'player' | 'teamAdmin') => ({ invitation: { role } });
  it('player invitations: the team admin of that team only', () => {
    for (const act of ['invitation.create', 'invitation.list', 'invitation.revoke'] as const) {
      expect(can(coach, act, ctx(asAdmin, inv('player')))).toBe(true);
      expect(can(player, act, ctx(asPlayer, inv('player')))).toBe(false);
      expect(can(coach, act, ctx(undefined, inv('player')))).toBe(false); // team admin of another team
      expect(can(admin, act, ctx(undefined, inv('player')))).toBe(false); // the Admin does not see player invitations
      expect(can(coach, act, { team: closed, membership: asAdmin, ...inv('player') })).toBe(false);
    }
  });
  it('team-admin invitations: the Admin only', () => {
    for (const act of ['invitation.create', 'invitation.list', 'invitation.revoke'] as const) {
      expect(can(admin, act, ctx(undefined, inv('teamAdmin')))).toBe(true);
      expect(can(coach, act, ctx(asAdmin, inv('teamAdmin')))).toBe(false);
      expect(can(player, act, ctx(asPlayer, inv('teamAdmin')))).toBe(false);
    }
  });
  it('without the invitation role nothing is allowed; redeem is open to any signed-in actor', () => {
    expect(can(coach, 'invitation.create', ctx(asAdmin))).toBe(false);
    expect(can(other, 'invitation.redeem')).toBe(true);
  });
});

describe('can(): members and promotion (N45, N48)', () => {
  const target = (m: Membership | undefined, uid = player.uid) => ({ target: { uid, membership: m } });
  it('a team admin removes active members of his team; a player and the plain Admin cannot', () => {
    expect(can(coach, 'member.remove', ctx(asAdmin, target(asPlayer)))).toBe(true);
    expect(can(coach, 'member.remove', ctx(asAdmin, target(undefined)))).toBe(false);
    expect(can(coach, 'member.remove', ctx(undefined, target(asPlayer)))).toBe(false);
    expect(can(player, 'member.remove', ctx(asPlayer, target(asPlayer)))).toBe(false);
    expect(can(admin, 'member.remove', ctx(undefined, target(asPlayer)))).toBe(false);
  });
  it('leave: an active member of an open team', () => {
    expect(can(player, 'member.leave', ctx(asPlayer))).toBe(true);
    expect(can(player, 'member.leave', ctx(revoked))).toBe(false);
    expect(can(admin, 'member.leave', ctx(undefined))).toBe(false);
  });
  it('promote and demote: the Admin only, target an active member', () => {
    for (const act of ['member.promote', 'member.demote'] as const) {
      expect(can(admin, act, ctx(undefined, target(asPlayer)))).toBe(true);
      expect(can(coach, act, ctx(asAdmin, target(asPlayer)))).toBe(false);
      expect(can(player, act, ctx(asPlayer, target(asPlayer)))).toBe(false);
      expect(can(admin, act, ctx(undefined, target(undefined)))).toBe(false);
      expect(can(admin, act, ctx(undefined, target(revoked)))).toBe(false);
      expect(can(admin, act, { team: closed, ...target(asPlayer) })).toBe(false);
    }
  });
  it('an Admin who is a Player may promote himself (audited); an Admin who is not a member cannot', () => {
    const self = ctx(asPlayer, { target: { uid: admin.uid, membership: asPlayer } });
    expect(can(admin, 'member.promote', self)).toBe(true);
    expect(isSelfPromotion(admin, self)).toBe(true);
    const notMember = ctx(undefined, { target: { uid: admin.uid, membership: undefined } });
    expect(can(admin, 'member.promote', notMember)).toBe(false);
    expect(isSelfPromotion(admin, notMember)).toBe(false);
    expect(isSelfPromotion(admin, ctx(undefined, target(asPlayer)))).toBe(false);
    expect(isSelfPromotion(coach, self)).toBe(false);
  });
});

describe('can(): tactics (N5, N7, N8, N50)', () => {
  it('shared tactics are read by members; drafts only by the author, even from a team admin', () => {
    expect(can(coach, 'tactic.read', ctx(asAdmin, { tactic: shared }))).toBe(true);
    expect(can(player, 'tactic.read', ctx(asPlayer, { tactic: draft }))).toBe(true);
    expect(can(coach, 'tactic.read', ctx(asAdmin, { tactic: draft }))).toBe(false);
    expect(can(other, 'tactic.read', ctx(undefined, { tactic: shared }))).toBe(false);
    expect(can(player, 'tactic.read', ctx(revoked, { tactic: shared }))).toBe(false);
    expect(can(player, 'tactic.read', { team: closed, membership: asPlayer, tactic: shared })).toBe(false);
    expect(can(coach, 'tactic.read', ctx(asAdmin, { tactic: { authorUid: null, visibility: 'private' } }))).toBe(false);
  });
  it('any member creates; only the author of an active member updates; nobody else edits', () => {
    expect(can(player, 'tactic.create', ctx(asPlayer))).toBe(true);
    expect(can(other, 'tactic.create', ctx(undefined))).toBe(false);
    expect(can(player, 'tactic.update', ctx(asPlayer, { tactic: shared }))).toBe(true);
    expect(can(coach, 'tactic.update', ctx(asAdmin, { tactic: shared }))).toBe(false);
    expect(can(coach, 'tactic.update', ctx(asAdmin, { tactic: former }))).toBe(false);
  });
  it('delete: the author; a team admin only a FORMER member tactic of his own team; never the Admin', () => {
    expect(can(player, 'tactic.delete', ctx(asPlayer, { tactic: shared }))).toBe(true);
    expect(can(coach, 'tactic.delete', ctx(asAdmin, { tactic: shared }))).toBe(false);
    expect(can(coach, 'tactic.delete', ctx(asAdmin, { tactic: former }))).toBe(true);
    expect(can(coach, 'tactic.delete', ctx(undefined, { tactic: former }))).toBe(false); // admin of another team
    expect(can(player, 'tactic.delete', ctx(asPlayer, { tactic: former }))).toBe(false);
    expect(can(admin, 'tactic.delete', ctx(undefined, { tactic: former }))).toBe(false);
  });
});

describe('can(): comments (N41)', () => {
  const c = { authorUid: player.uid };
  it('read and post on shared tactics only', () => {
    expect(can(player, 'comment.create', ctx(asPlayer, { tactic: shared }))).toBe(true);
    expect(can(player, 'comment.read', ctx(asPlayer, { tactic: shared }))).toBe(true);
    expect(can(player, 'comment.read', ctx(asPlayer, { tactic: draft }))).toBe(false);
    expect(can(player, 'comment.create', ctx(asPlayer, { tactic: draft }))).toBe(false);
  });
  it('delete: the comment author and any team admin of that team; not the tactic author, not another player, not the Admin, not a revoked member', () => {
    const base = { tactic: { authorUid: other.uid, visibility: 'team' as const }, comment: c };
    expect(can(player, 'comment.delete', ctx(asPlayer, base))).toBe(true);
    expect(can(coach, 'comment.delete', ctx(asAdmin, base))).toBe(true);
    expect(can(coach, 'comment.delete', ctx(undefined, base))).toBe(false); // team admin of another team
    expect(can(other, 'comment.delete', ctx(asPlayer, base))).toBe(false); // the tactic author, not the comment author
    expect(can({ ...other, uid: U('third') }, 'comment.delete', ctx(asPlayer, base))).toBe(false);
    expect(can(admin, 'comment.delete', ctx(undefined, base))).toBe(false);
    expect(can(player, 'comment.delete', ctx(revoked, base))).toBe(false);
  });
  it('STORY-066 edit: the comment author ONLY; never a team admin, the tactic author, another player, the Admin, a revoked member, a comment without an author, or a draft', () => {
    const base = { tactic: { authorUid: other.uid, visibility: 'team' as const }, comment: c };
    expect(can(player, 'comment.update', ctx(asPlayer, base))).toBe(true);
    expect(can(coach, 'comment.update', ctx(asAdmin, base))).toBe(false); // a team admin may delete, never edit
    expect(can(other, 'comment.update', ctx(asPlayer, base))).toBe(false);
    expect(can({ ...other, uid: U('third') }, 'comment.update', ctx(asPlayer, base))).toBe(false);
    expect(can(admin, 'comment.update', ctx(undefined, base))).toBe(false);
    expect(can(player, 'comment.update', ctx(revoked, base))).toBe(false);
    expect(can(player, 'comment.update', ctx(asPlayer, { ...base, comment: { authorUid: null } }))).toBe(false); // a former member's comment
    expect(can(player, 'comment.update', ctx(asPlayer, { ...base, tactic: { authorUid: other.uid, visibility: 'private' as const } }))).toBe(false);
    expect(can(player, 'comment.update', ctx(asPlayer, { tactic: base.tactic }))).toBe(false); // no comment given
  });
});

describe('can(): roster and photos', () => {
  it('members read, team admins write, nobody else', () => {
    for (const a of ['roster', 'squad', 'sticker', 'photo'] as const) {
      expect(can(player, `${a}.read`, ctx(asPlayer))).toBe(true);
      expect(can(player, `${a}.write`, ctx(asPlayer))).toBe(false);
      expect(can(coach, `${a}.write`, ctx(asAdmin))).toBe(true);
      expect(can(admin, `${a}.read`, ctx(undefined))).toBe(false);
    }
  });
});

// ---------- properties ----------

const membershipArb = fc.option(
  fc.record({ role: fc.constantFrom('teamAdmin', 'player'), active: fc.boolean() }) as fc.Arbitrary<Membership>,
  { nil: undefined },
);
const uidArb = fc.constantFrom(admin.uid, coach.uid, player.uid, other.uid);
const tacticArb = fc.option(fc.record({ authorUid: fc.option(uidArb, { nil: null }), visibility: fc.constantFrom('private', 'team') }), { nil: undefined });
const ctxArb: fc.Arbitrary<PermissionContext> = fc.record(
  {
    team: fc.option(fc.record({ status: fc.constantFrom('active', 'deleting') }), { nil: undefined }),
    membership: membershipArb,
    tactic: tacticArb,
    comment: fc.option(fc.record({ authorUid: fc.option(uidArb, { nil: null }) }), { nil: undefined }),
    invitation: fc.option(fc.record({ role: fc.constantFrom('player', 'teamAdmin') }), { nil: undefined }),
    target: fc.option(fc.record({ uid: uidArb, membership: membershipArb }), { nil: undefined }),
  },
  { requiredKeys: [] },
) as fc.Arbitrary<PermissionContext>;

describe('can(): properties', () => {
  it('is deny by default: an unknown action string is never allowed', () => {
    fc.assert(
      fc.property(fc.string(), fc.boolean(), ctxArb, (name, isAdmin, c) => {
        fc.pre(!isAction(name));
        return can({ uid: player.uid, isAdmin }, name, c) === false;
      }),
    );
  });

  it('admin blindness: an Admin who holds no active membership has no right on any content action, whatever the context', () => {
    fc.assert(
      fc.property(fc.constantFrom(...CONTENT_ACTIONS), ctxArb, fc.constantFrom(undefined, revoked, { role: 'player', active: false } as Membership), (action, c, m) => {
        return can(admin, action, { ...c, membership: m }) === false;
      }),
    );
  });

  it('the Admin flag never widens a content right: with or without it the answer for a content action is the same', () => {
    fc.assert(
      fc.property(fc.constantFrom(...CONTENT_ACTIONS), uidArb, ctxArb, (action, uid, c) => {
        return can({ uid, isAdmin: true }, action, c) === can({ uid, isAdmin: false }, action, c);
      }),
    );
  });

  it('a closed team (deleting) or a revoked membership denies every content action to everybody', () => {
    fc.assert(
      fc.property(fc.constantFrom(...CONTENT_ACTIONS), fc.boolean(), uidArb, ctxArb, (action, isAdmin, uid, c) => {
        const closedTeam = can({ uid, isAdmin }, action, { ...c, team: closed });
        const revokedMember = can({ uid, isAdmin }, action, { ...c, membership: { role: 'teamAdmin', active: false } });
        return !closedTeam && !revokedMember;
      }),
    );
  });

  it('only the Admin may create teams, and team.create needs no context', () => {
    fc.assert(fc.property(uidArb, fc.boolean(), ctxArb, (uid, isAdmin, c) => can({ uid, isAdmin }, 'team.create', c) === isAdmin));
  });

  it('a Player (role player, not Admin) can never use a team-admin-only action', () => {
    const adminOnly = ['team.create', 'team.rename', 'team.delete', 'member.promote', 'member.demote', 'roster.write', 'squad.write', 'sticker.write', 'photo.write', 'member.remove', 'invitation.list'] as const;
    fc.assert(
      fc.property(fc.constantFrom(...adminOnly), ctxArb, (action, c) => can(player, action, { ...c, membership: asPlayer, invitation: { role: 'player' } }) === false),
    );
  });

  it('audit.read: a team admin of an open team only; never a player, the Admin, a former admin or a closed team', () => {
    expect(can(coach, 'audit.read', ctx(asAdmin))).toBe(true);
    expect(can(player, 'audit.read', ctx(asPlayer))).toBe(false);
    expect(can(admin, 'audit.read', ctx(undefined))).toBe(false);
    expect(can(coach, 'audit.read', ctx({ role: 'teamAdmin', active: false }))).toBe(false);
    expect(can(coach, 'audit.read', { team: closed, membership: asAdmin })).toBe(false);
    expect(can(coach, 'audit.read', { team: open })).toBe(false);
    expect(can(coach, 'audit.read')).toBe(false);
  });

  it('the action list has no duplicates and every action is known', () => {
    expect(new Set(ACTIONS).size).toBe(ACTIONS.length);
    for (const a of ACTIONS) expect(isAction(a)).toBe(true);
  });
});
