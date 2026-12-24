/**
 * The invitation token of a `/join#<token>` link. It arrives in the URL fragment (never sent to a server by the browser, never in a
 * Referer), is moved into this variable and removed from the address bar with `history.replaceState`. It is never written to storage;
 * a reload loses it and the join page asks to open the link again (docs/04 6.6, sdlc/rules.md "Phase 2 architecture" item 11).
 */
let token: string | null = null;
/** A join link with a fragment that is not a well-formed token arrived (STORY-042: it shows the same neutral page as any other unusable link). */
let rejected = false;
const listeners = new Set<() => void>();
const emit = (): void => listeners.forEach((l) => l());

const SHAPE = /^[A-Za-z0-9_-]{16,128}$/;

/** The token in a URL fragment (`#abc...`), or null when it is not a well-formed token. */
export function parseInviteFragment(hash: string): string | null {
  const raw = hash.startsWith('#') ? hash.slice(1) : hash;
  return SHAPE.test(raw) ? raw : null;
}

/** Called once at the start of the account code: takes the token out of the address bar when the page is a join link. */
export function captureInvite(loc: Pick<Location, 'pathname' | 'search' | 'hash'> = window.location, hist: Pick<History, 'replaceState'> = window.history): void {
  if (loc.pathname !== '/join' || loc.hash === '') return;
  const found = parseInviteFragment(loc.hash);
  if (found) {
    token = found;
    rejected = false;
    emit();
  } else {
    token = null;
    rejected = true;
    emit();
  }
  hist.replaceState(null, '', loc.pathname + loc.search);
}

export const inviteVault = {
  get: (): string | null => token,
  set: (t: string): void => {
    token = t;
    emit();
  },
  clear: (): void => {
    token = null;
    rejected = false;
    emit();
  },
  /** True after a join link whose fragment was malformed; the page shows the neutral "not available" page without asking the server. */
  isRejected: (): boolean => rejected,
  /** For `useSyncExternalStore`: the join page follows the token when a new link is pasted into the address bar of the open page. */
  subscribe: (l: () => void): (() => void) => {
    listeners.add(l);
    return () => void listeners.delete(l);
  },
};
