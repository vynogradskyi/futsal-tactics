import { describe, expect, it } from 'vitest';
import * as fc from 'fast-check';
import { teamsConfig } from '@/core/teams/config';
import {
  UNAVAILABLE,
  canJoinAnotherTeam,
  evaluatePeek,
  evaluateRedeem,
  expiryOf,
  generateToken,
  hashToken,
  invitationStatus,
  isWellFormedToken,
  quotaLimit,
  wouldLeaveNoTeamAdmin,
  withinQuota,
} from '@/core/teams';
import type { InvitationRecord, MemberFact, RedeemFacts } from '@/core/teams';
import { seededRand, testHasher } from '../../support/rand';

const U = (n: string) => `u_${n}00000000` as const;
const T0 = 1_700_000_000_000;
const DAY = 24 * 3600 * 1000;
const base: InvitationRecord = { id: 'inv1', teamId: 't1', role: 'player', tokenHash: 'h', createdBy: U('coach'), createdAt: T0, expiresAt: expiryOf(T0) };
const facts = (over: Partial<RedeemFacts> = {}): RedeemFacts => ({
  invitation: base,
  team: { status: 'active' },
  now: T0 + 1000,
  actorUid: U('newbie'),
  actorIsActiveMember: false,
  actorTeamCount: 0,
  ...over,
});

describe('invitation status and expiry (N36)', () => {
  it('lives 7 days: valid at 6 d 23 h 59 min, expired exactly at the expiry instant', () => {
    expect(base.expiresAt - base.createdAt).toBe(7 * DAY);
    expect(invitationStatus(base, T0 + 7 * DAY - 60_000)).toBe('pending');
    expect(invitationStatus(base, T0 + 7 * DAY - 1)).toBe('pending');
    expect(invitationStatus(base, T0 + 7 * DAY)).toBe('expired');
    expect(evaluateRedeem(facts({ now: T0 + 7 * DAY - 1 })).kind).toBe('join');
    expect(evaluateRedeem(facts({ now: T0 + 7 * DAY }))).toBe(UNAVAILABLE);
  });
  it('status: used wins over revoked wins over expired', () => {
    const used = { ...base, usedBy: U('x'), usedAt: T0 + 5, revokedAt: T0 + 6 };
    expect(invitationStatus(used, T0 + 8 * DAY)).toBe('used');
    expect(invitationStatus({ ...base, revokedAt: T0 + 6 }, T0 + 8 * DAY)).toBe('revoked');
  });
});

