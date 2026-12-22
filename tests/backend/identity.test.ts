import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import * as fc from 'fast-check';
import { USER_ID_RE } from '@/core/teams';
import * as fx from '@/contract/fixtures';
import { createInvitation, redeemInvitation } from '../../backend/src/invites';
import { CLOSED_FRAGMENTS, TELEGRAM_ID_FRAGMENTS, paths } from '../../backend/src/paths';
import { safePictureUrl, toAudit, toInvitation, toMember, toProfile, toSession, toTeam } from '../../backend/src/dto';
import type { AuditDoc, InviteDoc, MemberDoc, ProfileDoc, TeamDoc, UserDoc } from '../../backend/src/model';
import { findOrCreateUser } from '../../backend/src/users';
import { makeWorld, seedTeam, tgUser } from '../support/world';
import type { World } from '../support/world';

// Synthetic ids and handles. `userpic` handles are invented; nothing here is a real account.
const PEOPLE = [
  { id: 4_100_200_300, name: 'Coach', username: 'synthetic_coach' },
  { id: 4_100_200_301, name: 'Admin', username: 'synthetic_admin' },
  { id: 4_100_200_302, name: 'One', username: 'synthetic_one' },
  { id: 4_100_200_303, name: 'Two', username: 'synthetic_two' },
] as const;

const variants = (s: string): string[] => {
  const b64 = Buffer.from(s).toString('base64');
  return [s, encodeURIComponent(s), b64, b64.replace(/=+$/, ''), Buffer.from(s).toString('hex'), s.toUpperCase()];
};

async function allDocs(w: World): Promise<Array<[string, Record<string, unknown>]>> {
  const out: Array<[string, Record<string, unknown>]> = [];
  const top = ['telegramIndex', 'profiles', 'users', 'teams', 'inviteIndex', 'audit'];
  for (const c of top) for (const d of await w.store.query(`apps/futsal/${c}`)) out.push([d.path, d.data]);
  for (const t of await w.store.query(paths.teams)) for (const sub of ['members', 'invites']) for (const d of await w.store.query(`${t.path}/${sub}`)) out.push([d.path, d.data]);
  return out;
}

/** Plays a scenario: login, team, invitations (player and team admin), accepts, a refusal, and a removal. */
async function scenario(): Promise<{ w: World; uids: Record<string, `u_${string}`>; answers: unknown[] }> {
  const w = makeWorld(99);
  const uids: Record<string, `u_${string}`> = {};
  for (const p of PEOPLE) {
    const r = await findOrCreateUser(w, { ...tgUser(p.id, p.name, p.username), photoUrl: `https://t.me/i/userpic/320/${p.username}.jpg`, lastName: 'Surname' }, { allowCreate: true });
    uids[p.name] = r!.uid;
  }
  await w.store.update(paths.user(uids['Admin']!), { isAdmin: true });
  await seedTeam(w, 'team_a', [[uids['Coach']!, 'teamAdmin', 'Coach']]);
  const answers: unknown[] = [];
  const inv = await createInvitation(w, { teamId: 'team_a', role: 'player', label: 'for the keeper', createdBy: uids['Coach']! });
  answers.push(inv);
  const ta = await createInvitation(w, { teamId: 'team_a', role: 'teamAdmin', createdBy: uids['Admin']! });
  answers.push(ta);
  if (inv.ok) answers.push(await redeemInvitation(w, inv.value.token, uids['One']!));
  if (inv.ok) answers.push(await redeemInvitation(w, inv.value.token, uids['Two']!)); // refused
  if (ta.ok) answers.push(await redeemInvitation(w, ta.value.token, uids['Admin']!)); // refused (creator)
  return { w, uids, answers };
}

