import { useSyncExternalStore } from 'react';
import type { ColorChoice } from '@/core/look';
import type { SettingsPage } from '@/core/nav';
import type { LookColors } from '@/core/palette';

/**
 * The meeting point of the Settings panel, the board and the side menu (STORY-151). The panel is ONE shell-level component (guest code, drawn by
 * `SettingsHost`); the gear of the board (guest code) and the Settings item of the menu (account code) open it through `openSettings`, and the page
 * says what it is (`setSettingsScope`), so the panel draws the groups the page can show the effect of. Memory only: nothing is stored, nothing is requested.
 */
interface PanelState {
  readonly open: boolean;
  readonly page: SettingsPage;
  /** The address the panel was opened over: a change of address (the browser's Back) closes it, and the new page takes the focus as every page does on arrival. */
  readonly path: string;
  /** The phone sheet is collapsed to its peek row over a page that shows the effect (the board, a tactic): that page is live again, not modal (STORY-153). Memory of this opening only. */
  readonly peek: boolean;
}

/** The control that gets the focus back when the panel closes: asked for at close time, because the control may have been rebuilt (the header, the menu). */
export type SettingsOpener = () => HTMLElement | null;

let panel: PanelState = { open: false, page: 'board', path: '/', peek: false };
let opener: SettingsOpener | null = null;
let focusBack = true;
const panelListeners = new Set<() => void>();
const emitPanel = (): void => panelListeners.forEach((l) => l());

export const settingsPanel = {
  get: (): PanelState => panel,
  subscribe(l: () => void): () => void {
    panelListeners.add(l);
    return () => void panelListeners.delete(l);
  },
};
export const useSettingsPanel = (): PanelState => useSyncExternalStore(settingsPanel.subscribe, settingsPanel.get, settingsPanel.get);

export function openSettings(from: SettingsOpener): void {
  if (panel.open) return;
  opener = from;
  focusBack = true;
  panel = { ...panel, open: true, peek: false };
  emitPanel();
}

/** `returnFocus` is false when the page changed under the panel: the new page puts the focus on its own heading. */
export function closeSettings(returnFocus = true): void {
  if (!panel.open) return;
  focusBack = returnFocus;
  panel = { ...panel, open: false, peek: false };
  emitPanel();
}

/** The sheet tells the page whether it is in peek over a live page (STORY-153): the board then takes presses again. Ignored while the panel is closed. */
export function setSettingsPeek(peek: boolean): void {
  if (!panel.open || panel.peek === peek) return;
  panel = { ...panel, peek };
  emitPanel();
}

/** The control the panel was opened from (or the gear, or the menu button when that one is gone), for the panel's own cleanup: it asks once, after the page is live again. */
export function takeSettingsOpener(): HTMLElement | null {
  const from = opener;
  opener = null;
  if (!focusBack) return null;
  const el = from?.() ?? null;
  if (el?.isConnected) return el;
  return document.querySelector<HTMLElement>('[data-testid="open-settings"]') ?? document.querySelector<HTMLElement>('[data-account-control]');
}

/** The page tells the panel what it is. A change of page, or of address on a page that is not the board, while the panel is open closes it. The board is the default (a guest has no other page). */
export function setSettingsScope(page: SettingsPage, path: string): void {
  if (panel.page === page && panel.path === path) return;
  const wasOpen = panel.open;
  // The board and the login dialog over it (`/` and `/login`) are one scope: a dialog opened over Settings (the expiry banner's Sign in) must not take Settings away.
  const moved = panel.page !== page || (page !== 'board' && panel.path !== path);
  // Peek is kept while the panel stays open on the same scope (`/` to `/login`): the sheet keeps its own state, and the board must agree with it.
  panel = { open: wasOpen && !moved, page, path, peek: wasOpen && !moved ? panel.peek : false };
  if (wasOpen && moved) focusBack = false;
  emitPanel();
}

/** What the panel needs of the board for the groups that are the board's own: its colours, whether they are locked, and how to change them. */
export interface BoardSettings {
  readonly colors: LookColors;
  /** Colours cannot change while a recording exists (STORY-021). */
  readonly colorsLocked: boolean;
  readonly onColor: (which: ColorChoice, hex: string | null) => void;
  /** A blocked swatch was pressed: the colour is already used by the other side, or colours are locked. */
  readonly onColorBlocked: (reason: 'taken' | 'locked') => void;
}

let board: BoardSettings | null = null;
const boardListeners = new Set<() => void>();

/** Set by the board while it is on screen and cleared when it leaves, so a board-only action is never reachable from another page. */
export const boardSettings = {
  get: (): BoardSettings | null => board,
  set(next: BoardSettings | null): void {
    if (next === board) return;
    board = next;
    boardListeners.forEach((l) => l());
  },
  subscribe(l: () => void): () => void {
    boardListeners.add(l);
    return () => void boardListeners.delete(l);
  },
};
export const useBoardSettings = (): BoardSettings | null => useSyncExternalStore(boardSettings.subscribe, boardSettings.get, boardSettings.get);
