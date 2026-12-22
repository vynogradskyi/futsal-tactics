import { useEffect, useState, useSyncExternalStore } from 'react';
import type { ApiErrorCode, Session, Team } from '@/core/ports';
import { resolveActiveTeam } from '@/core/teams';
import { activeTeamStore } from '@/adapters/activeTeamStore';
import type { Phase2Key } from '@/i18n/en.phase2';
import { useServices, useWatch } from './session';

/** My teams, from the live list (the Admin's list holds every team, so it is cut to the ones he belongs to). `all` is the list as the server gave it. */
export function useMyTeams(session: Session) {
  const { teams } = useServices();
  const w = useWatch<readonly Team[]>(`teams:${session.uid}`, (d, e) => teams.watchTeams(d, e));
  return { mine: w.data?.filter((t) => session.teamIds.includes(t.id)), all: w.data, error: w.error };
}

/**
 * The active team of this account (STORY-053): the remembered one while he still belongs to it, else the first. `teams` is the list in the
 * order of the server. Library lists (slice 7) read `active` and call `setActive`; the chip in the top bar does the same.
 */
export function useActiveTeam(session: Session) {
  const { mine } = useMyTeams(session);
  const stored = useSyncExternalStore(activeTeamStore.subscribe, () => activeTeamStore.read(session.uid), () => null);
  const active = mine ? mine.find((t) => t.id === resolveActiveTeam(mine.map((t) => t.id), stored)) ?? null : undefined;
  return { teams: mine, active, setActive: (id: string): void => activeTeamStore.write(session.uid, id) };
}

/** The one message a refusal code gets (a closed set, so no free text from the server ever reaches the screen). */
export function errorKey(code: ApiErrorCode): Phase2Key {
  switch (code) {
    case 'forbidden':
      return 'err.forbidden';
    case 'not_found':
    case 'revoked':
      return 'err.gone';
    case 'rate_limited':
      return 'err.rateLimited';
    case 'quota':
      return 'err.quota';
    default:
      return 'err.generic';
  }
}

/** The current time for "N days left" texts, refreshed every minute so an open page does not show a stale expiry. */
export function useNow(): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 60_000);
    return () => window.clearInterval(id);
  }, []);
  return now;
}
