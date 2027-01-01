import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ComponentType, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { isAccountPath } from '@/core/nav';
import type { SessionState } from '@/core/session';
import { sessionPendingStore } from '@/adapters/pendingStore';
import { hasSessionMarker } from '@/adapters/sessionMarker';
import { savedMarker, type SavedRef } from '@/adapters/savedMarker';
// Imported as a string and injected by the gate itself: a plain CSS import would put these rules into the stylesheet of the production
// build (`off`) even though the gate is removed from it, and that build must stay free of every phase 2 byte it can.
import accountCss from './account.css?inline';

/** What the board hands to the slot in its top bar: a way to save itself first (the board is flushed before anything that may leave the page). */
export interface AccountSlotContext {
  readonly flush: () => void;
  /** The board's session as it is now (the Save dialog of the account code reads the finished recording from it). */
  readonly getSession: () => SessionState;
}
export type RenderAccount = (ctx: AccountSlotContext) => ReactNode;

/** What the board needs for its Save button (phase 2 builds only): the label, the click, and the recording that was last saved (no leave warning for it). */
export interface SaveHook {
  readonly label: string;
  /** The label while the recording on the board is already saved (the button stays available: pressing it asks "Save another copy?"). */
  readonly savedLabel: string;
  readonly onSave: () => void;
  /** Fingerprint of the recording that was saved (see `onSaved`); null when nothing was saved yet. */
  readonly saved: string | null;
  /** The recording was thrown away or a new one started: the saved mark no longer applies. */
  readonly forget: () => void;
}

/** What the lazy account module is given. The module is bound to its services by the composition root. */
export interface ShellProps {
  /** The element in the board's top bar the module may render the account control into; null while the board is not on screen. */
  readonly slot: HTMLElement | null;
  readonly flush: () => void;
  /** True when the person pressed Log in (the module opens the login screen); false when the module was loaded to restore a session or by a link. */
  readonly openLogin: boolean;
  /** The module says whether the guest board is on screen: it is for `/` and `/login`, not for the full pages. */
  readonly onShowBoard: (show: boolean) => void;
  /** Counts the presses of Save on the board; the module opens login or the Save dialog for each new value. */
  readonly saveRequest: number;
  readonly getSession: () => SessionState;
  /** The module saved the recording: the fingerprint is kept so the board stops warning about leaving with it; `ref` names the tactic it was saved as (BUG-006). */
  readonly onSaved: (fingerprint: string, ref?: SavedRef) => void;
}
export interface AccountModule {
  readonly Shell: ComponentType<ShellProps>;
}

export interface GateLabels {
  readonly login: string;
  readonly loading: string;
  readonly failed: string;
  readonly retry: string;
  readonly save: string;
  /** The Save button while the recording on the board is the one that was saved. */
  readonly saved: string;
  /** Fake builds only: the small "Test build" tag in the top bar (null in every other build). */
  readonly testTag?: string | null;
}

interface Props {
  readonly renderBoard: (renderAccount: RenderAccount, save: SaveHook) => ReactNode;
  readonly load: () => Promise<AccountModule>;
  readonly labels: GateLabels;
}

/**
 * The slot in the board's top bar. A component of its own so that the gate's refs (flush, session) are set in a layout effect and not
 * during render, and so the slot element is handed over on mount and on every re-mount of the header (the account control is portalled
 * into it, and the gate always holds the element that is in the page now).
 */
function AccountSlot({ ctx, onElement, flushRef, sessionRef }: {
  readonly ctx: AccountSlotContext;
  readonly onElement: (el: HTMLElement | null) => void;
  readonly flushRef: { current: () => void };
  readonly sessionRef: { current: () => SessionState };
}) {
  useLayoutEffect(() => {
    flushRef.current = ctx.flush;
    sessionRef.current = ctx.getSession;
  });
  return <span className="account-slot" ref={onElement} />;
}

/**
 * The entry to everything that needs an account. A pure guest sees the board and one Log in button and NOTHING is fetched: the account
 * code is a separate chunk loaded only (a) when the person presses Log in, (b) when a session marker exists (a login happened on
 * this device, so the session is restored), (c) when the page was opened on an account path such as an invitation link.
 * The board stays mounted at the same place all the time, so loading the account code never resets it (STORY-041).
 */
