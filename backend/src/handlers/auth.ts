import { err, ok } from '@/core/ports';
import type { Result } from '@/core/ports';
import type { Ctx, Req, UserCtx } from '../ctx';
import { toSession } from '../dto';
import { invitationValidIn, peekInvitation, redeemInvitation } from '../invites';
import type { AccessDoc, ProfileDoc, UserDoc } from '../model';
import { paths } from '../paths';
import { verify } from '../telegram';
import { findOrCreateUser } from '../users';
import { resumeDeletion } from './account';

/**
 * POST /auth/telegram (docs/04 5.1, N38). Verify the payload, then resolve the user:
 * - a returning user (an account exists) logs in; a token he sends is ignored (login does not consume an invitation);
 * - a new user is created ONLY through a currently valid invitation. Without a token: `invitation_required`; with an
 *   invalid one: `invitation_unavailable`. In both cases nothing at all is written (no account, index entry or profile);
 * - an account being deleted gets no session: the deletion is carried on and the answer is `account_deleting` (STORY-043);
 * - a disabled account (`users/{uid}.disabled`, or `access/{uid}` missing, disabled or without the futsal app) is `forbidden`;
 *   a token already issued is refused by the platform within about 30 s (its ACL cache).
 * Every failure of the proof itself is the same `invalid`. The session token comes from the injected `TokenMinter`.
 */
export async function authTelegram(ctx: Ctx, req: Req): Promise<Result<unknown>> {
  const body = req.body as { fields: Record<string, string>; inviteToken?: string };
  const proof = await verify(body.fields, { botToken: ctx.botToken, now: ctx.clock.now() });
  if (!proof.ok) return err('invalid');

  // The invitation is checked INSIDE the transaction that may create the account (one atomic step: valid and created, or nothing).
  // Residual risk, by design: the invitation can still be used up or revoked between this login and the following
  // `invitations.accept`; the account then exists without a team (an empty account is harmless and can accept a new link).
  const token = body.inviteToken;
  const login = await findOrCreateUser(ctx, proof.value, { allowCreate: token === undefined ? false : (tx) => invitationValidIn(tx, ctx, token) });
  if (!login) return err(body.inviteToken === undefined ? 'invitation_required' : 'invitation_unavailable');

  const user = (await ctx.store.get(paths.user(login.uid))) as UserDoc | null;
  const profile = (await ctx.store.get(paths.profile(login.uid))) as ProfileDoc | null;
  // An account being deleted gets NO session: the deletion goes on within this call (the person has proved who he is) and the answer says so. When it
  // has finished, the next login meets no account at all (a stranger's login: `invitation_required`).
  if (user?.deleting === true) {
    await resumeDeletion(ctx, login.uid);
    return err('account_deleting');
  }
  if (!user || !profile || user.disabled === true) return err('forbidden');
  // The platform's ACL record is the kill switch (docs/04 N11): a missing or disabled one, or one without the futsal app, gets no token.
  const access = (await ctx.store.get(paths.access(login.uid))) as AccessDoc | null;
  if (!access || access.enabled !== true || !['viewer', 'editor'].includes(access.apps?.futsal ?? '')) return err('forbidden');
  const customToken = await ctx.minter.mint(login.uid, { futsal: true });
  return ok({ customToken, session: toSession(user, profile) });
}

export async function invitationsPeek(ctx: Ctx, req: Req): Promise<Result<unknown>> {
  return peekInvitation(ctx, (req.body as { token: string }).token);
}

export async function invitationsAccept(ctx: UserCtx, req: Req): Promise<Result<unknown>> {
  return redeemInvitation(ctx, (req.body as { token: string }).token, ctx.uid);
}

export async function sessionGet(ctx: UserCtx): Promise<Result<unknown>> {
  const user = (await ctx.store.get(paths.user(ctx.uid))) as UserDoc | null;
  const profile = (await ctx.store.get(paths.profile(ctx.uid))) as ProfileDoc | null;
  return user && profile ? ok(toSession(user, profile)) : err('forbidden');
}
