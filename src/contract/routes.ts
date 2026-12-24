import { z } from 'zod';
import * as s from './schemas';

/**
 * The API route table: one entry per endpoint of `platform-api` (docs/04 6.6). The backend router, the fake transport
 * and the contract tests are all built from this table, so they cannot drift apart. Paths are relative to `/v1/futsal`.
 * Rights beyond `auth` (team admin of THAT team, Admin only, ...) are decided by `can()` in the handlers, never here.
 */
export type RouteAuth = 'public' | 'user';
export type RouteMethod = 'GET' | 'POST' | 'PATCH' | 'DELETE';

export interface Route {
  readonly id: string;
  readonly method: RouteMethod;
  readonly path: string;
  readonly auth: RouteAuth;
  readonly req: z.ZodType;
  readonly res: z.ZodType;
  readonly errors: readonly z.infer<typeof s.apiError>['code'][];
}

const empty = z.strictObject({});
const teamName = z.strictObject({ name: z.string().min(1).max(60) });
const teamCreate = z.strictObject({ name: z.string().min(1).max(60), requestId: s.requestId.optional() });
const token = z.strictObject({ token: z.string().min(16).max(128) });

export const routes = [
  { id: 'auth.telegram', method: 'POST', path: '/auth/telegram', auth: 'public', req: z.strictObject({ fields: z.record(z.string(), z.string()), inviteToken: z.string().min(16).max(128).optional() }), res: z.strictObject({ customToken: z.string().min(1), session: s.session }), errors: ['invitation_required', 'invitation_unavailable', 'invalid', 'rate_limited'] },
  { id: 'invitations.peek', method: 'POST', path: '/invitations/peek', auth: 'public', req: token, res: z.strictObject({ teamName: z.string() }), errors: ['invitation_unavailable', 'rate_limited'] },
  { id: 'invitations.accept', method: 'POST', path: '/invitations/accept', auth: 'user', req: token, res: z.strictObject({ teamId: z.string() }), errors: ['invitation_unavailable', 'quota', 'rate_limited'] },
  { id: 'session.get', method: 'GET', path: '/session', auth: 'user', req: empty, res: s.session, errors: ['forbidden'] },
  { id: 'profile.update', method: 'PATCH', path: '/profile', auth: 'user', req: z.strictObject({ displayName: z.string().min(1).max(64).optional(), language: s.profile.shape.language }), res: s.profile, errors: ['forbidden', 'invalid', 'rate_limited'] },
  { id: 'teams.create', method: 'POST', path: '/teams', auth: 'user', req: teamCreate, res: s.team, errors: ['forbidden', 'quota', 'invalid'] },
  { id: 'teams.rename', method: 'PATCH', path: '/teams/:teamId', auth: 'user', req: teamName, res: s.team, errors: ['forbidden', 'not_found', 'invalid'] },
  { id: 'teams.delete', method: 'DELETE', path: '/teams/:teamId', auth: 'user', req: z.strictObject({ confirmName: z.string() }), res: empty, errors: ['forbidden', 'not_found', 'invalid'] },
  { id: 'invitations.create', method: 'POST', path: '/teams/:teamId/invitations', auth: 'user', req: z.strictObject({ role: s.teamRole, label: z.string().max(30).optional() }), res: s.invitationCreated, errors: ['forbidden', 'not_found', 'quota', 'invalid'] },
  { id: 'invitations.list', method: 'GET', path: '/teams/:teamId/invitations', auth: 'user', req: empty, res: z.array(s.invitation), errors: ['forbidden', 'not_found'] },
  { id: 'invitations.revoke', method: 'DELETE', path: '/teams/:teamId/invitations/:invitationId', auth: 'user', req: empty, res: empty, errors: ['forbidden', 'not_found'] },
  { id: 'members.promote', method: 'POST', path: '/teams/:teamId/members/:uid/promote', auth: 'user', req: empty, res: s.member, errors: ['forbidden', 'not_found', 'invalid'] },
  { id: 'members.demote', method: 'POST', path: '/teams/:teamId/members/:uid/demote', auth: 'user', req: empty, res: s.member, errors: ['forbidden', 'not_found', 'invalid'] },
  { id: 'members.remove', method: 'DELETE', path: '/teams/:teamId/members/:uid', auth: 'user', req: empty, res: empty, errors: ['forbidden', 'not_found', 'invalid'] },
  { id: 'members.leave', method: 'POST', path: '/teams/:teamId/leave', auth: 'user', req: empty, res: empty, errors: ['forbidden', 'not_found', 'invalid'] },
  { id: 'audit.list', method: 'GET', path: '/teams/:teamId/audit', auth: 'user', req: empty, res: z.array(s.auditRecord), errors: ['forbidden', 'not_found'] },
  { id: 'tactics.save', method: 'POST', path: '/teams/:teamId/tactics', auth: 'user', req: s.tacticSaveInput, res: s.tactic, errors: ['forbidden', 'not_found', 'quota', 'invalid', 'revoked'] },
  { id: 'tactics.update', method: 'PATCH', path: '/teams/:teamId/tactics/:tacticId', auth: 'user', req: z.strictObject({ input: s.tacticInput, expectedVersion: z.number().int().positive() }), res: s.tactic, errors: ['forbidden', 'not_found', 'invalid'] },
  { id: 'tactics.delete', method: 'DELETE', path: '/teams/:teamId/tactics/:tacticId', auth: 'user', req: empty, res: empty, errors: ['forbidden', 'not_found'] },
  { id: 'comments.add', method: 'POST', path: '/teams/:teamId/tactics/:tacticId/comments', auth: 'user', req: z.strictObject({ body: z.string().min(1).max(500) }), res: s.comment, errors: ['forbidden', 'not_found', 'quota', 'invalid', 'rate_limited'] },
  { id: 'comments.update', method: 'PATCH', path: '/teams/:teamId/tactics/:tacticId/comments/:commentId', auth: 'user', req: z.strictObject({ body: z.string().min(1).max(500), expectedVersion: z.number().int().positive() }), res: s.comment, errors: ['forbidden', 'not_found', 'invalid', 'rate_limited'] },
  { id: 'account.delete', method: 'DELETE', path: '/account', auth: 'user', req: z.strictObject({ deleteContent: z.boolean().optional() }), res: empty, errors: ['forbidden', 'invalid'] },
  { id: 'profile.acknowledgePrivacy', method: 'POST', path: '/profile/privacy', auth: 'user', req: z.strictObject({ version: z.number().int().min(1).max(1000) }), res: s.privacyState, errors: ['forbidden', 'invalid', 'revoked'] },
  { id: 'comments.delete', method: 'DELETE', path: '/teams/:teamId/tactics/:tacticId/comments/:commentId', auth: 'user', req: empty, res: empty, errors: ['forbidden', 'not_found'] },
] as const satisfies readonly Route[];

