import { useEffect, useId, useRef, useState } from 'react';
import { Link, useLocation } from 'wouter';
import type { Session } from '@/core/ports';
import { myRoles, roleIn } from '@/core/teams';
import { sessionPendingStore } from '@/adapters/pendingStore';
import { UNREVIEWED, t, useLocale, type Locale } from '@/i18n';
import { tp } from '@/i18n/phase2';
import { chooseLanguage } from '@/features/settings/language';
import { deletePhase } from '../accountDelete';
import { useMyTeams } from '../data';
import { useAccount } from '../session';
import { DeleteAccountDialog } from '../ui/DeleteAccountDialog';
import { Icon } from '../ui/Icon';
import { PageFrame } from '../ui/PageFrame';

const NAME_MAX = 30;
export const ROLE_KEY = { admin: 'role.admin', teamAdmin: 'role.teamAdmin', player: 'role.player' } as const;

export function NotFound() {
  return (
    <PageFrame title={tp('notfound.title')} testId="not-found">
      <section className="p2-empty">
        <Icon name="compass" size={40} className="p2-empty-icon" />
        <p>{tp('notfound.body')}</p>
      </section>
    </PageFrame>
  );
}

/** A page only a signed-in person may see: a guest is sent to the login screen and returns here afterwards. Nothing of the page is built before. */
export function Protected({ children, title }: { readonly children: (session: Session) => React.ReactNode; readonly title: string }) {
  const { state, expired } = useAccount();
  const [path, navigate] = useLocation();
  // A session that ended on its own (STORY-042) is not "never signed in": no silent redirect, the banner explains and the screen stays.
  const out = state.status === 'out' && !expired;
  useEffect(() => {
    if (!out) return;
    if (deletePhase() !== null) {
      navigate('/', { replace: true }); // the account was just deleted: back to the board, no login intent
      return;
    }
    sessionPendingStore().write({ kind: 'login', returnTo: path });
    navigate('/login', { replace: true });
  }, [out, path, navigate]);
  if (state.status !== 'in') {
    return (
      <PageFrame title={title}>
        <p role="status">{state.status === 'out' && expired ? tp('session.expired.page') : tp('session.checking')}</p>
      </PageFrame>
    );
  }
  return <>{children(state.session)}</>;
}

export function TeamsPage({ session }: { readonly session: Session }) {
  const { mine, error } = useMyTeams(session);
  return (
    <PageFrame title={tp('teams.title')} testId="teams-page">
      {error ? (
        <div role="alert" data-testid="teams-error">
          <p>{tp('page.error')}</p>
          <button type="button" className="btn" onClick={() => window.location.reload()}>{tp('page.retry')}</button>
        </div>
      ) : null}
      {!mine ? (
        <p role="status">{tp('page.loading')}</p>
      ) : mine.length === 0 ? (
        <section data-testid="no-team" className="p2-empty">
          <Icon name="team" size={40} className="p2-empty-icon" />
          <h2>{tp('teams.empty.title')}</h2>
          <p>{session.isAdmin ? tp('teams.empty.admin') : tp('teams.empty.body')}</p>
          {session.isAdmin ? (
            <Link href="/admin" className="btn primary">{tp('teams.openAdmin')}</Link>
          ) : (
            <Link href="/" className="btn primary" data-testid="no-team-board">{tp('page.back')}</Link>
          )}
        </section>
      ) : (
        <>
          <p>{tp('teams.count', { count: mine.length })}</p>
          <ul className="p2-list">
            {mine.map((team) => (
              <li key={team.id}>
                <Link href={`/teams/${team.id}`} className="p2-card" data-testid={`team-${team.id}`}>
                  <strong>{team.name}</strong>
                  <span>{tp('teams.role', { role: tp(ROLE_KEY[roleIn(session, team) ?? 'player']) })}</span>
                </Link>
              </li>
            ))}
          </ul>
        </>
      )}
    </PageFrame>
  );
}

const codePoints = (s: string): number => Array.from(s).length;

