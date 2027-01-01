import { savedMarker } from '@/adapters/savedMarker';
import { createContext, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type { ApiError, OnData, OnError, Result, Services, Session, Unsubscribe } from '@/core/ports';
import { viewStore } from '@/adapters/viewStore';
import { activeTeamStore } from '@/adapters/activeTeamStore';
import { forgetKnownTeams } from './knownTeams';
import { clearSessionMarker, setSessionMarker } from '@/adapters/sessionMarker';
import { sessionPendingStore } from '@/adapters/pendingStore';
import { deletePhase, setDeletePhase } from './accountDelete';
import { inviteVault } from './inviteVault';

export type SessionState = { readonly status: 'loading' } | { readonly status: 'out' } | { readonly status: 'in'; readonly session: Session };

interface Account {
  readonly services: Services;
  readonly state: SessionState;
  /**
   * The session ended on its own (STORY-042): the token expired, or the account is gone or disabled. `state` is NOT changed (no automatic sign-out, the
   * screen stays); the banner asks the person to sign in again. False for a guest and after any login or deliberate logout.
   */
  readonly expired: boolean;
  /** Logout (STORY-042): the adapter ends the session and every listener, the marker and the pending intent are removed; the guest board is not touched. */
  signOut(): Promise<void>;
  /** Delete my account (STORY-043, 080, 081): on success the session, the marker, the pending intent and the invitation vault are cleared like after logout. */
  deleteAccount(opts: { readonly deleteContent: boolean }): Promise<Result<void>>;
}

const Ctx = createContext<Account | null>(null);

export function useAccount(): Account {
  const a = useContext(Ctx);
  if (!a) throw new Error('useAccount outside SessionProvider');
  return a;
}
export const useServices = (): Services => useAccount().services;

/**
 * Holds the session for the whole account code. The marker that "a session may exist on this device" follows the session: written
 * once a session is announced, removed when it ends or when the restore finds none.
 */
export function SessionProvider({ services, children }: { readonly services: Services; readonly children: ReactNode }) {
  const [state, setState] = useState<SessionState>({ status: 'loading' });
  const [expired, setExpired] = useState(false);
  const expiredNow = useRef(false);
  useEffect(
    () =>
      services.auth.watchExpiry((e) => {
        expiredNow.current = e;
        setExpired(e);
      }),
    [services],
  );
  useEffect(
    () =>
      services.auth.watchSession((session) => {
        if (session && deletePhase() === 'done') setDeletePhase(null); // somebody logged in: the confirmation of the deleted account is no longer his business
        if (session) setSessionMarker();
        else if (!expiredNow.current) {
          clearSessionMarker(); // an expired session keeps the marker: a reload restores the banner, not a guest
          savedMarker.clearRef(); // the ids of the saved tactic are the last person's own: a guest tab holds none (BUG-006 AC 9)
        }
        setState(session ? { status: 'in', session } : { status: 'out' });
      }),
    [services],
  );
  const value = useMemo<Account>(
    () => ({
      services,
      state,
      expired,
      signOut: async () => {
        // The view and the active team stay on this device for the next login (STORY-143 AC 9); only what was loaded for this person goes.
        if (state.status === 'in') forgetKnownTeams(state.session.uid);
        await services.auth.signOut();
        clearSessionMarker();
        savedMarker.clearRef();
        sessionPendingStore().clear();
        inviteVault.clear();
      },
      deleteAccount: async (opts) => {
        setDeletePhase('running'); // the page behind must not send the person to the login screen when the session ends
        const uid = state.status === 'in' ? state.session.uid : null;
        const r = await services.auth.deleteAccount(opts);
        if (r.ok) {
          // A deleted account leaves no preference behind on this device (the view and the active team are keyed by its id).
          if (uid) {
            viewStore.clear(uid);
            activeTeamStore.clear(uid);
            forgetKnownTeams(uid);
          }
          clearSessionMarker();
          savedMarker.clearRef();
          sessionPendingStore().clear();
          inviteVault.clear();
        }
        setDeletePhase(r.ok ? 'done' : null);
        return r;
      },
    }),
    [services, state, expired],
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export interface Watched<T> {
  readonly data: T | undefined;
  readonly error: ApiError | undefined;
}

/**
 * A live read held by the component that asked (no shared cache, so logout leaves nothing behind). `key` says when the subscription
 * is replaced; the subscribe function itself is read through a ref so a new closure does not restart it.
 */
export function useWatch<T>(key: string, subscribe: (onData: OnData<T>, onError: OnError) => Unsubscribe): Watched<T> {
  const [w, setW] = useState<Watched<T>>({ data: undefined, error: undefined });
  const ref = useRef(subscribe);
  ref.current = subscribe;
  useEffect(() => {
    setW({ data: undefined, error: undefined });
    return ref.current(
      (data) => setW({ data, error: undefined }),
      (error) => setW({ data: undefined, error }),
    );
  }, [key]);
  return w;
}
