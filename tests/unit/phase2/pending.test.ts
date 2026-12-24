import { describe, expect, it } from 'vitest';
import { PENDING_KEY, isAppPath, parsePending, resumeTarget, serializePending } from '@/core/pending';
import { sessionPendingStore } from '@/adapters/pendingStore';
import { isAccountPath } from '@/core/nav';
import { captureInvite, inviteVault, parseInviteFragment } from '@/phase2/inviteVault';
import { myRoles, roleIn } from '@/core/teams';
import type { Team, UserId } from '@/core/ports';

class MemStorage {
  private m = new Map<string, string>();
  getItem = (k: string) => this.m.get(k) ?? null;
  setItem = (k: string, v: string) => void this.m.set(k, v);
  removeItem = (k: string) => void this.m.delete(k);
  all = () => [...this.m.values()];
}

describe('AC-S041-3 the pending intent (STORY-041)', () => {
  it('round-trips the kind and the return path and keeps no token', () => {
    for (const kind of ['login', 'save', 'join'] as const) {
      const raw = serializePending({ kind, returnTo: '/teams/t_1' });
      expect(parsePending(raw)).toEqual({ kind, returnTo: '/teams/t_1' });
      expect(raw).not.toMatch(/token/i);
    }
  });

  it('refuses anything that is not an in-app path, so a stored value cannot become an open redirect', () => {
    for (const bad of ['https://evil.example/', '//evil.example', '/\\evil', 'javascript:alert(1)', '', '/a b', '/'.padEnd(200, 'a'), 42, null]) {
      expect(isAppPath(bad)).toBe(false);
      expect(parsePending(JSON.stringify({ kind: 'login', returnTo: bad }))).toEqual({ kind: 'login', returnTo: '/' });
    }
    expect(isAppPath('/')).toBe(true);
    expect(isAppPath('/teams/t_abc-1')).toBe(true);
  });

  it('ignores garbage, an unknown kind and a missing entry', () => {
    expect(parsePending(null)).toBeNull();
    expect(parsePending('not json')).toBeNull();
    expect(parsePending('[]')).toBeNull();
    expect(parsePending('{"kind":"steal","returnTo":"/"}')).toBeNull();
  });

  it('lands a person with no team and no Admin role on the no-team page, everybody else where he came from', () => {
    expect(resumeTarget(null, { teams: 0, admin: false })).toBe('/teams');
    expect(resumeTarget({ kind: 'login', returnTo: '/' }, { teams: 0, admin: false })).toBe('/teams');
    expect(resumeTarget({ kind: 'login', returnTo: '/' }, { teams: 1, admin: false })).toBe('/');
    expect(resumeTarget({ kind: 'login', returnTo: '/' }, { teams: 0, admin: true })).toBe('/');
    expect(resumeTarget({ kind: 'join', returnTo: '/join' }, { teams: 0, admin: false })).toBe('/join');
    expect(resumeTarget({ kind: 'login', returnTo: '/profile' }, { teams: 0, admin: false })).toBe('/profile');
  });

  it('the store reads, writes and clears sessionStorage under one key and survives storage that throws', () => {
    const s = new MemStorage();
    const store = sessionPendingStore(s);
    expect(store.read()).toBeNull();
    store.write({ kind: 'save', returnTo: '/' });
    expect(store.read()).toEqual({ kind: 'save', returnTo: '/' });
    expect(s.getItem(PENDING_KEY)).not.toBeNull();
    store.clear();
    expect(store.read()).toBeNull();
    const broken = sessionPendingStore({ getItem: () => { throw new Error('blocked'); }, setItem: () => { throw new Error('blocked'); }, removeItem: () => { throw new Error('blocked'); } });
    expect(() => broken.write({ kind: 'login', returnTo: '/' })).not.toThrow();
    expect(broken.read()).toBeNull();
    expect(() => broken.clear()).not.toThrow();
  });
});

