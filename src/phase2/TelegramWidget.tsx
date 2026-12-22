import { useEffect, useRef } from 'react';
import { WIDGET_CALLBACK, WIDGET_SCRIPT_URL, parseAuthRedirect, widgetAttributes, widgetFields, withoutAuthParams } from './widgetParams';

/**
 * Loads the official widget script into a container, only while it is mounted (the Telegram script is fetched when the login screen
 * opens, never on the guest board: AC-S040-10). Disabled until PP-6 is decided: the login screen imports this only when
 * `VITE_TELEGRAM_REAL=1` and `VITE_TELEGRAM_BOT_NAME` are set at build time.
 */
export default function TelegramWidget({
  botName,
  onAuth,
  onInvalid,
}: {
  readonly botName: string;
  readonly onAuth: (fields: Record<string, string>) => void;
  /** The address carried a login answer that is not usable. */
  readonly onInvalid?: () => void;
}) {
  const host = useRef<HTMLDivElement>(null);
  const cb = useRef(onAuth);
  cb.current = onAuth;
  const bad = useRef(onInvalid);
  bad.current = onInvalid;
  // Redirect mode (if PP-6 picks it): Telegram sends the person back with the signed fields in the address. They are taken out of
  // the address at once, then handed to the same login call as the pop-up callback.
  useEffect(() => {
    const { pathname, search, hash } = window.location;
    const r = parseAuthRedirect(search, hash);
    if (r.kind === 'none') return;
    window.history.replaceState(null, '', withoutAuthParams(pathname, search, hash));
    if (r.kind === 'payload') cb.current(r.fields);
    else bad.current?.();
  }, []);
  useEffect(() => {
    const attrs = widgetAttributes({ botName });
    const el = host.current;
    if (!attrs || !el) return;
    const w = window as unknown as Record<string, unknown>;
    w[WIDGET_CALLBACK] = (user: unknown) => {
      const fields = widgetFields(user);
      if (fields) cb.current(fields);
    };
    const script = document.createElement('script');
    script.async = true;
    script.src = WIDGET_SCRIPT_URL;
    for (const [k, v] of Object.entries(attrs)) script.setAttribute(k, v);
    el.appendChild(script);
    return () => {
      delete w[WIDGET_CALLBACK];
      el.replaceChildren();
    };
  }, [botName]);
  return <div ref={host} data-testid="telegram-widget" />;
}
