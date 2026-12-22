import { useEffect, useId, useState, useSyncExternalStore } from 'react';
import { Link, useLocation } from 'wouter';
import type { ApiErrorCode, Session, Team } from '@/core/ports';
import { myRoles, roleIn } from '@/core/teams';
import { sessionPendingStore } from '@/adapters/pendingStore';
import { tp } from '@/i18n/phase2';
import { inviteVault } from '../inviteVault';
import { useAccount, useServices, useWatch } from '../session';
import { PageFrame } from '../ui/PageFrame';

const NAME_MAX = 30;
const ROLE_KEY = { admin: 'role.admin', teamAdmin: 'role.teamAdmin', player: 'role.player' } as const;

export function NotFound() {
  return (
    <PageFrame title={tp('notfound.title')} testId="not-found">
      <p>{tp('notfound.body')}</p>
    </PageFrame>
  );
}

/** A page only a signed-in person may see: a guest is sent to the login screen and returns here afterwards. Nothing of the page is built before. */
export function Protected({ children, title }: { readonly children: (session: Session) => React.ReactNode; readonly title: string }) {
  const { state } = useAccount();
  const [path, navigate] = useLocation();
  const out = state.status === 'out';
  useEffect(() => {
    if (!out) return;
    sessionPendingStore().write({ kind: 'login', returnTo: path });
    navigate('/login', { replace: true });
  }, [out, path, navigate]);
  if (state.status !== 'in') {
    return (
      <PageFrame title={title}>
        <p role="status">{tp('session.checking')}</p>
      </PageFrame>
    );
  }
  return <>{children(state.session)}</>;
}

/** My teams, from the live list (the Admin's list holds every team, so it is cut to the ones he belongs to). */
function useMyTeams(session: Session) {
  const { teams } = useServices();
  const w = useWatch<readonly Team[]>(`teams:${session.uid}`, (d, e) => teams.watchTeams(d, e));
  return { mine: w.data?.filter((t) => session.teamIds.includes(t.id)), all: w.data, error: w.error };
}

