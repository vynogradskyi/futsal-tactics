import type { Session, Team } from '@/core/ports';

export type MyRole = 'admin' | 'teamAdmin' | 'player';

/** The roles to show on the profile: the platform Admin level, team admin in at least one of my teams, player in at least one other. */
export function myRoles(session: Pick<Session, 'uid' | 'isAdmin' | 'teamIds'>, teams: readonly Team[]): readonly MyRole[] {
  const mine = teams.filter((t) => session.teamIds.includes(t.id));
  const out: MyRole[] = [];
  if (session.isAdmin) out.push('admin');
  if (mine.some((t) => t.teamAdmins.some((a) => a.uid === session.uid))) out.push('teamAdmin');
  if (mine.some((t) => !t.teamAdmins.some((a) => a.uid === session.uid))) out.push('player');
  return out;
}

/** My role in one team (null when I am not a member of it). */
export function roleIn(session: Pick<Session, 'uid' | 'teamIds'>, team: Team): 'teamAdmin' | 'player' | null {
  if (!session.teamIds.includes(team.id)) return null;
  return team.teamAdmins.some((a) => a.uid === session.uid) ? 'teamAdmin' : 'player';
}