describe('redeem outcomes (N17, N18, N35, N39, N40)', () => {
  it('one neutral refusal object for every unusable case', () => {
    const cases: RedeemFacts[] = [
      facts({ invitation: null }), // unknown or malformed
      facts({ team: null }), // team deleted
      facts({ team: { status: 'deleting' } }),
      facts({ invitation: { ...base, revokedAt: T0 + 1 } }),
      facts({ invitation: { ...base, usedBy: U('someoneelse'), usedAt: T0 + 1 } }),
      facts({ now: base.expiresAt }),
    ];
    for (const c of cases) expect(evaluateRedeem(c)).toBe(UNAVAILABLE);
    expect(Object.isFrozen(UNAVAILABLE)).toBe(true);
    expect(JSON.stringify(UNAVAILABLE)).toBe('{"kind":"unavailable"}');
  });
  it('a valid invitation joins with the invitation role', () => {
    expect(evaluateRedeem(facts())).toEqual({ kind: 'join', role: 'player' });
    const ta = { ...base, role: 'teamAdmin' as const };
    expect(evaluateRedeem(facts({ invitation: ta }))).toEqual({ kind: 'join', role: 'teamAdmin' });
  });
  it('the creator of a team-admin invitation cannot accept it (usedBy = creator refused), even as a member', () => {
    const ta = { ...base, role: 'teamAdmin' as const, createdBy: U('admin') };
    expect(evaluateRedeem(facts({ invitation: ta, actorUid: U('admin') }))).toBe(UNAVAILABLE);
    expect(evaluateRedeem(facts({ invitation: ta, actorUid: U('admin'), actorIsActiveMember: true }))).toBe(UNAVAILABLE);
    expect(evaluateRedeem(facts({ invitation: ta, actorUid: U('other') })).kind).toBe('join');
    // a player invitation accepted by its creator who is not a member yet is an ordinary join
    expect(evaluateRedeem(facts({ actorUid: base.createdBy })).kind).toBe('join');
  });
  it('an existing member is a no-op: never downgraded, never promoted, the invitation is not consumed', () => {
    expect(evaluateRedeem(facts({ actorIsActiveMember: true }))).toEqual({ kind: 'already-member' });
    const ta = { ...base, role: 'teamAdmin' as const };
    expect(evaluateRedeem(facts({ invitation: ta, actorIsActiveMember: true }))).toEqual({ kind: 'already-member' });
  });
  it('replay by the same person is the same success without a write; once removed, an old link restores nothing', () => {
    const used = { ...base, usedBy: U('newbie'), usedAt: T0 + 5 };
    expect(evaluateRedeem(facts({ invitation: used, actorIsActiveMember: true }))).toEqual({ kind: 'replay' });
    expect(evaluateRedeem(facts({ invitation: used, actorIsActiveMember: false }))).toBe(UNAVAILABLE);
  });
  it('the cap of 5 teams refuses the sixth without consuming; a removal frees a slot', () => {
    expect(evaluateRedeem(facts({ actorTeamCount: teamsConfig.maxTeamsPerUser - 1 })).kind).toBe('join');
    expect(evaluateRedeem(facts({ actorTeamCount: teamsConfig.maxTeamsPerUser }))).toEqual({ kind: 'quota' });
    expect(canJoinAnotherTeam(5)).toBe(false);
    expect(canJoinAnotherTeam(4)).toBe(true);
  });
  it('peek is valid only for a usable invitation', () => {
    expect(evaluatePeek(base, { status: 'active' }, T0 + 1)).toEqual({ kind: 'valid' });
    expect(evaluatePeek(base, { status: 'active' }, base.expiresAt)).toBe(UNAVAILABLE);
    expect(evaluatePeek(null, null, T0)).toBe(UNAVAILABLE);
  });
  it('property: an outcome is `join` only when the invitation is pending, the team open and the actor is neither member nor creator-of-teamAdmin', () => {
    const factsArb = fc.record({
      hasInv: fc.boolean(),
      role: fc.constantFrom('player', 'teamAdmin'),
      revoked: fc.boolean(),
      used: fc.constantFrom('none', 'self', 'other'),
      status: fc.constantFrom('active', 'deleting', 'gone'),
      dt: fc.integer({ min: -10, max: 8 * DAY }),
      creatorIsActor: fc.boolean(),
      member: fc.boolean(),
      count: fc.integer({ min: 0, max: 7 }),
    });
    fc.assert(
      fc.property(factsArb, (a) => {
        const inv: InvitationRecord | null = a.hasInv
          ? {
              ...base,
              role: a.role,
              createdBy: a.creatorIsActor ? U('actor') : U('coach'),
              ...(a.revoked ? { revokedAt: T0 } : {}),
              ...(a.used === 'none' ? {} : { usedBy: a.used === 'self' ? U('actor') : U('else'), usedAt: T0 }),
            }
          : null;
        const out = evaluateRedeem({
          invitation: inv,
          team: a.status === 'gone' ? null : { status: a.status },
          now: T0 + a.dt,
          actorUid: U('actor'),
          actorIsActiveMember: a.member,
          actorTeamCount: a.count,
        });
        const usable = inv !== null && a.status === 'active' && !a.revoked && a.used === 'none' && a.dt < 7 * DAY;
        if (out.kind === 'join') return usable && !a.member && a.count < 5 && !(a.role === 'teamAdmin' && a.creatorIsActor);
        if (out.kind === 'already-member' || out.kind === 'quota') return usable;
        if (out.kind === 'replay') return a.used === 'self' && a.member && a.status === 'active' && !a.revoked && a.dt < 7 * DAY;
        return out === UNAVAILABLE;
      }),
      { numRuns: 500 },
    );
  });
});

