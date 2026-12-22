/**
 * The Telegram login answer in the page address (redirect mode, PP-6 open). Pure and tiny on purpose: `main.tsx` calls
 * `takeAuthRedirect()` at boot in every account build (before anything else runs), so the signed fields never stay in the address bar
 * or the history, whether or not the login widget is ever mounted. The answer is held in memory until the widget takes it.
 */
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
  // A query is an answer only with the full required set; a bare `?hash=x` (or `?id=5`) belongs to somebody else and is left alone.
  const fields = fromPairs(q.entries());
  return fields['id'] && fields['hash'] && fields['auth_date'] ? { kind: 'payload', fields } : { kind: 'none' };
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

let held: AuthRedirect = { kind: 'none' };

/** Boot step: reads the answer from the address, removes it from the address at once and keeps it in memory (never in storage). */
export function takeAuthRedirect(loc: Pick<Location, 'pathname' | 'search' | 'hash'> = window.location, history: Pick<History, 'replaceState'> = window.history): void {
  const r = parseAuthRedirect(loc.search, loc.hash);
  if (r.kind === 'none') return;
  history.replaceState(null, '', withoutAuthParams(loc.pathname, loc.search, loc.hash));
  held = r;
}

/** The answer taken at boot, once; `none` afterwards. */
export function consumeAuthRedirect(): AuthRedirect {
  const r = held;
  held = { kind: 'none' };
  return r;
}
