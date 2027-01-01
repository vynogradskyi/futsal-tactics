import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { Link, useLocation } from 'wouter';
import type { ApiErrorCode, Session, TacticVisibility } from '@/core/ports';
import type { SessionState } from '@/core/session';
import { recFingerprint } from '@/core/recording';
import { cleanLine, createRequestKey, isPlainText, toTacticContent } from '@/core/teams';
import { teamsConfig } from '@/core/teams/config';
import { sessionPendingStore } from '@/adapters/pendingStore';
import { savedMarker, type SavedRef } from '@/adapters/savedMarker';
import { useOnline } from '@/features/shell/useOnline';
import { tp, type Phase2Key } from '@/i18n/phase2';
import { useActiveTeam } from '../data';
import { webRand } from '../requestKey';
import { useAccount, useServices } from '../session';
import { ConfirmDialog } from '../ui/ConfirmDialog';
import { FormDialog } from '../ui/FormDialog';
import { Modal } from '../ui/Modal';
import { TagEditor } from '../ui/TagEditor';
import { fmtDate } from './format';
import { usePrefs } from './prefs';
import { Thumb } from './Thumb';

interface Props {
  readonly saveRequest: number;
  readonly getSession: () => SessionState;
  readonly onSaved: (fingerprint: string, ref: SavedRef) => void;
}

/** What a pending Save should do now (pure, so every edge is tested). */
export type SaveStep = 'wait' | 'markLogin' | 'login' | 'cancel' | 'open';

/**
 * The decision of the Save flow for one state of the world. Waiting while the account loads; a guest is sent to the login dialog, and
 * closing that dialog ends the request; a signed-in person gets the dialog on the board. Anywhere else than the board and the login
 * dialog (the person went to another page before the answer came) the request is over: nothing opens late over another page.
 */
export function saveStep(i: { readonly status: 'loading' | 'out' | 'in'; readonly path: string; readonly sawLogin: boolean }): SaveStep {
  if (i.status === 'loading') return 'wait';
  if (i.path !== '/' && i.path !== '/login') return 'cancel';
  if (i.status === 'out') {
    if (i.path === '/login') return 'markLogin';
    return i.sawLogin ? 'cancel' : 'login';
  }
  return i.path === '/' ? 'open' : 'wait';
}

interface Done {
  readonly id: string;
  readonly teamId: string;
  readonly teamName: string;
}

/**
 * Save from the board (STORY-057, STORY-041). Pressing Save writes a `save` intent (the board's gate does) and asks this component to act:
 * a guest is sent to the login dialog over the unchanged board, and when login succeeds the dialog opens with the recording intact (the
 * board stays mounted on `/` and `/login`); a person with no team is told why Save is unavailable and nothing is lost; everyone else gets
 * the dialog. Nothing is saved or sent before the person presses Save in the dialog.
 */
export function SaveFlow({ saveRequest, getSession, onSaved }: Props) {
  const { state, expired } = useAccount();
  const [path, navigate] = useLocation();
  const [want, setWant] = useState(() => sessionPendingStore().read()?.kind === 'save');
  const [open, setOpen] = useState(false);
  const [again, setAgain] = useState(false);
  const [done, setDone] = useState<Done | null>(null);
  const sawLogin = useRef(false);
  /** After an expiry in the middle of a Save: wait for the person to press Sign in instead of opening the login screen for him. */
  const holdForSignIn = useRef(false);

  useEffect(() => {
    if (saveRequest > 0) {
      sawLogin.current = false;
      holdForSignIn.current = false; // he pressed Save himself: that is the request now
      setWant(true);
    }
  }, [saveRequest]);

  useEffect(() => {
    if (!want) return;
    // An expired session counts as signed out for a Save: it goes to the login dialog and resumes afterwards (STORY-042).
    const step = saveStep({ status: expired && state.status === 'in' ? 'out' : state.status, path, sawLogin: sawLogin.current });
    if (step === 'markLogin') {
      sawLogin.current = true;
      holdForSignIn.current = false;
    } else if (step === 'login') {
      if (!holdForSignIn.current) navigate('/login'); // after an expiry mid-Save the person presses Sign in himself
    }
    else if (step === 'cancel') {
      setWant(false);
      sessionPendingStore().clear();
    } else if (step === 'open') {
      setWant(false);
      sessionPendingStore().clear();
      // The recording on the board is the one that was saved: ask before making a second copy of it.
      const rec = getSession().rec;
      if (rec && savedMarker.read() === recFingerprint(rec)) setAgain(true);
      else setOpen(true);
    }
  }, [want, state.status, expired, path, navigate, getSession]);

  // Leaving the board closes whatever was open (the board is not on screen any more).
  useEffect(() => {
    if (path !== '/') {
      setOpen(false);
      setAgain(false);
    }
  }, [path]);

  // The session ended while a Save dialog was open (STORY-042): its teams and everything it shows are gone, so it closes, but the Save is not lost. It
  // waits for the person to sign in (the banner's Sign in button keeps the `save` intent) and resumes after the login. Nothing opens by itself.
  useEffect(() => {
    if (!expired || !(open || again)) return;
    setOpen(false);
    setAgain(false);
    sessionPendingStore().write({ kind: 'save', returnTo: '/' });
    holdForSignIn.current = true;
    sawLogin.current = false;
    setWant(true);
  }, [expired, open, again]);

  return (
    <>
      {again && state.status === 'in' && !expired ? (
        <ConfirmDialog
          title={tp('save.again.title')} confirmLabel={tp('save.again.yes')} testId="save-again" onClose={() => setAgain(false)}
          onConfirm={async () => {
            setAgain(false);
            setOpen(true);
            return null;
          }}
        >
          <p>{tp('save.again.body')}</p>
        </ConfirmDialog>
      ) : null}
      {open && state.status === 'in' ? (
        <SaveDialog
          session={state.session}
          getSession={getSession}
          onClose={() => setOpen(false)}

          onSaved={(d, fingerprint) => {
            onSaved(fingerprint, { tactic: d.id, team: d.teamId });
            setOpen(false);
            setDone(d);
          }}
        />
      ) : null}
      {done && path === '/' ? (
        <div className="p2-snack" data-testid="save-done">
          <p role="status">{tp('save.done', { team: done.teamName })}</p>
          <Link href={`/tactics/${done.id}`} className="btn" data-testid="save-view">{tp('save.view')}</Link>
          <button type="button" className="btn" onClick={() => setDone(null)}>{tp('save.dismiss')}</button>
        </div>
      ) : null}
    </>
  );
}

