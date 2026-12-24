import { teamsConfig } from '@/core/teams/config';
import { err, ok } from '@/core/ports';
import type { Result } from '@/core/ports';
import type { UserCtx, Req } from '../ctx';
import { toProfile } from '../dto';
import { toDoc } from '../model';
import type { MemberDoc, ProfileDoc, TeamDoc, UserDoc } from '../model';
import { paths } from '../paths';
import { codePoints, sanitizeLine } from '../sanitize';

export async function profileGet(ctx: UserCtx): Promise<Result<unknown>> {
  const profile = (await ctx.store.get(paths.profile(ctx.uid))) as ProfileDoc | null;
  return profile ? ok(toProfile(profile)) : err('forbidden');
}

/**
 * Own display name (1 to 30 characters, plain text) and language. The display name is copied into the member records and the
 * team admin summaries of the user's teams in the SAME transaction, so the lists never show an old name (AC-ID-6).
 */
export async function profileUpdate(ctx: UserCtx, req: Req): Promise<Result<unknown>> {
  const body = req.body as { displayName?: string; language?: 'en' | 'ru' | 'uk' };
  if (body.displayName === undefined && body.language === undefined) return err('invalid');
  let displayName: string | undefined;
  if (body.displayName !== undefined) {
    const clean = sanitizeLine(body.displayName);
    if (clean === null || codePoints(clean) < 1 || codePoints(clean) > teamsConfig.displayNameMax) return err('invalid');
    displayName = clean;
  }
  return ctx.store.runTransaction(async (tx) => {
    const profile = (await tx.get(paths.profile(ctx.uid))) as ProfileDoc | null;
    const user = (await tx.get(paths.user(ctx.uid))) as UserDoc | null;
    if (!profile || !user) return err('forbidden');
    const teams = await Promise.all(user.teamIds.map((id) => tx.get(paths.team(id))));
    const members = await Promise.all(user.teamIds.map((id) => tx.get(paths.member(id, ctx.uid))));
    const patch = toDoc({ displayName, language: body.language });
    await tx.update(paths.profile(ctx.uid), patch);
    if (displayName !== undefined) {
      for (let i = 0; i < user.teamIds.length; i++) {
        const m = members[i] as unknown as MemberDoc | null;
        const t = teams[i] as unknown as TeamDoc | null;
        if (!m || m.revokedAt !== null || !t) continue;
        await tx.update(paths.member(t.id, ctx.uid), { displayName });
        if (t.teamAdmins.some((a) => a.uid === ctx.uid)) {
          await tx.update(paths.team(t.id), { teamAdmins: t.teamAdmins.map((a) => (a.uid === ctx.uid ? { uid: a.uid, displayName } : a)) });
        }
      }
    }
    return ok(toProfile({ ...profile, ...(patch as Partial<ProfileDoc>) }));
  });
}

/** The person's own privacy-notice acknowledgement (STORY-079), or null when he has not acknowledged any version. */
export async function profilePrivacy(ctx: UserCtx): Promise<Result<unknown>> {
  const user = (await ctx.store.get(paths.user(ctx.uid))) as UserDoc | null;
  return user ? ok({ ack: user.privacyAck ?? null }) : err('forbidden');
}

/**
 * Stores "I understand" for a notice version with the SERVER time (never the client's). A higher version replaces a lower one; the same or a
 * lower version changes nothing (the first time stays), so a repeat is harmless. Stored on the user's own document, which is deleted with the account.
 */
export async function profileAcknowledgePrivacy(ctx: UserCtx, req: Req): Promise<Result<unknown>> {
  const { version } = req.body as { version: number };
  return ctx.store.runTransaction(async (tx) => {
    const user = (await tx.get(paths.user(ctx.uid))) as UserDoc | null;
    if (!user) return err('forbidden');
    if (user.privacyAck !== undefined && user.privacyAck.version >= version) return ok({ ack: user.privacyAck });
    const ack = { version, at: ctx.clock.now() };
    await tx.update(paths.user(ctx.uid), { privacyAck: ack });
    return ok({ ack });
  });
}