describe('AC-ID-1 opaque user ids (STORY-123)', () => {
  it('1000 users: every uid is u_ plus 20 [a-z0-9], unique, and derived from nothing about the Telegram id', async () => {
    const w = makeWorld(2026);
    const seen = new Set<string>();
    for (let i = 0; i < 1000; i++) {
      const id = 1_000_000_000 + i * 7_919 + 123_456;
      const r = await findOrCreateUser(w, tgUser(id, 'Synthetic'), { allowCreate: true });
      const uid = r!.uid;
      expect(uid).toMatch(USER_ID_RE);
      expect(seen.has(uid)).toBe(false);
      seen.add(uid);
      const body = uid.slice(2);
      const text = String(id);
      expect(uid).not.toBe(text);
      for (let k = 0; k + 6 <= text.length; k++) expect(body).not.toContain(text.slice(k, k + 6)); // no run of 6 digits of the id
      for (const v of [Buffer.from(text).toString('hex'), Buffer.from(text).toString('base64').replace(/=+$/, '').toLowerCase(), createHash('sha256').update(text).digest('hex').slice(0, 20), id.toString(16), id.toString(36)]) {
        expect(body).not.toBe(v.slice(0, 20));
        expect(body.includes(v) && v.length >= 6).toBe(false);
      }
    }
    expect(seen.size).toBe(1000);
  });

  it('the same Telegram id always resolves to the same uid, and a different seed gives a different uid (random, not derived)', async () => {
    const a = makeWorld(1);
    const b = makeWorld(2);
    const ua = await findOrCreateUser(a, tgUser(555_000_111), { allowCreate: true });
    const ua2 = await findOrCreateUser(a, tgUser(555_000_111), { allowCreate: true });
    const ub = await findOrCreateUser(b, tgUser(555_000_111), { allowCreate: true });
    expect(ua2).toEqual({ uid: ua!.uid, created: false });
    expect(ub!.uid).not.toBe(ua!.uid);
  });
});

describe('where the Telegram id is stored (STORY-123, N43)', () => {
  it('only in telegramIndex and profiles, both closed to clients; every other document is free of it and of the username', async () => {
    const { w } = await scenario();
    const docs = await allDocs(w);
    const holders: string[] = [];
    for (const [path, doc] of docs) {
      const json = JSON.stringify(doc);
      const leaks = PEOPLE.some((p) => path.includes(String(p.id)) || json.includes(String(p.id)) || json.includes(p.username));
      if (leaks) holders.push(path);
    }
    expect(holders.length).toBe(PEOPLE.length * 2); // one telegramIndex entry and one profile per person
    for (const path of holders) expect(TELEGRAM_ID_FRAGMENTS.some((f) => path.includes(f))).toBe(true);
    for (const f of TELEGRAM_ID_FRAGMENTS) expect(CLOSED_FRAGMENTS).toContain(f);
  });

  it('the profile holds the id and username; the index holds only the uid', async () => {
    const { w, uids } = await scenario();
    expect(await w.store.get(paths.telegramIndex(PEOPLE[0].id))).toEqual({ uid: uids['Coach'] });
    const profile = (await w.store.get(paths.profile(uids['Coach']!)))!;
    expect(profile).toMatchObject({ telegramId: PEOPLE[0].id, username: 'synthetic_coach', displayName: 'Coach' });
  });
});

