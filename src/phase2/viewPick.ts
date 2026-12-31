import type { Session } from '@/core/ports';
import { ADMIN_LANDING, ADMIN_VIEW, TEAM_LANDING, teamView } from '@/core/teams';
import { applyView } from './view';

/**
 * Choosing a view (STORY-143 AC 2, 3, 9; STORY-152). Shared by the sheet of views and by "Back to Admin view" in the menu, so both do exactly the same.
 * A person who is Admin changes context with every pick, so each pick opens the start page of that context. A person who is not Admin keeps the page
 * he is on and only changes the active team (STORY-053). Picking the page that is already open replaces its entry instead of stacking a copy of it.
 * Returns whether a new page was opened (the caller then leaves focus to that page's heading).
 */
export function pickView(
  session: Session,
  to: 'admin' | string,
  now: { readonly inAdmin: boolean; readonly activeId: string | undefined },
  navigate: (path: string, o?: { readonly replace?: boolean }) => void,
): boolean {
  const go = (path: string): void => navigate(path, { replace: window.location.pathname === path });
  // The view that is already open and already on its start page: nothing changes, so nothing is navigated (a same-path replace would drop the
  // stamp of the entry). On any other page the same pick still takes him to the start page of that view (an Admin on the board opens the console).
  const same = to === 'admin' ? now.inAdmin : !now.inAdmin && to === now.activeId;
  if (same && session.isAdmin && window.location.pathname === (to === 'admin' ? ADMIN_LANDING : TEAM_LANDING)) return false;
  if (to === 'admin') {
    applyView(session.uid, ADMIN_VIEW, true);
    go(ADMIN_LANDING);
  } else if (session.isAdmin) {
    applyView(session.uid, teamView(to), true);
    go(TEAM_LANDING);
  } else {
    applyView(session.uid, teamView(to), false);
  }
  return session.isAdmin;
}
