import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { Link, useLocation } from 'wouter';
import type { ApiErrorCode, Session, TacticVisibility } from '@/core/ports';
import type { SessionState } from '@/core/session';
import { cleanLine, toTacticContent } from '@/core/teams';
import { teamsConfig } from '@/core/teams/config';
import { sessionPendingStore } from '@/adapters/pendingStore';
import { useOnline } from '@/features/shell/useOnline';
import { tp, type Phase2Key } from '@/i18n/phase2';
import { useActiveTeam } from '../data';
import { useAccount, useServices } from '../session';
import { Modal } from '../ui/Modal';
import { fmtDate } from './format';
import { usePrefs } from './prefs';
import { Thumb } from './Thumb';

interface Props {
  readonly saveRequest: number;
  readonly getSession: () => SessionState;
  readonly onSaved: (fingerprint: string) => void;
}

interface Done {
  readonly id: string;
  readonly teamName: string;
}

/**
 * Save from the board (STORY-057, STORY-041). Pressing Save writes a `save` intent (the board's gate does) and asks this component to act:
 * a guest is sent to the login dialog over the unchanged board, and when login succeeds the dialog opens with the recording intact (the
 * board stays mounted on `/` and `/login`); a person with no team is told why Save is unavailable and nothing is lost; everyone else gets
 * the dialog. Nothing is saved or sent before the person presses Save in the dialog.
 */
export function SaveFlow({ saveRequest, getSession, onSaved }: Props) {
  const { state } = useAccount();
  const [path, navigate] = useLocation();
  const [want, setWant] = useState(() => sessionPendingStore().read()?.kind === 'save');
  const [open, setOpen] = useState(false);
  const [done, setDone] = useState<Done | null>(null);
  const sawLogin = useRef(false);

  useEffect(() => {
    if (saveRequest > 0) {
      sawLogin.current = false;
      setWant(true);
    }
  }, [saveRequest]);

  useEffect(() => {
    if (!want || state.status === 'loading') return;
    if (state.status === 'out') {
      if (path === '/login') sawLogin.current = true;
      else if (path === '/') {
        if (sawLogin.current) setWant(false); // the login dialog was closed: the board is as it was, nothing more to do
        else navigate('/login');
      }
      return;
    }
    if (path === '/') {
      setWant(false);
      sessionPendingStore().clear();
      setOpen(true);
    }
  }, [want, state, path, navigate]);

  // Leaving the board closes whatever was open (the board is not on screen any more).
  useEffect(() => {
    if (path !== '/') setOpen(false);
  }, [path]);

  return (
    <>
      {open && state.status === 'in' ? (
        <SaveDialog
          session={state.session}
          getSession={getSession}
          onClose={() => setOpen(false)}
          onSaved={(d, fingerprint) => {
            onSaved(fingerprint);
            setOpen(false);
            setDone(d);
          }}
        />
      ) : null}
      {done && path === '/' ? (
        <p className="p2-snack" role="status" data-testid="save-done">
          <span>{tp('save.done', { team: done.teamName })}</span>
          <Link href={`/tactics/${done.id}`} className="btn" data-testid="save-view">{tp('save.view')}</Link>
          <button type="button" className="btn" onClick={() => setDone(null)}>{tp('save.dismiss')}</button>
        </p>
      ) : null}
    </>
  );
}

const ERR: Partial<Record<ApiErrorCode, Phase2Key>> = {
  quota: 'save.err.quota',
  forbidden: 'save.err.gone',
  not_found: 'save.err.gone',
  revoked: 'save.err.gone',
};

