/**
 * The marker that a phase 2 session may exist on this device. It is written ONLY after a successful login and removed at logout.
 * The entry gate reads it at start: with the marker it loads the account code to restore the session; without it (a pure guest) it
 * loads nothing and makes no request. The marker holds no data, no id and no token; the session itself belongs to the adapters.
 */
export const SESSION_MARKER_KEY = 'futsal.session';

const store = (): Storage | null => {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
};

export const hasSessionMarker = (): boolean => {
  try {
    return store()?.getItem(SESSION_MARKER_KEY) === '1';
  } catch {
    return false;
  }
};
export const setSessionMarker = (): void => {
  try {
    store()?.setItem(SESSION_MARKER_KEY, '1');
  } catch {
    /* blocked storage: the session is restored only while this page lives */
  }
};
export const clearSessionMarker = (): void => {
  try {
    store()?.removeItem(SESSION_MARKER_KEY);
  } catch {
    /* nothing to clear */
  }
};
