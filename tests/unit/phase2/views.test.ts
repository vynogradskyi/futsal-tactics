import { describe, expect, it } from 'vitest';
import { navItems } from '@/core/nav';
import {
  ADMIN_LANDING,
  ADMIN_VIEW,
  TEAM_LANDING,
  availableViews,
  hasSwitcher,
  isBlockedInAdminView,
  isValidView,
  pageView,
  parseViewToken,
  resolveView,
  teamView,
  viewToken,
} from '@/core/teams';
import { viewKey, viewStore } from '@/adapters/viewStore';
import { activeTeamKey, activeTeamStore } from '@/adapters/activeTeamStore';
import { forgetKnownTeams, peekKnownTeams, rememberTeams } from '@/phase2/knownTeams';
import { enPhase2 } from '@/i18n/en.phase2';
import { ruPhase2 } from '@/i18n/ru.phase2';
import { ukPhase2 } from '@/i18n/uk.phase2';

const mem = (): Pick<Storage, 'getItem' | 'setItem' | 'removeItem'> => {
  const m = new Map<string, string>();
  return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => void m.set(k, v), removeItem: (k) => void m.delete(k) };
};

describe('views (STORY-143)', () => {
  it('lists Admin first, then the teams; the switcher is drawn from two views (AC 4, 5)', () => {
    expect(availableViews({ isAdmin: true, teamIds: ['a', 'b'] }).map(viewToken)).toEqual(['admin', 'team:a', 'team:b']);
    expect(availableViews({ isAdmin: false, teamIds: ['a'] }).map(viewToken)).toEqual(['team:a']);
    expect(hasSwitcher({ isAdmin: true, teamIds: ['a'] })).toBe(true); // Admin plus one team counts
    expect(hasSwitcher({ isAdmin: false, teamIds: ['a'] })).toBe(false);
    expect(hasSwitcher({ isAdmin: true, teamIds: [] })).toBe(false);
    expect(hasSwitcher({ isAdmin: false, teamIds: ['a', 'b'] })).toBe(true);
    // Boundary: Admin plus five teams is six views.
    expect(availableViews({ isAdmin: true, teamIds: ['a', 'b', 'c', 'd', 'e'] })).toHaveLength(6);
  });

  it('a token round-trips and anything else is nothing (no name, no free text)', () => {
    expect(parseViewToken(viewToken(ADMIN_VIEW))).toEqual(ADMIN_VIEW);
    expect(parseViewToken(viewToken(teamView('t_abc')))).toEqual(teamView('t_abc'));
    for (const bad of [null, undefined, 3, '', 'team:', 'team:a b', 'Team:abc', 'admin ', '<script>', 'team:' + 'x'.repeat(65)]) expect(parseViewToken(bad), String(bad)).toBeNull();
  });

  it('AC 10: the Admin starts in the Admin view; a valid stored choice wins; a stale one falls back without error', () => {
    const access = { isAdmin: true, teamIds: ['a', 'b'] };
    expect(resolveView(access, null, 'a')).toEqual(ADMIN_VIEW);
    expect(resolveView(access, teamView('b'), 'a')).toEqual(teamView('b'));
    expect(resolveView(access, teamView('gone'), 'a')).toEqual(ADMIN_VIEW); // team deleted, or he left
    expect(resolveView({ isAdmin: false, teamIds: ['a', 'b'] }, ADMIN_VIEW, 'b')).toEqual(teamView('b')); // Admin role lost
    expect(isValidView(ADMIN_VIEW, { isAdmin: false, teamIds: ['a'] })).toBe(false);
  });

  it('AC 10: a person who is not Admin is always in the view of his active team, the first one when it is stale', () => {
    const access = { isAdmin: false, teamIds: ['a', 'b'] };
    expect(resolveView(access, null, 'b')).toEqual(teamView('b'));
    expect(resolveView(access, null, 'gone')).toEqual(teamView('a'));
    expect(resolveView(access, null, null)).toEqual(teamView('a'));
    expect(resolveView({ isAdmin: false, teamIds: [] }, null, null)).toBeNull();
  });

  it('AC 16: only the My tactics and Team tactics addresses belong to a team view and are blocked in the Admin view', () => {
    expect(isBlockedInAdminView('/tactics')).toBe(true);
    expect(isBlockedInAdminView('/tactics/team')).toBe(true);
    for (const open of ['/tactics/t_abc', '/teams', '/teams/t_abc', '/profile', '/admin', '/', '/privacy', '/tactics/team/x']) expect(isBlockedInAdminView(open), open).toBe(false);
    expect(pageView('/admin')).toBe('admin');
    expect(ADMIN_LANDING).toBe('/admin');
    expect(TEAM_LANDING).toBe('/tactics/team');
  });

  it('AC 3, 16: the menu of an Admin with a team follows the view; with no view given it is what it was', () => {
    const a = { kind: 'member', teams: 1, admin: true } as const;
    expect(navItems({ ...a, view: 'admin' }, { accounts: true })).toEqual(['board', 'admin', 'profile']);
    expect(navItems({ ...a, view: 'team' }, { accounts: true })).toEqual(['board', 'myTactics', 'team', 'profile']);
    expect(navItems(a, { accounts: true })).toEqual(['board', 'myTactics', 'team', 'admin', 'profile']);
    // A person who is not Admin never gets the Admin items, whatever the view says.
    expect(navItems({ kind: 'member', teams: 1, admin: false, view: 'admin' }, { accounts: true })).toEqual(['board', 'myTactics', 'team', 'profile']);
  });
});

