import type { Invitation, Member, Profile, Tactic, TacticComment, TacticContent, Team } from '@/core/ports';

/**
 * Synthetic data only (public repository): invented users, teams and a tiny tactic. No real Telegram ids, names or photos.
 * Ids are fixed so tests are exact.
 */
export const U_ADMIN = 'u_admin000001' as const;
export const U_COACH = 'u_coach000001' as const;
export const U_PLAYER = 'u_player00001' as const;

export const profiles: readonly Profile[] = [
  { uid: U_ADMIN, displayName: 'Synthetic Admin' },
  { uid: U_COACH, displayName: 'Synthetic Coach' },
  { uid: U_PLAYER, displayName: 'Synthetic Player' },
];

export const team: Team = {
  id: 'team_demo1',
  name: 'Demo Team',
  status: 'active',
  memberCount: 2,
  teamAdmins: [{ uid: U_COACH, displayName: 'Synthetic Coach' }],
};

export const members: readonly Member[] = [
  { uid: U_COACH, role: 'teamAdmin', displayName: 'Synthetic Coach', joinedAt: 1_700_000_000_000 },
  { uid: U_PLAYER, role: 'player', displayName: 'Synthetic Player', joinedAt: 1_700_000_100_000 },
];

export const invitation: Invitation = {
  id: 'inv_demo1',
  teamId: team.id,
  role: 'player',
  label: 'new striker',
  createdBy: U_COACH,
  createdAt: 1_700_000_200_000,
  expiresAt: 1_700_000_200_000 + 7 * 24 * 3600 * 1000,
  status: 'pending',
};

/** Two pieces and one step: the smallest valid tactic. */
export const tacticContent: TacticContent = {
  schemaVersion: 0,
  courtType: 'full',
  sideColors: { s1: '#C93A36', s2: '#F2DD40' },
  pieces: [
    { id: 's1-1', side: 1, kind: 'player', number: '7' },
    { id: 'ball', side: 1, kind: 'ball' },
  ],
  initial: { 's1-1': { x: 1000, y: 1000 }, ball: { x: 2000, y: 1000 } },
  steps: [{ title: 'Pass', description: '', actions: [{ pieceId: 'ball', to: { x: 1500, y: 1000 } }] }],
};

export const tactic: Tactic = {
  id: 'tac_demo1',
  teamId: team.id,
  title: 'Demo corner',
  tags: ['corner'],
  visibility: 'team',
  authorUid: U_COACH,
  stepCount: 1,
  version: 1,
  updatedAt: 1_700_000_300_000,
  content: tacticContent,
};

export const comment: TacticComment = {
  id: 'com_demo1',
  tacticId: tactic.id,
  authorUid: U_PLAYER,
  body: 'Looks good.',
  createdAt: 1_700_000_400_000,
  version: 1,
};
