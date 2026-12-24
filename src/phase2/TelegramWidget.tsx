import { useCallback, useEffect, useId, useRef, useState } from 'react';
import { tp } from '@/i18n/phase2';
import { consumeAuthRedirect } from '@/features/shell/authRedirect';
import { loadTelegramScript, popupLogin, type TelegramLoginApi } from './telegramLogin';
import { popupOptions, WIDGET_SCRIPT_URL } from './widgetParams';

type State = 'loading' | 'ready' | 'loadFailed' | 'closed' | 'blocked' | 'error';

/**
 * Our own Telegram login button. The official script is fetched only while this component is mounted (the login dialog is open, never
 * on the guest board: AC-S040-10) and is used only for `Telegram.Login.auth`, the pop-up API. No widget iframe, no `data-onauth`, no
 * inline script. Imported only when `VITE_TELEGRAM_REAL=1` and `VITE_TELEGRAM_BOT_ID` are set at build time.
 */
export default function TelegramWidget({
  botId,
  onAuth,
  onInvalid,
}: {
  readonly botId: string;
  readonly onAuth: (fields: Record<string, string>) => void;
  /** The address carried a login answer that is not usable. */
  readonly onInvalid?: () => void;
}) {
  const [state, setState] = useState<State>('loading');
  const api = useRef<TelegramLoginApi | null>(null);
  const cb = useRef(onAuth);
  cb.current = onAuth;
  const bad = useRef(onInvalid);
  bad.current = onInvalid;
  const msgId = useId();
  const options = popupOptions(botId);

  // Redirect answer taken at boot (kept for in-app browsers); handed to the same login call as the pop-up result.
  useEffect(() => {
    const r = consumeAuthRedirect();
    if (r.kind === 'payload') cb.current(r.fields);
    else if (r.kind === 'invalid') bad.current?.();
  }, []);

  const load = useCallback(() => {
    let live = true;
    setState('loading');
    loadTelegramScript(document, WIDGET_SCRIPT_URL).then(
      (a) => {
        api.current = a;
        if (live) setState('ready');
      },
      () => {
        if (live) setState('loadFailed');
      },
    );
    return () => {
      live = false;
    };
  }, []);
  useEffect(() => load(), [load]);

  const click = (): void => {
    if (!api.current || !options) return setState('error');
    // Synchronous part: the pop-up must open inside this click.
    void popupLogin(api.current, window, options).then((r) => {
      if (r.kind === 'user') cb.current(r.fields);
      else setState(r.kind);
    });
  };

  const note =
    state === 'loadFailed' ? tp('login.tg.loadFailed') : state === 'closed' ? tp('login.tg.closed') : state === 'blocked' ? tp('login.tg.blocked') : state === 'error' ? tp('login.failed') : '';
  return (
    <div data-testid="telegram-widget">
      {state === 'loadFailed' ? (
        <button type="button" className="btn" data-testid="telegram-retry" onClick={load} aria-describedby={msgId}>{tp('login.tg.retry')}</button>
      ) : (
        <button type="button" className="btn primary" data-testid="telegram-login" disabled={state === 'loading' || !options} aria-describedby={msgId} onClick={click}>
          {tp('login.telegram')}
        </button>
      )}
      <p id={msgId} className="note" role="status" data-testid="telegram-status">{note}</p>
    </div>
  );
}