describe('the view store (AC 9)', () => {
  it('is per account, next to the active team, and holds a token of opaque ids only', () => {
    const s = mem();
    viewStore.write('u_one', 'team:t_1', s);
    viewStore.write('u_two', 'admin', s);
    expect(viewStore.read('u_one', s)).toBe('team:t_1');
    expect(viewStore.read('u_two', s)).toBe('admin');
    expect(viewKey('u_one')).toBe('futsal.view.u_one');
    expect(viewKey('u_one')).not.toBe(activeTeamKey('u_one'));
    viewStore.clear('u_one', s);
    expect(viewStore.read('u_one', s)).toBeNull();
  });
  it('announces only a real change and survives blocked storage as a memory-only choice', () => {
    const s = mem();
    let n = 0;
    const off = viewStore.subscribe(() => n++);
    viewStore.write('u_x', 'admin', s);
    viewStore.write('u_x', 'admin', s);
    expect(n).toBe(1);
    off();
    const blocked = { getItem: () => { throw new Error('blocked'); }, setItem: () => { throw new Error('blocked'); }, removeItem: () => { throw new Error('blocked'); } };
    expect(viewStore.read('u_y', blocked)).toBeNull();
    viewStore.write('u_y', 'team:t_9', blocked);
    expect(viewStore.read('u_y', blocked)).toBe('team:t_9');
    viewStore.clear('u_y', blocked);
  });
});

describe('what a deleted account leaves on the device (AC 9)', () => {
  it('clearing removes the view and the active team of that account only', () => {
    const st = mem();
    viewStore.write('u_a', 'team:t1', st);
    viewStore.write('u_b', 'admin', st);
    activeTeamStore.write('u_a', 't1', st);
    activeTeamStore.write('u_b', 't2', st);
    viewStore.clear('u_a', st);
    activeTeamStore.clear('u_a', st);
    expect(st.getItem(viewKey('u_a'))).toBeNull();
    expect(st.getItem(activeTeamKey('u_a'))).toBeNull();
    expect(st.getItem(viewKey('u_b'))).toBe('admin');
    expect(st.getItem(activeTeamKey('u_b'))).toBe('t2');
    expect(viewStore.read('u_a', st)).toBeNull();
    expect(activeTeamStore.read('u_a', st)).toBeNull();
  });

  it('the teams remembered in memory for the header go with the person', () => {
    const team = { id: 't1', name: 'Synthetic Falcons' } as Parameters<typeof rememberTeams>[1][number];
    rememberTeams('u_a', [team]);
    rememberTeams('u_a', [{ ...team }]); // the same content: nothing to announce
    const first = peekKnownTeams('u_a');
    expect(first).toEqual([team]);
    rememberTeams('u_a', [{ ...team }]);
    expect(peekKnownTeams('u_a')).toBe(first); // same content, same list: nothing to announce
    rememberTeams('u_b', [team]);
    forgetKnownTeams('u_a');
    expect(peekKnownTeams('u_a')).toBeUndefined();
    expect(peekKnownTeams('u_b')).toEqual([team]);
    forgetKnownTeams('u_b');
  });
});

describe('the view texts (AC 13)', () => {
  const keys = Object.keys(enPhase2).filter((k) => k.startsWith('view.')) as (keyof typeof enPhase2)[];
  it('are in all three catalogues, the same keys with the same arguments, and Russian and Ukrainian are not English', () => {
    expect(keys.sort()).toEqual(
      ['view.admin', 'view.admin.note', 'view.context', 'view.control', 'view.announce.admin', 'view.announce.team', 'view.back', 'view.enter', 'view.enter.aria', 'view.title'].sort(),
    );
    const args = (m: string): string[] => [...m.matchAll(/\{(\w+)\}/g)].map((x) => x[1]!).sort();
    for (const k of keys) {
      expect(ruPhase2[k], `ru ${k}`).toBeTruthy();
      expect(ukPhase2[k], `uk ${k}`).toBeTruthy();
      expect(ruPhase2[k], `ru ${k} differs from English`).not.toBe(enPhase2[k]);
      expect(ukPhase2[k], `uk ${k} differs from English`).not.toBe(enPhase2[k]);
      expect(args(ruPhase2[k]), `ru ${k} arguments`).toEqual(args(enPhase2[k]));
      expect(args(ukPhase2[k]), `uk ${k} arguments`).toEqual(args(enPhase2[k]));
    }
  });
  it('use the agreed words for the two actions', () => {
    expect(enPhase2['view.enter']).toBe('Enter the team');
    expect(enPhase2['view.back']).toBe('Back to Admin view');
    expect(ruPhase2['view.enter']).toBe('Войти в команду');
    expect(ukPhase2['view.enter']).toBe('Увійти до команди');
    // Russian has no Ukrainian-only letters and the other way round (the same rule as the STORY-142 audit, for these keys).
    for (const k of keys) {
      expect(ruPhase2[k], `ru ${k}`).not.toMatch(/[іїєґІЇЄҐ]/);
      expect(ukPhase2[k], `uk ${k}`).not.toMatch(/[ыэъёЫЭЪЁ]/);
    }
  });
});