/**
 * `quota` has one code for two caps and the live server sends nothing that tells them apart (the live client's answer schema is strict, so a new field
 * is not live-compatible). A draft meets only the author's own cap (the team cap counts shared tactics); a shared save may meet either, so its
 * message names both numbers.
 */
const ERR: Partial<Record<ApiErrorCode, Phase2Key>> = {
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
  const { expired } = useAccount();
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
  const [tags, setTags] = useState<readonly string[]>([]);
  const [tagsPending, setTagsPending] = useState(false);
  const tagInput = useRef<HTMLInputElement>(null);
  const nameInput = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<Phase2Key | null>(null);
  const inFlight = useRef(false);
  // One idempotency key per Save action (STORY-141): kept across retries of the SAME content (also after a lost answer), a new one when
  // the name, team, visibility or board changed, forgotten after success and on cancel.
  const [reqKey] = useState(() => createRequestKey(webRand));
  const close = (): void => {
    reqKey.clear();
    onClose();
  };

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
  const plain = isPlainText(title);
  const valid = title.length >= 1 && title.length <= teamsConfig.tacticTitleMax && plain;
  const showName = touched && !valid;

  const submit = async (): Promise<void> => {
    setTouched(true);
    if (!valid) return void nameInput.current?.focus(); // a refused Save shows the reason at the field and moves there (the body scrolls to it, STORY-156)
    if (inFlight.current) return; // a second press while one is on its way creates nothing
    // Text left in the tag field that is not a valid tag: its message is already shown; nothing is saved without it being dealt with.
    if (tagsPending) return void tagInput.current?.focus();
    if (!online) return void setError('save.err.offline');
    inFlight.current = true;
    setBusy(true);
    setError(null);
    const r = await tactics.saveTactic(teamId, { title, tags: [...tags], visibility, content: mapped.content }, reqKey.forContent(JSON.stringify([teamId, title, tags, visibility, mapped.content])));
    inFlight.current = false;
    setBusy(false);
    if (!r.ok) {
      // `not_found` on a keyed create: the server holds a record for a team that is gone (or the team changed under us); forget the key so
      // the person can retry as a new action instead of meeting the same answer on every press.
      if (r.error.code === 'not_found') reqKey.clear();
      return void setError(r.error.code === 'quota' ? (visibility === 'private' ? 'save.err.quotaOwn' : 'save.err.quota') : (ERR[r.error.code] ?? 'save.err.generic'));
    }
    reqKey.clear();
    onSaved({ id: r.value.id, teamId: team.id, teamName: team.name }, recFingerprint(board.rec!));
  };

  return (
    <FormDialog
      titleId={ids.title} title={tp('save.title')} testId="save-dialog" cancelTestId="save-cancel" saveTestId="save-submit" errorTestId="save-error"
      error={error ? tp(error === 'save.err.gone' && expired ? 'session.expired' : error, { max: teamsConfig.maxTacticsPerAuthor, team: teamsConfig.maxTacticsPerTeam }) : null}
      busy={busy} onCancel={close} onSubmit={() => void submit()}
      // The dialog first shows a "loading" box and then this frame (another component, so another Modal instance whose opener would be the page body): name the
      // Save button of the board as the place focus returns to, as it did before the frame.
      returnFocus={() => document.querySelector<HTMLElement>('[data-testid="save-button"]')}
    >
      <div className="p2-field">
        <label htmlFor={ids.name}>{tp('save.name')}</label>
        <input
          id={ids.name} value={name} maxLength={teamsConfig.tacticTitleMax} autoComplete="off" required ref={nameInput} data-autofocus data-testid="save-name"
          aria-invalid={showName} aria-describedby={showName ? ids.err : undefined}
          onChange={(e) => setName(e.target.value)} onBlur={() => setTouched(true)}
        />
        <small data-testid="save-name-counter">{tp('save.name.counter', { used: name.length, max: teamsConfig.tacticTitleMax })}</small>
        <small id={ids.err} role={showName ? 'alert' : undefined} data-testid="save-name-error">{showName ? tp(plain ? 'save.name.required' : 'save.name.chars') : ''}</small>
      </div>

      <TagEditor tags={tags} onChange={setTags} onPending={setTagsPending} inputRef={tagInput} testId="save-tags" />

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

    </FormDialog>
  );
}
