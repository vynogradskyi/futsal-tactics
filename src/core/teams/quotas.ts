import { config } from '@/core/config';

/**
 * Quotas (STORY-091). Every number lives in `config.teams`; each is "documented" or "assumed" there. A refused add is the
 * `quota` error code and changes no data. The teams-per-user cap is in `guards.canJoinAnotherTeam` (it never consumes
 * the invitation, N40).
 */
export type QuotaKind = 'tacticsPerTeam' | 'tacticsPerAuthor' | 'commentsPerTactic' | 'membersPerTeam' | 'pendingInvitationsPerTeam' | 'teamsPerUser';

const limits: Readonly<Record<QuotaKind, number>> = {
  tacticsPerTeam: config.teams.maxTacticsPerTeam,
  tacticsPerAuthor: config.teams.maxTacticsPerAuthor,
  commentsPerTactic: config.teams.maxCommentsPerTactic,
  membersPerTeam: config.teams.maxMembersPerTeam,
  pendingInvitationsPerTeam: config.teams.maxPendingInvitationsPerTeam,
  teamsPerUser: config.teams.maxTeamsPerUser,
};

export const quotaLimit = (kind: QuotaKind): number => limits[kind];

/** True when one more item fits, given how many exist now. A negative or fractional count is refused (bad input never opens a quota). */
export const withinQuota = (kind: QuotaKind, current: number): boolean => Number.isInteger(current) && current >= 0 && current < limits[kind];