export function TeamsPage({ session }: { readonly session: Session }) {
  const { mine, error } = useMyTeams(session);
  return (
    <PageFrame title={tp('teams.title')} testId="teams-page">
      {error ? <p role="alert">{tp('page.error')}</p> : null}
      {!mine ? (
        <p role="status">{tp('page.loading')}</p>
      ) : mine.length === 0 ? (
        <section data-testid="no-team">
          <h2>{tp('teams.empty.title')}</h2>
          <p>{session.isAdmin ? tp('teams.empty.admin') : tp('teams.empty.body')}</p>
          {session.isAdmin ? (
            <Link href="/admin" className="btn primary">{tp('teams.openAdmin')}</Link>
          ) : null}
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

export function TeamPage({ session, id }: { readonly session: Session; readonly id: string }) {
  const { all, error } = useMyTeams(session);
  const team = all?.find((x) => x.id === id);
  if (all && (!team || !session.teamIds.includes(id))) return <NotFound />;
  return (
    <PageFrame title={team?.name ?? tp('page.loading')} testId="team-page">
      {error ? <p role="alert">{tp('page.error')}</p> : null}
      {team ? (
        <>
          <p>{tp('teams.role', { role: tp(ROLE_KEY[roleIn(session, team) ?? 'player']) })}</p>
          <p>{tp('team.members', { count: team.memberCount })}</p>
          <p className="note">{tp('team.soon')}</p>
        </>
      ) : null}
    </PageFrame>
  );
}

export function AdminPage({ session }: { readonly session: Session }) {
  const { all } = useMyTeams(session);
  if (!session.isAdmin) return <NotFound />;
  return (
    <PageFrame title={tp('admin.title')} testId="admin-page">
      <ul className="p2-list">
        {(all ?? []).map((team) => (
          <li key={team.id} className="p2-card">
            <strong>{team.name}</strong>
            <span>{tp('team.members', { count: team.memberCount })}</span>
          </li>
        ))}
      </ul>
      <p className="note">{tp('admin.soon')}</p>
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
  const [lang, setLang] = useState<'en' | 'ru' | 'uk'>(savedLang);
  const [note, setNote] = useState<'saved' | 'failed' | null>(null);
  const used = codePoints(name.trim());
  const valid = used >= 1 && used <= NAME_MAX;
  const changed = name.trim() !== savedName || lang !== savedLang;
  const roles = myRoles(session, mine ?? []);

  return (
    <PageFrame title={tp('profile.title')} testId="profile-page">
      <form
        className="p2-form"
        onSubmit={(e) => {
          e.preventDefault();
          setNote(null);
          void services.auth
            .updateProfile({ ...(name.trim() !== savedName ? { displayName: name.trim() } : {}), ...(lang !== savedLang ? { language: lang } : {}) })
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
          <select id={ids.lang} value={lang} onChange={(e) => (setLang(e.target.value as 'en' | 'ru' | 'uk'), setNote(null))} data-testid="profile-language">
            <option value="en">{tp('profile.language.en')}</option>
            <option value="ru">{tp('profile.language.ru')}</option>
            <option value="uk">{tp('profile.language.uk')}</option>
          </select>
          <small>{tp('profile.language.note')}</small>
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
      <p className="note">{tp('profile.delete.note')}</p>
    </PageFrame>
  );
}

type JoinView = { readonly k: 'checking' } | { readonly k: 'ready'; readonly team: string } | { readonly k: 'unavailable' } | { readonly k: 'joinFailed'; readonly code: ApiErrorCode };

/**
 * The invitation page (DS 8.10). The token is only in memory (see `inviteVault`): a neutral check shows the team name, a guest logs in
 * first (the pending intent brings him back here), then he accepts. Every invalid link gives the one neutral "not available" page.
 */
export function JoinPage() {
  const { services, state } = useAccount();
  const [, navigate] = useLocation();
  const token = useSyncExternalStore(inviteVault.subscribe, inviteVault.get);
  const [view, setView] = useState<JoinView>({ k: 'checking' });
  useEffect(() => {
    if (token === null) return;
    setView({ k: 'checking' });
    let live = true;
    void services.auth.peekInvitation(token).then((r) => {
      if (live) setView(r.ok ? { k: 'ready', team: r.value.teamName } : { k: 'unavailable' });
    });
    return () => {
      live = false;
    };
  }, [services, token]);

  const accept = async (): Promise<void> => {
    if (token === null) return;
    const r = await services.auth.acceptInvitation(token);
    if (r.ok) {
      inviteVault.clear();
      navigate(`/teams/${r.value.teamId}`, { replace: true });
    } else setView(r.error.code === 'invitation_unavailable' ? { k: 'unavailable' } : { k: 'joinFailed', code: r.error.code });
  };

  return (
    <PageFrame title={tp('join.title')} testId="join-page">
      {token === null ? (
        <p data-testid="join-no-token">{tp('join.noToken')}</p>
      ) : view.k === 'checking' ? (
        <p role="status">{tp('join.checking')}</p>
      ) : view.k === 'unavailable' ? (
        <section data-testid="invite-unavailable">
          <h2>{tp('invite.unavailable.title')}</h2>
          <p>{tp('invite.unavailable.body')}</p>
        </section>
      ) : (
        <>
          {view.k === 'ready' ? <p>{tp('join.lead', { team: view.team })}</p> : null}
          {view.k === 'joinFailed' ? <p role="alert">{view.code === 'quota' ? tp('join.quota') : tp('join.failed')}</p> : null}
          {state.status === 'in' ? (
            <button type="button" className="btn primary" data-testid="join-accept" onClick={() => void accept()}>
              {tp('join.accept', { team: view.k === 'ready' ? view.team : '' })}
            </button>
          ) : state.status === 'out' ? (
            <button
              type="button"
              className="btn primary"
              data-testid="join-login"
              onClick={() => {
                sessionPendingStore().write({ kind: 'join', returnTo: '/join' });
                navigate('/login');
              }}
            >
              {tp('join.login')}
            </button>
          ) : null}
        </>
      )}
    </PageFrame>
  );
}
