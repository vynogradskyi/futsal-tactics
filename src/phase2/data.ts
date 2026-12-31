import { useEffect, useState, useSyncExternalStore } from 'react';
import type { ApiErrorCode, Session, Team } from '@/core/ports';
import { resolveActiveTeam, teamView } from '@/core/teams';
import { activeTeamStore } from '@/adapters/activeTeamStore';
import type { Phase2Key } from '@/i18n/en.phase2';
import { useServices, useWatch } from './session';
import { applyView, useView } from './view';
import { rememberTeams, useKnownTeams } from './knownTeams';

/** My teams, from the live list (the Admin's list holds every team, so it is cut to the ones he belongs to). `all` is the list as the server gave it. */
export function useMyTeams(session: Session) {
  const { teams } = useServices();
  const w = useWatch<readonly Team[]>(`teams:${session.uid}`, (d, e) => teams.watchTeams(d, e));
  const mine = w.data?.filter((t) => session.teamIds.includes(t.id));
  const ids = session.teamIds.join(',');
  useEffect(() => {
    if (w.data) rememberTeams(session.uid, w.data.filter((t) => ids.split(',').includes(t.id)));
  }, [w.data, ids, session.uid]);
  return { mine, all: w.data, error: w.error };
}

/**
 * The active team of this account (STORY-053): the remembered one while he still belongs to it, else the first. `teams` is the list in the
 * order of the server. Library lists (slice 7) read `active` and call `setActive`; the sheet of views does the same.
 */
export function useActiveTeam(session: Session, keepLast = false) {
  const live = useMyTeams(session).mine;
  const last = useKnownTeams(session.uid);
  // `keepLast`: only the view host (the sheet of views) asks for it, so that it does not vanish while the rebuilt page waits for its list.
  const mine = live ?? (keepLast ? last?.filter((t) => session.teamIds.includes(t.id)) : undefined);
  const stored = useSyncExternalStore(activeTeamStore.subscribe, () => activeTeamStore.read(session.uid), () => null);
  // In a team view that team is the active one at once (STORY-143): a page that opens by Back must not read the team of the view it left.
  const { view } = useView(session);
  const wanted = view?.kind === 'team' ? view.teamId : stored;
  const active = mine ? mine.find((t) => t.id === resolveActiveTeam(mine.map((t) => t.id), wanted)) ?? null : undefined;
  // Choosing a team is entering its view, so the view that is current follows. A link to a tactic of another own team does the same, in the Admin
  // view too: the page then shows that team's content, so the header says so (STORY-143, decision in the task's result section).
  return { teams: mine, active, setActive: (id: string): void => applyView(session.uid, teamView(id), false) };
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
