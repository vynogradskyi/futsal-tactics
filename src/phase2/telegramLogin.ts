import { widgetFields, type PopupOptions } from './widgetParams';

/** What one click on the login button came to. `closed` covers a closed window and a refusal in it (nothing to report as an error). */
export type PopupResult =
  | { readonly kind: 'user'; readonly fields: Record<string, string> }
  | { readonly kind: 'closed' }
  | { readonly kind: 'blocked' }
  | { readonly kind: 'error' };

/** The part of the official script that is used. */
export interface TelegramLoginApi {
  auth(options: PopupOptions, callback: (user: unknown) => void): void;
}
/** The part of `window` that is used. */
export interface OpenerHost {
  open: (...args: never[]) => unknown;
}

/**
 * Starts the pop-up login. Must run synchronously inside the click handler (a pop-up opened later is blocked). The official script
 * never calls back when the browser blocks the window, so the host's `open` is watched for the duration of the call to tell a blocked
 * pop-up from a pending one.
 */
export function popupLogin(api: TelegramLoginApi, host: OpenerHost, options: PopupOptions): Promise<PopupResult> {
  return new Promise<PopupResult>((resolve) => {
    const original = host.open;
    let opened: unknown = undefined;
    host.open = ((...args: never[]) => {
      opened = (original as (...a: never[]) => unknown).apply(host, args);
      return opened;
    }) as OpenerHost['open'];
    try {
      api.auth(options, (user) => {
        if (user === false || user === null || user === undefined) return resolve({ kind: 'closed' });
        const fields = widgetFields(user);
        resolve(fields ? { kind: 'user', fields } : { kind: 'error' });
      });
    } catch {
      resolve({ kind: 'error' });
    } finally {
      host.open = original;
    }
    if (opened === null) resolve({ kind: 'blocked' });
  });
}

/** Loads the official script once; resolves with its login API, rejects when it cannot be loaded (network, blocker, CSP). */
export function loadTelegramScript(doc: Document, url: string): Promise<TelegramLoginApi> {
  const api = (): TelegramLoginApi | undefined => (doc.defaultView as unknown as { Telegram?: { Login?: TelegramLoginApi } } | null)?.Telegram?.Login;
  return new Promise((resolve, reject) => {
    const ready = api();
    if (ready) return resolve(ready);
    const s = doc.createElement('script');
    s.async = true;
    s.src = url;
    s.onload = () => {
      const a = api();
      if (a) resolve(a);
      else reject(new Error('telegram script without Login'));
      s.onload = s.onerror = null;
    };
    s.onerror = () => {
      s.remove();
      reject(new Error('telegram script failed'));
    };
    doc.head.appendChild(s);
  });
}
