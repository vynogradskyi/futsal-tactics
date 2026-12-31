import { Fragment, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { Redirect, Route, Switch, useLocation } from 'wouter';
import type { Services, Session } from '@/core/ports';
import { ADMIN_LANDING } from '@/core/teams';
import { resumeTarget } from '@/core/pending';
import { isAccountPath } from '@/core/nav';
import { setDeletePhase, useDeletePhase } from './accountDelete';
import { sessionPendingStore } from '@/adapters/pendingStore';
import { captureInvite } from './inviteVault';
import { tp } from '@/i18n/phase2';
import type { ShellProps } from '@/features/shell/AccountGate';
import { LoginDialog } from './screens/LoginDialog';
import { AdminPage } from './screens/AdminPage';
import { JoinPage } from './screens/JoinPage';
import { PrivacyPage } from './screens/PrivacyPage';
import { NotFound, ProfilePage, Protected, TeamsPage } from './screens/pages';
import { TeamPage } from './screens/TeamPage';
import { LibraryPage } from './library/LibraryPage';
import { SaveFlow } from './library/SaveFlow';
import { TacticPage } from './library/TacticPage';
import { SessionProvider, useAccount } from './session';
import { useKnownTeams } from './knownTeams';
import { useView, useViewSync } from './view';
import { AccountMenu } from './ui/AccountMenu';
import { MenuButton, SideMenu } from './menu/SideMenu';
import { ContextLine } from './menu/ViewParts';
import { ViewHost } from './ui/ViewHost';
import { boardMenu, useBoardMenu } from '@/features/shell/menuBridge';
import { setSettingsScope } from '@/features/shell/settingsBridge';
import { settingsPageOf } from '@/core/nav';
import { Modal } from './ui/Modal';
import { ExpiryBanner } from './ui/ExpiryBanner';
import { PrivacyNotice } from './ui/PrivacyNotice';
import { hasSessionMarker } from '@/adapters/sessionMarker';
import './phase2.css';

/** `/` and `/login` show the guest board (login is a dialog over it); every other path is a full page of this module. */
const BOARD_PATHS = new Set(['/', '/login']);

/** Login as a route: the dialog over the board; when it succeeds the pending intent is resumed, when it is closed the board is as it was. */
function LoginRoute({ services }: { readonly services: Services }) {
  const { state, expired } = useAccount();
  const [, navigate] = useLocation();
  const store = sessionPendingStore();
  // An expired session still holds its old state (the screen behind stays as it is), but for login it counts as signed out: the dialog shows.
  const signedIn = state.status === 'in' && !expired;
  useEffect(() => {
    if (state.status !== 'in' || expired) return;
    const intent = store.read();
    const { session } = state;
    // A Save intent stays for the Save flow, which opens its dialog over the board (also with no team: it explains instead of leaving the board); every other intent is spent.
    if (intent && intent.kind !== 'save') store.clear();
    navigate(intent?.kind === 'save' ? '/' : resumeTarget(intent, { teams: session.teamIds.length, admin: session.isAdmin }), { replace: true });
  }, [state, expired, store, navigate]);
  if (signedIn) return null;
  return (
    <LoginDialog
      services={services}
      onClose={() => {
        const to = store.read()?.returnTo ?? '/';
        store.clear();
        navigate(to, { replace: true });
      }}
    />
  );
}

/** Shown instead of the module when the real backend is not configured (PP-1, PP-3, PP-6 open): one honest sentence, the board works. */
function NotAvailable({ openLogin, onShowBoard, saveRequest }: { readonly openLogin: boolean; readonly onShowBoard: (b: boolean) => void; readonly saveRequest: number }) {
  useLayoutEffect(() => onShowBoard(true), [onShowBoard]);
  const [path, navigate] = useLocation();
  // Save writes a `save` intent before it asks this module; with no services nobody would ever resume it, so it is dropped here.
  useEffect(() => {
    if (sessionPendingStore().read()?.kind === 'save') sessionPendingStore().clear();
  }, [saveRequest]);
  const [dismissed, setDismissed] = useState(0);
  const close = (): void => {
    setDismissed(saveRequest);
    navigate('/', { replace: true });
  };
  // Pressing Log in or Save, or being sent to an account path (an invitation link, /teams): never a silent no-op, always the one sentence.
  if (!openLogin && !isAccountPath(path) && saveRequest <= dismissed) return null;
  return (
    <Modal titleId="p2-na" onClose={close} testId="not-available">
      <h2 id="p2-na">{tp('login.title')}</h2>
      <p>{tp('account.notAvailable')}</p>
      <div className="row-end">
        <button type="button" className="btn primary" data-autofocus onClick={close}>{tp('login.close')}</button>
      </div>
    </Modal>
  );
}

/** The one confirmation after "Delete my account": memory only, so it shows to nobody else; gone when somebody logs in or presses Dismiss. */
function DeletedNotice() {
  const phase = useDeletePhase();
  if (phase !== 'done') return null;
  return (
    <div className="p2-snack" data-testid="account-deleted">
      <p role="status">{tp('account.delete.done')}</p>
      <button type="button" className="btn" onClick={() => setDeletePhase(null)}>{tp('account.delete.dismiss')}</button>
    </div>
  );
}

/**
 * `/privacy` for a person with no session on this device (and when the real backend is not configured): the static text alone. No session is watched, so
 * nothing is read from the backend and no login state is built; the guest's request count stays zero (STORY-079, AC3.1).
 */
function StandalonePrivacy({ onShowBoard }: { readonly onShowBoard: (b: boolean) => void }) {
  useLayoutEffect(() => onShowBoard(false), [onShowBoard]);
  return <PrivacyPage account={false} />;
}

/**
 * AC 16: in the Admin view the My tactics and Team tactics addresses lead to the Admin console. The page is not built before the answer, so none of
 * its content is drawn or requested; the redirect replaces the entry, so the Back button does not return to a page that cannot be shown.
 */
function TeamViewOnly({ session, children }: { readonly session: Session; readonly children: ReactNode }) {
  const { view, switcher } = useView(session);
  // An Admin with no team has one view only (AC 5): nothing changes for him, the page says "no access" as before.
  if (switcher && view?.kind === 'admin') return <Redirect to={ADMIN_LANDING} replace />;
  return <>{children}</>;
}

/** The pages are rebuilt when the view changes, so nothing of the view that was left stays on screen (AC 11). */
function ViewBoundary({ children }: { readonly children: ReactNode }) {
  const { state } = useAccount();
  const { token } = useView(state.status === 'in' ? state.session : null);
  return <Fragment key={token}>{children}</Fragment>;
}

/** Keeps the history entry, the device choice and the active team in line with the current view (AC 9, 10, 11). Draws nothing. */
function ViewSync() {
  const { state } = useAccount();
  useViewSync(state.status === 'in' ? state.session : null);
  return null;
}

/** The sheet of views and the live list of teams behind it (STORY-152): the shell's, outside the boundary, so it outlives the pages a view change rebuilds. */
function ViewSheetHost() {
  const { state } = useAccount();
  if (state.status !== 'in') return null;
  return <ViewHost session={state.session} />;
}

/** The live region that says which view is open after a change (AC 11). Not spoken for the view a session starts in. */
function ViewAnnouncer() {
  const { state } = useAccount();
  if (state.status !== 'in') return null;
  return <Announcer session={state.session} />;
}

function Announcer({ session }: { readonly session: Session }) {
  const { view, token } = useView(session);
  // The name comes from the teams `ViewHost` already loaded: the announcer opens no listener of its own.
  const known = useKnownTeams(session.uid);
  const seen = useRef<string | null>(null);
  const [text, setText] = useState('');
  const name = view?.kind === 'team' ? known?.find((t) => t.id === view.teamId)?.name : undefined;
  useEffect(() => {
    if (!view || token === seen.current) return;
    const first = seen.current === null;
    if (view.kind === 'admin') {
      seen.current = token;
      if (!first) setText(tp('view.announce.admin'));
    } else if (name !== undefined) {
      seen.current = token;
      if (!first) setText(tp('view.announce.team', { name }));
    }
  }, [view, token, name]);
  return <p className="sr-only" role="status" aria-live="polite" data-testid="view-live">{text}</p>;
}

/**
 * The side menu on the board (STORY-150): the board (guest code) keeps two empty slots while it is told the menu is there, and the menu is drawn into
 * them, so the board stays mounted and nothing of it is rebuilt. On the full pages the page frame draws the menu itself. Only the board address has
 * it here: `/login` is a dialog over the board and has no menu (AC 1). A guest sets nothing, so the board draws no slot.
 */
function BoardMenu() {
  const { state } = useAccount();
  const [path] = useLocation();
  const slots = useBoardMenu();
  const on = state.status === 'in' && path === '/';
  useEffect(() => {
    boardMenu.set({ on });
    return () => boardMenu.set({ on: false });
  }, [on]);
  if (!on) return null;
  return (
    <>
      {slots.buttonSlot ? createPortal(<MenuButton />, slots.buttonSlot) : null}
      {slots.contextSlot ? createPortal(<ContextLine />, slots.contextSlot) : null}
      {slots.panelSlot ? createPortal(<SideMenu />, slots.panelSlot) : null}
    </>
  );
}

/**
 * Tells the Settings panel (shell level, guest code) which page it is over, so it draws the groups that page can show the effect of (STORY-151, N5), and
 * closes it when the address changes under it. Draws nothing; the board is the scope again when the account code leaves.
 */
function SettingsScope() {
  const [path] = useLocation();
  useLayoutEffect(() => setSettingsScope(settingsPageOf(path), path), [path]);
  useLayoutEffect(() => () => setSettingsScope('board', '/'), []);
  return null;
}

export function Shell({ services, ...props }: ShellProps & { readonly services: Services | null }) {
  const [path] = useLocation();
  if (path === '/privacy' && (services === null || !hasSessionMarker())) return <StandalonePrivacy onShowBoard={props.onShowBoard} />;
  if (services === null) return <NotAvailable openLogin={props.openLogin} onShowBoard={props.onShowBoard} saveRequest={props.saveRequest} />;
  return (
    <SessionProvider services={services}>
      <Routes services={services} {...props} />
    </SessionProvider>
  );
}

function Routes({ services, slot, flush, openLogin, onShowBoard, saveRequest, getSession, onSaved }: ShellProps & { readonly services: Services }) {
  const [path, navigate] = useLocation();
  const showBoard = BOARD_PATHS.has(path);
  useLayoutEffect(() => onShowBoard(showBoard), [showBoard, onShowBoard]);
  // Pressing Log in loaded this module: open the login screen (the intent was written by the gate).
  useEffect(() => {
    if (openLogin && path === '/') navigate('/login');
    // Only on arrival: later navigation is the person's own.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  // A new link pasted into the address bar of the open join page only changes the fragment: take its token out as well.
  useEffect(() => {
    const onHash = (): void => captureInvite();
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);
  return (
    <>
      {slot ? createPortal(<AccountMenu flush={flush} />, slot) : null}
      <BoardMenu />
      <SettingsScope />
      <ExpiryBanner />
      <DeletedNotice />
      <PrivacyNotice />
      <ViewSync />
      <ViewAnnouncer />
      <ViewSheetHost />
      <SaveFlow saveRequest={saveRequest} getSession={getSession} onSaved={onSaved} />
      <ViewBoundary>
      <Switch>
        <Route path="/" />
        <Route path="/login">
          <LoginRoute services={services} />
        </Route>
        <Route path="/privacy">
          <PrivacyPage account />
        </Route>
        <Route path="/join">
          <JoinPage />
        </Route>
        <Route path="/teams">
          <Protected title={tp('teams.title')}>{(s) => <TeamsPage session={s} />}</Protected>
        </Route>
        <Route path="/teams/:id">
          {(p) => <Protected title={tp('teams.title')}>{(s) => <TeamPage session={s} id={p.id} />}</Protected>}
        </Route>
        <Route path="/tactics">
          <Protected title={tp('lib.mine.title')}>{(s) => <TeamViewOnly session={s}><LibraryPage session={s} scope="mine" /></TeamViewOnly>}</Protected>
        </Route>
        <Route path="/tactics/team">
          <Protected title={tp('lib.team.title')}>{(s) => <TeamViewOnly session={s}><LibraryPage session={s} scope="team" /></TeamViewOnly>}</Protected>
        </Route>
        <Route path="/tactics/:id">
          {(p) => <Protected title={tp('tactic.loading')}>{(s) => <TacticPage session={s} id={p.id} />}</Protected>}
        </Route>
        <Route path="/profile">
          <Protected title={tp('profile.title')}>{(s) => <ProfilePage session={s} />}</Protected>
        </Route>
        <Route path="/admin">
          <Protected title={tp('admin.title')}>{(s) => <AdminPage session={s} />}</Protected>
        </Route>
        <Route>
          <NotFound />
        </Route>
      </Switch>
      </ViewBoundary>
    </>
  );
}
