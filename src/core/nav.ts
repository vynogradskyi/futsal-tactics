import { config } from './config';

/** Destinations of the application shell (DS 5). Phase 1 has the board only; the rest arrive with login (phase 2). */
export type NavId = 'board' | 'myTactics' | 'team' | 'admin' | 'profile';

/** Who is looking. Phase 1 has guests only; the other kinds are here so the rule is written and tested once (BD-21). */
export type Access =
  | { readonly kind: 'guest' }
  | { readonly kind: 'member'; readonly teams: number; readonly admin: boolean; readonly view?: 'admin' | 'team' };

export interface Features {
  /** Login and everything behind it. Off until phase 2 (PP-6 is open). */
  readonly accounts: boolean;
}

/**
 * What the navigation lists. A guest never sees an item that needs a login (BD-21: hidden, not disabled, and nothing reveals that a team
 * exists); a member sees Board, My tactics and Team when in a team; a user who is only an Admin sees Board, Admin and Profile.
 * An Admin who also has a team (STORY-143) sees one context at a time: in the Admin view the Admin items and Profile only (My tactics and Team
 * tactics are not there, AC 16); in a team view the team items and Profile, and the way back to the Admin view takes the place of Admin (AC 3).
 */
export function navItems(access: Access, features: Features = config.features): readonly NavId[] {
  if (access.kind === 'guest' || !features.accounts) return ['board'];
  if (access.teams === 0) return access.admin ? ['board', 'admin', 'profile'] : ['board', 'profile'];
  if (access.admin && access.view === 'admin') return ['board', 'admin', 'profile'];
  if (access.admin && access.view === 'team') return ['board', 'myTactics', 'team', 'profile'];
  return access.admin ? ['board', 'myTactics', 'team', 'admin', 'profile'] : ['board', 'myTactics', 'team', 'profile'];
}

/** Only guests get the Login button, and only once login exists. */
export const showLogin = (access: Access, features: Features = config.features): boolean => access.kind === 'guest' && features.accounts;

/** Paths served by the account code (login, join, teams, profile, admin, tactics, privacy): opening one by URL loads that code, the root never does. */
export const isAccountPath = (pathname: string): boolean => /^\/(login|join|teams|profile|admin|tactics|privacy)(\/|$)/.test(pathname);
