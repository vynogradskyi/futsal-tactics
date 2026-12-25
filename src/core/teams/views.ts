import type { TeamId } from '@/core/ports';

/**
 * The role view (STORY-143): which context the header, the menu and the landing page belong to. The Admin view is the Admin console and its
 * menu; a team view is one team. Pure: the device storage is `src/adapters/viewStore.ts`, the history stamp is in `src/phase2/view.ts`.
 */
export type View = { readonly kind: 'admin' } | { readonly kind: 'team'; readonly teamId: TeamId };

/** What decides the views a person has: the Admin role and the teams he belongs to (both are in the session, nothing is requested). */
export interface ViewAccess {
  readonly isAdmin: boolean;
  readonly teamIds: readonly TeamId[];
}

export const ADMIN_VIEW: View = { kind: 'admin' };
export const teamView = (teamId: TeamId): View => ({ kind: 'team', teamId });

/** The one string form of a view, for device storage and the history stamp: `admin` or `team:<id>`. Opaque ids only, never a name. */
export const viewToken = (v: View | null): string | null => (v === null ? null : v.kind === 'admin' ? 'admin' : `team:${v.teamId}`);

/** Reads a token back; anything that is not exactly one of the two forms is nothing. */
export function parseViewToken(token: unknown): View | null {
  if (typeof token !== 'string') return null;
  if (token === 'admin') return ADMIN_VIEW;
  const m = /^team:([\w-]{1,64})$/.exec(token);
  return m?.[1] ? teamView(m[1]) : null;
}

export const sameView = (a: View | null, b: View | null): boolean => viewToken(a) === viewToken(b);

/** The views of a person, Admin first, then his teams in the order of the list. */
export function availableViews(access: ViewAccess): readonly View[] {
  return [...(access.isAdmin ? [ADMIN_VIEW] : []), ...access.teamIds.map(teamView)];
}

/** Is the view one he still has (team deleted, person removed or left, Admin role lost: no)? */
export function isValidView(v: View | null, access: ViewAccess): v is View {
  if (v === null) return false;
  return v.kind === 'admin' ? access.isAdmin : access.teamIds.includes(v.teamId);
}

/**
 * Two or more views are the only case that has a switcher (AC 4, 5): a non-Admin with one team or an Admin with no team has nothing to switch
 * between, and no view is invented for him.
 */
export const hasSwitcher = (access: ViewAccess): boolean => availableViews(access).length > 1;

/**
 * The current view (AC 10, 11). `choice` is what the caller found: the stamp of the history entry that is open, else the view the page itself
 * belongs to, else (for an Admin only) the last view used on this device. A choice that is still valid wins. Otherwise the default: the Admin
 * view for an Admin, else the view of the active team; `null` only for somebody with no view at all. A stale choice (team deleted, person
 * removed or left, Admin role lost) is never an error and never names anything: it falls back to this default.
 */
export function resolveView(access: ViewAccess, choice: View | null, activeTeamId: TeamId | null): View | null {
  if (isValidView(choice, access)) return choice;
  if (access.isAdmin) return ADMIN_VIEW;
  const team = activeTeamId !== null && access.teamIds.includes(activeTeamId) ? activeTeamId : access.teamIds[0];
  return team === undefined ? null : teamView(team);
}

/** The pages that belong to one view only. The team page and the Teams page belong to none: they open in the view that is current. */
export type PageView = 'admin' | 'team' | null;
export function pageView(pathname: string): PageView {
  if (pathname === '/admin') return 'admin';
  if (pathname === '/tactics' || pathname === '/tactics/team') return 'team';
  return null;
}

/** AC 16: in the Admin view the My tactics and Team tactics addresses are not available; the Admin console is where they lead. */
export const isBlockedInAdminView = (pathname: string): boolean => pageView(pathname) === 'team';

/** Where a view starts: the Admin console, or Team tactics of the team (AC 2, 3). */
export const ADMIN_LANDING = '/admin';
export const TEAM_LANDING = '/tactics/team';
