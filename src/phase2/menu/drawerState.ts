import { useSyncExternalStore } from 'react';

/**
 * Whether the drawer of the side menu is open (below `menuMinWidth`), and the menu button it returns focus to. Memory only: the state is never stored and
 * the drawer is always closed when a page loads (STORY-150, AC 7). There is one drawer at a time (the board or one page hosts it), so one value is enough.
 */
let open = false;
const listeners = new Set<() => void>();

export const drawerState = {
  get: (): boolean => open,
  set(next: boolean): void {
    if (next === open) return;
    open = next;
    listeners.forEach((l) => l());
  },
  subscribe(l: () => void): () => void {
    listeners.add(l);
    return () => void listeners.delete(l);
  },
};

export const useDrawerOpen = (): boolean => useSyncExternalStore(drawerState.subscribe, drawerState.get, () => false);

/** The menu button that is in the page now (it is rebuilt with the header, so the element is kept here, not in a closure). */
let button: HTMLElement | null = null;
export const menuButton = {
  set: (el: HTMLElement | null): void => {
    if (el || button?.isConnected === false) button = el;
  },
  get: (): HTMLElement | null => (button?.isConnected ? button : null),
};
