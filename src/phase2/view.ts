import { useEffect, useMemo, useSyncExternalStore } from 'react';
import { useLocation } from 'wouter';
import type { Session, TeamId, UserId } from '@/core/ports';
import { ADMIN_VIEW, availableViews, hasSwitcher, isValidView, pageView, parseViewToken, resolveView, viewToken, type View } from '@/core/teams';
import { activeTeamStore } from '@/adapters/activeTeamStore';
import { viewStore } from '@/adapters/viewStore';

/**
 * The role view of the signed-in person (STORY-143). The current view is decided in this order: the stamp of the history entry that is open
 * (so the browser Back and Forward bring back the view of the page, AC 11), else the view the page belongs to (the Admin console is the Admin
 * view), else the last view used on this device (AC 10). It reads the session and the device storage only: it makes no request.
 */
const STAMP = 'fv';

const readStamp = (): View | null => parseViewToken((window.history.state as { readonly [STAMP]?: unknown } | null)?.[STAMP]);

/**
 * Marks the history entry that is open with a view, keeping whatever else it holds. The prototype call goes around wouter's patched
 * `replaceState`, so nothing hears a navigation that did not happen.
 */
function stampEntry(token: string): void {
  const state = (window.history.state as Record<string, unknown> | null) ?? {};
  if (state[STAMP] === token) return;
  History.prototype.replaceState.call(window.history, { ...state, [STAMP]: token }, '');
}

/**
 * Makes `view` the current view of this person on this device: the choice is remembered, and a team view also makes that team the active team.
 * `newEntry`: the caller goes to a new page next (a push), so the entry that is open keeps the view it has and the browser Back returns to it.
 * Without a new page the open entry takes the new view as well, otherwise its old stamp would win over the new choice.
 */
export function applyView(uid: UserId, view: View, newEntry: boolean): void {
  const token = viewToken(view)!;
  if (!newEntry) stampEntry(token);
  viewStore.write(uid, token);
  if (view.kind === 'team') activeTeamStore.write(uid, view.teamId);
}

const subscribe = (cb: () => void): (() => void) => {
  window.addEventListener('popstate', cb);
  const offView = viewStore.subscribe(cb);
  const offActive = activeTeamStore.subscribe(cb);
  return () => {
    window.removeEventListener('popstate', cb);
    offView();
    offActive();
  };
};

export interface ViewState {
  /** The current view; null for a person who has no view at all (no team, not Admin) or for nobody signed in. */
  readonly view: View | null;
  /** Every view he has: Admin first (if he is Admin), then his teams. */
  readonly views: readonly View[];
  /** Two or more views: the switcher is drawn (AC 4, 5). */
  readonly switcher: boolean;
  /** The stable string of the current view (`admin`, `team:<id>`, or `''`), for keys and effects. */
  readonly token: string;
}

const NONE: ViewState = { view: null, views: [], switcher: false, token: '' };

/** The current view. `session` is null while nobody is signed in (hooks cannot be conditional); then there is no view. */
export function useView(session: Session | null): ViewState {
  const [path] = useLocation();
  const uid: UserId | '' = session?.uid ?? '';
  const snapshot = useSyncExternalStore(
    subscribe,
    () => `${viewToken(readStamp()) ?? ''}|${(uid && viewStore.read(uid)) || ''}|${(uid && activeTeamStore.read(uid)) || ''}`,
    () => '||',
  );
  const isAdmin = session?.isAdmin ?? false;
  const teamKey = session?.teamIds.join(',') ?? '';
  return useMemo(() => {
    if (!uid) return NONE;
    const access = { isAdmin, teamIds: teamKey === '' ? [] : teamKey.split(',') };
    const [stampToken = '', storedToken = '', activeToken = ''] = snapshot.split('|');
    const stamp = parseViewToken(stampToken || null);
    const onPage = pageView(path);
    const choice: View | null = isValidView(stamp, access)
      ? stamp
      : onPage === 'admin' && isAdmin
        ? ADMIN_VIEW
        : isAdmin
          ? parseViewToken(storedToken || null)
          : null;
    const view = resolveView(access, choice, activeToken || null);
    return { view, views: availableViews(access), switcher: hasSwitcher(access), token: viewToken(view) ?? '' };
  }, [snapshot, path, isAdmin, teamKey, uid]);
}

/**
 * Keeps the device and the history in line with the current view: the open entry is stamped (Back and Forward), the choice is remembered, and a
 * team view makes its team the active one. A stale stored view is replaced by the current one here, so it is not kept as current (AC 10).
 */
export function useViewSync(session: Session | null): void {
  const { view, token } = useView(session);
  const [path] = useLocation();
  const uid = session?.uid;
  const teamId: TeamId | null = view?.kind === 'team' ? view.teamId : null;
  useEffect(() => {
    if (!uid || !view) return;
    stampEntry(token);
    viewStore.write(uid, token);
    if (teamId !== null && activeTeamStore.read(uid) !== teamId) activeTeamStore.write(uid, teamId);
    // `view` is stood for by `token`.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [uid, token, teamId, path]);
}
