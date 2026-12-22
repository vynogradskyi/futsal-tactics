/**
 * The Telegram Login Widget (PP-6 is OPEN: nothing here is switched on). This file only BUILDS the script URL and the attributes of
 * the script tag, so the rules are unit-tested; the component that inserts the script (`TelegramWidget.tsx`) is imported only behind
 * `VITE_TELEGRAM_REAL=1` plus a bot name, and the tests check that no fake or off build contains the script URL.
 */
export const WIDGET_SCRIPT_URL = 'https://telegram.org/js/telegram-widget.js?22';
export const WIDGET_CALLBACK = 'futsalTelegramAuth';

export interface WidgetOptions {
  /** The bot name without `@`; from the environment (`VITE_TELEGRAM_BOT_NAME`), never in Git. */
  readonly botName: string;
  readonly size?: 'large' | 'medium' | 'small';
  /**
   * Redirect mode (for in-app browsers where the pop-up callback does not work): an absolute https URL on this site that Telegram
   * sends the person back to with the signed fields. Unset (the default) = the pop-up callback; nothing here chooses redirect mode yet.
   */
  readonly authUrl?: string;
}

const BOT_NAME = /^[A-Za-z][A-Za-z0-9_]{4,31}$/;

/** `null` when the bot name is not a valid Telegram bot name (5 to 32 letters, digits and underscores). */
export function widgetAttributes(o: WidgetOptions): Record<string, string> | null {
  if (!BOT_NAME.test(o.botName)) return null;
  if (o.authUrl !== undefined && !/^https:\/\/[^\s"'<>]+$/.test(o.authUrl)) return null;
  return {
    'data-telegram-login': o.botName,
    'data-size': o.size ?? 'large',
    'data-radius': '10',
    'data-request-access': 'write',
    'data-userpic': 'false',
    ...(o.authUrl !== undefined ? { 'data-auth-url': o.authUrl } : { 'data-onauth': `${WIDGET_CALLBACK}(user)` }),
  };
}

/** The fields the widget calls back with, as the flat string record the server verifies (values are strings; nothing else is passed on). */
export function widgetFields(user: unknown): Record<string, string> | null {
  if (typeof user !== 'object' || user === null) return null;
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(user)) {
    if (typeof v === 'string' || typeof v === 'number') out[k] = String(v);
  }
  return out['hash'] && out['id'] ? out : null;
}

/** The only fields Telegram signs and the server verifies; anything else in an address is ignored. */
const AUTH_KEYS = ['id', 'first_name', 'last_name', 'username', 'photo_url', 'auth_date', 'hash'] as const;
const MAX_VALUE = 512;

/** What a page address says about a Telegram login. `invalid` = it looks like a login answer but is not usable (shown as a failed login). */
export type AuthRedirect = { readonly kind: 'none' } | { readonly kind: 'invalid' } | { readonly kind: 'payload'; readonly fields: Record<string, string> };

const fromPairs = (pairs: Iterable<[string, string]>): Record<string, string> => {
  const out: Record<string, string> = {};
  for (const [k, v] of pairs) if ((AUTH_KEYS as readonly string[]).includes(k) && v.length <= MAX_VALUE) out[k] = v;
  return out;
};

/** Standard or URL-safe base64 to text; `null` when it is not base64 or not UTF-8. */
function decodeBase64(b64: string): string | null {
  try {
    const bin = atob(b64.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(b64.length / 4) * 4, '='));
    return new TextDecoder('utf-8', { fatal: true }).decode(Uint8Array.from(bin, (c) => c.charCodeAt(0)));
  } catch {
    return null;
  }
}

function parseJson(text: string | null): unknown {
  try {
    return text === null ? null : JSON.parse(text);
  } catch {
    return null;
  }
}

/**
 * Reads the answer of the Telegram widget in REDIRECT mode from the page address: the query (`?id=..&auth_date=..&hash=..`) or the
 * fragment (`#tgAuthResult=<base64 of the JSON>`). Pure: nothing is verified here (only the server can, with the bot token); the
 * result goes to `signInWithTelegram` unchanged and the server's one generic refusal covers a wrong hash and an expired `auth_date`.
 */
export function parseAuthRedirect(search: string, hash: string): AuthRedirect {
  const h = new URLSearchParams(hash.startsWith('#') ? hash.slice(1) : hash);
  const packed = h.get('tgAuthResult');
  if (packed !== null) {
    const text = decodeBase64(packed);
    const fields = widgetFields(parseJson(text));
    return fields ? { kind: 'payload', fields: fromPairs(Object.entries(fields)) } : { kind: 'invalid' };
  }
  const q = new URLSearchParams(search.startsWith('?') ? search.slice(1) : search);
  if (!q.has('hash') && !q.has('auth_date')) return { kind: 'none' };
  const fields = fromPairs(q.entries());
  return fields['id'] && fields['hash'] && fields['auth_date'] ? { kind: 'payload', fields } : { kind: 'invalid' };
}

/** The address with the login answer removed (so a reload or a shared link never carries it), keeping any other parameters. */
export function withoutAuthParams(pathname: string, search: string, hash: string): string {
  const q = new URLSearchParams(search.startsWith('?') ? search.slice(1) : search);
  for (const k of AUTH_KEYS) q.delete(k);
  const h = new URLSearchParams(hash.startsWith('#') ? hash.slice(1) : hash);
  h.delete('tgAuthResult');
  const qs = q.toString();
  const hs = h.toString();
  return `${pathname}${qs ? `?${qs}` : ''}${hs ? `#${hs}` : ''}`;
}
