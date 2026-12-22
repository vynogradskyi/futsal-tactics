import type { Tactic, TacticsRepo, Team } from '@/core/ports';

/** What a tactic id may look like before it is worth a request (the contract's `id`: a plain token of at most 64 characters). */
export const TACTIC_ID_RE = /^[A-Za-z0-9_-]{1,64}$/;

export type Lookup = { readonly tactic: Tactic; readonly team: Team } | 'missing' | 'error';

/**
 * Finds a tactic by its id in the person's teams, in the given order (STORY-060). The address holds only the id, so each team is asked.
 * Only "not found" and "forbidden" are answers about the tactic; a malformed id makes no request and is missing. If no team has it and
 * EVERY refusal was one of those two it is `missing`; if any call failed otherwise (offline, rate limit, a thrown error) it is `error`,
 * because that team may well hold it, and the page offers a retry instead of a false "not found". `isAlive` stops the walk when the page left.
 */
export async function lookupTactic(repo: Pick<TacticsRepo, 'getTactic'>, teams: readonly Team[], id: string, isAlive: () => boolean = () => true): Promise<Lookup | null> {
  if (!TACTIC_ID_RE.test(id)) return 'missing';
  let transient = false;
  for (const team of teams) {
    try {
      const r = await repo.getTactic(team.id, id);
      if (!isAlive()) return null;
      if (r.ok) return { tactic: r.value, team };
      if (r.error.code !== 'not_found' && r.error.code !== 'forbidden') transient = true;
    } catch {
      if (!isAlive()) return null;
      transient = true;
    }
  }
  return transient ? 'error' : 'missing';
}
