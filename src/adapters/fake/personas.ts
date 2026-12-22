import type { PersonaInfo, PersonaKind } from '@/core/ports';

/**
 * The synthetic people of the fake backend. Every name and Telegram id is invented (the ids are in a range that is not used
 * by anything real and they never leave this module and the closed store documents). `team` is the seeded team (`A` or `B`)
 * the person belongs to, `former` was a member of `A` and was removed, `stranger` has no account and no invitation.
 */
export interface PersonaSpec extends PersonaInfo {
  readonly telegramId: number;
  readonly team?: 'A' | 'B';
}

const p = (id: string, displayName: string, kind: PersonaKind, telegramId: number, team?: 'A' | 'B'): PersonaSpec => ({ id, displayName, kind, telegramId, ...(team ? { team } : {}) });

export const PERSONAS: readonly PersonaSpec[] = [
  p('admin', 'Avery Admin', 'admin', 910_000_001),
  p('coachA', 'Casey Coach', 'teamAdmin', 910_000_002, 'A'),
  p('coachB', 'Dana Coach', 'teamAdmin', 910_000_003, 'B'),
  p('playerA1', 'Eli Player', 'player', 910_000_004, 'A'),
  p('playerA2', 'Fran Player', 'player', 910_000_005, 'A'),
  p('playerB1', 'Gus Player', 'player', 910_000_006, 'B'),
  p('former', 'Hana Former', 'former', 910_000_007),
  p('stranger', 'Sam Stranger', 'stranger', 910_000_008),
];

export const TEAM_A_NAME = 'Synthetic Falcons';
export const TEAM_B_NAME = 'Synthetic Owls';

export const personaById = (id: string): PersonaSpec | undefined => PERSONAS.find((x) => x.id === id);
