import { useEffect, useId, useState } from 'react';
import { Link, useLocation } from 'wouter';
import { tp } from '@/i18n/phase2';
import { needsNotice, PRIVACY_NOTICE_VERSION } from '../privacy';
import { useAccount } from '../session';
import { Modal } from './Modal';

/** Where focus goes when the dialog closes because the person opened the full text: the heading of the page that opened (the dialog's own opener is gone). */
const pageHeading = (): HTMLElement | null => document.querySelector<HTMLElement>('.p2-head h1');

/**
 * The first-login privacy notice (STORY-079): after a login, a person who has not acknowledged this notice version sees one dialog on every screen of
 * the account code except the privacy page itself, until he presses "I understand" (Escape and a press beside the dialog do nothing). Reading the full
 * text is a link; coming back, the dialog is still there. The acknowledgement is stored per person on the server. If it could not be stored, "Not now"
 * closes the dialog for this session (he is never trapped); it comes back at the next session start. When the session expires the dialog closes at once. A failed read shows nothing and
 * blocks nothing (it is tried again at the next session start); a guest never gets here (no session, no request).
 */
export function PrivacyNotice() {
  const { state, services, expired } = useAccount();
  const [path] = useLocation();
  const uid = state.status === 'in' ? state.session.uid : null;
  const [pending, setPending] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  // "Not now" after a failed save: the dialog closes for THIS session of this person (it is asked again at the next session start).
  const [snoozed, setSnoozed] = useState<string | null>(null);
  const titleId = useId();

  useEffect(() => {
    setPending(null);
    setSnoozed(null);
    if (uid === null) return;
    let live = true;
    void services.auth.getPrivacyAck().then((r) => {
      if (live && r.ok && needsNotice(r.value)) setPending(uid);
    });
    return () => {
      live = false;
    };
  }, [uid, services]);

  // An expired session: the dialog steps aside (the expiry banner must be reachable and the answer could not be saved anyway); it is back after the next login.
  if (pending === null || pending !== uid || path === '/privacy' || expired || snoozed === uid) return null;
  const acknowledge = (): void => {
    setBusy(true);
    setFailed(false);
    void services.auth.acknowledgePrivacy(PRIVACY_NOTICE_VERSION).then((r) => {
      setBusy(false);
      if (r.ok) setPending(null);
      else setFailed(true);
    });
  };
  return (
    <Modal titleId={titleId} onClose={() => undefined} testId="privacy-notice" returnFocus={pageHeading}>
      <h2 id={titleId}>{tp('privacy.notice.title')}</h2>
      <p className="p2-warn">{tp('privacy.draft')}</p>
      <p>{tp('privacy.notice.body')}</p>
      <p>
        {/* tabIndex: Safari leaves plain links out of the Tab order, which would let Shift+Tab from the button walk out of the dialog (the trap looks at the first and last control it knows). */}
        <Link href="/privacy" className="p2-link" tabIndex={0} data-testid="privacy-notice-read">{tp('privacy.ui.read')}</Link>
      </p>
      <div role="alert" data-testid="privacy-notice-error">{failed ? <p>{tp('privacy.ui.failed')}</p> : null}</div>
      <p role="status" data-testid="privacy-notice-working">{busy ? tp('privacy.ui.saving') : ''}</p>
      <div className="row-end">
        {failed ? <button type="button" className="btn" data-testid="privacy-notice-later" disabled={busy} onClick={() => setSnoozed(uid)}>{tp('privacy.ui.notNow')}</button> : null}
        <button type="button" className="btn primary" data-autofocus data-testid="privacy-notice-ok" disabled={busy} onClick={acknowledge}>{tp('privacy.ui.ok')}</button>
      </div>
    </Modal>
  );
}
