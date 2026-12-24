import type { OnData, OnError, Result, Unsubscribe } from './result';
import type { AuditRecord, InvitationCreated, InvitationId, Invitation, Member, Team, TeamId, TeamRole, UserId } from './types';

export interface TeamsApi {
  /** Teams the signed-in user belongs to; the Admin sees every team (name and members only). */
  watchTeams(onData: OnData<readonly Team[]>, onError: OnError): Unsubscribe;
  watchMembers(teamId: TeamId, onData: OnData<readonly Member[]>, onError: OnError): Unsubscribe;
  watchInvitations(teamId: TeamId, onData: OnData<readonly Invitation[]>, onError: OnError): Unsubscribe;

  /** Admin only. `requestId`: optional idempotency key of one create action (same meaning as in `TacticsRepo.saveTactic`; STORY-141). */
  createTeam(name: string, requestId?: string): Promise<Result<Team>>;
  renameTeam(teamId: TeamId, name: string): Promise<Result<Team>>;
  /** Admin only; hard and irreversible. `confirmName` must equal the team name. */
  deleteTeam(teamId: TeamId, confirmName: string): Promise<Result<void>>;

  /** `teamAdmin` invitations: Admin only. `player` invitations: team admin of that team. */
  createInvitation(teamId: TeamId, input: { readonly role: TeamRole; readonly label?: string }): Promise<Result<InvitationCreated>>;
  revokeInvitation(teamId: TeamId, invitationId: InvitationId): Promise<Result<void>>;

  /** Admin only. Refused for the last team admin. */
  promote(teamId: TeamId, uid: UserId): Promise<Result<Member>>;
  demote(teamId: TeamId, uid: UserId): Promise<Result<Member>>;

  /** The caller leaves; refused for the last team admin. */
  leaveTeam(teamId: TeamId): Promise<Result<void>>;
  /** Team admin of that team. */
  removeMember(teamId: TeamId, uid: UserId): Promise<Result<void>>;

  /** Closed audit log; the Admin of the platform reads it through the owner's tooling, not the app (kept for the fake backend and tests). */
  listAudit(teamId: TeamId): Promise<Result<readonly AuditRecord[]>>;
}
