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
