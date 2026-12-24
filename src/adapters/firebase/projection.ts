import * as s from '@/contract/schemas';
import type { Member, Tactic, TacticComment, TacticContent, TacticSummary, Team } from '@/core/ports';
import { previewOf } from '@/core/teams';

/**
 * Stored Firestore documents to the shapes of the ports, FIELD BY FIELD (a whitelist), then checked against the contract schemas.
 * Nothing a document happens to hold beyond the listed fields can reach a screen (no Telegram id, no token hash, no label of
 * someone else), and a document that does not fit the contract is dropped, not shown half. The document id is authoritative for `id`.
 * The twin of `backend/src/dto.ts`, which the client may not import (the backend stays out of the real build).
 */
type Raw = Readonly<Record<string, unknown>>;

const summaryOf = (id: string, d: Raw): Record<string, unknown> => ({
  id,
  teamId: d['teamId'],
  title: d['title'],
  tags: d['tags'],
  visibility: d['visibility'],
  authorUid: d['authorUid'] ?? null,
  stepCount: d['stepCount'],
  version: d['version'],
  updatedAt: d['updatedAt'],
});

export function projectTeam(id: string, d: Raw): Team | null {
  const admins = Array.isArray(d['teamAdmins']) ? (d['teamAdmins'] as Raw[]).map((a) => ({ uid: a['uid'], displayName: a['displayName'] })) : d['teamAdmins'];
  const r = s.team.safeParse({ id, name: d['name'], status: d['status'], memberCount: d['memberCount'], teamAdmins: admins });
  return r.success ? (r.data as Team) : null;
}

export function projectMember(id: string, d: Raw): Member | null {
  const r = s.member.safeParse({ uid: id, role: d['role'], displayName: d['displayName'], joinedAt: d['joinedAt'] });
  return r.success ? (r.data as Member) : null;
}

/** A list card draws the first position: the preview is derived from the stored content (never stored on its own), then validated. */
export function projectSummary(id: string, d: Raw): TacticSummary | null {
  const content = d['content'];
  const preview = typeof content === 'object' && content !== null ? previewOf(content as TacticContent) : undefined;
  const r = s.tacticSummary.safeParse({ ...summaryOf(id, d), preview });
  return r.success ? (r.data as TacticSummary) : null;
}

export function projectTactic(id: string, d: Raw): Tactic | null {
  const r = s.tactic.safeParse({ ...summaryOf(id, d), content: d['content'] });
  return r.success ? (r.data as Tactic) : null;
}

export function projectComment(id: string, d: Raw): TacticComment | null {
  const r = s.comment.safeParse({ id, tacticId: d['tacticId'], authorUid: d['authorUid'] ?? null, body: d['body'], createdAt: d['createdAt'], version: d['version'] ?? 1, ...(d['editedAt'] !== undefined ? { editedAt: d['editedAt'] } : {}) });
  return r.success ? (r.data as TacticComment) : null;
}

/** The mirror document `apps/futsal/users/{uid}`: only the two fields the client needs, to know when to re-read its session. */
export function projectMirror(d: Raw): { readonly isAdmin: boolean; readonly teamIds: readonly string[] } {
  const ids = Array.isArray(d['teamIds']) ? (d['teamIds'] as unknown[]).filter((x): x is string => typeof x === 'string') : [];
  return { isAdmin: d['isAdmin'] === true, teamIds: ids };
}

export const list = <T>(items: readonly (T | null)[]): T[] => items.filter((x): x is T => x !== null);