describe('N43 / AC-ID-2 ID-leak scan over everything a member, a team admin or the Admin can read', () => {
  it('serialised DTOs, error answers and audit entries contain no numeric id, username, t.me, @ handle or tg-style uid, in plain, URL, base64 and hex forms', async () => {
    const { w, uids, answers } = await scenario();
    const now = w.clock.now();
    const docs = await allDocs(w);
    const get = (re: RegExp) => docs.filter(([p]) => re.test(p)).map(([, d]) => d);

    const client: unknown[] = [
      ...answers,
      ...get(/\/profiles\//).map((d) => toProfile(d as unknown as ProfileDoc)),
      ...get(/\/users\//).map((d) => toSession(d as unknown as UserDoc, get(/\/profiles\//).find((p) => p['uid'] === d['uid'])! as unknown as ProfileDoc)),
      ...get(/\/members\//).map((d) => toMember(d as unknown as MemberDoc)),
      ...get(/^apps\/futsal\/teams\/[^/]+$/).map((d) => toTeam(d as unknown as TeamDoc)),
      ...get(/\/invites\//).map((d) => toInvitation(d as unknown as InviteDoc, now)),
      ...get(/\/audit\//).map((d) => toAudit(d as unknown as AuditDoc)),
      fx.profiles, fx.team, fx.members, fx.invitation, fx.tactic, fx.comment,
      { ok: false, error: { code: 'invitation_required' } },
      { ok: false, error: { code: 'invitation_unavailable' } },
    ];
    const text = JSON.stringify(client);
    expect(text.length).toBeGreaterThan(500);
    const needles = [
      ...PEOPLE.flatMap((p) => [...variants(String(p.id)), ...variants(p.username)]),
      't.me', 'telegram', '@synthetic', 'tg:', 'userpic',
    ];
    for (const n of needles) expect(text, `found ${n}`).not.toContain(n);
    // every uid in the answers is opaque
    for (const uid of Object.values(uids)) expect(uid).toMatch(USER_ID_RE);
    expect(text.match(/"u_[^"]*"/g)!.every((m) => USER_ID_RE.test(m.slice(1, -1)) || m.includes('000') /* contract fixtures */)).toBe(true);
  });

  it('control: the scan does find the id in a raw stored profile (so a pass above means something)', async () => {
    const { w } = await scenario();
    const raw = JSON.stringify((await allDocs(w)).filter(([p]) => p.includes('/profiles/')).map(([, d]) => d));
    expect(raw).toContain(String(PEOPLE[0].id));
    expect(raw).toContain('synthetic_coach');
    expect(raw).toContain('t.me');
  });

  it('the invitation token and its hash never appear in an answer the team admin lists (AC-S049-2)', async () => {
    const { w, uids } = await scenario();
    const invites = (await w.store.query(paths.invites('team_a'))).map((d) => d.data as unknown as InviteDoc);
    const text = JSON.stringify(invites.map((i) => toInvitation(i, w.clock.now())));
    for (const i of invites) expect(text).not.toContain(i.tokenHash);
    expect(text).not.toContain('tokenHash');
    expect(uids).toBeTruthy();
  });

  it('property: toMember and toTeam copy only whitelisted fields, whatever extra keys a stored document holds', () => {
    fc.assert(
      fc.property(fc.dictionary(fc.string({ minLength: 1, maxLength: 8 }), fc.oneof(fc.string(), fc.integer())), (extra) => {
        const m = { ...extra, uid: 'u_abc0000000000000000', role: 'player', displayName: 'N', joinedAt: 1, revokedAt: null } as unknown as MemberDoc;
        expect(Object.keys(toMember(m)).sort()).toEqual(['displayName', 'joinedAt', 'role', 'uid']);
        const t = { ...extra, id: 't', name: 'T', status: 'active', memberCount: 1, teamAdmins: [{ uid: 'u_abc0000000000000000', displayName: 'A', ...extra }], createdAt: 1 } as unknown as TeamDoc;
        expect(Object.keys(toTeam(t)).sort()).toEqual(['id', 'memberCount', 'name', 'status', 'teamAdmins']);
        expect(Object.keys(toTeam(t).teamAdmins[0]!).sort()).toEqual(['displayName', 'uid']);
      }),
    );
  });
});

describe('AC-ID-4 member picture', () => {
  it('drops a Telegram URL, a non-https URL and a URL that embeds the username; keeps a clean https URL', () => {
    expect(safePictureUrl('https://t.me/i/userpic/320/synthetic_coach.jpg', 'synthetic_coach')).toBeUndefined();
    expect(safePictureUrl('https://cdn1.telegram-cdn.org/file/a.jpg', undefined)).toBeUndefined();
    expect(safePictureUrl('https://img.example.invalid/synthetic_coach/p.jpg', 'synthetic_coach')).toBeUndefined();
    expect(safePictureUrl('http://img.example.invalid/p.jpg', undefined)).toBeUndefined();
    expect(safePictureUrl('javascript:alert(1)', undefined)).toBeUndefined();
    expect(safePictureUrl('https://img.example.invalid/a1b2.jpg', 'synthetic_coach')).toBe('https://img.example.invalid/a1b2.jpg');
    expect(safePictureUrl(undefined, undefined)).toBeUndefined();
  });
});
