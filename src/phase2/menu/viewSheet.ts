import { useSyncExternalStore } from 'react';

/**
 * Whether the sheet of views is open (STORY-152). The control that opens it lives in the menu, and the menu (a drawer below `menuMinWidth`) is rebuilt or
 * gone by the time the sheet closes, so the sheet is owned by the shell (`ViewHost`) and this is the one value both share. Memory only: never stored.
 * `from` says where focus goes back to: the menu button (the drawer closed first), or the control that was pressed in the panel or the strip.
 */
export interface ViewSheetState {
  readonly open: boolean;
  readonly from: 'drawer' | 'panel';
  readonly opener: HTMLElement | null;
}

/** `ready`: the host can show the sheet (the list of teams has arrived and the person has two or more views). A press before that is refused, never queued, so a sheet cannot appear later by itself. */
let ready = false;
const CLOSED: ViewSheetState = { open: false, from: 'panel', opener: null };
let state: ViewSheetState = CLOSED;
const listeners = new Set<() => void>();
const emit = (next: ViewSheetState): void => {
  state = next;
  listeners.forEach((l) => l());
};

export const viewSheet = {
  get: (): ViewSheetState => state,
  open: (from: 'drawer' | 'panel', opener: HTMLElement | null = null): void => {
    if (ready) emit({ open: true, from, opener });
  },
  /** Set by the host. Not ready also drops an open state that has nothing to show. */
  setReady(next: boolean): void {
    ready = next;
    if (!next && state.open) emit(CLOSED);
  },
  isReady: (): boolean => ready,
  close: (): void => {
    if (state.open) emit(CLOSED);
  },
  subscribe(l: () => void): () => void {
    listeners.add(l);
    return () => void listeners.delete(l);
  },
};

export const useViewSheet = (): ViewSheetState => useSyncExternalStore(viewSheet.subscribe, viewSheet.get, () => CLOSED);
