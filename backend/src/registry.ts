import { err } from '@/core/ports';
import type { Result } from '@/core/ports';
import { allRoutes } from '@/contract/routes';
import type { Route } from '@/contract/routes';
import type { Ctx, Handler, Req, UserHandler } from './ctx';
import { loadActor } from './ctx';
import { pruneAudit } from './prune';
import { SAFE_ID } from './handlers/access';
import { authTelegram, invitationsAccept, invitationsPeek, sessionGet } from './handlers/auth';
import { profileAcknowledgePrivacy, profileGet, profilePrivacy, profileUpdate } from './handlers/profile';
import { accountDelete } from './handlers/account';
import { commentsAdd, commentsDelete, commentsList, commentsUpdate } from './handlers/comments';
import { invitationsCreate, invitationsList, invitationsRevoke } from './handlers/invitations';
import { auditList, membersDemote, membersLeave, membersPromote, membersRemove } from './handlers/members';
import { tacticsDelete, tacticsGet, tacticsList, tacticsSave, tacticsUpdate } from './handlers/tactics';
import { membersList, teamsCreate, teamsDelete, teamsList, teamsRename } from './handlers/teams';

type Entry = { readonly public: Handler } | { readonly user: UserHandler };

const entries: Readonly<Record<string, Entry>> = {
  'auth.telegram': { public: authTelegram },
  'invitations.peek': { public: invitationsPeek },
  'invitations.accept': { user: invitationsAccept },
  'session.get': { user: sessionGet },
  'profile.get': { user: profileGet },
  'profile.update': { user: profileUpdate },
  'profile.privacy': { user: profilePrivacy },
  'profile.acknowledgePrivacy': { user: profileAcknowledgePrivacy },
  'account.delete': { user: accountDelete },
  'teams.list': { user: teamsList },
  'teams.create': { user: teamsCreate },
  'teams.rename': { user: teamsRename },
  'teams.delete': { user: teamsDelete },
  'members.list': { user: membersList },
  'invitations.create': { user: invitationsCreate },
  'invitations.list': { user: invitationsList },
  'invitations.revoke': { user: invitationsRevoke },
  'members.promote': { user: membersPromote },
  'members.demote': { user: membersDemote },
  'members.remove': { user: membersRemove },
  'members.leave': { user: membersLeave },
  'audit.list': { user: auditList },
  'tactics.save': { user: tacticsSave },
  'tactics.update': { user: tacticsUpdate },
  'tactics.delete': { user: tacticsDelete },
  'tactics.list': { user: tacticsList },
  'tactics.get': { user: tacticsGet },
  'comments.add': { user: commentsAdd },
  'comments.update': { user: commentsUpdate },
  'comments.delete': { user: commentsDelete },
  'comments.list': { user: commentsList },
};

/** Every route of the table has exactly one handler (a unit test keeps the two in step). */
export const handledRouteIds = (): string[] => Object.keys(entries);

export const routeOf = (id: string): Route | undefined => allRoutes.find((r) => r.id === id);

/**
 * Runs one route: validates the request against the contract (strict: unknown keys, `from` and `after` keyframes and the
 * like are `invalid`), checks the path parameters, for signed-in routes loads the account (none, or disabled: `forbidden`),
 * applies the rate limit, then calls the handler. Public routes are limited per client key, signed-in routes per user.
 */
export async function dispatch(ctx: Ctx, routeId: string, req: Req): Promise<Result<unknown>> {
  const route = routeOf(routeId);
  const entry = entries[routeId];
  if (!route || !entry) throw new Error(`No handler for route ${routeId}`);
  if (!Object.values(req.params).every((p) => SAFE_ID.test(p))) return err('not_found');

  if ('public' in entry) {
    if (!ctx.limiter.allow(`c:${ctx.clientKey}`, routeId)) return err('rate_limited');
    const parsed = route.req.safeParse(req.body);
    return parsed.success ? entry.public(ctx, { params: req.params, body: parsed.data }) : err('invalid');
  }
  const actor = await loadActor(ctx, routeId);
  if (!actor.ok) return actor;
  if (!ctx.limiter.allow(`u:${actor.value.uid}`, routeId)) return err('rate_limited');
  const parsed = route.req.safeParse(req.body);
  if (!parsed.success) return err('invalid');
  const result = await entry.user({ ...ctx, uid: actor.value.uid, actor: actor.value }, { params: req.params, body: parsed.data });
  await pruneAudit(ctx); // lazy and best effort (STORY-140): at most one pass an hour per instance, never fails the request
  return result;
}