function SaveDialog({ session, getSession, onClose, onSaved }: {
  readonly session: Session;
  readonly getSession: () => SessionState;
  readonly onClose: () => void;
  readonly onSaved: (d: Done, fingerprint: string) => void;
}) {
  const { tactics } = useServices();
  const online = useOnline();
  const { settings } = usePrefs();
  const { teams, active } = useActiveTeam(session);
  const ids = { title: useId(), name: useId(), err: useId(), team: useId(), vis: useId() };
  const board = useMemo(() => getSession(), [getSession]);
  const mapped = useMemo(() => toTacticContent(board), [board]);
  const [name, setName] = useState(() => tp('save.defaultName', { date: fmtDate(Date.now()) }));
  const [touched, setTouched] = useState(false);
  const [teamSel, setTeamSel] = useState<string | null>(null);
  const [visibility, setVisibility] = useState<TacticVisibility>('private');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<Phase2Key | null>(null);
  const inFlight = useRef(false);

  const nothing = mapped === null;
  useEffect(() => {
    if (nothing) onClose();
  }, [nothing, onClose]);
  if (!mapped) return null;

  // Not in a team (or only the Admin role): Save is unavailable, the board is untouched.
  if (teams && teams.length === 0) {
    return (
      <Modal titleId={ids.title} onClose={onClose} testId="save-no-team">
        <h2 id={ids.title}>{tp('save.noTeam.title')}</h2>
        <p>{session.isAdmin ? tp('noaccess.body') : tp('teams.empty.body')}</p>
        <div className="row-end">
          <button type="button" className="btn primary" data-autofocus onClick={onClose} data-testid="save-no-team-close">{tp('save.noTeam.close')}</button>
        </div>
      </Modal>
    );
  }
  if (!teams || !active) {
    return (
      <Modal titleId={ids.title} onClose={onClose} testId="save-dialog">
        <h2 id={ids.title}>{tp('save.title')}</h2>
        <p role="status">{tp('page.loading')}</p>
      </Modal>
    );
  }

  const teamId = teamSel && teams.some((t) => t.id === teamSel) ? teamSel : active.id;
  const team = teams.find((t) => t.id === teamId) ?? active;
  const title = cleanLine(name);
  const valid = title.length >= 1 && title.length <= teamsConfig.tacticTitleMax;
  const showName = touched && !valid;

  const submit = async (): Promise<void> => {
    setTouched(true);
    if (!valid || inFlight.current) return; // a second press while one is on its way creates nothing
    if (!online) return void setError('save.err.offline');
    inFlight.current = true;
    setBusy(true);
    setError(null);
    const r = await tactics.saveTactic(teamId, { title, tags: [], visibility, content: mapped.content });
    inFlight.current = false;
    setBusy(false);
    if (!r.ok) return void setError(ERR[r.error.code] ?? 'save.err.generic');
    onSaved({ id: r.value.id, teamName: team.name }, JSON.stringify(board.rec));
  };

  return (
    <Modal titleId={ids.title} onClose={busy ? () => undefined : onClose} testId="save-dialog">
      <h2 id={ids.title}>{tp('save.title')}</h2>
      <form
        className="p2-form"
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          void submit();
        }}
      >
        <div className="p2-field">
          <label htmlFor={ids.name}>{tp('save.name')}</label>
          <input
            id={ids.name} value={name} maxLength={teamsConfig.tacticTitleMax} autoComplete="off" required data-autofocus data-testid="save-name"
            aria-invalid={showName} aria-describedby={showName ? ids.err : undefined}
            onChange={(e) => setName(e.target.value)} onBlur={() => setTouched(true)}
          />
          <small data-testid="save-name-counter">{tp('save.name.counter', { used: name.length, max: teamsConfig.tacticTitleMax })}</small>
          <small id={ids.err} role={showName ? 'alert' : undefined} data-testid="save-name-error">{showName ? tp('save.name.required') : ''}</small>
        </div>

        <div className="p2-field">
          <label htmlFor={ids.team}>{tp('save.team')}</label>
          {teams.length > 1 ? (
            <select id={ids.team} value={teamId} onChange={(e) => setTeamSel(e.target.value)} data-testid="save-team">
              {teams.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
            </select>
          ) : (
            <p id={ids.team} data-testid="save-team">{team.name}</p>
          )}
        </div>

        <fieldset className="p2-radios" aria-labelledby={ids.vis}>
          <legend id={ids.vis}>{tp('save.vis')}</legend>
          <label className="p2-radio">
            <input type="radio" name="visibility" checked={visibility === 'private'} onChange={() => setVisibility('private')} data-testid="save-vis-private" />
            <span><strong>{tp('save.vis.private')}</strong><small>{tp('save.vis.private.desc')}</small></span>
          </label>
          <label className="p2-radio">
            <input type="radio" name="visibility" checked={visibility === 'team'} onChange={() => setVisibility('team')} data-testid="save-vis-team" />
            <span><strong>{tp('save.vis.team')}</strong><small>{tp('save.vis.team.desc', { team: team.name })}</small></span>
          </label>
        </fieldset>

        {mapped.numberless > 0 ? <p className="note" role="status" data-testid="save-numberless">{tp('save.numberless', { count: mapped.numberless })}</p> : null}

        <div className="p2-preview">
          <small>{tp('save.preview')}</small>
          <Thumb content={mapped.content} theme={settings.theme} label={tp('lib.thumb.alt', { title: title || tp('save.title') })} />
        </div>

        <p role="alert" className="p2-warn" data-testid="save-error">{error ? tp(error) : ''}</p>
        <div className="row-end">
          <button type="button" className="btn" onClick={onClose} disabled={busy} data-testid="save-cancel">{tp('dialog.cancel')}</button>
          <button type="submit" className="btn primary" disabled={busy} aria-busy={busy} data-testid="save-submit">{busy ? tp('dialog.working') : tp('save.submit')}</button>
        </div>
      </form>
    </Modal>
  );
}
