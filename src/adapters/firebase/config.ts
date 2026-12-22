/**
 * Build-time configuration of the real adapters (docs/08 section 6). Everything comes from `VITE_*` variables, which are public by
 * nature (they end up in the bundle) and are NOT in Git: no project id is committed and `.firebaserc` stays absent. Without all of
 * them a `real` build has no backend and the login says "not available" (the same path as before the gates PP-1, PP-3, PP-6).
 */
export class NotConfiguredError extends Error {
  constructor() {
    super('The real backend is not configured (gates PP-1, PP-3, PP-6 are open).');
    this.name = 'NotConfiguredError';
  }
}

export interface FirebaseConfig {
  readonly apiKey: string;
  readonly authDomain: string;
  readonly projectId: string;
  readonly appId: string;
}

export interface RealConfig {
  readonly firebase: FirebaseConfig;
  /** The platform-api base URL including `/v1/futsal`, no trailing slash. */
  readonly apiBase: string;
}

type Env = Readonly<Record<string, unknown>>;

const text = (env: Env, key: string): string => {
  const v = env[key];
  return typeof v === 'string' ? v.trim() : '';
};

/** The API base must be https (plain http only for the loopback emulator host); anything else is refused. */
export function normalizeApiBase(raw: string): string | null {
  let u: URL;
  try {
    u = new URL(raw);
  } catch {
    return null;
  }
  const loopback = u.hostname === 'localhost' || u.hostname === '127.0.0.1';
  if (!(u.protocol === 'https:' || (u.protocol === 'http:' && loopback))) return null;
  if (u.username !== '' || u.password !== '' || u.search !== '' || u.hash !== '') return null;
  return `${u.origin}${u.pathname.replace(/\/+$/, '')}`;
}

/** `null` when any variable is missing or unusable. Values that look like unreplaced placeholders (`<...>`) count as missing. */
export function readRealConfig(env: Env): RealConfig | null {
  const get = (k: string): string => {
    const v = text(env, k);
    return v === '' || /^<.*>$/.test(v) ? '' : v;
  };
  const apiKey = get('VITE_FIREBASE_API_KEY');
  const authDomain = get('VITE_FIREBASE_AUTH_DOMAIN');
  const projectId = get('VITE_FIREBASE_PROJECT_ID');
  const appId = get('VITE_FIREBASE_APP_ID');
  const apiBase = normalizeApiBase(get('VITE_API_BASE'));
  if (!apiKey || !authDomain || !projectId || !appId || apiBase === null) return null;
  return { firebase: { apiKey, authDomain, projectId, appId }, apiBase };
}
