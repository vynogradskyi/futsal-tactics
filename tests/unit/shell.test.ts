import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { config } from '@/core/config';
import { navItems, showLogin, type Access } from '@/core/nav';
import { ErrorBoundary, ErrorScreen } from '@/features/shell/ErrorBoundary';

const guest: Access = { kind: 'guest' };
const on = { accounts: true };
const off = { accounts: false };

describe('navigation (AC-S101-1, BD-21)', () => {
  it('phase 1 ships no accounts, so everyone sees the board only and no Login button', () => {
    expect(config.features.accounts).toBe(false);
    expect(navItems(guest)).toEqual(['board']);
    expect(showLogin(guest)).toBe(false);
  });

  it('a guest never sees an item that needs a login, even when accounts exist; only a Login button is added', () => {
    expect(navItems(guest, on)).toEqual(['board']);
    expect(showLogin(guest, on)).toBe(true);
    expect(showLogin(guest, off)).toBe(false);
  });

  it('a member of a team gets Board, My tactics, Team, Profile; an Admin adds Admin', () => {
    expect(navItems({ kind: 'member', teams: 1, admin: false }, on)).toEqual(['board', 'myTactics', 'team', 'profile']);
    expect(navItems({ kind: 'member', teams: 2, admin: true }, on)).toEqual(['board', 'myTactics', 'team', 'admin', 'profile']);
  });

  it('a user without a team has no team item and nothing that reveals a team; an Admin only sees Board, Admin, Profile', () => {
    expect(navItems({ kind: 'member', teams: 0, admin: false }, on)).toEqual(['board', 'profile']);
    expect(navItems({ kind: 'member', teams: 0, admin: true }, on)).toEqual(['board', 'admin', 'profile']);
  });

  it('a logged-in user does not get a Login button', () => {
    expect(showLogin({ kind: 'member', teams: 1, admin: false }, on)).toBe(false);
  });
});

describe('error state (AC-S102-1)', () => {
  it('a render failure switches the boundary to its fallback', () => {
    expect(ErrorBoundary.getDerivedStateFromError()).toEqual({ failed: true });
  });

  it('the fallback says what happened, what is kept and what to do, with an icon and text', () => {
    const html = renderToStaticMarkup(createElement(ErrorScreen, { onReload: () => undefined, onFresh: () => undefined }));
    expect(html).toContain('role="alert"');
    expect(html).toContain('Something went wrong');
    expect(html).toContain('kept on this device');
    expect(html).toContain('Reload');
    expect(html).toContain('⚠'); // not colour alone
    expect(html).not.toContain('Delete and start fresh'); // the destructive step is behind a second press
  });
});
