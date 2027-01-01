import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { config } from '@/core/config';
import { menuCurrent, menuItems, type Access } from '@/core/nav';
import { MENU_KEY, menuStore } from '@/adapters/menuStore';

/** STORY-150: who sees which destination of the side menu (the table of STORY-139), which page marks which item, and the one stored choice. */
const member = (teams: number, admin: boolean, view?: 'admin' | 'team'): Access => ({ kind: 'member', teams, admin, ...(view ? { view } : {}) });

describe('menuItems (the table of STORY-139, without the three gaps)', () => {
  it('a guest has no menu at all', () => {
    expect(menuItems({ kind: 'guest' })).toEqual([]);
  });

  it('a Player or Team admin of a team: board, My tactics, Team Library, Team, Profile, in that order; no Teams management', () => {
    for (const admin of [false]) expect(menuItems(member(1, admin))).toEqual(['board', 'myTactics', 'teamLibrary', 'team', 'profile']);
    expect(menuItems(member(3, false))).toEqual(['board', 'myTactics', 'teamLibrary', 'team', 'profile']);
  });

  it('a person with no team (a former member) has the board and Profile only: nothing reveals a team', () => {
    expect(menuItems(member(0, false))).toEqual(['board', 'profile']);
  });

  it('an Admin with no team has one view: Teams management and Profile, no board and no team item', () => {
    expect(menuItems(member(0, true))).toEqual(['admin', 'profile']);
    expect(menuItems(member(0, true, 'admin'))).toEqual(['admin', 'profile']);
  });

  it('an Admin with a team: the Admin view holds Teams management and Profile and nothing of a team (STORY-143 AC 16)', () => {
    expect(menuItems(member(1, true, 'admin'))).toEqual(['admin', 'profile']);
    // The view is not known yet: the safe side is the Admin view, never the team items.
    expect(menuItems(member(2, true))).toEqual(['admin', 'profile']);
  });

  it('an Admin with a team in the team view has the items of the role in the team, not Teams management', () => {
    expect(menuItems(member(1, true, 'team'))).toEqual(['board', 'myTactics', 'teamLibrary', 'team', 'profile']);
  });
});

describe('menuCurrent (which item the open page marks)', () => {
  it.each([
    ['/', 'board'],
    ['/tactics', 'myTactics'],
    ['/tactics/team', 'teamLibrary'],
    ['/teams/t_abc123', 'team'],
    ['/admin', 'admin'],
    ['/profile', 'profile'],
  ])('%s marks %s', (path, id) => expect(menuCurrent(path)).toBe(id));

  it.each(['/tactics/tac_abc', '/privacy', '/teams', '/teams/t_abc/members', '/join', '/login', '/nowhere'])('%s marks nothing', (path) => expect(menuCurrent(path)).toBeNull());
});

describe('the collapse choice (one boolean, per device)', () => {
  const memory = (initial: Record<string, string> = {}) => {
    const data = new Map(Object.entries(initial));
    return { data, getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => void data.set(k, v) };
  };

  it('is null until the person chooses; then the text true or false under one key, with nothing else in it', () => {
    const s = memory();
    expect(menuStore.read(s)).toBeNull();
    menuStore.write(true, s);
    expect(s.data.get(MENU_KEY)).toBe('true');
    expect(menuStore.read(s)).toBe(true);
    menuStore.write(false, s);
    expect(s.data.get(MENU_KEY)).toBe('false');
    expect(menuStore.read(s)).toBe(false);
    expect([...s.data.keys()]).toEqual([MENU_KEY]);
    expect(MENU_KEY).not.toMatch(/u_|team|telegram|user/i);
  });

  it('a value that is not a boolean is no choice (the width decides)', () => {
    for (const bad of ['', '1', 'yes', 'TRUE', '{"a":1}', 'null']) expect(menuStore.read(memory({ [MENU_KEY]: bad })), bad).toBeNull();
  });

  it('blocked storage: nothing throws and the choice lasts for the page', () => {
    const blocked = {
      getItem: (): string | null => {
        throw new Error('blocked');
      },
      setItem: (): void => {
        throw new Error('full');
      },
    };
    expect(() => menuStore.read(blocked)).not.toThrow();
    expect(() => menuStore.write(false, blocked)).not.toThrow();
    expect(menuStore.read(blocked)).toBe(false); // the in-page copy answers when storage throws
    menuStore.write(true, memory()); // leaves the module copy as the last write for the next test files
  });

  it('tells its listeners', () => {
    let n = 0;
    const off = menuStore.subscribe(() => n++);
    menuStore.write(true, memory());
    off();
    menuStore.write(false, memory());
    expect(n).toBe(1);
  });
});

