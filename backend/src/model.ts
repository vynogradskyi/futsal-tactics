import type { DocData } from './store/Store';
import type { AuditRecord, TeamRole, TeamStatus, UserId } from '@/core/ports';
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
  readonly createdAt: number;
}

/** Mirror for the UI, server-written, own read only. */
export interface UserDoc {
  readonly uid: UserId;
  readonly isAdmin: boolean;
  readonly teamIds: readonly string[];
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
