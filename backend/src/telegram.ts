import { loginVerifyConfig } from '@/core/teams/config';
import { err, ok } from '@/core/ports';
import type { Result } from '@/core/ports';

/**
 * Verifier of the Telegram Login payload (docs/04 5.1, docs/03 6.2 TG-1 to TG-27, devops T1 to T16, N49).
 * Runs on the server only; WebCrypto (HMAC-SHA-256, key = SHA-256(bot token)), no Node module, so the same code runs in the
 * fake (browser) backend and on Cloud Run. Time is passed in. EVERY refusal is the same `invalid` error (nothing says which
 * check failed). The bot token is never logged, returned or put in an error.
 *
 * The result carries the numeric Telegram id: it is SERVER-ONLY. It goes to the closed `telegramIndex` and `profiles`
 * paths and nowhere else (STORY-123, `backend/src/users.ts`); no port or contract type has it.
 */

export interface VerifyOptions {
  /** The bot token of THIS environment (production and staging bots have different tokens, N49). */
  readonly botToken: string;
  /** Current time, epoch milliseconds (from the injected Clock). */
  readonly now: number;
  readonly maxAgeSec?: number;
  readonly skewSec?: number;
}

export interface TelegramUser {
  /** Numeric Telegram id: server-only. */
  readonly id: number;
  readonly firstName: string;
  readonly lastName?: string | undefined;
  readonly username?: string | undefined;
  readonly photoUrl?: string | undefined;
  /** Seconds since the epoch. */
  readonly authDate: number;
}

/** What the widget sends: a flat record, or (when duplicates must be detectable) a list of key and value pairs. */
export type TelegramPayload = Readonly<Record<string, unknown>> | readonly (readonly [string, unknown])[];

const REQUIRED = ['id', 'first_name', 'auth_date', 'hash'] as const;
const ALLOWED: ReadonlySet<string> = new Set([...REQUIRED, 'last_name', 'username', 'photo_url']);
const HASH_RE = /^[0-9a-f]{64}$/;
const ID_RE = /^[1-9][0-9]{0,15}$/;
const DATE_RE = /^[0-9]{1,12}$/;

const enc = new TextEncoder();
const hex = (b: ArrayBuffer): string => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, '0')).join('');

/** Entries of the payload, or null when it is malformed (not strings, duplicates, unknown or missing keys, empty or huge values). */
function entriesOf(payload: unknown): Array<[string, string]> | null {
  let raw: Array<[unknown, unknown]>;
  if (Array.isArray(payload)) {
    if (!payload.every((p) => Array.isArray(p) && p.length === 2)) return null;
    raw = payload as Array<[unknown, unknown]>;
  } else if (typeof payload === 'object' && payload !== null) {
    raw = Object.entries(payload);
  } else return null;

  const seen = new Set<string>();
  const out: Array<[string, string]> = [];
  for (const [k, v] of raw) {
    if (typeof k !== 'string' || typeof v !== 'string') return null;
    if (!ALLOWED.has(k) || seen.has(k)) return null; // unknown key (also a wrong-case key), duplicate
    if (v === '' || v.length > loginVerifyConfig.maxFieldChars) return null;
    seen.add(k);
    out.push([k, v]);
  }
  return REQUIRED.every((k) => seen.has(k)) ? out : null;
}

/** `data_check_string`: every field except `hash`, sorted by key, `key=value` joined by newlines. */
export const dataCheckString = (fields: ReadonlyArray<readonly [string, string]>): string =>
  fields
    .filter(([k]) => k !== 'hash')
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
    .map(([k, v]) => `${k}=${v}`)
    .join('\n');

/** The HMAC-SHA-256 of the fields for a bot token, as lowercase hex. Used by the verifier and by the test signer. */
export async function telegramHash(fields: ReadonlyArray<readonly [string, string]>, botToken: string): Promise<string> {
  const secret = await crypto.subtle.digest('SHA-256', enc.encode(botToken));
  const key = await crypto.subtle.importKey('raw', secret, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return hex(await crypto.subtle.sign('HMAC', key, enc.encode(dataCheckString(fields))));
}

/** Compares two equal-length hex strings without an early exit. */
export function constantTimeEqualHex(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

export async function verify(payload: unknown, opts: VerifyOptions): Promise<Result<TelegramUser>> {
  const fail = err('invalid');
  try {
    if (typeof opts.botToken !== 'string' || opts.botToken === '' || !Number.isFinite(opts.now)) return fail;
    const entries = entriesOf(payload);
    if (!entries) return fail;
    const f = new Map(entries);
    const given = f.get('hash')!;
    if (!HASH_RE.test(given)) return fail;

    // The signature is always computed and compared before any other field is looked at.
    const expected = await telegramHash(entries, opts.botToken);
    if (!constantTimeEqualHex(expected, given)) return fail;

    const idText = f.get('id')!;
    const dateText = f.get('auth_date')!;
    if (!ID_RE.test(idText) || !DATE_RE.test(dateText)) return fail;
    const id = Number(idText);
    if (!Number.isSafeInteger(id) || id > loginVerifyConfig.maxUserId) return fail;
    const authDate = Number(dateText);

    const maxAgeSec = opts.maxAgeSec ?? loginVerifyConfig.maxAgeSec;
    const skewSec = opts.skewSec ?? loginVerifyConfig.skewSec;
    const ageMs = opts.now - authDate * 1000;
    if (ageMs > maxAgeSec * 1000) return fail; // exactly maxAgeSec old is still accepted
    if (-ageMs > skewSec * 1000) return fail;

    return ok({
      id,
      firstName: f.get('first_name')!,
      lastName: f.get('last_name'),
      username: f.get('username'),
      photoUrl: f.get('photo_url'),
      authDate,
    });
  } catch {
    return fail;
  }
}
