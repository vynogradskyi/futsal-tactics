import type { DocData } from './store/Store';
import type { AuditRecord, TacticContent, TacticVisibility, TeamRole, TeamStatus, UserId } from '@/core/ports';
import type { InvitationRecord } from '@/core/teams';

/**
 * Stored documents (what the Store holds). These are SERVER shapes: they can hold the Telegram id and a username
 * (`ProfileDoc`, `TelegramIndexDoc`) and must never be sent to a client as they are; `dto.ts` projects them to the port
 * types by whitelist. Each is a plain JSON object (no undefined: absent fields are omitted).
 */
export interface TelegramIndexDoc {
  readonly uid: UserId;
}

export interface ProfileDoc {
  readonly uid: UserId;
  /** Server-only. */
  readonly telegramId: number;
  readonly displayName: string;
  readonly firstName: string;
  readonly lastName?: string;
  /** Server-only (own-profile read only, AC-ID-7). */
  readonly username?: string;
  /** Raw Telegram URL: may embed the username (AC-ID-4), never sent as it is. */
  readonly photoUrl?: string;
  /** Interface language the user chose (STORY-044). */
  readonly language?: 'en' | 'ru' | 'uk';
  readonly createdAt: number;
}

/**
 * The platform's ACL document of a futsal account (`access/{uid}`, docs/04 6.1): no e-mail (`''`), no Telegram id. `apps.futsal` is
 * `viewer` for everybody and `editor` for the platform Admin (only the owner's tooling sets that). `globalRole` is never `admin` for
 * a futsal account and no futsal rule reads it (N4).
 */
export interface AccessDoc {
  readonly enabled: boolean;
  readonly globalRole: 'user' | 'admin';
  readonly email: string;
  readonly apps: { readonly futsal?: 'viewer' | 'editor' };
}

/** Mirror for the UI, server-written, own read only. */
export interface UserDoc {
  readonly uid: UserId;
  readonly isAdmin: boolean;
  readonly teamIds: readonly string[];
  /** Set by the platform Admin tooling; a disabled account is refused on its next request (the platform caches this about 30 s, docs/04 N11). */
  readonly disabled?: boolean;
  /** The person's acknowledgement of the privacy notice (STORY-079): the notice version and the server time. Deleted with the user document. */
  readonly privacyAck?: { readonly version: number; readonly at: number };
  /**
   * Account deletion in progress (STORY-043, 080, 081): set first; the access record STAYS enabled until the last transaction; every route except `account.delete` answers `account_deleting`, and a login issues no session.
   * `deleteContent` is the choice made in the first call (a repeat uses it, not the body); `deletingTeams` are the teams still to leave;
   * `affectedTeams` all of them (for the one audit record). The document is deleted LAST.
   */
  readonly deleting?: boolean;
  readonly deleteContent?: boolean;
  readonly deletingTeams?: readonly string[];
  readonly affectedTeams?: readonly string[];
}

/** The single audit record of an account deletion (ruling 2): opaque id, time, teams, whether content went too. No `teamId` field, so no team's audit trail lists it. */
export interface AccountDeleteAuditDoc {
  readonly op: 'accountDelete';
  readonly uid: UserId;
  readonly teamIds: readonly string[];
  readonly contentDeleted: boolean;
  readonly at: number;
}

export interface TeamDoc {
  readonly id: string;
  readonly name: string;
  readonly status: TeamStatus;
  readonly memberCount: number;
  readonly teamAdmins: readonly { readonly uid: UserId; readonly displayName: string }[];
  readonly createdAt: number;
}

export interface MemberDoc {
  readonly uid: UserId;
  readonly role: TeamRole;
  readonly displayName: string;
  readonly joinedAt: number;
  /** null while active. */
  readonly revokedAt: number | null;
  /** True from removal or leave until the anonymising pass has finished; a repeated call resumes it (N44). */
  readonly cleanupPending?: boolean;
  /** While `cleanupPending`: the last tactic id (document id order) whose comments the anonymising pass has finished, so a repeat resumes after it instead of walking the whole team again. */
  readonly cleanupCursor?: string;
}

/** A saved tactic. `authorUid` null = former member. Content holds layout and step actions only (N42). */
export interface TacticDoc {
  readonly id: string;
  readonly teamId: string;
  readonly title: string;
  readonly tags: readonly string[];
  readonly visibility: TacticVisibility;
  readonly authorUid: UserId | null;
  readonly stepCount: number;
  readonly version: number;
  readonly createdAt: number;
  readonly updatedAt: number;
  readonly content: TacticContent;
  /** Comments on this tactic (STORY-140). Absent on a tactic saved before counters existed: the next comment recounts it once. Stored on the tactic document, so team members who can read the tactic can read it through Rules (it is the number of comments they may read anyway); the client projection ignores it and the Admin cannot read tactics at all. Self-heals at the cap (`commentsAdd`). */
  readonly commentCount?: number;
}

export interface CommentDoc {
  readonly id: string;
  readonly tacticId: string;
  readonly authorUid: UserId | null;
  readonly body: string;
  readonly createdAt: number;
  /** Absent on a comment stored before editing existed (counts as 1). */
  readonly version?: number;
  readonly editedAt?: number;
}

/** Unique-name guard: `teamNames/{sha256(lowercased name)}` -> the team that owns the name (closed collection). */
export interface TeamNameDoc {
  readonly teamId: string;
}

export type InviteDoc = InvitationRecord;

export interface InviteIndexDoc {
  readonly teamId: string;
  readonly inviteId: string;
}

export type AuditDoc = AuditRecord;

/** Drops `undefined` fields (a document cannot hold them) and types the result as a Store document. */
export function toDoc(x: object): DocData {
  return Object.fromEntries(Object.entries(x).filter(([, v]) => v !== undefined)) as DocData;
}
