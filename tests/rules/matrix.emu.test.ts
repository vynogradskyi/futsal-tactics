import type { RulesTestEnvironment } from '@firebase/rules-unit-testing';
import type { Firestore } from 'firebase/firestore';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { can, isTeamAdmin, teamIsOpen } from '@/core/teams';
import type { Actor, Membership, PermissionContext, TeamFacts } from '@/core/teams';
import type { MemberDoc, TacticDoc, TeamDoc } from '../../backend/src/model';
import { paths } from '../../backend/src/paths';
import { ROOT, VALID, allowed, clientFor, readCount, readDoc, readGroup, readList } from './harness';
import type { Token } from './harness';
import { OUTSIDER, buildWorld, closeWorld, rulesEnv } from './world';
import type { World } from './world';

/**
 * Isolation matrix (STORY-090, AC-ISO-*): for every actor kind x resource x operation, the answer of the Firestore Rules equals the
 * answer of `can()` (the single permission matrix) applied to the facts that are actually stored. The EXPECTED side never looks at
 * the rules; it reads the stored team, member and tactic documents and asks `can()`.
 *
 * Where the rules are deliberately NARROWER than `can()` (a list query must prove every row is readable) the oracle says so by
 * name: see `UNPROVABLE` and the team list. Those are the only places where rules and `can()` differ.
 */

let env: RulesTestEnvironment;
let w: World;
const dbs = new Map<string, Firestore>();

interface Facts {
  teams: Map<string, TeamDoc>;
  members: Map<string, MemberDoc>; // `${teamId}/${uid}`
  tactics: Map<string, TacticDoc>; // `${teamId}/${tacticId}`
  access: Map<string, { enabled: boolean; futsal: string }>;
}
let facts: Facts;

async function loadFacts(): Promise<Facts> {
  const f: Facts = { teams: new Map(), members: new Map(), tactics: new Map(), access: new Map() };
  for (const t of await w.store.query(paths.teams)) {
    f.teams.set(t.id, t.data as unknown as TeamDoc);
    for (const m of await w.store.query(paths.members(t.id))) f.members.set(`${t.id}/${m.id}`, m.data as unknown as MemberDoc);
    for (const k of await w.store.query(paths.tactics(t.id))) f.tactics.set(`${t.id}/${k.id}`, k.data as unknown as TacticDoc);
  }
  for (const a of await w.store.query('access')) f.access.set(a.id, { enabled: a.data['enabled'] === true, futsal: String((a.data['apps'] as { futsal?: string }).futsal ?? '') });
  return f;
}

interface Who {
  readonly name: string;
  readonly uid: string | null;
  readonly token: Token | null; // null = unauthenticated
}

/** The platform gate as the oracle sees it (token and access document), kept apart from `can()`. */
function gateOf(who: Who): { open: boolean; admin: boolean } {
  if (who.uid === null || who.token === null) return { open: false, admin: false };
  const tokenOk = who.token.firebase?.sign_in_provider === 'custom' && who.token.futsal === true && /^u_[a-z0-9]{20}$/.test(who.uid);
  const a = facts.access.get(who.uid);
  const open = tokenOk && a !== undefined && a.enabled && (a.futsal === 'viewer' || a.futsal === 'editor');
  return { open, admin: open && a!.futsal === 'editor' };
}

function ctxFor(who: Who, teamId: string): { actor: Actor; base: PermissionContext } {
  const g = gateOf(who);
  const team = facts.teams.get(teamId);
  const m = who.uid ? facts.members.get(`${teamId}/${who.uid}`) : undefined;
  const membership: Membership | undefined = m ? { role: m.role, active: m.revokedAt === null } : undefined;
  const teamFacts: TeamFacts | undefined = team ? { status: team.status } : undefined;
  return { actor: { uid: (who.uid ?? 'anonymous') as never, isAdmin: g.admin }, base: { team: teamFacts, membership } };
}

interface Res {
  readonly name: string;
  run(db: Firestore, who: Who): Promise<unknown>;
  expected(who: Who): boolean;
}

/** Rules are narrower than `can()` here by design: the query cannot prove each row is readable, so it is refused for everybody. */
const UNPROVABLE = (name: string, run: Res['run']): Res => ({ name: `${name} [unprovable query: refused for all]`, run, expected: () => false });
/** Closed to every client. */
const CLOSED = (name: string, run: Res['run']): Res => ({ name: `${name} [closed]`, run, expected: () => false });

const SHARED_SAMPLE = { authorUid: 'u_someoneelse000000000' as never, visibility: 'team' as const };

