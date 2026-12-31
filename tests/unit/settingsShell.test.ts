import { describe, expect, it } from 'vitest';
import { settingsGroups, settingsPageOf, type SettingsPage } from '@/core/nav';
import { createSharedSettings, DEFAULT_SETTINGS } from '@/adapters/settingsStore';
import { config } from '@/core/config';
import { isTopLayer, popLayer, pushLayer } from '@/features/shell/pageLock';
import { boardSettings, closeSettings, openSettings, setSettingsScope, settingsPanel, takeSettingsOpener, type BoardSettings } from '@/features/shell/settingsBridge';

/** STORY-151, the Settings shell: which groups a page gets (N5), the one live copy of the settings (AC 10), the bridge to the board (AC 11), the layer stack (AC 12). Synthetic data only. */
const KEY = config.storage.settingsKey;
const memory = (initial?: string) => {
  const map = new Map<string, string>(initial === undefined ? [] : [[KEY, initial]]);
  return { map, getItem: (k: string) => map.get(k) ?? null, setItem: (k: string, v: string) => void map.set(k, v) };
};

describe('settingsPageOf: which page the panel is over', () => {
  it.each([
    ['/', 'board'], ['/login', 'board'],
    ['/tactics', 'library'], ['/tactics/team', 'library'],
    ['/tactics/t_abc123', 'tactic'],
    ['/teams', 'other'], ['/teams/tm_1', 'other'], ['/profile', 'other'], ['/admin', 'other'], ['/privacy', 'other'], ['/join', 'other'], ['/nothing-here', 'other'],
  ] as const)('%s is %s', (path, page) => {
    expect(settingsPageOf(path)).toBe(page);
  });
});

describe('settingsGroups: the table of N5', () => {
  const row = (p: SettingsPage) => {
    const g = settingsGroups(p);
    return { language: g.language, theme: g.theme, labels: g.labels, colors: g.colors, board: g.board };
  };
  it('the board holds every group', () => expect(row('board')).toEqual({ language: true, theme: true, labels: true, colors: true, board: true }));
  it('the tactic page holds Language, Theme and Labels, no side colours', () => expect(row('tactic')).toEqual({ language: true, theme: true, labels: true, colors: false, board: false }));
  it('My tactics and Team Library hold Language and Theme (thumbnails draw no labels)', () => expect(row('library')).toEqual({ language: true, theme: true, labels: false, colors: false, board: false }));
  it('Team, Profile and the Admin console hold Language only', () => expect(row('other')).toEqual({ language: true, theme: false, labels: false, colors: false, board: false }));
});

describe('the one live copy of the settings (AC 10)', () => {
  it('writes nothing until somebody changes something', () => {
    const m = memory();
    const s = createSharedSettings(m);
    expect(s.get()).toEqual(DEFAULT_SETTINGS);
    expect(m.map.size).toBe(0);
  });

  it('a language chosen on a library page survives a theme chosen on the board, and the other way round', () => {
    for (const order of ['language-first', 'theme-first'] as const) {
      const m = memory();
      const page = createSharedSettings(m); // the library page's reader
      const board = createSharedSettings(m); // a second reader of the same storage: it must not hold a stale copy that it writes back
      if (order === 'language-first') {
        page.patch({ language: 'uk' });
        board.patch({ theme: 'blue' });
      } else {
        board.patch({ theme: 'blue' });
        page.patch({ language: 'uk' });
      }
      expect(JSON.parse(m.map.get(KEY)!)).toMatchObject({ theme: 'blue', language: 'uk', labels: 'numbers' });
      expect(board.get()).toMatchObject({ theme: 'blue', language: 'uk' });
    }
  });

  it('a change made by another tab in the meantime is merged, not overwritten', () => {
    const m = memory();
    const s = createSharedSettings(m);
    s.patch({ theme: 'white' });
    m.map.set(KEY, JSON.stringify({ theme: 'white', labels: 'none', pieceStyle: 'discs', language: 'ru' })); // another tab
    expect(s.patch({ theme: 'blue' })).toMatchObject({ theme: 'blue', labels: 'none', language: 'ru' });
  });

  it('readers are told once per change, and get one stable object between changes (useSyncExternalStore)', () => {
    const s = createSharedSettings(memory());
    let calls = 0;
    const off = s.subscribe(() => (calls += 1));
    const a = s.get();
    expect(s.get()).toBe(a);
    s.patch({ labels: 'none' });
    expect(calls).toBe(1);
    expect(s.get()).not.toBe(a);
    off();
    s.patch({ labels: 'numbers' });
    expect(calls).toBe(1);
  });

  it('a change still applies for the session when storage cannot be written or read', () => {
    const throwingWrite = { getItem: () => null, setItem: () => { throw new Error('quota'); } };
    const s = createSharedSettings(throwingWrite);
    s.patch({ theme: 'blue' });
    expect(s.get().theme).toBe('blue');
    expect(s.patch({ labels: 'none' })).toMatchObject({ theme: 'blue', labels: 'none' });
    const blocked = { getItem: () => { throw new Error('blocked'); }, setItem: () => { throw new Error('blocked'); } };
    const b = createSharedSettings(blocked);
    b.patch({ language: 'uk' });
    expect(b.get().language).toBe('uk');
  });

  it('the piece style is never taken from storage or from a change: Discs is the only one', () => {
    const s = createSharedSettings(memory(JSON.stringify({ theme: 'wood', pieceStyle: 'photos' })));
    expect(s.get().pieceStyle).toBe('discs');
    expect(s.patch({ theme: 'blue' }).pieceStyle).toBe('discs');
  });
});

