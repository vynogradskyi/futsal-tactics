import type { Result } from './result';
import type { TelegramLoginPayload } from './auth';
import type { TeamId, TeamRole } from './types';

export type PersonaKind = 'admin' | 'teamAdmin' | 'player' | 'stranger' | 'former';

/** A synthetic person of the fake backend. Names are invented; no real data. */
export interface PersonaInfo {
  readonly id: string;
  readonly displayName: string;
  readonly kind: PersonaKind;
}

/**
 * Local test login (fake builds only, never in `off` or `real`): lets a developer or a test log in as a synthetic person through the
 * same `AuthPort.signInWithTelegram` path the real widget uses, and create an invitation link as one of them. Nothing here exists in
 * a production build.
 */
export interface DevTools {
  personas(): readonly PersonaInfo[];
  /** A payload signed with the synthetic bot token, so the REAL verifier runs. */
  loginPayload(personaId: string, inviteToken?: string): Promise<TelegramLoginPayload>;
  teams(): Promise<readonly { readonly id: TeamId; readonly name: string }[]>;
  /** The join path (`/join#<token>`) of a new invitation made by that persona. */
  createInvitationLink(personaId: string, teamId: TeamId, role: TeamRole): Promise<Result<string>>;
}
