import { teamsConfig } from '@/core/teams/config';
import { newUserId } from '@/core/teams';
import type { UserId } from '@/core/ports';
import type { Env } from './env';
import { toDoc } from './model';
import type { AccessDoc, ProfileDoc, TelegramIndexDoc, UserDoc } from './model';
import { paths } from './paths';
import { sanitizeLine } from './sanitize';
import type { Transaction } from './store/Store';
import type { TelegramUser } from './telegram';

const MAX_UID_ATTEMPTS = 5;

/**
 * Telegram `first_name` is the default display name (AC-ID-6). It is untrusted text that becomes a member name shown to the
 * whole team, so it goes through the same `sanitizeLine` as a name typed in the profile: a name with bidi controls, invisible
 * characters or line breaks is not cleaned up silently, it is replaced by "Player" (the user can rename himself). Cut to the
 * display-name limit by code points.
 */
const displayNameOf = (tg: TelegramUser): string => [...(sanitizeLine(tg.firstName) ?? '')].slice(0, teamsConfig.displayNameMax).join('').trim() || 'Player';

export type LoginUser = { readonly uid: UserId; readonly created: boolean };

/**
 * Resolves a verified Telegram identity to an opaque uid (docs/04 5.1 steps 4 and 5). The numeric id is stored ONLY in
 * `telegramIndex/{id}` and `profiles/{uid}`, both closed to clients (STORY-123).
 *
 * `allowCreate` is true only when the request carries a currently valid invitation: a boolean, or a check run INSIDE the
 * creating transaction (login passes the latter, so "valid" and "created" are one atomic step). With it false
 * and no existing account the function writes NOTHING and returns null (login without an invitation, N38).
 * Profile fields of a returning user are refreshed from the verified payload (never from a client field, TG-12).
 */
export async function findOrCreateUser(env: Env, tg: TelegramUser, opts: { readonly allowCreate: boolean | ((tx: Transaction) => Promise<boolean>) }): Promise<LoginUser | null> {
  return env.store.runTransaction(async (tx) => {
    const index = (await tx.get(paths.telegramIndex(tg.id))) as TelegramIndexDoc | null;
    if (index) {
      const existing = (await tx.get(paths.profile(index.uid))) as ProfileDoc | null;
      if (existing) {
        // Refresh what Telegram sent; the display name the user chose himself stays (AC-ID-6): only the raw fields change.
        await tx.update(paths.profile(index.uid), toDoc({ firstName: tg.firstName, lastName: tg.lastName, username: tg.username, photoUrl: tg.photoUrl }));
        return { uid: index.uid, created: false };
      }
    }
    // The permission to create is decided here, in the same transaction as the creation (reads precede the first write).
    const allowed = typeof opts.allowCreate === 'function' ? await opts.allowCreate(tx) : opts.allowCreate;
    if (!allowed) return null;

    let uid: UserId | undefined;
    for (let i = 0; i < MAX_UID_ATTEMPTS && !uid; i++) {
      const candidate = newUserId(env.rand);
      if ((await tx.get(paths.profile(candidate))) === null) uid = candidate;
    }
    if (!uid) throw new Error('could not allocate a user id');

    const profile: ProfileDoc = {
      uid,
      telegramId: tg.id,
      displayName: displayNameOf(tg),
      firstName: tg.firstName,
      ...(tg.lastName !== undefined ? { lastName: tg.lastName } : {}),
      ...(tg.username !== undefined ? { username: tg.username } : {}),
      ...(tg.photoUrl !== undefined ? { photoUrl: tg.photoUrl } : {}),
      createdAt: env.clock.now(),
    };
    const user: UserDoc = { uid, isAdmin: false, teamIds: [] };
    await tx.set(paths.telegramIndex(tg.id), toDoc({ uid } satisfies TelegramIndexDoc));
    await tx.set(paths.profile(uid), toDoc(profile));
    // The platform's ACL record (docs/04 6.1) is written in the same transaction: an account without it could not pass the Rules gate.
    await tx.set(paths.access(uid), toDoc({ enabled: true, globalRole: 'user', email: '', apps: { futsal: 'viewer' } } satisfies AccessDoc));
    await tx.set(paths.user(uid), toDoc(user));
    return { uid, created: true };
  });
}