describe('the Settings bridge (AC 11, 13)', () => {
  const board: BoardSettings = { colors: { side1: '#C93A36', side2: '#F2DD40', gk: null }, colorsLocked: false, onColor: () => undefined, onColorBlocked: () => undefined };

  it('the board publishes its live state and clears it when it leaves: nothing board-only is reachable elsewhere', () => {
    expect(boardSettings.get()).toBeNull();
    boardSettings.set(board);
    expect(boardSettings.get()).toBe(board);
    boardSettings.set(null);
    expect(boardSettings.get()).toBeNull();
  });

  it('opens once, closes, and a change of address under it closes it without asking for the focus', () => {
    setSettingsScope('board', '/');
    expect(settingsPanel.get().open).toBe(false);
    openSettings(() => null);
    expect(settingsPanel.get().open).toBe(true);
    openSettings(() => null); // a second open changes nothing
    setSettingsScope('library', '/tactics');
    expect(settingsPanel.get()).toMatchObject({ open: false, page: 'library', path: '/tactics' });
    expect(takeSettingsOpener()).toBeNull(); // the new page puts focus on its own heading
    setSettingsScope('board', '/');
  });

  it('the board and the login dialog over it are one scope: a dialog opened over Settings does not take it away; another tactic does', () => {
    setSettingsScope('board', '/');
    openSettings(() => null);
    setSettingsScope('board', '/login');
    expect(settingsPanel.get().open).toBe(true);
    closeSettings();
    setSettingsScope('tactic', '/tactics/t_a');
    openSettings(() => null);
    setSettingsScope('tactic', '/tactics/t_b');
    expect(settingsPanel.get().open).toBe(false);
    setSettingsScope('board', '/');
  });

  it('the same address with a new scope keeps the panel open; closing says nothing more', () => {
    openSettings(() => null);
    setSettingsScope('board', '/'); // nothing changed
    expect(settingsPanel.get().open).toBe(true);
    closeSettings();
    expect(settingsPanel.get().open).toBe(false);
    closeSettings(); // closing twice is harmless
  });
});

describe('the layer stack (AC 12)', () => {
  it('only the top layer answers: a dialog over Settings closes first, then Settings', () => {
    const settings = pushLayer();
    const dialog = pushLayer();
    expect(isTopLayer(dialog)).toBe(true);
    expect(isTopLayer(settings)).toBe(false);
    popLayer(dialog);
    expect(isTopLayer(settings)).toBe(true);
    popLayer(settings);
    expect(isTopLayer(settings)).toBe(false);
  });
});

describe('another tab (the storage event)', () => {
  const rig = () => {
    const m = memory();
    let handler: ((e: { key: string | null }) => void) | null = null;
    const target = { addEventListener: (_t: string, h: unknown) => void (handler = h as typeof handler) };
    const s = createSharedSettings(m, target as never);
    let calls = 0;
    s.subscribe(() => (calls += 1));
    return { m, s, fire: (key: string | null) => handler?.({ key }), calls: () => calls, listening: () => handler !== null };
  };

  it('listens once subscribed, takes what the other tab stored and tells the readers', () => {
    const r = rig();
    expect(r.listening()).toBe(true);
    r.m.map.set(KEY, JSON.stringify({ theme: 'blue', labels: 'none', pieceStyle: 'discs', language: 'uk' }));
    r.fire(KEY);
    expect(r.s.get()).toMatchObject({ theme: 'blue', language: 'uk' });
    expect(r.calls()).toBe(1);
  });

  it('clear() in the other tab (key null) takes the defaults; another key is ignored', () => {
    const r = rig();
    r.s.patch({ theme: 'white' });
    const before = r.calls();
    r.m.map.delete(KEY);
    r.fire('futsal.board'); // some other key: the readers are not told
    expect(r.calls()).toBe(before);
    r.fire(null);
    expect(r.s.get()).toEqual(DEFAULT_SETTINGS);
    expect(r.calls()).toBe(before + 1);
  });
});

describe('the language follows another tab (followStoredLanguage)', () => {
  it('applies a valid changed language once, and does nothing for the language already on screen', async () => {
    const { followStoredLanguage } = await import('@/features/settings/language');
    const { appLocale, setLocale } = await import('@/i18n');
    const m = memory();
    const s = createSharedSettings(m, { addEventListener: () => undefined } as never);
    const off = followStoredLanguage(s);
    expect(appLocale()).toBe('en');
    s.patch({ theme: 'blue' }); // not a language change
    expect(appLocale()).toBe('en');
    s.patch({ language: 'ru' });
    await new Promise((r) => setTimeout(r, 50));
    expect(appLocale()).toBe('ru');
    off();
    await setLocale('en');
  });
});