function resources(): Res[] {
  const out: Res[] = [];
  const teams: Array<[string, string]> = [['T1', w.t1], ['T2', w.t2], ['T3 (deleting)', w.t3]];
  // team document and member list: the Admin and open-team members
  for (const [label, t] of teams) {
    const readMembers = (who: Who): boolean => {
      const { actor, base } = ctxFor(who, t);
      return gateOf(who).open && can(actor, 'team.read-members', base);
    };
    out.push({ name: `${label}: team document get`, run: (db) => readDoc(db, `${ROOT}/teams/${t}`), expected: readMembers });
    out.push({ name: `${label}: members list (revokedAt == null)`, run: (db) => readList(db, `${ROOT}/teams/${t}/members`, ['revokedAt', '==', null]), expected: readMembers });
    out.push({ name: `${label}: members count (revokedAt == null)`, run: (db) => readCount(db, `${ROOT}/teams/${t}/members`, ['revokedAt', '==', null]), expected: readMembers });
    out.push(UNPROVABLE(`${label}: members list without filter`, (db) => readList(db, `${ROOT}/teams/${t}/members`)));
    for (const [uid, who] of [...facts.members.entries()].filter(([k]) => k.startsWith(`${t}/`)).map(([k]) => [k.split('/')[1]!, facts.members.get(k)!] as const)) {
      out.push({
        name: `${label}: member document ${who.revokedAt === null ? who.role : 'tombstone'} get`,
        run: (db) => readDoc(db, `${ROOT}/teams/${t}/members/${uid}`),
        // a tombstone of a removed member is invisible to every client (slice 4 decision)
        expected: (me) => who.revokedAt === null && readMembers(me),
      });
    }
    // tactics
    for (const [key, k] of [...facts.tactics.entries()].filter(([key]) => key.startsWith(`${t}/`))) {
      const tactic = { authorUid: k.authorUid, visibility: k.visibility };
      out.push({
        name: `${label}: tactic ${k.title} (${k.visibility}) get`,
        run: (db) => readDoc(db, `${ROOT}/teams/${t}/tactics/${key.split('/')[1]}`),
        expected: (me) => gateOf(me).open && can(ctxFor(me, t).actor, 'tactic.read', { ...ctxFor(me, t).base, tactic }),
      });
    }
    const sharedList = (me: Who): boolean => gateOf(me).open && can(ctxFor(me, t).actor, 'tactic.read', { ...ctxFor(me, t).base, tactic: SHARED_SAMPLE });
    out.push({ name: `${label}: tactics list (visibility == team)`, run: (db) => readList(db, `${ROOT}/teams/${t}/tactics`, ['visibility', '==', 'team']), expected: sharedList });
    out.push({ name: `${label}: tactics count (visibility == team)`, run: (db) => readCount(db, `${ROOT}/teams/${t}/tactics`, ['visibility', '==', 'team']), expected: sharedList });
    const ownDrafts = (me: Who): boolean => gateOf(me).open && can(ctxFor(me, t).actor, 'tactic.read', { ...ctxFor(me, t).base, tactic: { authorUid: ctxFor(me, t).actor.uid, visibility: 'private' } });
    out.push({ name: `${label}: own drafts list (authorUid == me)`, run: (db, me) => readList(db, `${ROOT}/teams/${t}/tactics`, ['authorUid', '==', me.uid ?? 'nobody']), expected: ownDrafts });
    out.push({ name: `${label}: own drafts count (authorUid == me)`, run: (db, me) => readCount(db, `${ROOT}/teams/${t}/tactics`, ['authorUid', '==', me.uid ?? 'nobody']), expected: ownDrafts });
    const draftsOf = (author: string) => (me: Who): boolean => gateOf(me).open && can(ctxFor(me, t).actor, 'tactic.read', { ...ctxFor(me, t).base, tactic: { authorUid: author as never, visibility: 'private' } });
    out.push({ name: `${label}: drafts of ${'p1'} list (authorUid == p1)`, run: (db) => readList(db, `${ROOT}/teams/${t}/tactics`, ['authorUid', '==', w.p1]), expected: draftsOf(w.p1) });
    out.push({ name: `${label}: drafts of coach1 count (authorUid == coach1)`, run: (db) => readCount(db, `${ROOT}/teams/${t}/tactics`, ['authorUid', '==', w.coach1]), expected: draftsOf(w.coach1) });
    out.push(UNPROVABLE(`${label}: tactics list without filter`, (db) => readList(db, `${ROOT}/teams/${t}/tactics`)));
    out.push(UNPROVABLE(`${label}: tactics count without filter`, (db) => readCount(db, `${ROOT}/teams/${t}/tactics`)));
    // comments of every tactic of the team
    for (const [key, k] of [...facts.tactics.entries()].filter(([key]) => key.startsWith(`${t}/`))) {
      const id = key.split('/')[1]!;
      const tactic = { authorUid: k.authorUid, visibility: k.visibility };
      const mayReadThread = (me: Who): boolean => gateOf(me).open && can(ctxFor(me, t).actor, 'comment.read', { ...ctxFor(me, t).base, tactic });
      out.push({ name: `${label}: comments list under ${k.visibility} tactic ${k.title}`, run: (db) => readList(db, `${ROOT}/teams/${t}/tactics/${id}/comments`), expected: mayReadThread });
      out.push({ name: `${label}: comments count under ${k.visibility} tactic ${k.title}`, run: (db) => readCount(db, `${ROOT}/teams/${t}/tactics/${id}/comments`), expected: mayReadThread });
    }
    // audit: the team admins of an open team
    const auditOk = (me: Who): boolean => {
      const { base } = ctxFor(me, t);
      return gateOf(me).open && teamIsOpen(base.team) && isTeamAdmin(base.membership);
    };
    out.push({ name: `${label}: audit list (teamId == team)`, run: (db) => readList(db, `${ROOT}/audit`, ['teamId', '==', t]), expected: auditOk });
    out.push({ name: `${label}: audit count (teamId == team)`, run: (db) => readCount(db, `${ROOT}/audit`, ['teamId', '==', t]), expected: auditOk });
    out.push(CLOSED(`${label}: invitations list`, (db) => readList(db, `${ROOT}/teams/${t}/invites`)));
  }
  for (const [key, label] of [[w.comments.onS1, 'onS1'], [w.comments.onHidden, 'onHidden']] as const) {
    const parent = label === 'onS1' ? w.tactics.s1 : w.tactics.sHidden;
    const k = facts.tactics.get(`${w.t1}/${parent}`)!;
    out.push({
      name: `T1: comment ${label} get`,
      run: (db) => readDoc(db, `${ROOT}/teams/${w.t1}/tactics/${parent}/comments/${key}`),
      expected: (me) => gateOf(me).open && can(ctxFor(me, w.t1).actor, 'comment.read', { ...ctxFor(me, w.t1).base, tactic: { authorUid: k.authorUid, visibility: k.visibility } }),
    });
  }
  out.push({ name: 'T1: audit record get', run: async (db) => readDoc(db, `${ROOT}/audit/${(await w.store.query(paths.auditAll, { where: [{ field: 'teamId', op: '==', value: w.t1 }], limit: 1 }))[0]!.id}`), expected: (me) => { const { base } = ctxFor(me, w.t1); return gateOf(me).open && teamIsOpen(base.team) && isTeamAdmin(base.membership); } });
  // the team list: Admin only (a member reads his team by id), deliberately narrower than `can('team.read-members')` of a member
  out.push({ name: 'teams list: Admin only [narrower than can() for members, by design]', run: (db) => readList(db, `${ROOT}/teams`), expected: (me) => gateOf(me).admin });
  out.push({ name: 'teams count: Admin only [narrower than can() for members, by design]', run: (db) => readCount(db, `${ROOT}/teams`), expected: (me) => gateOf(me).admin });
  // own mirror document only
  out.push({ name: 'users: own mirror get', run: (db, me) => readDoc(db, `${ROOT}/users/${me.uid ?? 'nobody'}`), expected: (me) => gateOf(me).open });
  out.push(CLOSED("users: another account's mirror get", (db, me) => readDoc(db, `${ROOT}/users/${me.uid === w.coach2 ? w.coach1 : w.coach2}`)));
  out.push(CLOSED('users list', (db) => readList(db, `${ROOT}/users`)));
  out.push(CLOSED("users: own idempotency records list (STORY-141)", (db, me) => readList(db, `${ROOT}/users/${me.uid ?? 'nobody'}/idem`)));
  out.push(CLOSED('collection group "idem" (STORY-141)', (db) => readGroup(db, 'idem')));
  // closed collections and unlisted paths
  out.push(CLOSED('profiles: own profile get', (db, me) => readDoc(db, `${ROOT}/profiles/${me.uid ?? 'nobody'}`)));
  out.push(CLOSED('profiles list', (db) => readList(db, `${ROOT}/profiles`)));
  out.push(CLOSED('telegramIndex list', (db) => readList(db, `${ROOT}/telegramIndex`)));
  out.push(CLOSED('telegramIndex get', (db) => readDoc(db, `${ROOT}/telegramIndex/890100001`)));
  out.push(CLOSED('inviteIndex list', (db) => readList(db, `${ROOT}/inviteIndex`)));
  out.push(CLOSED('teamNames list', (db) => readList(db, `${ROOT}/teamNames`)));
  out.push(CLOSED('invitation get', (db) => readDoc(db, `${ROOT}/teams/${w.t1}/invites/${w.inviteId}`)));
  out.push(CLOSED('access document of the account itself get', (db, me) => readDoc(db, `access/${me.uid ?? 'nobody'}`)));
  out.push(CLOSED('access list', (db) => readList(db, 'access')));
  out.push(CLOSED('apps/futsal/analytics get (N46)', (db) => readDoc(db, `${ROOT}/analytics/x`)));
  out.push(CLOSED('unlisted collection list', (db) => readList(db, `${ROOT}/anything`)));
  for (const g of ['tactics', 'comments', 'members', 'invites', 'audit', 'teams']) out.push(CLOSED(`collection group "${g}" (N1)`, (db) => readGroup(db, g)));
  return out;
}

