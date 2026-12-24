/**
 * FROZEN COPY of the response schemas and routes of the LIVE client: `src/contract/schemas.ts` and `src/contract/routes.ts` of
 * `main` at commit bdc25e4 (the build that runs in production in phase 2). Do NOT edit it to make a test pass.
 * Rule (docs/09 7.2, sdlc/rules.md): every answer of a route the live client calls must still parse here; `tests/backend/liveCompat.test.ts`
 * parses the real answers of the backend with these schemas. When a new client goes live, re-freeze this file from the new `main`.
 */
import { z } from 'zod';


/**
 * Runtime schemas of everything that crosses the client/backend boundary. zod is imported only from phase 2 chunks,
 * the backend and tests, never from the main entry (lint rule, tests/unit/boundaries.test.ts).
 * The compile-time checks at the end keep these schemas equal to the port types in `src/core/ports/types.ts`.
 */

const court = { width: 4000, height: 2000, margin: 200 };
const recording = { titleMax: 80, descriptionMax: 500, maxActionsPerStep: 11, maxSteps: 100 };

/** Opaque user id: `u_` plus random lowercase letters and digits. */
const userId = z.templateLiteral(['u_', z.string().regex(/^[a-z0-9]{8,40}$/)]);
const id = z.string().min(1).max(64);
const millis = z.number().int().nonnegative();
/** Identifiers inside a tactic: plain ASCII tokens (kept equal to `SAFE_ID_RE` of core/teams/validate.ts by a property test). */
const tokenId = (max: number) => z.string().min(1).max(max).regex(/^[A-Za-z0-9_-]+$/);

/** Integer centimetres; centres may stand in the out-of-play margin around the court (board bounds, `boundsOf`). */
const coordX = z.number().int().min(-court.margin).max(court.width + court.margin);
const coordY = z.number().int().min(-court.margin).max(court.height + court.margin);

const spot = z.strictObject({
  x: coordX,
  y: coordY,
  hold: z.strictObject({ by: tokenId(32), angle: z.number().int().min(0).max(359) }).optional(),
});

const tacticPiece = z.strictObject({
  id: tokenId(32),
  side: z.union([z.literal(1), z.literal(2)]),
  kind: z.enum(['player', 'gk', 'ball']),
  number: z.string().max(3).regex(/^[0-9]*$/).optional(),
  rosterId: tokenId(64).optional(),
  stickerId: tokenId(64).optional(),
});

