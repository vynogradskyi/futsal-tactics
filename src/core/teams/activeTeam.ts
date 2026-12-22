import type { TeamId } from '@/core/ports';
import { teamsConfig } from './config';

/**
 * The active team (DS 8.9, STORY-053): the one remembered for this account if the person still belongs to it, otherwise the first
 * team of his list; null when he has no team. Pure: the storage is `src/adapters/activeTeamStore.ts`.
 */
export function resolveActiveTeam(teamIds: readonly TeamId[], stored: TeamId | null): TeamId | null {
  if (stored !== null && teamIds.includes(stored)) return stored;
  return teamIds[0] ?? null;
}

const DAY_MS = 24 * 3600 * 1000;

/**
 * Whole days left on an invitation, rounded up so a link with 6 days 23 hours left says "7 days" and one with minutes left says "1 day"; 0 when over.
 * Never more than the lifetime of an invitation (a page that read the clock a moment before the link was made would otherwise say 8).
 */
export function daysLeft(expiresAt: number, now: number): number {
  return expiresAt <= now ? 0 : Math.min(Math.ceil((expiresAt - now) / DAY_MS), teamsConfig.invitationTtlMs / DAY_MS);
}

/** The last four characters of an id, to tell links apart without showing anything secret (the id is not the token). */
export const idTail = (id: string): string => id.slice(-4);

/** Name shown in the chip: up to 24 characters, then an ellipsis (DS 8.9). */
export function chipName(name: string, max = 24): string {
  const chars = Array.from(name);
  return chars.length <= max ? name : `${chars.slice(0, max - 1).join('')}…`;
}
