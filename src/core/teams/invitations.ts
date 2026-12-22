import { config } from '@/core/config';
import type { Hasher, InvitationId, Rand, TeamId, TeamRole, TeamStatus, UserId } from '@/core/ports';
import { canJoinAnotherTeam } from './guards';

/**
 * Invitation state machine (docs/04 6.6, N17 to N20, N35 to N40). One invitation = one person, one role, one team;
 * single use, 7 days, revocable. Pure: the caller reads the facts (inside the transaction) and applies the outcome.
 */

/** The stored record. Only the hash of the token is stored, never the token (N20). */
export interface InvitationRecord {
  readonly id: InvitationId;
  readonly teamId: TeamId;
  readonly role: TeamRole;
  readonly tokenHash: string;
  readonly createdBy: UserId;
  readonly createdAt: number;
  readonly expiresAt: number;
  readonly label?: string | undefined;
  readonly usedBy?: UserId | undefined;
  readonly usedAt?: number | undefined;
  readonly revokedAt?: number | undefined;
}

export type InvitationStatus = 'pending' | 'used' | 'revoked' | 'expired';

/** Status shown to the team admin. Valid strictly before `expiresAt`: exactly at the expiry instant it is expired (AC-S049-4, N36). */
export function invitationStatus(inv: InvitationRecord, now: number): InvitationStatus {
  if (inv.usedBy !== undefined) return 'used';
  if (inv.revokedAt !== undefined) return 'revoked';
  return now >= inv.expiresAt ? 'expired' : 'pending';
}

export const expiryOf = (createdAt: number): number => createdAt + config.teams.invitationTtlMs;

/**
 * The one neutral refusal for used, expired, revoked, malformed, unknown and deleted-team tokens (QA C-08, N37). A single
 * frozen value: the same status, body and shape for every case, nothing about the team.
 */
export const UNAVAILABLE = Object.freeze({ kind: 'unavailable' as const });
export type Unavailable = typeof UNAVAILABLE;

/** A usable invitation: found by hash, not used, not revoked, not expired, the team open. Anything else is the neutral refusal. */
export function isRedeemable(inv: InvitationRecord | null, team: { readonly status: TeamStatus } | null, now: number): boolean {
  return inv !== null && team !== null && team.status === 'active' && invitationStatus(inv, now) === 'pending';
}

export type PeekOutcome = Unavailable | { readonly kind: 'valid' };
/** Peek (before login): valid or the neutral refusal; the caller adds the team name only on `valid`. */
export const evaluatePeek = (inv: InvitationRecord | null, team: { readonly status: TeamStatus } | null, now: number): PeekOutcome =>
  isRedeemable(inv, team, now) ? { kind: 'valid' } : UNAVAILABLE;

export type RedeemOutcome =
  | Unavailable
  /** Already a member of that team: success, nothing written, the invitation is NOT consumed, the role never changes (N18). */
  | { readonly kind: 'already-member' }
  /** The same person repeats an accept that already succeeded and is still a member: same success, no write. */
  | { readonly kind: 'replay' }
  /** One more team than the cap allows: refused with `quota`, the invitation is NOT consumed (N40). */
  | { readonly kind: 'quota' }
  | { readonly kind: 'join'; readonly role: TeamRole };

export interface RedeemFacts {
  readonly invitation: InvitationRecord | null;
  readonly team: { readonly status: TeamStatus } | null;
  readonly now: number;
  readonly actorUid: UserId;
  /** The actor is an ACTIVE member of the invitation's team now (a removed person is not: an old link never restores access, N9). */
  readonly actorIsActiveMember: boolean;
  /** How many teams the actor is an active member of (the cap counts these). */
  readonly actorTeamCount: number;
}

export function evaluateRedeem(f: RedeemFacts): RedeemOutcome {
  const { invitation: inv } = f;
  if (inv === null || f.team === null || f.team.status !== 'active') return UNAVAILABLE;
  if (inv.revokedAt !== undefined || f.now >= inv.expiresAt) return UNAVAILABLE;
  if (inv.usedBy !== undefined) return inv.usedBy === f.actorUid && f.actorIsActiveMember ? { kind: 'replay' } : UNAVAILABLE;
  // The creator of a team-admin invitation cannot accept it: an Admin must not turn his own link into access (N39, AC-S055-5).
  if (inv.role === 'teamAdmin' && inv.createdBy === f.actorUid) return UNAVAILABLE;
  if (f.actorIsActiveMember) return { kind: 'already-member' };
  if (!canJoinAnotherTeam(f.actorTeamCount)) return { kind: 'quota' };
  return { kind: 'join', role: inv.role };
}

// ----- tokens -----

const HEX = '0123456789abcdef';

/** A high-entropy token from the injected random source: `invitationTokenBytes` bytes (192 bits) as lowercase hex. */
export function generateToken(rand: Rand): string {
  const bytes = rand.bytes(config.teams.invitationTokenBytes);
  if (bytes.length !== config.teams.invitationTokenBytes) throw new Error('rand returned the wrong number of bytes');
  let out = '';
  for (const b of bytes) out += HEX[b >> 4]! + HEX[b & 15]!;
  return out;
}

const TOKEN_RE = new RegExp(`^[0-9a-f]{${config.teams.invitationTokenBytes * 2}}$`);
/** Cheap shape check before any lookup: a malformed token never reaches the store and gets the same neutral refusal. */
export const isWellFormedToken = (token: unknown): token is string => typeof token === 'string' && TOKEN_RE.test(token);

/** What is stored and looked up: the SHA-256 of the token (docs/04 6.6). */
export const hashToken = (hasher: Hasher, token: string): Promise<string> => hasher.sha256Hex(token);
