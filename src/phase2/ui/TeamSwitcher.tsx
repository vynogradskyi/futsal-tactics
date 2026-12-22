import { useId, useState } from 'react';
import { Link } from 'wouter';
import type { Session } from '@/core/ports';
import { chipName, roleIn } from '@/core/teams';
import { teamsConfig } from '@/core/teams/config';
import { tp } from '@/i18n/phase2';
import { useActiveTeam } from '../data';
import { Modal } from './Modal';

/**
 * The team chip of the top bar and its sheet (DS 8.9, STORY-053). Drawn only for a person in two or more teams: the chip names the active
 * team (24 characters, then an ellipsis; the full name is in the accessible name), the sheet lists his teams with his role in each as words,
 * and the choice is remembered for this account. An Admin who is also in teams gets one more entry, the Admin console: a separate context.
 */
export function TeamSwitcher({ session }: { readonly session: Session }) {
  const { teams, active, setActive } = useActiveTeam(session);
  const [open, setOpen] = useState(false);
  const titleId = useId();
  if (!teams) return null;
  // Teams are loaded but there is nothing to switch: an invisible marker says "settled", so a test (or a script) can tell "no chip" from "not loaded yet".
  if (teams.length < 2 || !active) return <span hidden data-testid="teams-settled" />;
  const roleWord = (t: (typeof teams)[number]): string => (roleIn(session, t) === 'teamAdmin' ? tp('role.teamAdmin') : tp('role.player'));
  return (
    <>
      <button type="button" className="btn p2-chip" aria-label={tp('teams.switch.open', { name: active.name })} aria-haspopup="dialog" onClick={() => setOpen(true)} data-testid="team-chip">
        <span aria-hidden="true">{chipName(active.name)} ▾</span>
      </button>
      {open ? (
        <Modal titleId={titleId} onClose={() => setOpen(false)} testId="team-switcher">
          <div className="settings-head">
            <h2 id={titleId}>{tp('teams.switch.title')}</h2>
            <button type="button" className="icon-btn" aria-label={tp('teams.switch.close')} onClick={() => setOpen(false)} data-testid="team-switcher-close">
              <span aria-hidden="true">×</span>
            </button>
          </div>
          <ul className="p2-list" role="radiogroup" aria-labelledby={titleId}>
            {teams.map((t) => (
              <li key={t.id}>
                <button
                  type="button"
                  role="radio"
                  aria-checked={t.id === active.id}
                  className={`p2-card p2-row${t.id === active.id ? ' on' : ''}`}
                  data-autofocus={t.id === active.id ? true : undefined}
                  data-testid={`switch-${t.id}`}
                  onClick={() => {
                    setActive(t.id);
                    setOpen(false);
                  }}
                >
                  <strong>{t.name}</strong>
                  <span>
                    {roleWord(t)}
                    {t.id === active.id ? ` · ${tp('teams.switch.current')}` : ''}
                  </span>
                </button>
              </li>
            ))}
          </ul>
          <p className="note" data-testid="team-switcher-count">{tp('teams.switch.count', { count: teams.length, max: teamsConfig.maxTeamsPerUser })}</p>
          <div className="p2-switch-links">
            <Link href={`/teams/${active.id}`} className="btn" onClick={() => setOpen(false)} data-testid="switch-manage">{tp('teams.switch.manage')}</Link>
            {session.isAdmin ? (
              <Link href="/admin" className="btn" onClick={() => setOpen(false)} data-testid="switch-admin">{tp('teams.switch.admin')}</Link>
            ) : null}
          </div>
        </Modal>
      ) : null}
    </>
  );
}
