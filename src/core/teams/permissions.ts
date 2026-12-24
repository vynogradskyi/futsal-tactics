import type { TacticVisibility, TeamRole, UserId } from '@/core/ports';
import { isActiveMember, isTeamAdmin, teamIsOpen } from './roles';
import type { Actor, Membership, TeamFacts } from './roles';

/**
 * The permission matrix: the single source of truth for what a signed-in person may do, shared by the UI (to hide
 * controls), the backend handlers (to refuse) and the rules tests (to derive the expected answer).
 * Deny by default: an unknown action, a missing fact or a closed team is a refusal. A `true` answer is necessary, not
 * sufficient: the handlers still check state (last team admin, quotas, invitation validity, ...).
 *
 * Sources: docs/04 6.4 (Rules sketch), 6.6 (invitations, promotion), 6.7 (N1 to N50), docs/03 5.6 (role matrix).
 */

/** Actions that read or write team CONTENT. The Admin has no right on any of them except through a team role (admin blindness). */
export const CONTENT_ACTIONS = [
  'tactic.read',
  'tactic.create',
  'tactic.update',
  'tactic.delete',
  'comment.read',
  'comment.create',
  'comment.update',
  'comment.delete',
  'roster.read',
  'roster.write',
  'squad.read',
  'squad.write',
  'sticker.read',
  'sticker.write',
  'photo.read',
  'photo.write',
  'content.count',
] as const;

export const STRUCTURE_ACTIONS = [
  'team.create',
  'team.rename',
  'team.delete',
  'team.read-members',
  'invitation.create',
  'invitation.list',
  'invitation.revoke',
  'invitation.redeem',
  'member.remove',
  'member.leave',
  'member.promote',
  'member.demote',
  'audit.read',
] as const;

export const ACTIONS = [...STRUCTURE_ACTIONS, ...CONTENT_ACTIONS] as const;
export type Action = (typeof ACTIONS)[number];
export type ContentAction = (typeof CONTENT_ACTIONS)[number];

const ACTION_SET: ReadonlySet<string> = new Set(ACTIONS);
export const isAction = (a: string): a is Action => ACTION_SET.has(a);

/** Facts about the thing the action is about. Anything not given is "does not exist / not known", which denies. */
export interface PermissionContext {
  /** The team the action is in. */
  readonly team?: TeamFacts | undefined;
  /** The actor's own membership of that team. */
  readonly membership?: Membership | undefined;
  /** The tactic acted on (`authorUid` null = former member). */
  readonly tactic?: { readonly authorUid: UserId | null; readonly visibility: TacticVisibility } | undefined;
  readonly comment?: { readonly authorUid: UserId | null } | undefined;
  /** For invitation actions: the role the invitation grants. */
  readonly invitation?: { readonly role: TeamRole } | undefined;
  /** For member actions: the person acted on and his membership of the team. */
  readonly target?: { readonly uid: UserId; readonly membership?: Membership | undefined } | undefined;
}

export function can(actor: Actor, action: string, ctx: PermissionContext = {}): boolean {
  if (!isAction(action)) return false;
  const member = teamIsOpen(ctx.team) && isActiveMember(ctx.membership);
  const teamAdmin = teamIsOpen(ctx.team) && isTeamAdmin(ctx.membership);
  const sharedTactic = ctx.tactic?.visibility === 'team';

  switch (action) {
    case 'team.create':
      return actor.isAdmin;
    case 'team.rename':
      return actor.isAdmin && teamIsOpen(ctx.team);
    case 'team.delete':
      // Also allowed while `deleting`: a repeated delete finishes the job (docs/04 6.6).
      return actor.isAdmin && ctx.team !== undefined;
    case 'team.read-members':
      // The Admin reads names and member lists only, also of a team in `deleting` (docs/04 6.4, N10).
      return (actor.isAdmin && ctx.team !== undefined) || member;
    case 'invitation.create':
    case 'invitation.list':
    case 'invitation.revoke':
      // Player invitations: a team admin of that team. Team-admin invitations: the Admin only (N39). A Player: nothing.
      if (ctx.invitation === undefined) return false;
      return ctx.invitation.role === 'teamAdmin' ? actor.isAdmin && teamIsOpen(ctx.team) : teamAdmin;
    case 'invitation.redeem':
      // Any signed-in person may try; validity, ownership and the cap are decided by the invitation state machine.
      return true;
    case 'member.remove':
      return teamAdmin && isActiveMember(ctx.target?.membership);
    case 'member.leave':
      return member;
    case 'member.promote':
    case 'member.demote':
      // The Admin only; the target must be an ACTIVE member of that team. An Admin who is a Player of the team may promote
      // himself (owner decision 21.12.2026, audited); an Admin who is not a member has no target to promote himself to.
      return actor.isAdmin && teamIsOpen(ctx.team) && isActiveMember(ctx.target?.membership);
    case 'audit.read':
      // The team's own audit trail: team admins of an open team. Not the Admin (admin blindness), not players.
      return teamAdmin;
    case 'tactic.read':
      return member && ctx.tactic !== undefined && (sharedTactic || (ctx.tactic.authorUid !== null && ctx.tactic.authorUid === actor.uid));
    case 'tactic.create':
      return member;
    case 'tactic.update':
      return member && ctx.tactic !== undefined && ctx.tactic.authorUid !== null && ctx.tactic.authorUid === actor.uid;
    case 'tactic.delete':
      // The author deletes his own; a team admin of THIS team may delete (never edit) a FORMER member's tactic (N8, N50).
      return member && ctx.tactic !== undefined && (ctx.tactic.authorUid === actor.uid || (ctx.tactic.authorUid === null && teamAdmin));
    case 'comment.read':
    case 'comment.create':
      return member && sharedTactic;
    case 'comment.update':
      // The comment's AUTHOR only (STORY-066, PM ruling 5): never a team admin (who may delete), never the tactic's author, never the Admin,
      // never a former member (his comments have no author) and nobody for a comment whose author left (`authorUid` null).
      return member && sharedTactic && ctx.comment !== undefined && ctx.comment.authorUid !== null && ctx.comment.authorUid === actor.uid;
    case 'comment.delete':
      // The comment's author and any team admin of that team; never the tactic's author, never the Admin (N41).
      return member && sharedTactic && ctx.comment !== undefined && ((ctx.comment.authorUid !== null && ctx.comment.authorUid === actor.uid) || teamAdmin);
    case 'roster.read':
    case 'squad.read':
    case 'sticker.read':
    case 'photo.read':
      return member;
    case 'roster.write':
    case 'squad.write':
    case 'sticker.write':
    case 'photo.write':
      return teamAdmin;
    case 'content.count':
      return member;
  }
}

/** True when the Admin promotes himself: the audit record then carries `selfPromotion: true` (docs/04 6.6, N48). */
export const isSelfPromotion = (actor: Actor, ctx: PermissionContext): boolean =>
  actor.isAdmin && ctx.target !== undefined && ctx.target.uid === actor.uid && isActiveMember(ctx.target.membership);