export function ProfilePage({ session }: { readonly session: Session }) {
  const { services, signOut } = useAccount();
  const [, navigate] = useLocation();
  const { mine } = useMyTeams(session);
  const ids = { name: useId(), lang: useId(), help: useId() };
  const savedName = session.profile.displayName;
  const savedLang = session.profile.language ?? 'en';
  const [name, setName] = useState(savedName);
  // The language is the viewer's own setting (STORY-142): the field shows and changes the language of this device at once, with no round trip;
  // Save sends it to the profile only when the person changed it here.
  const active = useLocale();
  // What was picked here; it is what Save sends, even when the language chunk has not finished loading yet.
  const [picked, setPicked] = useState<Locale | null>(null);
  const lang = picked ?? active;
  const [langFailed, setLangFailed] = useState(false);
  const [note, setNote] = useState<'saved' | 'failed' | null>(null);
  const used = codePoints(name.trim());
  const valid = used >= 1 && used <= NAME_MAX;
  const changed = name.trim() !== savedName || (picked !== null && picked !== savedLang);
  const roles = myRoles(session, mine ?? []);
  const [deleting, setDeleting] = useState(false);
  const opener = useRef<HTMLButtonElement>(null);

  return (
    <PageFrame title={tp('profile.title')} testId="profile-page">
      <form
        className="p2-form"
        onSubmit={(e) => {
          e.preventDefault();
          setNote(null);
          void services.auth
            .updateProfile({ ...(name.trim() !== savedName ? { displayName: name.trim() } : {}), ...(picked !== null && picked !== savedLang ? { language: picked } : {}) })
            .then((r) => setNote(r.ok ? 'saved' : 'failed'));
        }}
      >
        <div className="p2-field">
          <label htmlFor={ids.name}>{tp('profile.name')}</label>
          <input id={ids.name} value={name} onChange={(e) => (setName(e.target.value), setNote(null))} aria-describedby={ids.help} aria-invalid={!valid} autoComplete="off" data-testid="profile-name" />
          <small id={ids.help}>
            {tp('profile.name.help')} <span data-testid="profile-name-counter">{tp('profile.name.counter', { used, max: NAME_MAX })}</span>
          </small>
        </div>
        <div className="p2-field">
          <label htmlFor={ids.lang}>{tp('profile.language')}</label>
          <select id={ids.lang} value={lang} onChange={(e) => {
              const next = e.target.value as Locale;
              setNote(null);
              setPicked(next);
              void chooseLanguage(next).then((ok) => {
                setLangFailed(!ok);
                if (!ok) setPicked(null);
              });
            }} data-testid="profile-language">
            <option value="en">{tp('profile.language.en')}</option>
            <option value="ru">{tp('profile.language.ru')}</option>
            <option value="uk">{tp('profile.language.uk')}</option>
          </select>
          <small>{langFailed ? t('settings.language.failed') : tp('profile.language.note')}</small>
          {UNREVIEWED.includes(active) ? <small data-testid="profile-unreviewed">{t('settings.language.unreviewed')}</small> : null}
        </div>
        <button type="submit" className="btn primary" disabled={!changed || !valid} data-testid="profile-save">{tp('profile.save')}</button>
        <p role="status" data-testid="profile-note">{note === 'saved' ? tp('profile.saved') : note === 'failed' ? tp('profile.saveFailed') : ''}</p>
      </form>

      <section aria-labelledby="p2-roles">
        <h2 id="p2-roles">{tp('profile.roles')}</h2>
        {roles.length === 0 ? (
          <p>{tp('profile.roles.none')}</p>
        ) : (
          <ul className="p2-pills" data-testid="profile-roles">
            {roles.map((r) => (
              <li key={r}>{tp(ROLE_KEY[r])}</li>
            ))}
          </ul>
        )}
      </section>

      <section aria-labelledby="p2-teams">
        <h2 id="p2-teams">{tp('profile.teams')}</h2>
        {mine && mine.length === 0 ? <p data-testid="profile-no-team">{tp('profile.teams.none')}</p> : null}
        <ul className="p2-list" data-testid="profile-teams">
          {(mine ?? []).map((team) => (
            <li key={team.id}>
              <Link href={`/teams/${team.id}`} className="p2-card">
                <strong>{team.name}</strong>
                <span>{tp('teams.role', { role: tp(ROLE_KEY[roleIn(session, team) ?? 'player']) })}</span>
              </Link>
            </li>
          ))}
        </ul>
      </section>

      <button
        type="button"
        className="btn"
        data-testid="profile-logout"
        onClick={() => void signOut().then(() => navigate('/', { replace: true }))}
      >
        {tp('profile.logout')}
      </button>
      <p>
        <Link href="/privacy" className="p2-link" data-testid="profile-privacy">{tp('privacy.ui.link')}</Link>
      </p>
      <section aria-labelledby="p2-danger">
        <h2 id="p2-danger">{tp('account.delete.section')}</h2>
        <button ref={opener} type="button" className="btn danger-outline" data-testid="delete-account-open" onClick={() => setDeleting(true)}>
          {tp('account.delete.open')}
        </button>
      </section>
      {deleting ? <DeleteAccountDialog onClose={() => setDeleting(false)} returnFocus={() => opener.current} /> : null}
    </PageFrame>
  );
}
