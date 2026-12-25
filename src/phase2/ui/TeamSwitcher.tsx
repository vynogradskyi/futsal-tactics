import { useId, useRef, useState } from 'react';
import { Link, useLocation } from 'wouter';
import type { Session } from '@/core/ports';
import { ADMIN_LANDING, ADMIN_VIEW, TEAM_LANDING, chipName, roleIn, teamView } from '@/core/teams';
import { teamsConfig } from '@/core/teams/config';
import { tp } from '@/i18n/phase2';
import { useActiveTeam } from '../data';
import { applyView, useView } from '../view';
import { Modal } from './Modal';

/**
 * The view chip of the top bar and its sheet (DS 8.9, STORY-053, STORY-143). Drawn only when the person has two or more views: his teams, and
 * for an Admin the Admin view as one more. The chip names the current view (the team name up to 24 characters, then an ellipsis; the full
 * name is in the accessible name), the sheet lists the views with his role in each as words, the choice is remembered for this account on
 * this device, and an Admin has the way back to the Admin view in it. A person with one view sees nothing.
 */
export function TeamSwitcher({ session }: { readonly session: Session }) {
  const { teams, active } = useActiveTeam(session, true);
  const { view, switcher } = useView(session);
  const [, navigate] = useLocation();
  const [open, setOpen] = useState(false);
  const chip = useRef<HTMLButtonElement>(null);
  /** The switch went to a new page: focus belongs to its heading, not back to a chip that is gone (AC 11). */
  const moved = useRef(false);
  const titleId = useId();
  if (!teams) return null;
  const inAdmin = view?.kind === 'admin';
  // Teams are loaded but there is nothing to switch: an invisible marker says "settled", so a test (or a script) can tell "no chip" from "not loaded yet".
  if (!switcher || !view || (!inAdmin && !active)) return <span hidden data-testid="teams-settled" />;
  const roleWord = (t: (typeof teams)[number]): string => (roleIn(session, t) === 'teamAdmin' ? tp('role.teamAdmin') : tp('role.player'));
  const currentName = inAdmin ? tp('view.admin') : active!.name;
  // A person who is Admin changes context with every pick, so each pick opens the start page of that context. A person who is not Admin keeps
  // the page he is on and only changes the active team, as before (STORY-053).
  // Picking the page that is already open replaces its entry instead of stacking a copy of it.
  const go = (path: string): void => navigate(path, { replace: window.location.pathname === path });
  const pick = (to: 'admin' | string): void => {
    // The view that is already open and already on its start page: nothing changes, so nothing is navigated (a same-path replace would drop the
    // stamp of the entry). On any other page the same pick still takes him to the start page of that view (an Admin on the board opens the console).
    const same = to === 'admin' ? inAdmin : !inAdmin && to === active?.id;
    if (same && session.isAdmin && window.location.pathname === (to === 'admin' ? ADMIN_LANDING : TEAM_LANDING)) {
      moved.current = false;
      setOpen(false);
      return;
    }
    moved.current = session.isAdmin;
    if (to === 'admin') {
      applyView(session.uid, ADMIN_VIEW, true);
      go(ADMIN_LANDING);
    } else if (session.isAdmin) {
      applyView(session.uid, teamView(to), true);
      go(TEAM_LANDING);
    } else {
      applyView(session.uid, teamView(to), false);
    }
    setOpen(false);
  };
  return (
    <>
      <button
        ref={chip}
        type="button"
        className="btn p2-chip"
        aria-label={session.isAdmin ? tp('view.open', { name: currentName }) : tp('teams.switch.open', { name: currentName })}
        aria-haspopup="dialog"
        onClick={() => {
          moved.current = false;
          setOpen(true);
        }}
        data-testid="team-chip"
      >
        <span aria-hidden="true">{chipName(currentName)} ▾</span>
      </button>
      {open ? (
        <Modal titleId={titleId} onClose={() => setOpen(false)} testId="team-switcher" returnFocus={() =>
            // The new page's heading takes focus itself when it appears; if it is not there yet, focus is left where it is and never dropped on the account control.
            moved.current ? document.querySelector<HTMLElement>('h1') ?? document.body : chip.current}>
          <div className="settings-head">
            <h2 id={titleId}>{session.isAdmin ? tp('view.title') : tp('teams.switch.title')}</h2>
            <button type="button" className="icon-btn" aria-label={tp('teams.switch.close')} onClick={() => setOpen(false)} data-testid="team-switcher-close">
              <span aria-hidden="true">×</span>
            </button>
          </div>
          <ul className="p2-list" role="radiogroup" aria-labelledby={titleId}>
            {session.isAdmin ? (
              <li>
                <button
                  type="button"
                  role="radio"
                  aria-checked={inAdmin}
                  className={`p2-card p2-row${inAdmin ? ' on' : ''}`}
                  data-autofocus={inAdmin ? true : undefined}
                  data-testid="switch-admin"
                  onClick={() => pick('admin')}
                >
                  <strong>{tp('view.admin')}</strong>
                  <span>
                    {tp('view.admin.note')}
                    {inAdmin ? ` · ${tp('teams.switch.current')}` : ''}
                  </span>
                </button>
              </li>
            ) : null}
            {teams.map((t) => {
              const current = !inAdmin && t.id === active?.id;
              return (
                <li key={t.id}>
                  <button
                    type="button"
                    role="radio"
                    aria-checked={current}
                    className={`p2-card p2-row${current ? ' on' : ''}`}
                    data-autofocus={current ? true : undefined}
                    data-testid={`switch-${t.id}`}
                    onClick={() => pick(t.id)}
                  >
                    <strong>{t.name}</strong>
                    <span>
                      {roleWord(t)}
                      {current ? ` · ${tp('teams.switch.current')}` : ''}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
          <p className="note" data-testid="team-switcher-count">{tp('teams.switch.count', { count: teams.length, max: teamsConfig.maxTeamsPerUser })}</p>
          <div className="p2-switch-links">
            {!inAdmin && active ? (
              <Link href={`/teams/${active.id}`} className="btn" onClick={() => setOpen(false)} data-testid="switch-manage">{tp('teams.switch.manage')}</Link>
            ) : null}
            {session.isAdmin && !inAdmin ? (
              <button type="button" className="btn" onClick={() => pick('admin')} data-testid="switch-back-admin">{tp('view.back')}</button>
            ) : null}
          </div>
        </Modal>
      ) : null}
    </>
  );
}
