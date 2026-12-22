import { useEffect, useId, useState } from 'react';
import type { DevTools, TeamId, TeamRole } from '@/core/ports';
import { tp } from '@/i18n/phase2';

/** The persona picker of the fake build, clearly labelled as local test login. It signs in through the same port as the real widget. */
export function DevLogin({ dev, busy, onPick }: { readonly dev: DevTools; readonly busy: boolean; readonly onPick: (personaId: string) => void }) {
  const titleId = useId();
  return (
    <section aria-labelledby={titleId} className="p2-dev" data-testid="dev-login">
      <h3 id={titleId}>{tp('dev.title')}</h3>
      <p className="note">{tp('dev.note')}</p>
      <ul className="p2-persona-list">
        {dev.personas().map((p) => (
          <li key={p.id}>
            <button type="button" className="btn" disabled={busy} data-testid={`persona-${p.id}`} onClick={() => onPick(p.id)}>
              {tp('dev.persona', { name: p.displayName, kind: p.kind })}
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** Makes an invitation link as one of the synthetic people (the real link maker is the team screen, slice 6). Fake builds only. */
export function DevInvite({ dev }: { readonly dev: DevTools }) {
  const ids = { as: useId(), team: useId(), role: useId() };
  const [teams, setTeams] = useState<readonly { id: TeamId; name: string }[]>([]);
  const [as, setAs] = useState('coachA');
  const [team, setTeam] = useState('');
  const [role, setRole] = useState<TeamRole>('player');
  const [link, setLink] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    void dev.teams().then((list) => {
      setTeams(list);
      setTeam((cur) => cur || list[0]?.id || '');
    });
  }, [dev]);
  const makers = dev.personas().filter((p) => p.kind === 'admin' || p.kind === 'teamAdmin');
  return (
    <details className="p2-dev">
      <summary data-testid="dev-tools">{tp('dev.tools')}</summary>
      <h3>{tp('dev.invite.title')}</h3>
      <div className="p2-field">
        <label htmlFor={ids.as}>{tp('dev.invite.as')}</label>
        <select id={ids.as} value={as} onChange={(e) => setAs(e.target.value)} data-testid="dev-invite-as">
          {makers.map((p) => (
            <option key={p.id} value={p.id}>{p.displayName}</option>
          ))}
        </select>
      </div>
      <div className="p2-field">
        <label htmlFor={ids.team}>{tp('dev.invite.team')}</label>
        <select id={ids.team} value={team} onChange={(e) => setTeam(e.target.value)} data-testid="dev-invite-team">
          {teams.map((x) => (
            <option key={x.id} value={x.id}>{x.name}</option>
          ))}
        </select>
      </div>
      <div className="p2-field">
        <label htmlFor={ids.role}>{tp('dev.invite.role')}</label>
        <select id={ids.role} value={role} onChange={(e) => setRole(e.target.value as TeamRole)} data-testid="dev-invite-role">
          <option value="player">{tp('role.player')}</option>
          <option value="teamAdmin">{tp('role.teamAdmin')}</option>
        </select>
      </div>
      <button
        type="button"
        className="btn"
        data-testid="dev-invite-create"
        onClick={() => {
          setFailed(false);
          setLink(null);
          void dev.createInvitationLink(as, team, role).then((r) => (r.ok ? setLink(r.value) : setFailed(true)));
        }}
      >
        {tp('dev.invite.create')}
      </button>
      {failed ? <p role="alert">{tp('dev.invite.failed')}</p> : null}
      {link ? (
        <p>
          {tp('dev.invite.result')}: <a href={link} data-testid="dev-invite-link">{link}</a>
        </p>
      ) : null}
    </details>
  );
}
