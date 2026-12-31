type Storage2 = Pick<Storage, 'getItem' | 'setItem'>;

/**
 * localStorage key of the side menu's collapse choice (STORY-150, AC 7). One key per device, no user id, name, team or Telegram id in the key or the
 * value: the value is the text `true` (expanded) or `false` (the strip). Never synced, never in a tactic or a draft.
 */
export const MENU_KEY = 'futsal.menu.expanded';

const listeners = new Set<() => void>();
/** Used only when storage is blocked: the choice lasts until the page is closed. */
let memory: boolean | null = null;
/** True once a write failed: storage cannot hold the choice, so the copy in memory answers while storage has nothing. */
let unwritable = false;

/** The person's own choice on this device, or null when he has made none (the width then decides). Storage that throws behaves as "no choice". */
export const menuStore = {
  read(storage?: Storage2): boolean | null {
    try {
      if (unwritable) return memory; // a write failed: storage may hold an older value that the person has since changed
      const raw = (storage ?? window.localStorage).getItem(MENU_KEY);
      return raw === 'true' ? true : raw === 'false' ? false : null;
    } catch {
      return memory;
    }
  },
  write(expanded: boolean, storage?: Storage2): void {
    memory = expanded;
    try {
      (storage ?? window.localStorage).setItem(MENU_KEY, String(expanded));
    } catch {
      unwritable = true; // storage blocked or full: the choice lasts until the page is closed
    }
    listeners.forEach((l) => l());
  },
  subscribe(l: () => void): () => void {
    listeners.add(l);
    return () => void listeners.delete(l);
  },
};
