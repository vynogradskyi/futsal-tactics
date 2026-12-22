import { fixedClock } from '@/core/ports';
import type { TeamId, TeamRole, UserId } from '@/core/ports';
import { toDoc } from '../../backend/src/model';
import type { MemberDoc, TeamDoc } from '../../backend/src/model';
import type { Env } from '../../backend/src/env';
import { paths } from '../../backend/src/paths';
import { MemoryStore } from '../../backend/src/store/memory';
import { findOrCreateUser } from '../../backend/src/users';
import type { TelegramUser } from '../../backend/src/telegram';
import { seededRand, testHasher } from './rand';

export const T0 = 1_700_000_000_000;

export interface World extends Env {
  readonly clock: ReturnType<typeof fixedClock>;
  readonly store: MemoryStore;
}

export const makeWorld = (seed = 1): World => ({ store: new MemoryStore(), clock: fixedClock(T0), rand: seededRand(seed), hasher: testHasher });

/** A synthetic Telegram identity; ids and usernames are invented. */
export const tgUser = (id: number, firstName = 'Synthetic', username?: string): TelegramUser => ({
  id,
  firstName,
  ...(username !== undefined ? { username } : {}),
  authDate: T0 / 1000,
});

export async function newUser(w: World, id: number, firstName = 'Synthetic', username?: string): Promise<UserId> {
  const r = await findOrCreateUser(w, tgUser(id, firstName, username), { allowCreate: true });
  return r!.uid;
}

/** A team with the given members written directly (what slice 3's endpoints will produce). */
export async function seedTeam(w: World, teamId: TeamId, members: ReadonlyArray<readonly [UserId, TeamRole, string]>): Promise<void> {
  const team: TeamDoc = {
    id: teamId,
    name: `Team ${teamId}`,
    status: 'active',
    memberCount: members.length,
    teamAdmins: members.filter(([, r]) => r === 'teamAdmin').map(([uid, , displayName]) => ({ uid, displayName })),
    createdAt: T0,
  };
  await w.store.set(paths.team(teamId), toDoc(team));
  for (const [uid, role, displayName] of members) {
    await w.store.set(paths.member(teamId, uid), toDoc({ uid, role, displayName, joinedAt: T0, revokedAt: null } satisfies MemberDoc));
    const u = (await w.store.get(paths.user(uid)))!;
    await w.store.update(paths.user(uid), { teamIds: [...(u['teamIds'] as string[]), teamId] });
  }
}