describe('isolation matrix: Rules equal can()', () => {
  let actors: Who[];
  let res: Res[];

  beforeAll(async () => {
    w = await buildWorld();
    env = await rulesEnv();
    facts = await loadFacts();
    const valid = (name: string, uid: string): Who => ({ name, uid, token: VALID });
    actors = [
      { name: 'not signed in', uid: null, token: null },
      { name: 'Google-signed account on futsal paths (N14)', uid: w.coach1, token: { firebase: { sign_in_provider: 'google.com' }, futsal: true } },
      { name: 'password account (N14)', uid: w.coach1, token: { firebase: { sign_in_provider: 'password' }, futsal: true } },
      { name: 'custom token without the futsal claim (N15)', uid: w.coach1, token: { firebase: { sign_in_provider: 'custom' } } },
      { name: 'futsal claim false (N15)', uid: w.coach1, token: { firebase: { sign_in_provider: 'custom' }, futsal: false } },
      { name: 'uid not matching u_[a-z0-9]{20} (N15)', uid: 'tg_890100001', token: VALID },
      valid('disabled account (N11)', w.disabled),
      valid('member without access document', w.noAccess),
      valid('Admin (not a member)', w.admin),
      valid('Admin and Player of T1 (N3, N13c)', w.adminMember),
      valid('team admin of T1', w.coach1),
      valid('player p1 of T1 (author of s1 and d1)', w.p1),
      valid('player p2 of T1', w.p2),
      valid('former member of T1 (N9, N44)', w.former1),
      valid('team admin of T2', w.coach2),
      valid('player of T2', w.q1),
      valid('team admin of T3 (deleting) (N10)', w.coach3),
      valid('player of T3 (deleting) (N10)', w.r1),
      valid('signed-in person without any team', OUTSIDER),
    ];
    res = resources();
    for (const a of actors) dbs.set(a.name, clientFor(env, a.uid, a.token ?? undefined));
  }, 120_000);
  afterAll(async () => {
    await env.cleanup();
    await closeWorld(w);
  });

  it('has the actor kinds and resources the matrix promises', () => {
    expect(actors.length).toBeGreaterThanOrEqual(19);
    expect(res.length).toBeGreaterThan(100);
    // an actor meant to be valid must really have a valid uid, or the matrix would test the uid check only
    for (const a of actors.filter((x) => x.uid !== null && x.token === VALID && !x.name.startsWith('uid not matching'))) expect(a.uid, a.name).toMatch(/^u_[a-z0-9]{20}$/);
  });

  it('every actor x resource: the rules answer equals the oracle (grouped, one failure line per mismatch)', async () => {
    const mismatches: string[] = [];
    let checks = 0;
    for (const a of actors) {
      const db = dbs.get(a.name)!;
      const results = await Promise.all(res.map(async (r) => [r, await allowed(r.run(db, a))] as const));
      for (const [r, got] of results) {
        checks++;
        const want = r.expected(a);
        if (got !== want) mismatches.push(`${a.name} | ${r.name}: rules ${got ? 'ALLOW' : 'DENY'}, expected ${want ? 'ALLOW' : 'DENY'}`);
      }
    }
    expect(mismatches).toEqual([]);
    expect(checks).toBeGreaterThan(1900);
  }, 300_000);

  it('the matrix has both outcomes for the people who count (guards against an all-deny oracle)', () => {
    const count = (who: string, want: boolean): number => res.filter((r) => r.expected(actors.find((a) => a.name === who)!) === want).length;
    for (const who of ['team admin of T1', 'player p1 of T1 (author of s1 and d1)', 'Admin (not a member)', 'Admin and Player of T1 (N3, N13c)']) {
      expect(count(who, true), `${who} reads something`).toBeGreaterThan(5);
      expect(count(who, false), `${who} is refused something`).toBeGreaterThan(50);
    }
    for (const who of ['not signed in', 'uid not matching u_[a-z0-9]{20} (N15)', 'disabled account (N11)']) expect(count(who, true)).toBe(0);
  });
});
