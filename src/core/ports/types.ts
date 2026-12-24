/**
 * Shapes that cross the ports. Opaque ids only: a Telegram id or username never appears in any of these types
 * (docs/04 6.3, sdlc/project.md "What the reviewer checks"). `src/contract` has the runtime schemas and a compile-time
 * check that they match these types.
 */

/** Opaque user id: `u_` plus random characters. */
export type UserId = `u_${string}`;
export type TeamId = string;
export type InvitationId = string;
export type TacticId = string;
export type CommentId = string;

export type TeamRole = 'teamAdmin' | 'player';
export type TeamStatus = 'active' | 'deleting';

export interface Profile {
  readonly uid: UserId;
  /** Telegram display name only, never the numeric id or the username. */
  readonly displayName: string;
  readonly pictureUrl?: string | undefined;
  /** Interface language chosen by the user (STORY-044); absent = follow the device. */
  readonly language?: 'en' | 'ru' | 'uk' | undefined;
}

export interface Team {
  readonly id: TeamId;
  readonly name: string;
  readonly status: TeamStatus;
  readonly memberCount: number;
  readonly teamAdmins: readonly { readonly uid: UserId; readonly displayName: string }[];
}

export interface Member {
  readonly uid: UserId;
  readonly role: TeamRole;
  readonly displayName: string;
  readonly joinedAt: number;
}

/** What the team admin sees of a pending invitation. The link is returned once, at creation (`InvitationCreated`). */
export interface Invitation {
  readonly id: InvitationId;
  readonly teamId: TeamId;
  readonly role: TeamRole;
  readonly label?: string | undefined;
  readonly createdBy: UserId;
  readonly createdAt: number;
  readonly expiresAt: number;
  readonly status: 'pending' | 'used' | 'revoked' | 'expired';
}

export interface InvitationCreated {
  readonly invitation: Invitation;
  /** Secret token; travels in the URL fragment only and is shown once. */
  readonly token: string;
}

export interface AuditRecord {
  readonly op: 'promote' | 'demote' | 'invite' | 'accept' | 'revoke' | 'remove' | 'leave' | 'teamCreate' | 'teamDelete';
  readonly teamId: TeamId;
  readonly targetUid?: UserId | undefined;
  readonly byUid: UserId;
  readonly selfPromotion?: boolean | undefined;
  readonly at: number;
}

export type CourtType = 'full' | 'half';

export interface TacticPiece {
  readonly id: string;
  readonly side: 1 | 2;
  readonly kind: 'player' | 'gk' | 'ball';
  /** Shirt number only; no names or images are stored in a tactic. */
  readonly number?: string | undefined;
  readonly rosterId?: string | undefined;
  readonly stickerId?: string | undefined;
}

/** Integer centimetres in the canonical full-court frame. `hold` is the possession of the ball (phase 1). */
export interface TacticSpot {
  readonly x: number;
  readonly y: number;
  readonly hold?: { readonly by: string; readonly angle: number } | undefined;
}

/** The saved tactic: initial layout plus the actions of each step. Keyframes (`from`, `after`) are derived, never stored. */
export interface TacticContent {
  readonly schemaVersion: number;
  readonly courtType: CourtType;
  readonly sideColors: { readonly s1: string; readonly s2: string };
  readonly pieces: readonly TacticPiece[];
  readonly initial: Readonly<Record<string, TacticSpot>>;
  readonly steps: readonly {
    readonly title: string;
    readonly description: string;
    readonly actions: readonly { readonly pieceId: string; readonly to: TacticSpot }[];
  }[];
}

export type TacticVisibility = 'private' | 'team';

/**
 * What a card needs to draw the FIRST position of a tactic: the court, the side colours, the pieces' identity (shirt numbers only) and the
 * initial layout. A projection of the saved content (never stored on its own, no names, no images), so a list draws its thumbnails without
 * reading every tactic again.
 */
export type TacticPreview = Pick<TacticContent, 'courtType' | 'sideColors' | 'pieces' | 'initial'>;

export interface TacticSummary {
  readonly id: TacticId;
  readonly teamId: TeamId;
  readonly title: string;
  readonly tags: readonly string[];
  readonly visibility: TacticVisibility;
  /** null = former member. */
  readonly authorUid: UserId | null;
  readonly stepCount: number;
  readonly version: number;
  readonly updatedAt: number;
  readonly preview: TacticPreview;
}

export interface Tactic extends Omit<TacticSummary, 'preview'> {
  readonly content: TacticContent;
}

export interface TacticComment {
  readonly id: CommentId;
  readonly tacticId: TacticId;
  /** null = former member. */
  readonly authorUid: UserId | null;
  readonly body: string;
  readonly createdAt: number;
  /**
   * Starts at 1; every edit adds one (`expectedVersion` of an edit). ABSENT means 1: the server omits it until the comment is edited, because
   * the live client's strict answer schema rejects an unknown field (live-compatibility rule, docs/09 7.2). Read it as `version ?? 1`.
   */
  readonly version?: number | undefined;
  /** Set by an edit only: when the body was last changed. Shown as "(edited)". No history is kept. */
  readonly editedAt?: number | undefined;
}
