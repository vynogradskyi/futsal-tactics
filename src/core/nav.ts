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

/**
 * The destinations of the side menu (STORY-139 table, STORY-150). Settings, Back to Admin view and Log out are actions of the menu, not destinations,
 * and are not listed here. Labels and addresses are the menu's (`src/phase2/menu`); this is only WHO gets WHAT, in the menu's order.
 */
export type MenuId = 'board' | 'myTactics' | 'teamLibrary' | 'team' | 'admin' | 'profile';

/**
 * Who sees which destination (BD-21: not in the list means not in the DOM, never disabled; nothing reveals that a team exists to a person who has none).
 * A guest has no menu. The Admin view (and an Admin with no team, who has that one view only) holds Teams management and Profile and nothing of team
 * content (STORY-143 AC 16); a team view, and every non-Admin with a team, holds the team items; a person with no team holds the board and Profile.
 * An Admin whose view is not known yet is treated as being in the Admin view (the safe side).
 */
export function menuItems(access: Access): readonly MenuId[] {
  if (access.kind === 'guest') return [];
  if (access.teams === 0) return access.admin ? ['admin', 'profile'] : ['board', 'profile'];
  if (access.admin && access.view !== 'team') return ['admin', 'profile'];
  return ['board', 'myTactics', 'teamLibrary', 'team', 'profile'];
}

/** The destination the open page belongs to; null on a page no item stands for (a tactic's own page, `/privacy`, the Teams list, not found). */
export function menuCurrent(pathname: string): MenuId | null {
  if (pathname === '/') return 'board';
  if (pathname === '/tactics') return 'myTactics';
  if (pathname === '/tactics/team') return 'teamLibrary';
  if (/^\/teams\/[^/]+$/.test(pathname)) return 'team';
  if (pathname === '/admin') return 'admin';
  if (pathname === '/profile') return 'profile';
  return null;
}

/**
 * What the Settings panel is opened over (STORY-151, design-rules N5): the board (`/`, and `/login`, a dialog over it), a tactic's own page, a list of
 * tactics (My tactics, Team Library) or any other page (Team, Profile, Admin console, the rest), where only the language has an effect.
 */
export type SettingsPage = 'board' | 'tactic' | 'library' | 'other';

export function settingsPageOf(pathname: string): SettingsPage {
  if (pathname === '/' || pathname === '/login') return 'board';
  if (pathname === '/tactics' || pathname === '/tactics/team') return 'library';
  if (/^\/tactics\/[^/]+$/.test(pathname)) return 'tactic';
  return 'other';
}

/** The groups of the panel for a page: a group that the page cannot show the effect of is absent, never disabled (N5). Language is on every page. */
export interface SettingsGroups {
  readonly language: true;
  readonly theme: boolean;
  readonly labels: boolean;
  /** Side colours, goalkeeper, ball line, ball check and warnings; they need the board's own state. */
  readonly colors: boolean;
  /** The piece style (one value in phase 1) and the device note: part of today's whole panel, which is the board's. */
  readonly board: boolean;
}

export function settingsGroups(page: SettingsPage): SettingsGroups {
  return {
    language: true,
    theme: page !== 'other',
    labels: page === 'board' || page === 'tactic',
    colors: page === 'board',
    board: page === 'board',
  };
}