const hexColor = z.string().regex(/^#[0-9A-Fa-f]{6}$/);

/**
 * The saved tactic: initial layout plus the actions of each step. Strict objects: a `from` or `after` key (keyframes)
 * or any other unknown key is rejected, the same as names and images inside a tactic.
 */
const tacticContent = z
  .strictObject({
    schemaVersion: z.number().int().nonnegative(),
    courtType: z.enum(['full', 'half']),
    sideColors: z.strictObject({ s1: hexColor, s2: hexColor }),
    pieces: z.array(tacticPiece).min(1).max(32),
    initial: z.record(z.string(), spot),
    steps: z
      .array(
        z.strictObject({
          title: z.string().max(recording.titleMax),
          description: z.string().max(recording.descriptionMax),
          actions: z
            .array(z.strictObject({ pieceId: tokenId(32), to: spot }))
            .min(1)
            .max(recording.maxActionsPerStep),
        }),
      )
      .max(recording.maxSteps),
  })
  .superRefine((t, ctx) => {
    const ids = new Set(t.pieces.map((p) => p.id));
    if (ids.size !== t.pieces.length) ctx.addIssue({ code: 'custom', message: 'duplicate piece id', path: ['pieces'] });
    for (const key of Object.keys(t.initial)) if (!ids.has(key)) ctx.addIssue({ code: 'custom', message: 'unknown piece', path: ['initial', key] });
    for (const p of ids) if (!(p in t.initial)) ctx.addIssue({ code: 'custom', message: 'piece without a position', path: ['initial', p] });
    for (const [key, sp] of Object.entries(t.initial)) if (sp.hold && !ids.has(sp.hold.by)) ctx.addIssue({ code: 'custom', message: 'unknown piece', path: ['initial', key, 'hold', 'by'] });
    t.steps.forEach((s, i) => {
      const seen = new Set<string>();
      s.actions.forEach((a, j) => {
        if (!ids.has(a.pieceId)) ctx.addIssue({ code: 'custom', message: 'unknown piece', path: ['steps', i, 'actions', j, 'pieceId'] });
        if (seen.has(a.pieceId)) ctx.addIssue({ code: 'custom', message: 'one action per piece per step', path: ['steps', i, 'actions', j, 'pieceId'] });
        seen.add(a.pieceId);
        if (a.to.hold && !ids.has(a.to.hold.by)) ctx.addIssue({ code: 'custom', message: 'unknown piece', path: ['steps', i, 'actions', j, 'to', 'hold', 'by'] });
      });
    });
  });

const profile = z.strictObject({
  uid: userId,
  displayName: z.string().min(1).max(64),
  pictureUrl: z.string().max(512).optional(),
  language: z.enum(['en', 'ru', 'uk']).optional(),
});

const teamRole = z.enum(['teamAdmin', 'player']);

const team = z.strictObject({
  id,
  name: z.string().min(1).max(60),
  status: z.enum(['active', 'deleting']),
  memberCount: z.number().int().nonnegative(),
  teamAdmins: z.array(z.strictObject({ uid: userId, displayName: z.string().max(64) })),
});

const member = z.strictObject({
  uid: userId,
  role: teamRole,
  displayName: z.string().max(64),
  joinedAt: millis,
});

const invitation = z.strictObject({
  id,
  teamId: id,
  role: teamRole,
  label: z.string().max(30).optional(),
  createdBy: userId,
  createdAt: millis,
  expiresAt: millis,
  status: z.enum(['pending', 'used', 'revoked', 'expired']),
});

const invitationCreated = z.strictObject({ invitation, token: z.string().min(16).max(128) });

const auditRecord = z.strictObject({
  op: z.enum(['promote', 'demote', 'invite', 'accept', 'revoke', 'remove', 'leave', 'teamCreate', 'teamDelete']),
  teamId: id,
  targetUid: userId.optional(),
  byUid: userId,
  selfPromotion: z.boolean().optional(),
  at: millis,
});

const tacticVisibility = z.enum(['private', 'team']);

const tacticInput = z.strictObject({
  title: z.string().max(60),
  tags: z.array(z.string().min(1).max(24)).max(8),
  visibility: tacticVisibility,
  content: tacticContent,
});

/** The first position of a tactic, for a list card (a projection of the content; see `TacticPreview`). */
const tacticPreview = z.strictObject({
  courtType: z.enum(['full', 'half']),
  sideColors: z.strictObject({ s1: hexColor, s2: hexColor }),
  pieces: z.array(tacticPiece).min(1).max(32),
  initial: z.record(z.string(), spot),
});

const tacticSummary = z.strictObject({
  id,
  teamId: id,
  title: z.string().max(60),
  tags: z.array(z.string()),
  visibility: tacticVisibility,
  authorUid: userId.nullable(),
  stepCount: z.number().int().nonnegative(),
  version: z.number().int().positive(),
  updatedAt: millis,
  preview: tacticPreview,
});

const tactic = tacticSummary.omit({ preview: true }).extend({ content: tacticContent });

const comment = z.strictObject({
  id,
  tacticId: id,
  authorUid: userId.nullable(),
  body: z.string().min(1).max(500),
  createdAt: millis,
});

const session = z.strictObject({
  uid: userId,
  profile,
  isAdmin: z.boolean(),
  teamIds: z.array(id),
});

/** Closed error body: a code and nothing else (no free text, no team names, no ids). */
const apiError = z.strictObject({
  code: z.enum(['invitation_required', 'invitation_unavailable', 'forbidden', 'not_found', 'quota', 'rate_limited', 'invalid', 'revoked']),
});


const s = { teamRole, session, profile, team, member, invitation, invitationCreated, tactic, tacticSummary, tacticInput, tacticVisibility, comment, auditRecord, apiError } as const;
const empty = z.strictObject({});
const teamName = z.strictObject({ name: z.string().min(1).max(60) });
const token = z.strictObject({ token: z.string().min(16).max(128) });

const routes = [
  { id: 'auth.telegram', method: 'POST', path: '/auth/telegram', auth: 'public', req: z.strictObject({ fields: z.record(z.string(), z.string()), inviteToken: z.string().min(16).max(128).optional() }), res: z.strictObject({ customToken: z.string().min(1), session: s.session }), errors: ['invitation_required', 'invitation_unavailable', 'invalid', 'rate_limited'] },
  { id: 'invitations.peek', method: 'POST', path: '/invitations/peek', auth: 'public', req: token, res: z.strictObject({ teamName: z.string() }), errors: ['invitation_unavailable', 'rate_limited'] },
  { id: 'invitations.accept', method: 'POST', path: '/invitations/accept', auth: 'user', req: token, res: z.strictObject({ teamId: z.string() }), errors: ['invitation_unavailable', 'quota', 'rate_limited'] },
  { id: 'session.get', method: 'GET', path: '/session', auth: 'user', req: empty, res: s.session, errors: ['forbidden'] },
  { id: 'profile.update', method: 'PATCH', path: '/profile', auth: 'user', req: z.strictObject({ displayName: z.string().min(1).max(64).optional(), language: s.profile.shape.language }), res: s.profile, errors: ['forbidden', 'invalid', 'rate_limited'] },
  { id: 'teams.create', method: 'POST', path: '/teams', auth: 'user', req: teamName, res: s.team, errors: ['forbidden', 'quota', 'invalid'] },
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
  { id: 'tactics.save', method: 'POST', path: '/teams/:teamId/tactics', auth: 'user', req: s.tacticInput, res: s.tactic, errors: ['forbidden', 'not_found', 'quota', 'invalid', 'revoked'] },
  { id: 'tactics.update', method: 'PATCH', path: '/teams/:teamId/tactics/:tacticId', auth: 'user', req: z.strictObject({ input: s.tacticInput, expectedVersion: z.number().int().positive() }), res: s.tactic, errors: ['forbidden', 'not_found', 'invalid'] },
  { id: 'tactics.delete', method: 'DELETE', path: '/teams/:teamId/tactics/:tacticId', auth: 'user', req: empty, res: empty, errors: ['forbidden', 'not_found'] },
  { id: 'comments.add', method: 'POST', path: '/teams/:teamId/tactics/:tacticId/comments', auth: 'user', req: z.strictObject({ body: z.string().min(1).max(500) }), res: s.comment, errors: ['forbidden', 'not_found', 'quota', 'invalid', 'rate_limited'] },
  { id: 'comments.delete', method: 'DELETE', path: '/teams/:teamId/tactics/:tacticId/comments/:commentId', auth: 'user', req: empty, res: empty, errors: ['forbidden', 'not_found'] },
] as const;


/**
 * Read routes. In production the client reads these through Firestore listeners behind the ports (PP-3 neutral, no route);
 * the backend answers the same questions here, with the same `can()` filtering, for the fake backend, tests and the
 * emulator-free HTTP path. They are kept apart from `routes` (the writes) so the platform can drop them with no change to
 * the write contract.
 */
const readRoutes = [
  { id: 'profile.get', method: 'GET', path: '/profile', auth: 'user', req: empty, res: s.profile, errors: ['forbidden'] },
  { id: 'teams.list', method: 'GET', path: '/teams', auth: 'user', req: empty, res: z.array(s.team), errors: ['forbidden'] },
  { id: 'members.list', method: 'GET', path: '/teams/:teamId/members', auth: 'user', req: empty, res: z.array(s.member), errors: ['forbidden', 'not_found'] },
  { id: 'tactics.list', method: 'GET', path: '/teams/:teamId/tactics', auth: 'user', req: z.strictObject({ visibility: s.tacticVisibility.optional(), tag: z.string().max(24).optional(), q: z.string().max(60).optional() }), res: z.array(s.tacticSummary), errors: ['forbidden', 'not_found'] },
  { id: 'tactics.get', method: 'GET', path: '/teams/:teamId/tactics/:tacticId', auth: 'user', req: empty, res: s.tactic, errors: ['forbidden', 'not_found'] },
  { id: 'comments.list', method: 'GET', path: '/teams/:teamId/tactics/:tacticId/comments', auth: 'user', req: empty, res: z.array(s.comment), errors: ['forbidden', 'not_found'] },
] as const;


export const liveRoutes: readonly { id: string; res: z.ZodType; req: z.ZodType }[] = [...routes, ...readRoutes];
export const liveApiError = apiError;
export const liveRouteById = (id: string) => {
  const x = liveRoutes.find((q) => q.id === id);
  if (!x) throw new Error(`No live route ${id}`);
  return x;
};