export type RouteId = (typeof routes)[number]['id'];

/**
 * Read routes. In production the client reads these through Firestore listeners behind the ports (PP-3 neutral, no route);
 * the backend answers the same questions here, with the same `can()` filtering, for the fake backend, tests and the
 * emulator-free HTTP path. They are kept apart from `routes` (the writes) so the platform can drop them with no change to
 * the write contract.
 */
export const readRoutes = [
  { id: 'profile.get', method: 'GET', path: '/profile', auth: 'user', req: empty, res: s.profile, errors: ['forbidden'] },
  { id: 'profile.privacy', method: 'GET', path: '/profile/privacy', auth: 'user', req: empty, res: s.privacyState, errors: ['forbidden', 'revoked'] },
  { id: 'teams.list', method: 'GET', path: '/teams', auth: 'user', req: empty, res: z.array(s.team), errors: ['forbidden'] },
  { id: 'members.list', method: 'GET', path: '/teams/:teamId/members', auth: 'user', req: empty, res: z.array(s.member), errors: ['forbidden', 'not_found'] },
  { id: 'tactics.list', method: 'GET', path: '/teams/:teamId/tactics', auth: 'user', req: z.strictObject({ visibility: s.tacticVisibility.optional(), tag: z.string().max(24).optional(), q: z.string().max(60).optional() }), res: z.array(s.tacticSummary), errors: ['forbidden', 'not_found'] },
  { id: 'tactics.get', method: 'GET', path: '/teams/:teamId/tactics/:tacticId', auth: 'user', req: empty, res: s.tactic, errors: ['forbidden', 'not_found'] },
  { id: 'comments.list', method: 'GET', path: '/teams/:teamId/tactics/:tacticId/comments', auth: 'user', req: empty, res: z.array(s.comment), errors: ['forbidden', 'not_found'] },
] as const satisfies readonly Route[];

export type ReadRouteId = (typeof readRoutes)[number]['id'];
export const allRoutes: readonly Route[] = [...routes, ...readRoutes];

export const routeById = (id: RouteId | ReadRouteId): Route => {
  const r = allRoutes.find((x) => x.id === id);
  if (!r) throw new Error(`Unknown route ${id}`);
  return r;
};
