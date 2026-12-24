import type { AuditRecord, Invitation, Member, Profile, Session, Tactic, TacticComment, TacticSummary, Team } from '@/core/ports';
import { invitationStatus, previewOf } from '@/core/teams';
import type { AuditDoc, CommentDoc, InviteDoc, MemberDoc, ProfileDoc, TacticDoc, TeamDoc, UserDoc } from './model';

/**
 * Projections from stored (server) documents to the shapes that cross the ports. Each builds the answer FIELD BY FIELD
 * (a whitelist), so nothing a stored document happens to hold (the Telegram id, a username, the token hash, a label of
 * someone else) can reach a client (AC-ID-2, AC-ID-3, N43). Never spread a stored document into an answer.
 */

const TELEGRAM_HOSTS = /(^|\/\/|\.)(t\.me|telegram\.org|telegram\.me|telesco\.pe|cdn\d*\.telegram-cdn\.org)(\/|$)/i;

/**
 * A member's picture is shown only when it is an https URL that does not point at Telegram and does not embed the username
 * (AC-ID-4: the widget URL form is `t.me/i/userpic/.../<username>.jpg`). Otherwise there is no picture (the UI shows initials).
 */
export function safePictureUrl(url: string | undefined, username: string | undefined): string | undefined {
  if (url === undefined || !url.startsWith('https://')) return undefined;
  if (TELEGRAM_HOSTS.test(url)) return undefined;
  if (username !== undefined && username.length >= 3 && url.toLowerCase().includes(username.toLowerCase())) return undefined;
  return url;
}

export function toProfile(p: ProfileDoc): Profile {
  const pictureUrl = safePictureUrl(p.photoUrl, p.username);
  return { uid: p.uid, displayName: p.displayName, ...(pictureUrl !== undefined ? { pictureUrl } : {}), ...(p.language !== undefined ? { language: p.language } : {}) };
}

export function toSession(user: UserDoc, profile: ProfileDoc): Session {
  return { uid: user.uid, profile: toProfile(profile), isAdmin: user.isAdmin, teamIds: [...user.teamIds] };
}

export function toMember(m: MemberDoc): Member {
  return { uid: m.uid, role: m.role, displayName: m.displayName, joinedAt: m.joinedAt };
}

/** The team document as members and the Admin see it: name, status, count and the team admin list. */
export function toTeam(t: TeamDoc): Team {
  return { id: t.id, name: t.name, status: t.status, memberCount: t.memberCount, teamAdmins: t.teamAdmins.map((a) => ({ uid: a.uid, displayName: a.displayName })) };
}

/** What a team admin sees of an invitation: never the token or its hash. */
export function toInvitation(i: InviteDoc, now: number): Invitation {
  return {
    id: i.id,
    teamId: i.teamId,
    role: i.role,
    ...(i.label !== undefined ? { label: i.label } : {}),
    createdBy: i.createdBy,
    createdAt: i.createdAt,
    expiresAt: i.expiresAt,
    status: invitationStatus(i, now),
  };
}

export function toAudit(a: AuditDoc): AuditRecord {
  return {
    op: a.op,
    teamId: a.teamId,
    ...(a.targetUid !== undefined ? { targetUid: a.targetUid } : {}),
    byUid: a.byUid,
    ...(a.selfPromotion !== undefined ? { selfPromotion: a.selfPromotion } : {}),
    at: a.at,
  };
}

export function toSummary(t: TacticDoc): TacticSummary {
  return { id: t.id, teamId: t.teamId, title: t.title, tags: [...t.tags], visibility: t.visibility, authorUid: t.authorUid, stepCount: t.stepCount, version: t.version, updatedAt: t.updatedAt, preview: previewOf(t.content) };
}

export const toTactic = (t: TacticDoc): Tactic => ({
  id: t.id, teamId: t.teamId, title: t.title, tags: [...t.tags], visibility: t.visibility, authorUid: t.authorUid, stepCount: t.stepCount, version: t.version, updatedAt: t.updatedAt, content: t.content,
});

export const toComment = (c: CommentDoc): TacticComment => ({ id: c.id, tacticId: c.tacticId, authorUid: c.authorUid, body: c.body, createdAt: c.createdAt, ...(c.version !== undefined && c.version !== 1 ? { version: c.version } : {}), ...(c.editedAt !== undefined ? { editedAt: c.editedAt } : {}) });