describe('the menu numbers are config values (design-rules N1, N7)', () => {
  it('match the owner decisions and the right-slot rule', () => {
    const l = config.layout;
    expect([l.menuMinWidth, l.menuOpenMinWidth, l.menuWidth, l.menuStripWidth]).toEqual([1024, 1440, 232, 56]);
    expect(l.menuMinWidth).toBe(l.railMinWidth); // the width from which the Positions panel is persistent
    expect(l.sideSlotWidth).toBe(300); // STORY-149: the one right slot (Positions panel or step list); the 244 px rail beside the strip is gone
    expect(l.menuOpenMinWidth).toBeGreaterThan(l.railOpenMinWidth);
  });
});

describe('menuStore after a failed write (N7)', () => {
  it('a full store that still holds the old value does not undo the click: the copy in memory wins once a write has failed', async () => {
    vi.resetModules();
    const fresh = await import('@/adapters/menuStore');
    const full = { getItem: (): string | null => 'true', setItem: (): void => { throw new Error('quota'); } };
    expect(fresh.menuStore.read(full)).toBe(true);
    fresh.menuStore.write(false, full);
    expect(fresh.menuStore.read(full)).toBe(false);
  });
});

describe('the page lock shared by the dialogs and the drawer (A1, N4)', () => {
  const fake = (): { root: { attrs: Set<string>; setAttribute(n: string): void; removeAttribute(n: string): void }; body: { style: { overflow: string } } } => {
    const attrs = new Set<string>();
    const root = { attrs, setAttribute: (n: string) => void attrs.add(n), removeAttribute: (n: string) => void attrs.delete(n) };
    const body = { style: { overflow: '' } };
    vi.stubGlobal('document', { getElementById: (id: string) => (id === 'root' ? root : null), body });
    return { root, body };
  };
  afterEach(() => vi.unstubAllGlobals());

  it('inert stays while any layer is open, in either closing order', async () => {
    vi.resetModules();
    const { holdInert, releaseInert } = await import('@/phase2/ui/pageLock');
    const { root } = fake();
    // the drawer opens, the login dialog opens over it; the drawer closes first
    holdInert();
    holdInert();
    releaseInert();
    expect(root.attrs.has('inert')).toBe(true);
    releaseInert();
    expect(root.attrs.has('inert')).toBe(false);
    // the dialog closes first
    holdInert();
    holdInert();
    releaseInert();
    expect(root.attrs.has('inert')).toBe(true);
    releaseInert();
    expect(root.attrs.has('inert')).toBe(false);
    releaseInert(); // an extra release never goes below zero
    holdInert();
    expect(root.attrs.has('inert')).toBe(true);
  });

  it('the scroll lock restores the value it found, once, when the last lock goes', async () => {
    vi.resetModules();
    const { lockScroll, unlockScroll } = await import('@/phase2/ui/pageLock');
    const { body } = fake();
    body.style.overflow = 'auto';
    lockScroll();
    lockScroll();
    expect(body.style.overflow).toBe('hidden');
    unlockScroll();
    expect(body.style.overflow).toBe('hidden');
    unlockScroll();
    expect(body.style.overflow).toBe('auto');
  });
});

describe('the CSS numbers that repeat the config (N6)', () => {
  const css = ['src/phase2/phase2.css', 'src/features/shell/account.css'].map((f) => readFileSync(f, 'utf8')).join('\n');
  it('the media queries of the menu use menuMinWidth, the snack offsets use the panel widths', () => {
    expect(css).toContain(`@media (min-width: ${config.layout.menuMinWidth}px)`);
    expect(css).toContain(`@media (max-width: ${config.layout.menuMinWidth - 1}px)`);
    expect(css).toContain(`var(--menu-w, ${config.layout.menuWidth}px)`);
    expect(css).toContain(`var(--menu-strip-w, ${config.layout.menuStripWidth}px)`);
  });
});
