import { pageAll } from '../../backend/src/paging';
import { paths } from '../../backend/src/paths';
import type { Reader } from '../../backend/src/store/Store';

/**
 * Every document path of the futsal data (except the audit collection) whose path or content mentions one of the `needles`
 * (an old uid, a Telegram id). Account deletion must leave none: the audit record is the only place that may keep the opaque uid.
 */
export async function findTraces(store: Reader, needles: readonly string[]): Promise<string[]> {
  const hits: string[] = [];
  const visit = (path: string, data: unknown): void => {
    const text = `${path}\n${JSON.stringify(data)}`;
    if (needles.some((n) => text.includes(n))) hits.push(path);
  };
  const walk = async (col: string): Promise<Array<{ id: string; path: string }>> => {
    const docs = await pageAll(store, col);
    for (const d of docs) visit(d.path, d.data);
    return docs;
  };
  await walk('access');
  await walk(paths.telegramIndex('x').replace(/\/x$/, ''));
  await walk(paths.profile('x').replace(/\/x$/, ''));
  for (const u of await walk(paths.users)) await walk(paths.idemAll(u.id));
  await walk(paths.inviteIndex('x').replace(/\/x$/, ''));
  await walk(paths.teamName('x').replace(/\/x$/, ''));
  for (const team of await walk(paths.teams)) {
    await walk(paths.members(team.id));
    await walk(paths.invites(team.id));
    await walk(paths.teamMeta(team.id));
    for (const t of await walk(paths.tactics(team.id))) await walk(paths.comments(team.id, t.id));
  }
  return hits;
}

/**
 * The stricter check of the PM ruling of 24.12.2026 (account deletion): after the deletion the numeric Telegram id is nowhere at all (the audit
 * collection included), and the opaque `uid` may remain ONLY in
 *   (a) the tombstone of a team he left EARLIER: a member document that is revoked, whose display name is empty (no name, no avatar, no other text);
 *   (b) `createdBy` or `usedBy` of an invitation (nothing else of the invitation names him);
 *   (c) older audit records and the promotion audit (the `accountDelete` record itself included).
 * Returns every other place that mentions him (the path, then the reason).
 */
export async function findDisallowedTraces(store: Reader, uid: string, telegramId: string): Promise<string[]> {
  const hits: string[] = [];
  const mentions = (x: unknown): boolean => JSON.stringify(x).includes(uid);
  const check = (path: string, data: Record<string, unknown>, kind: 'any' | 'member' | 'invite' | 'audit'): void => {
    if (`${path}\n${JSON.stringify(data)}`.includes(telegramId)) hits.push(`${path}: Telegram id`);
    if (kind === 'audit') return;
    if (kind === 'member') {
      const tomb = data['revokedAt'] !== null && data['revokedAt'] !== undefined && data['displayName'] === '';
      const { uid: own, ...others } = data as { uid?: unknown };
      if (path.endsWith(`/${uid}`) || own === uid) {
        if (!tomb) hits.push(`${path}: a member document of his that is not an anonymous tombstone`);
        else if (mentions(others)) hits.push(`${path}: his id inside a tombstone's other fields`);
      } else if (mentions({ path, data })) hits.push(`${path}: his id in another member's document`);
      return;
    }
    if (kind === 'invite') {
      const rest = { ...data, createdBy: undefined, usedBy: undefined };
      if (mentions({ path, rest })) hits.push(`${path}: his id outside createdBy and usedBy`);
      return;
    }
    if (mentions({ path, data })) hits.push(path);
  };
  const walk = async (col: string, kind: 'any' | 'member' | 'invite' | 'audit'): Promise<Array<{ id: string; path: string }>> => {
    const docs = await pageAll(store, col);
    for (const d of docs) check(d.path, d.data as Record<string, unknown>, kind);
    return docs;
  };
  await walk('access', 'any');
  await walk(paths.telegramIndex('x').replace(/\/x$/, ''), 'any');
  await walk(paths.profile('x').replace(/\/x$/, ''), 'any');
  for (const u of await walk(paths.users, 'any')) await walk(paths.idemAll(u.id), 'any');
  await walk(paths.inviteIndex('x').replace(/\/x$/, ''), 'any');
  await walk(paths.teamName('x').replace(/\/x$/, ''), 'any');
  await walk(paths.auditAll, 'audit');
  for (const team of await walk(paths.teams, 'any')) {
    await walk(paths.members(team.id), 'member');
    await walk(paths.invites(team.id), 'invite');
    await walk(paths.teamMeta(team.id), 'any');
    for (const t of await walk(paths.tactics(team.id), 'any')) await walk(paths.comments(team.id, t.id), 'any');
  }
  return hits;
}
