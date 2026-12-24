/**
 * Every Firestore path of the futsal app (docs/04 6.3), in one place. `CLOSED` names the collections no client may read
 * (rules: `allow read, write: if false`); the numeric Telegram id lives ONLY in `telegramIndex` and `profiles`.
 */
const ROOT = 'apps/futsal';

export const paths = {
  /** The platform's ACL document (root collection `access`, docs/04 6.1). Written together with the account at its creation (docs/08 port deltas). */
  access: (uid: string) => `access/${uid}`,
  telegramIndex: (telegramId: number | string) => `${ROOT}/telegramIndex/${telegramId}`,
  profile: (uid: string) => `${ROOT}/profiles/${uid}`,
  users: `${ROOT}/users`,
  user: (uid: string) => `${ROOT}/users/${uid}`,
  /**
   * Idempotency records of one user (STORY-141): `users/{uid}/idem/{hash(scope:teamId:requestId)}`. Server-written only: `users/{uid}` has a
   * rule, its subcollections have none, so the deny-all applies. Account deletion (`handlers/account.ts`) recursively deletes them.
   */
  idemAll: (uid: string) => `${ROOT}/users/${uid}/idem`,
  idem: (uid: string, keyHash: string) => `${ROOT}/users/${uid}/idem/${keyHash}`,
  teams: `${ROOT}/teams`,
  team: (teamId: string) => `${ROOT}/teams/${teamId}`,
  /** Closed bookkeeping of a team (counters, STORY-140): no client rule matches it, so the deny-all applies, the Admin included. */
  teamMeta: (teamId: string) => `${ROOT}/teams/${teamId}/meta`,
  teamCounters: (teamId: string) => `${ROOT}/teams/${teamId}/meta/counters`,
  members: (teamId: string) => `${ROOT}/teams/${teamId}/members`,
  member: (teamId: string, uid: string) => `${ROOT}/teams/${teamId}/members/${uid}`,
  invites: (teamId: string) => `${ROOT}/teams/${teamId}/invites`,
  invite: (teamId: string, inviteId: string) => `${ROOT}/teams/${teamId}/invites/${inviteId}`,
  tactics: (teamId: string) => `${ROOT}/teams/${teamId}/tactics`,
  tactic: (teamId: string, id: string) => `${ROOT}/teams/${teamId}/tactics/${id}`,
  comments: (teamId: string, tacticId: string) => `${ROOT}/teams/${teamId}/tactics/${tacticId}/comments`,
  comment: (teamId: string, tacticId: string, id: string) => `${ROOT}/teams/${teamId}/tactics/${tacticId}/comments/${id}`,
  auditAll: `${ROOT}/audit`,
  teamName: (keyHash: string) => `${ROOT}/teamNames/${keyHash}`,
  inviteIndex: (tokenHash: string) => `${ROOT}/inviteIndex/${tokenHash}`,
  audit: (id: string) => `${ROOT}/audit/${id}`,
} as const;

/** Path fragments of the closed collections (no client access, ever). */
export const CLOSED_FRAGMENTS = ['/telegramIndex/', '/profiles/', '/audit/', '/inviteIndex/', '/invites/', '/teamNames/', '/meta/', '/idem/'] as const;
/** The only paths that may hold the numeric Telegram id. */
export const TELEGRAM_ID_FRAGMENTS = ['/telegramIndex/', '/profiles/'] as const;
