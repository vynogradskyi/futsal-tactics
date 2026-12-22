import { config } from '@/core/config';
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
export const newUserId = (rand: Rand): UserId => `u_${randomChars(rand, config.teams.userIdChars)}`;

/** Opaque id of a team, invitation, tactic, comment or audit record: a short prefix plus random characters. */
export const newEntityId = (prefix: 'team' | 'inv' | 'tac' | 'com' | 'aud', rand: Rand): string => `${prefix}_${randomChars(rand, config.teams.idChars)}`;

export const USER_ID_RE = new RegExp(`^u_[a-z0-9]{${config.teams.userIdChars}}$`);
