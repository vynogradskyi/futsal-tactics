import { useEffect, useId, useRef } from 'react';
import { Link, useLocation } from 'wouter';
import type { Session, Team } from '@/core/ports';
import { roleIn } from '@/core/teams';
import { teamsConfig } from '@/core/teams/config';
import { tp } from '@/i18n/phase2';
import { menuButton } from '../menu/drawerState';
import { useViewSheet, viewSheet } from '../menu/viewSheet';
import { useActiveTeam } from '../data';
import { pickView } from '../viewPick';
import { useView } from '../view';
import { Modal } from './Modal';

/**
 * The sheet of views (DS 8.9, STORY-053, STORY-143), owned by the shell: the control that opens it is in the menu (STORY-152), which is a drawer below
 * `menuMinWidth` and gone when the sheet closes, so the sheet cannot live in it. It lists the person's views (Admin first for an Admin, then his teams)
 * with his role in each as words, remembers the choice for this account on this device, and gives an Admin the way back to the Admin view. A person with
 * one view has no sheet. This is also the one place that holds the live list of his teams open (the names the context line, the control and the
 * announcer read are the remembered ones, `knownTeams`, and cost no listener) and that says the list has arrived (`teams-settled`).
 */
export function ViewHost({ session }: { readonly session: Session }) {
  const { teams, active } = useActiveTeam(session, true);
  const { view, switcher } = useView(session);
  const [, navigate] = useLocation();
  const sheet = useViewSheet();
  /** The pick went to a new page: focus belongs to its heading, not back to a control that is gone (AC 11). */
  const moved = useRef(false);
  const titleId = useId();
  const inAdmin = view?.kind === 'admin';
  const usable = !!teams && switcher && !!view && (inAdmin || !!active);
  // The sheet can only be opened while it can be shown; a press before that is refused by the store (never kept for later).
  useEffect(() => {
    viewSheet.setReady(usable);
  }, [usable]);
  useEffect(() => () => viewSheet.setReady(false), []);
  useEffect(() => {
    if (sheet.open) moved.current = false;
  }, [sheet.open]);
  // `teams-settled`: the list has arrived, so a test (or a script) can tell "no view control" from "not loaded yet".
  const settled = teams ? <span hidden data-testid="teams-settled" /> : null;
  if (!teams || !usable || !sheet.open) return settled;
  const roleWord = (t: Team): string => (roleIn(session, t) === 'teamAdmin' ? tp('role.teamAdmin') : tp('role.player'));
  const close = (): void => viewSheet.close();
  const pick = (to: 'admin' | string): void => {
    moved.current = pickView(session, to, { inAdmin, activeId: active?.id }, navigate);
    close();
  };
  // Back to the control that opened the sheet: the menu button when the drawer was the way in (the drawer closed first), else the control in the panel
  // or the strip (rebuilt when the view changed: then the one that stands now). A pick that opened a new page leaves focus to that page's heading.
  const returnFocus = (): HTMLElement | null => {
    if (moved.current) return document.querySelector<HTMLElement>('h1') ?? document.body;
    if (sheet.from === 'drawer') return menuButton.get();
    return sheet.opener?.isConnected ? sheet.opener : document.querySelector<HTMLElement>('[data-view-control]');
  };
  return (
    <>
      {settled}
      <Modal titleId={titleId} onClose={close} testId="team-switcher" returnFocus={returnFocus}>
          <div className="settings-head">
            <h2 id={titleId}>{session.isAdmin ? tp('view.title') : tp('teams.switch.title')}</h2>
            <button type="button" className="icon-btn" aria-label={tp('teams.switch.close')} onClick={close} data-testid="team-switcher-close">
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
              <Link href={`/teams/${active.id}`} className="btn" onClick={close} data-testid="switch-manage">{tp('teams.switch.manage')}</Link>
            ) : null}
            {session.isAdmin && !inAdmin ? (
              <button type="button" className="btn" onClick={() => pick('admin')} data-testid="switch-back-admin">{tp('view.back')}</button>
            ) : null}
          </div>
        </Modal>
    </>
  );
}
