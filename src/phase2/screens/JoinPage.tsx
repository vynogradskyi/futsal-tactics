import { useEffect, useState, useSyncExternalStore } from 'react';
import { Link, useLocation } from 'wouter';
import { TransportFailure } from '@/core/ports';
import type { ApiError, ApiErrorCode, TeamId } from '@/core/ports';
import { sessionPendingStore } from '@/adapters/pendingStore';
import { tp } from '@/i18n/phase2';
import { inviteVault } from '../inviteVault';
import { useAccount } from '../session';
import { PageFrame } from '../ui/PageFrame';

type JoinView =
  | { readonly k: 'checking' }
  | { readonly k: 'ready'; readonly team: string }
  | { readonly k: 'unavailable' }
  | { readonly k: 'checkFailed' }
  | { readonly k: 'working'; readonly team: string }
  | { readonly k: 'already'; readonly team: string; readonly teamId: TeamId }
  | { readonly k: 'joinFailed'; readonly team: string; readonly code: ApiErrorCode };

/**
 * Only the server's own "not available" answers show the neutral page (the six cases of a link that cannot be used, and a refusal of the request itself).
 * No network, a timeout, a 5xx and the rate limit are NOT an answer about the link: they show a retryable error, so a bad connection never tells a person
 * that a good link is dead (and the neutral page stays one page for all six cases).
 */
const isNotAvailable = (e: ApiError): boolean => e.code === 'invitation_unavailable' || (e.code === 'invalid' && !(e instanceof TransportFailure));

/**
 * The invitation page (DS 8.10, STORY-050). The token is only in memory (see `inviteVault`): a neutral check shows the team name, a guest logs in
 * first (the pending intent brings him back here), then he accepts. Every invalid link gives the one neutral "not available" page. A person
 * who is already in the team is told so and the link is not used up; at the cap of 5 teams he is told to leave one first.
 */
export function JoinPage() {
  const { services, state } = useAccount();
  const [, navigate] = useLocation();
  const token = useSyncExternalStore(inviteVault.subscribe, inviteVault.get);
  // A malformed link is one more way to be "not available" (STORY-042): the same page, with no request.
  const malformed = useSyncExternalStore(inviteVault.subscribe, inviteVault.isRejected);
  const [view, setView] = useState<JoinView>({ k: 'checking' });
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    if (token === null) return;
    setView({ k: 'checking' });
    let live = true;
    void services.auth.peekInvitation(token).then((r) => {
      if (live) setView(r.ok ? { k: 'ready', team: r.value.teamName } : isNotAvailable(r.error) ? { k: 'unavailable' } : { k: 'checkFailed' });
    });
    return () => {
      live = false;
    };
  }, [services, token, attempt]);

  const accept = async (team: string): Promise<void> => {
    if (token === null || state.status !== 'in') return;
    const before = state.session.teamIds;
    setView({ k: 'working', team });
    const r = await services.auth.acceptInvitation(token);
    if (!r.ok) return setView(r.error.code === 'invitation_unavailable' ? { k: 'unavailable' } : { k: 'joinFailed', team, code: r.error.code });
    inviteVault.clear();
    // Someone who was in the team already: nothing changed, the link was not used up (docs/04 6.6), and he is told so.
    if (before.includes(r.value.teamId)) return setView({ k: 'already', team, teamId: r.value.teamId });
    navigate(`/teams/${r.value.teamId}`, { replace: true });
  };

  // A guest with a live invitation has one way to log in here (the button that keeps the invitation); the header's Log in would drop it.
  // With no invitation to keep (none given, or not available) the header control is the normal one.
  const unavailable = view.k === 'unavailable' || (token === null && malformed);
  const showAccount = state.status === 'in' || token === null || unavailable;
  const team = view.k === 'ready' || view.k === 'working' || view.k === 'already' || view.k === 'joinFailed' ? view.team : '';
  return (
    <PageFrame title={tp('join.title')} testId="join-page" account={showAccount} menu={false}>
      {token === null && view.k !== 'already' && !malformed ? (
        <p data-testid="join-no-token">{tp('join.noToken')}</p>
      ) : view.k === 'checkFailed' ? (
        <section data-testid="join-check-failed">
          <p role="alert">{tp('join.checkFailed')}</p>
          <button type="button" className="btn primary" data-testid="join-check-retry" data-autofocus onClick={() => setAttempt((n) => n + 1)}>{tp('join.retry')}</button>
        </section>
      ) : view.k === 'checking' && !unavailable ? (
        <p role="status">{tp('join.checking')}</p>
      ) : unavailable ? (
        <section data-testid="invite-unavailable">
          <h2>{tp('invite.unavailable.title')}</h2>
          <p>{tp('invite.unavailable.body')}</p>
          <Link href="/" className="btn primary" data-testid="join-board">{tp('join.openBoard')}</Link>
        </section>
      ) : view.k === 'already' ? (
        <section data-testid="join-already">
          <p>{tp('join.already', { team })}</p>
          <Link href={`/teams/${view.teamId}`} className="btn primary" data-autofocus>{tp('join.openTeam')}</Link>
        </section>
      ) : (
        <>
          {state.status === 'out' ? (
            <>
              <h2 data-testid="join-invited">{tp('join.invited')}</h2>
              <p>{tp('join.invitedLead')}</p>
            </>
          ) : null}
          <p>{tp('join.lead', { team })}</p>
          {state.status === 'in' ? <p className="note">{tp('join.confirm')}</p> : null}
          {view.k === 'joinFailed' ? (
            <p role="alert" data-testid="join-error">{view.code === 'quota' ? tp('join.quota') : tp('join.failed')}</p>
          ) : null}
          {view.k === 'joinFailed' && view.code === 'quota' ? (
            <Link href="/teams" className="btn primary" data-testid="join-your-teams">{tp('join.yourTeams')}</Link>
          ) : state.status === 'in' ? (
            <button type="button" className="btn primary" data-testid="join-accept" disabled={view.k === 'working'} onClick={() => void accept(team)}>
              {view.k === 'working' ? tp('join.working') : view.k === 'joinFailed' ? tp('join.retry') : tp('join.accept', { team })}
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
          {state.status !== 'in' ? <Link href="/" className="btn" data-testid="join-board-guest">{tp('join.openBoard')}</Link> : null}
        </>
      )}
    </PageFrame>
  );
}
