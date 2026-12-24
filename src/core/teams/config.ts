/**
 * Phase 2 numbers: teams, invitations, quotas and the login proof. They live HERE, not in `core/config.ts`, so the guest
 * bundle (which imports `core/config` everywhere) never carries them: only phase 2 chunks and the backend import this file
 * (tests/unit/offBuild.test.ts greps the off build for markers of these constants).
 */

/**
 * Phase 2 teams, invitations, quotas and the login proof. Numbers marked "documented" come from docs/01 OQ-12, docs/03 5.0 or
 * docs/04 6.6; numbers marked "assumed" are the developer's conservative choice, to confirm with the owner (sdlc/rules.md,
 * "Developer decisions, phase 2 slice 2").
 */
export const teamsConfig = {
  /** Documented (OQ-12): teams per user (memberships). */
  maxTeamsPerUser: 5,
  /** Documented (OQ-12, STORY-046): team name length, characters. */
  teamNameMin: 3,
  teamNameMax: 40,
  /** Documented (OQ-12): display name. */
  displayNameMax: 30,
  /** Documented (docs/04 6.6): an invitation lives 7 days, single use, revocable; the label is a private note. */
  invitationTtlMs: 7 * 24 * 3600 * 1000,
  invitationLabelMax: 30,
  /** Assumed (>= 128 bits as docs/04 6.6 asks): 24 random bytes = 192 bits, written as 48 lowercase hex characters. */
  invitationTokenBytes: 24,
  /** Documented (STORY-123, rules `u_[a-z0-9]{20}`): random characters after `u_`. */
  userIdChars: 20,
  /** Assumed: random characters of team, invitation, tactic, comment and audit ids. */
  idChars: 20,
  /** Documented (OQ-12): tactics per team. */
  maxTacticsPerTeam: 200,
  /** Assumed: tactics (drafts and shared) one user may author in one team; STORY-091 gives no number. */
  maxTacticsPerAuthor: 100,
  /** Assumed: comments on one tactic; STORY-091 gives no number. */
  maxCommentsPerTactic: 200,
  /** Assumed: members of one team (an amateur futsal club); STORY-091 gives no number. */
  maxMembersPerTeam: 60,
  /** Assumed: pending invitations of one team at a time. */
  maxPendingInvitationsPerTeam: 30,
  /** Documented (OQ-12): tactic name, comment. Tags (PM ruling 5, STORY-062): at most 5, each 1 to 20 code points. */
  tacticTitleMax: 60,
  commentMax: 500,
  tagsMax: 5,
  /** Code points, counted after normalising (NFC, trimmed, collapsed, lower-cased). */
  tagMax: 20,
  /** Assumed: at most this many pieces in one saved tactic (11 board pieces; the contract leaves spare room). */
  maxPieces: 32,
} as const;

/** Verifier limits of the third-party login proof. The key avoids the vendor's name on purpose: the off build must hold no such text (tests/unit/offBuild.test.ts). */
export const loginVerifyConfig = {
  /** Documented (docs/04 5.1): `auth_date` is at most 5 minutes old. */
  maxAgeSec: 300,
  /** Assumed: how far in the future `auth_date` may be (clock skew); docs/03 proposes 60 s, the run brief says 30 s. */
  skewSec: 30,
  /** Assumed: the largest Telegram user id accepted, 2^52 - 1 (ids are below 2^52 today and stay exact as a JS number). */
  maxUserId: 4_503_599_627_370_495,
  /** Assumed: longest accepted value of any payload field, characters. */
  maxFieldChars: 512,
} as const;
