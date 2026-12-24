import type { ApiError, Result } from './ports';

/**
 * Session expiry detection (STORY-042, ruling 4), pure so every edge is tested without a browser.
 *
 * There is no "unauthenticated" error code: both transports map 401 and 403 to `forbidden`, and the server answers `revoked` for a deleted or
 * deleting account. But `forbidden` is also a plain permission refusal and `revoked` is also what a removed team member gets from a team write,
 * and neither of those ends the session. So one failed call is only a SUSPICION; the session has ended when the follow-up `session.get` check
 * ALSO answers `forbidden` or `revoked`. A network error, a timeout, a 5xx, `invalid` or `rate_limited` never counts.
 */
export const isEndAnswer = (e: ApiError): boolean => e.code === 'forbidden' || e.code === 'revoked';

/** True when the answer of the session check itself says the session is over. */
export const sessionCheckEnded = (r: Result<unknown>): boolean => !r.ok && isEndAnswer(r.error);

export interface EndWatchDeps {
  /** The follow-up check (`session.get`). Never routed back through the watch. */
  readonly check: () => Promise<Result<unknown>>;
  /** The session has ended unexpectedly (called possibly more than once; the receiver is idempotent). */
  readonly raise: () => void;
  /** False for a guest, during a deliberate sign-out or an account deletion: nothing is checked then. */
  readonly active: () => boolean;
}

/**
 * Returns the observer every call result is handed to. Only a failing result with an end answer starts ONE check at a time; a result that is
 * handed over while a check runs is covered by that check.
 */
export function createEndWatch(deps: EndWatchDeps): (r: Result<unknown>) => void {
  let busy = false;
  return (r) => {
    if (r.ok || !isEndAnswer(r.error) || busy || !deps.active()) return;
    busy = true;
    void deps
      .check()
      .then(
        (c) => {
          if (sessionCheckEnded(c) && deps.active()) deps.raise();
        },
        () => undefined,
      )
      .finally(() => {
        busy = false;
      });
  };
}

/** `ft1.<uid>.<expiry>.f.<sig>` of the fake token: the expiry (ms), or null when it is not a fake token. Fake adapter only. */
export const fakeTokenExpiry = (token: string): number | null => {
  const m = /^ft1\.u_[a-z0-9]{8,40}\.(\d{1,16})\./.exec(token);
  return m ? Number(m[1]) : null;
};
