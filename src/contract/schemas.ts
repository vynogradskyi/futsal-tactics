import { z } from 'zod';
import { config } from '@/core/config';
import { REQUEST_ID_RE } from '@/core/teams/ids';
import type {
  AuditRecord,
  Invitation,
  Member,
  Profile,
  Tactic,
  TacticComment,
  TacticContent,
  Team,
} from '@/core/ports';

/**
 * Runtime schemas of everything that crosses the client/backend boundary. zod is imported only from phase 2 chunks,
 * the backend and tests, never from the main entry (lint rule, tests/unit/boundaries.test.ts).
 * The compile-time checks at the end keep these schemas equal to the port types in `src/core/ports/types.ts`.
 */

const { court, recording } = config;

/** Opaque user id: `u_` plus random lowercase letters and digits. */
export const userId = z.templateLiteral(['u_', z.string().regex(/^[a-z0-9]{8,40}$/)]);
const id = z.string().min(1).max(64);
const millis = z.number().int().nonnegative();
/** Identifiers inside a tactic: plain ASCII tokens (kept equal to `SAFE_ID_RE` of core/teams/validate.ts by a property test). */
const tokenId = (max: number) => z.string().min(1).max(max).regex(/^[A-Za-z0-9_-]+$/);

/** Integer centimetres; centres may stand in the out-of-play margin around the court (board bounds, `boundsOf`). */
const coordX = z.number().int().min(-court.margin).max(court.width + court.margin);
const coordY = z.number().int().min(-court.margin).max(court.height + court.margin);

export const spot = z.strictObject({
  x: coordX,
  y: coordY,
  hold: z.strictObject({ by: tokenId(32), angle: z.number().int().min(0).max(359) }).optional(),
});

export const tacticPiece = z.strictObject({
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
export const tacticContent = z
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

export const profile = z.strictObject({
  uid: userId,
  displayName: z.string().min(1).max(64),
  pictureUrl: z.string().max(512).optional(),
  language: z.enum(['en', 'ru', 'uk']).optional(),
});

export const teamRole = z.enum(['teamAdmin', 'player']);

export const team = z.strictObject({
  id,
  name: z.string().min(1).max(60),
  status: z.enum(['active', 'deleting']),
  memberCount: z.number().int().nonnegative(),
  teamAdmins: z.array(z.strictObject({ uid: userId, displayName: z.string().max(64) })),
});

export const member = z.strictObject({
  uid: userId,
  role: teamRole,
  displayName: z.string().max(64),
  joinedAt: millis,
});

export const invitation = z.strictObject({
  id,
  teamId: id,
  role: teamRole,
  label: z.string().max(30).optional(),
  createdBy: userId,
  createdAt: millis,
  expiresAt: millis,
  status: z.enum(['pending', 'used', 'revoked', 'expired']),
});

export const invitationCreated = z.strictObject({ invitation, token: z.string().min(16).max(128) });

export const auditRecord = z.strictObject({
  op: z.enum(['promote', 'demote', 'invite', 'accept', 'revoke', 'remove', 'leave', 'teamCreate', 'teamDelete']),
  teamId: id,
  targetUid: userId.optional(),
  byUid: userId,
  selfPromotion: z.boolean().optional(),
  at: millis,
});

export const tacticVisibility = z.enum(['private', 'team']);

/** Optional idempotency key of one create action (STORY-141): one key, one created object per user. An absent key behaves as before. */
export const requestId = z.string().regex(REQUEST_ID_RE);

export const tacticInput = z.strictObject({
  title: z.string().max(60),
  // At most 5 tags (PM ruling 5). The exact rule (1 to 20 code points of letters, digits, space, - _ /, after normalising) is the server's
  // `validateTags`; the contract keeps a bound in UTF-16 units that no valid tag exceeds.
  tags: z.array(z.string().min(1).max(40)).max(5),
  visibility: tacticVisibility,
  content: tacticContent,
});

/** The body of `tactics.save` only; `tactics.update` keeps `tacticInput` (no key there). */
export const tacticSaveInput = tacticInput.extend({ requestId: requestId.optional() });

/** The first position of a tactic, for a list card (a projection of the content; see `TacticPreview`). */
export const tacticPreview = z.strictObject({
  courtType: z.enum(['full', 'half']),
  sideColors: z.strictObject({ s1: hexColor, s2: hexColor }),
  pieces: z.array(tacticPiece).min(1).max(32),
  initial: z.record(z.string(), spot),
});

export const tacticSummary = z.strictObject({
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

export const tactic = tacticSummary.omit({ preview: true }).extend({ content: tacticContent });

export const comment = z.strictObject({
  id,
  tacticId: id,
  authorUid: userId.nullable(),
  body: z.string().min(1).max(500),
  createdAt: millis,
  version: z.number().int().positive().optional(),
  editedAt: millis.optional(),
});

/** The privacy-notice acknowledgement of the signed-in person (STORY-079): the notice version he accepted and when. Never part of `profile` or `session` (the live client's answers stay as they are). */
export const privacyAck = z.strictObject({ version: z.number().int().min(1).max(1000), at: millis });
export const privacyState = z.strictObject({ ack: privacyAck.nullable() });

export const session = z.strictObject({
  uid: userId,
  profile,
  isAdmin: z.boolean(),
  teamIds: z.array(id),
});

/** Closed error body: a code and nothing else (no free text, no team names, no ids). */
export const apiError = z.strictObject({
  blockingTeams: z.array(z.strictObject({ id, name: z.string().min(1).max(60) })).max(20).optional(),
  lastAdmin: z.boolean().optional(),
  code: z.enum(['invitation_required', 'invitation_unavailable', 'forbidden', 'not_found', 'quota', 'rate_limited', 'invalid', 'revoked', 'account_deleting']),
});

// Compile-time: what the schemas parse is accepted wherever a port type is expected (a mismatch fails `npm run typecheck`).
type Accepts<Port, Parsed extends Port> = Parsed;
export type ContractChecks = [
  Accepts<TacticContent, z.infer<typeof tacticContent>>,
  Accepts<Tactic, z.infer<typeof tactic>>,
  Accepts<Team, z.infer<typeof team>>,
  Accepts<Member, z.infer<typeof member>>,
  Accepts<Invitation, z.infer<typeof invitation>>,
  Accepts<TacticComment, z.infer<typeof comment>>,
  Accepts<Profile, z.infer<typeof profile>>,
  Accepts<AuditRecord, z.infer<typeof auditRecord>>,
];
