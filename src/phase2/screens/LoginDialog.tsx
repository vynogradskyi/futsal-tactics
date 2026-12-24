import { lazy, Suspense, useId, useState } from 'react';
import type { ApiErrorCode, Services } from '@/core/ports';
import { tp } from '@/i18n/phase2';
import { inviteVault } from '../inviteVault';
import { Icon } from '../ui/Icon';
import { Modal } from '../ui/Modal';
import { DevInvite, DevLogin } from './DevLogin';

// The real widget is compiled in only when the build says so (PP-6 is open: it never is today). With the flag false the whole branch,
// the import and the Telegram script URL are removed from the bundle (tests/unit/offBuild.test.ts).
const TelegramWidget = __TG_REAL__ ? lazy(() => import('../TelegramWidget')) : null;

type View = 'form' | 'working' | 'failed' | 'rateLimited' | 'deleting' | 'notInvited' | 'unavailable';

const noop = (): void => undefined;

const viewOf = (code: ApiErrorCode): View =>
  code === 'invitation_required' ? 'notInvited' : code === 'invitation_unavailable' ? 'unavailable' : code === 'rate_limited' ? 'rateLimited' : code === 'account_deleting' ? 'deleting' : 'failed';

/**
 * The login screen (DS 8.6) as a dialog over the guest board. The refusal for a person with no invitation is a friendly message, not
 * an error (C-09); the board stays as it is behind it. A successful login is announced by the session, not here: the route resumes
 * the pending intent.
 */
export function LoginDialog({ services, onClose }: { readonly services: Services; readonly onClose: () => void }) {
  const titleId = useId();
  const [view, setView] = useState<View>('form');
  const busy = view === 'working';

  const attempt = async (get: () => Promise<{ fields: Readonly<Record<string, string>> }>): Promise<void> => {
    setView('working');
    try {
      const token = inviteVault.get();
      const { fields } = await get();
      const r = await services.auth.signInWithTelegram({ fields, ...(token !== null ? { inviteToken: token } : {}) });
      if (!r.ok) setView(viewOf(r.error.code));
    } catch {
      setView('failed');
    }
  };
  const loginAs = (personaId: string): Promise<void> => attempt(() => services.dev!.loginPayload(personaId));

  if (view === 'notInvited' || view === 'unavailable') {
    const invited = view === 'notInvited';
    return (
      <Modal key="refusal" titleId={titleId} onClose={onClose} testId={invited ? 'not-invited' : 'invite-unavailable'}>
        <h2 id={titleId}>
          <Icon name="lock" /> {invited ? tp('invited.title') : tp('invite.unavailable.title')}
        </h2>
        <p>{invited ? tp('invited.body') : tp('invite.unavailable.body')}</p>
        {invited ? <p>{tp('invited.nothingSaved')}</p> : null}
        <div className="row-end">
          <button type="button" className="btn primary" data-autofocus data-testid="refusal-back" onClick={onClose}>{tp('invited.back')}</button>
        </div>
      </Modal>
    );
  }

  return (
    <Modal key="form" titleId={titleId} onClose={busy ? noop : onClose} testId="login-dialog">
      <div className="settings-head">
        <h2 id={titleId}>{tp('login.title')}</h2>
        <button type="button" className="icon-btn" aria-label={tp('login.close')} onClick={busy ? noop : onClose} data-testid="login-close">
          <span aria-hidden="true">×</span>
        </button>
      </div>
      <p>{tp('login.lead')}</p>
      <p className="note">{tp('login.noPassword')}</p>
      <p role="status" data-testid="login-status">
        {view === 'working' ? tp('login.working') : view === 'failed' ? tp('login.failed') : view === 'rateLimited' ? tp('login.rateLimited') : view === 'deleting' ? tp('login.deleting') : ''}
      </p>
      {TelegramWidget ? (
        <div role="group" aria-label={tp('login.telegram')}>
          <Suspense fallback={null}>
            <TelegramWidget botId={__TG_BOT_ID__} onAuth={(fields) => void attempt(() => Promise.resolve({ fields }))} onInvalid={() => setView('failed')} />
          </Suspense>
        </div>
      ) : (
        <p className="note">{tp('login.telegramLater')}</p>
      )}
      <p className="note">{tp('login.telegramOnly')}</p>
      {services.dev ? (
        <div className="p2-dev-box" data-testid="dev-panel">
          <p className="p2-dev-badge" data-testid="dev-badge">{tp('dev.badge')}</p>
          <DevLogin dev={services.dev} busy={busy} onPick={(id) => void loginAs(id)} />
          <DevInvite dev={services.dev} />
        </div>
      ) : null}
    </Modal>
  );
}
