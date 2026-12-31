import { useSyncExternalStore } from 'react';

/**
 * The meeting point of the board and the side menu of a signed-in person (STORY-150). The board (guest code) owns the layout the menu sits in, and the
 * menu (account code) owns the menu; neither imports the other. The menu says it is there (`on`); the board then draws three empty slots (two in its
 * header: the menu button and the context line under the title; one beside the workspace for the panel) and says what the menu needs to know (a recording, the Positions rail); the menu
 * draws into the slots. A guest never sets `on`: the board draws no slot and nothing else changes for him. Memory only, no storage, no request.
 */
export interface BoardMenuState {
  /** A signed-in person is on a page whose menu the board hosts. */
  readonly on: boolean;
  readonly recording: boolean;
  /** The Positions rail is open (persistent, from `menuMinWidth`). */
  readonly railOpen: boolean;
  readonly buttonSlot: HTMLElement | null;
  /** The line under the board's title where the menu says which view the person is in (STORY-152). Drawn only while `on`, so a guest's header is as before. */
  readonly contextSlot: HTMLElement | null;
  readonly panelSlot: HTMLElement | null;
}

const IDLE: BoardMenuState = { on: false, recording: false, railOpen: false, buttonSlot: null, contextSlot: null, panelSlot: null };
let state: BoardMenuState = IDLE;
const listeners = new Set<() => void>();

/** What the menu may ask the board to do; set by the board while it is on screen. */
export interface BoardMenuActions {
  closeRail?: () => void;
}
export const boardMenuActions: BoardMenuActions = {};

export const boardMenu = {
  get: (): BoardMenuState => state,
  set(patch: Partial<BoardMenuState>): void {
    const next = { ...state, ...patch };
    if ((Object.keys(next) as (keyof BoardMenuState)[]).every((k) => next[k] === state[k])) return;
    state = next;
    listeners.forEach((l) => l());
  },
  subscribe(l: () => void): () => void {
    listeners.add(l);
    return () => void listeners.delete(l);
  },
};

export const useBoardMenu = (): BoardMenuState => useSyncExternalStore(boardMenu.subscribe, boardMenu.get, () => IDLE);
