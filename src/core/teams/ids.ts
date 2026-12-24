import { teamsConfig } from './config';
import type { Rand, UserId } from '@/core/ports';

const ALPHABET = 'abcdefghijklmnopqrstuvwxyz0123456789';
/** Largest multiple of the alphabet size that fits in a byte: bytes at or above it are dropped so no character is likelier (no modulo bias). */
const LIMIT = 256 - (256 % ALPHABET.length);

/** `n` random characters from [a-z0-9] drawn from the injected source (rejection sampling). */
export function randomChars(rand: Rand, n: number): string {
  let out = '';
  while (out.length < n) {
    for (const b of rand.bytes(Math.max(8, (n - out.length) * 2))) {
      if (b < LIMIT && out.length < n) out += ALPHABET[b % ALPHABET.length]!;
    }
  }
  return out;
}

/** Opaque user id (docs/04 5.1, STORY-123): `u_` plus 20 random characters; nothing of the Telegram id is encoded in it. */
export const newUserId = (rand: Rand): UserId => `u_${randomChars(rand, teamsConfig.userIdChars)}`;

/** Opaque id of a team, invitation, tactic, comment or audit record: a short prefix plus random characters. */
export const newEntityId = (prefix: 'team' | 'inv' | 'tac' | 'com' | 'aud', rand: Rand): string => `${prefix}_${randomChars(rand, teamsConfig.idChars)}`;

export const USER_ID_RE = new RegExp(`^u_[a-z0-9]{${teamsConfig.userIdChars}}$`);

/** The shape of an idempotency key (STORY-141): 16 to 64 of letters, digits, `_` and `-`. The server and the contract enforce the same pattern. */
export const REQUEST_ID_RE = /^[A-Za-z0-9_-]{16,64}$/;
const REQUEST_ID_CHARS = 32;

/** A fresh idempotency key: 32 random characters from [a-z0-9] (about 165 bits), drawn from the injected source (the call site passes the platform CSPRNG; the core touches no DOM global). */
export const newRequestId = (rand: Rand): string => randomChars(rand, REQUEST_ID_CHARS);

/**
 * The key of ONE user action (STORY-141, ruling 6). The same action (the same content) keeps its key across retries, including a
 * retry after a lost answer or a transport failure, so the server can tell "again" from "another one". A different content, a
 * success, or a cancel gives the next action a new key. Holds no timers and no DOM; the UI keeps one instance in a ref.
 */
export interface RequestKey {
  /** The key for an action whose content is `fingerprint`: the held one while the content is unchanged, else a new one (kept until cleared). */
  forContent(fingerprint: string): string;
  /** Forget the key: the action succeeded or was cancelled. */
  clear(): void;
}

export function createRequestKey(rand: Rand): RequestKey {
  let held: { readonly fingerprint: string; readonly key: string } | null = null;
  return {
    forContent(fingerprint) {
      if (held === null || held.fingerprint !== fingerprint) held = { fingerprint, key: newRequestId(rand) };
      return held.key;
    },
    clear() {
      held = null;
    },
  };
}
