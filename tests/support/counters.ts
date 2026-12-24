import { expect } from 'vitest';
import { paths } from '../../backend/src/paths';
import type { Store } from '../../backend/src/store/Store';

/**
 * STORY-140: the counters document and the `commentCount` fields must equal what the data says. Call it after every mutation in a
 * test. `present` demands the counters document (after the first save it must exist); without it an absent document is accepted
 * (a team that has not been written to since counters were introduced). `commentCount` is checked wherever the tactic has one.
 */
export async function assertCountersMatchData(store: Store, teamId: string, opts: { present?: boolean } = {}): Promise<void> {
  const tactics = await store.query(paths.tactics(teamId));
  let shared = 0;
  const own: Record<string, number> = {};
  for (const t of tactics) {
    if (t.data['visibility'] === 'team') shared++;
    const a = t.data['authorUid'];
    if (typeof a === 'string') own[`own_${a}`] = (own[`own_${a}`] ?? 0) + 1;
    if (typeof t.data['commentCount'] === 'number') {
      expect(t.data['commentCount'], `commentCount of ${t.id}`).toBe((await store.query(paths.comments(teamId, t.id))).length);
    }
  }
  const doc = await store.get(paths.teamCounters(teamId));
  if (doc === null) {
    if (opts.present) expect.fail('the counters document is missing');
    return;
  }
  expect(doc).toEqual({ v: 1, shared, ...own });
}