describe('the invitation token stays in memory', () => {
  const TOKEN = 'ab'.repeat(24);

  it('parses only a well-formed fragment', () => {
    expect(parseInviteFragment(`#${TOKEN}`)).toBe(TOKEN);
    expect(parseInviteFragment(TOKEN)).toBe(TOKEN);
    for (const bad of ['', '#', '#short', '#' + 'x'.repeat(200), '#has space aaaaaaaaaaaaaaaa', '#<script>aaaaaaaaaaaaaaaa']) expect(parseInviteFragment(bad)).toBeNull();
  });

  it('moves the token out of the address bar with replaceState and never into storage', () => {
    inviteVault.clear();
    const calls: unknown[][] = [];
    captureInvite({ pathname: '/join', search: '?x=1', hash: `#${TOKEN}` }, { replaceState: (...a: unknown[]) => void calls.push(a) } as unknown as History);
    expect(inviteVault.get()).toBe(TOKEN);
    expect(calls).toEqual([[null, '', '/join?x=1']]);
    inviteVault.clear();
    expect(inviteVault.get()).toBeNull();
  });

  it('a join link on another path, or with a bad fragment, takes nothing; a bad fragment is still removed from the bar', () => {
    inviteVault.clear();
    const calls: unknown[][] = [];
    const hist = { replaceState: (...a: unknown[]) => void calls.push(a) } as unknown as History;
    captureInvite({ pathname: '/teams', search: '', hash: `#${TOKEN}` }, hist);
    expect(inviteVault.get()).toBeNull();
    expect(calls).toEqual([]);
    captureInvite({ pathname: '/join', search: '', hash: '#nope' }, hist);
    expect(inviteVault.get()).toBeNull();
    expect(calls).toEqual([[null, '', '/join']]);
  });

  it('STORY-042 a malformed fragment is remembered as rejected (the page shows the neutral not-available page) until a good link or clear', () => {
    inviteVault.clear();
    const hist = { replaceState: () => undefined } as unknown as History;
    captureInvite({ pathname: '/join', search: '', hash: '#nope' }, hist);
    expect(inviteVault.isRejected()).toBe(true);
    expect(inviteVault.get()).toBeNull();
    captureInvite({ pathname: '/join', search: '', hash: `#${TOKEN}` }, hist);
    expect(inviteVault.isRejected()).toBe(false);
    expect(inviteVault.get()).toBe(TOKEN);
    captureInvite({ pathname: '/join', search: '', hash: '#nope' }, hist);
    expect(inviteVault.get()).toBeNull(); // a new bad link replaces the good one
    inviteVault.clear();
    expect(inviteVault.isRejected()).toBe(false);
  });

  it('tells subscribers when the token changes (the open join page follows a pasted link)', () => {
    inviteVault.clear();
    let n = 0;
    const off = inviteVault.subscribe(() => n++);
    captureInvite({ pathname: '/join', search: '', hash: `#${TOKEN}` }, { replaceState: () => undefined } as unknown as History);
    inviteVault.clear();
    off();
    inviteVault.set(TOKEN);
    inviteVault.clear();
    expect(n).toBe(2);
  });
});

describe('account paths', () => {
  it('only the account paths load the account code by address; the board root never does', () => {
    for (const p of ['/login', '/join', '/teams', '/teams/t_1', '/profile', '/admin', '/tactics', '/tactics/x', '/privacy']) expect(isAccountPath(p)).toBe(true);
    for (const p of ['/', '/index.html', '/teamsx', '/loginx', '/privacyx', '/assets/x.js', '/sw.js', '/version.json']) expect(isAccountPath(p)).toBe(false);
  });
});

describe('roles on the profile', () => {
  const u = (s: string) => `u_${s}` as UserId;
  const team = (id: string, admins: UserId[]): Team => ({ id, name: id, status: 'active', memberCount: 3, teamAdmins: admins.map((uid) => ({ uid, displayName: 'x' })) });
  const me = u('aaaaaaaaaaaa');

  it('lists the Admin level, team admin and player, each once, in that order', () => {
    const teams = [team('a', [me]), team('b', []), team('c', [])];
    expect(myRoles({ uid: me, isAdmin: true, teamIds: ['a', 'b'] }, teams)).toEqual(['admin', 'teamAdmin', 'player']);
    expect(myRoles({ uid: me, isAdmin: false, teamIds: ['b', 'c'] }, teams)).toEqual(['player']);
    expect(myRoles({ uid: me, isAdmin: true, teamIds: [] }, teams)).toEqual(['admin']);
    expect(myRoles({ uid: me, isAdmin: false, teamIds: [] }, teams)).toEqual([]);
  });

  it('an Admin who is no member does not become a player of every team he can list', () => {
    expect(myRoles({ uid: me, isAdmin: true, teamIds: [] }, [team('a', []), team('b', [])])).toEqual(['admin']);
    expect(roleIn({ uid: me, teamIds: [] }, team('a', []))).toBeNull();
    expect(roleIn({ uid: me, teamIds: ['a'] }, team('a', [me]))).toBe('teamAdmin');
    expect(roleIn({ uid: me, teamIds: ['a'] }, team('a', []))).toBe('player');
  });
});
