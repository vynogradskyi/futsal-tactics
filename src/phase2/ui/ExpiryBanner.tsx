import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { useLocation } from 'wouter';
import { sessionPendingStore } from '@/adapters/pendingStore';
import { tp } from '@/i18n/phase2';
import { useAccount } from '../session';

/**
 * The banner of an expired session (STORY-042, ruling 4). The session ended on its own (the token passed its expiry, or the account is gone or
 * disabled) and the person was NOT signed out: the screen below, the board included, stays exactly as it is, and nothing redirects. The banner asks
 * him to sign in again; the login dialog opens over the board and, once he is in, the screen he was on comes back (`returnTo`) and a pending Save
 * resumes.
 *
 * Placement: a host element is put FIRST in `<body>`, before the app root, so the banner is the first stop of the Tab order and sits above every
 * screen (the board and the full pages alike) in normal flow; the host is the live region (`role="status"`, polite: the person is told without
 * being interrupted) and exists before the text arrives, which is what makes a screen reader read it. While the banner is shown the root element
 * marks `data-session-banner` and `--banner-h` carries its height, so the board and the pages shrink by that much instead of being covered.
 * Never rendered for a guest: the component only exists inside the account code, and the adapters raise the signal only for a session that existed.
 */
export function ExpiryBanner() {
  const { expired } = useAccount();
  const [path, navigate] = useLocation();
  const [host, setHost] = useState<HTMLElement | null>(null);

  useEffect(() => {
    const el = document.createElement('div');
    el.className = 'p2-expiry-host';
    el.setAttribute('role', 'status');
    el.setAttribute('data-testid', 'session-expired-region');
    document.body.prepend(el);
    setHost(el);
    return () => {
      el.remove();
      document.documentElement.removeAttribute('data-session-banner');
      document.documentElement.style.removeProperty('--banner-h');
    };
  }, []);

  useEffect(() => {
    if (!host) return;
    const root = document.documentElement;
    if (!expired) {
      root.removeAttribute('data-session-banner');
      root.style.removeProperty('--banner-h');
      return;
    }
    root.setAttribute('data-session-banner', '');
    const measure = (): void => root.style.setProperty('--banner-h', `${host.offsetHeight}px`);
    measure();
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(measure);
    ro.observe(host);
    return () => ro.disconnect();
  }, [expired, host]);

  if (!host || !expired) return host ? createPortal(null, host) : null;
  const signIn = (): void => {
    const store = sessionPendingStore();
    // A pending Save stays (it resumes after login); anything else is replaced by "come back to this screen".
    if (store.read()?.kind !== 'save') store.write({ kind: 'login', returnTo: path === '/login' ? '/' : path });
    navigate('/login');
  };
  return createPortal(
    <div className="p2-expiry" data-testid="session-expired">
      <p>{tp('session.expired')}</p>
      <button type="button" className="btn primary" data-testid="session-expired-signin" onClick={signIn}>{tp('session.expired.signin')}</button>
    </div>,
    host,
  );
}