describe('tokens', () => {
  it('has at least 128 bits, is lowercase hex, comes from the injected source only', () => {
    const t = generateToken(seededRand(1));
    expect(teamsConfig.invitationTokenBytes * 8).toBeGreaterThanOrEqual(128);
    expect(t).toMatch(/^[0-9a-f]{48}$/);
    expect(isWellFormedToken(t)).toBe(true);
    expect(generateToken(seededRand(1))).toBe(t); // deterministic for the same source
    expect(generateToken(seededRand(2))).not.toBe(t);
  });
  it('distinct tokens for a long run (no collisions in 5000)', () => {
    const r = seededRand(7);
    expect(new Set(Array.from({ length: 5000 }, () => generateToken(r))).size).toBe(5000);
  });
  it('malformed tokens are rejected before any lookup', () => {
    for (const bad of ['', 'abc', 'G'.repeat(48), 'a'.repeat(47), 'a'.repeat(49), 'A'.repeat(48), null, undefined, 5]) expect(isWellFormedToken(bad)).toBe(false);
  });
  it('only the SHA-256 hash is derived for storage; the token is not recoverable from it', async () => {
    const t = generateToken(seededRand(3));
    const h = await hashToken(testHasher, t);
    expect(h).toMatch(/^[0-9a-f]{64}$/);
    expect(h).not.toContain(t);
    expect(await hashToken(testHasher, t)).toBe(h);
    // known vector: sha256("abc")
    expect(await testHasher.sha256Hex('abc')).toBe('ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
  });
});

describe('last team admin guard (N13, N45)', () => {
  const m = (uid: string, role: 'teamAdmin' | 'player', active = true): MemberFact => ({ uid: U(uid), role, active });
  it('refuses removing or demoting the only active team admin, for anyone', () => {
    expect(wouldLeaveNoTeamAdmin([m('a', 'teamAdmin'), m('p', 'player')], U('a'))).toBe(true);
    expect(wouldLeaveNoTeamAdmin([m('a', 'teamAdmin'), m('b', 'teamAdmin')], U('a'))).toBe(false);
    expect(wouldLeaveNoTeamAdmin([m('a', 'teamAdmin'), m('b', 'teamAdmin', false)], U('a'))).toBe(true); // a revoked admin does not count
    expect(wouldLeaveNoTeamAdmin([m('a', 'teamAdmin'), m('p', 'player')], U('p'))).toBe(false); // a player may always leave
  });
  it('property: applying any allowed removal sequence never empties the team admin set', () => {
    fc.assert(
      fc.property(fc.array(fc.integer({ min: 0, max: 3 }), { maxLength: 12 }), (order) => {
        let ms: MemberFact[] = [0, 1, 2, 3].map((i) => m(`m${i}`, i < 3 ? 'teamAdmin' : 'player'));
        for (const i of order) {
          const uid = U(`m${i}`);
          if (!wouldLeaveNoTeamAdmin(ms, uid)) ms = ms.map((x) => (x.uid === uid ? { ...x, active: false } : x));
        }
        return ms.some((x) => x.active && x.role === 'teamAdmin');
      }),
    );
  });
});

describe('quotas (STORY-091): every number is in config', () => {
  it('admits up to the limit and refuses the next; bad counts are refused', () => {
    for (const kind of ['tacticsPerTeam', 'tacticsPerAuthor', 'commentsPerTactic', 'membersPerTeam', 'pendingInvitationsPerTeam', 'teamsPerUser'] as const) {
      const lim = quotaLimit(kind);
      expect(lim).toBeGreaterThan(0);
      expect(withinQuota(kind, lim - 1)).toBe(true);
      expect(withinQuota(kind, lim)).toBe(false);
      expect(withinQuota(kind, -1)).toBe(false);
      expect(withinQuota(kind, 1.5)).toBe(false);
    }
    expect(quotaLimit('teamsPerUser')).toBe(5);
    expect(quotaLimit('tacticsPerTeam')).toBe(200);
  });
});