export function AccountGate({ renderBoard, load, labels }: Props) {
  const wanted = useRef(isAccountPath(window.location.pathname) || hasSessionMarker());
  const [mod, setMod] = useState<AccountModule | null>(null);
  const [state, setState] = useState<'idle' | 'loading' | 'failed'>(wanted.current ? 'loading' : 'idle');
  const [clicked, setClicked] = useState(false);
  const [showBoard, setShowBoard] = useState(true);
  const [slot, setSlot] = useState<HTMLElement | null>(null);
  const flushRef = useRef<() => void>(() => undefined);
  const flush = useCallback(() => flushRef.current(), []);
  const sessionRef = useRef<() => SessionState>(() => {
    throw new Error('the board is not mounted');
  });
  const getSession = useCallback(() => sessionRef.current(), []);
  const [saveRequest, setSaveRequest] = useState(0);
  const [saved, setSavedState] = useState<string | null>(() => savedMarker.read());
  const setSaved = useCallback((fingerprint: string, ref?: SavedRef) => {
    savedMarker.write(fingerprint, undefined, ref);
    setSavedState(fingerprint);
  }, []);
  const forget = useCallback(() => {
    savedMarker.clear();
    setSavedState(null);
  }, []);
  // The marker lives in this tab's storage and is also cleared while the board is not on screen (a delete of the saved tactic, BUG-006): take it
  // again before the board is drawn, so a cleared marker is never shown as "Saved" for a frame.
  useLayoutEffect(() => {
    if (showBoard) setSavedState(savedMarker.read());
  }, [showBoard]);
  const started = useRef(false);
  useEffect(() => {
    const style = document.createElement('style');
    style.textContent = accountCss;
    document.head.append(style);
    return () => style.remove();
  }, []);

  // The slot must be the element that is in the page now: if the header was rebuilt and the held element is detached, take the live one.
  // No dependency list on purpose: it must look after every render; it sets state only for a detached element, and then the element is gone.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useLayoutEffect(() => {
    if (slot && !slot.isConnected) setSlot(document.querySelector<HTMLElement>('.account-slot'));
  });

  const start = useCallback(
    (byClick: boolean) => {
      if (byClick) setClicked(true);
      if (started.current) return;
      started.current = true;
      setState('loading');
      load().then(
        (m) => setMod(m),
        () => {
          started.current = false;
          setState('failed');
        },
      );
    },
    [load],
  );
  useEffect(() => {
    if (wanted.current) start(false);
  }, [start]);

  const board = showBoard
    ? renderBoard(
        (ctx) => <AccountSlot ctx={ctx} onElement={setSlot} flushRef={flushRef} sessionRef={sessionRef} />,
        {
          label: labels.save,
          savedLabel: labels.saved,
          saved,
          forget,
          // Save never opens login by itself here: the module decides (a guest is sent to login with a `save` intent, a member gets the dialog).
          onSave: () => {
            flush();
            sessionPendingStore().write({ kind: 'save', returnTo: '/' });
            start(false);
            setSaveRequest((n) => n + 1);
          },
        },
      )
    : null;

  const onLoginClick = (): void => {
    flush();
    sessionPendingStore().write({ kind: 'login', returnTo: '/' });
    start(true);
  };
  const button =
    mod === null && slot
      ? createPortal(
          <>
            <button type="button" className="btn" data-testid="login-button" data-account-control onClick={onLoginClick} aria-busy={state === 'loading'}>
              {state === 'loading' ? labels.loading : labels.login}
            </button>
            {state === 'failed' ? (
              <span role="alert" className="account-failed" data-testid="account-load-failed">
                {labels.failed}{' '}
                <button type="button" className="btn" data-testid="account-retry" onClick={() => start(false)}>{labels.retry}</button>
              </span>
            ) : null}
          </>,
          slot,
        )
      : null;

  const tag = labels.testTag && slot ? createPortal(<span className="test-tag" data-testid="test-build-tag">{labels.testTag}</span>, slot) : null;

  return (
    <>
      {board}
      {tag}
      {button}
      {mod ? <mod.Shell slot={showBoard ? slot : null} flush={flush} openLogin={clicked} onShowBoard={setShowBoard} saveRequest={saveRequest} getSession={getSession} onSaved={setSaved} /> : null}
    </>
  );
}
