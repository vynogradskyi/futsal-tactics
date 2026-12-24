import type { RulesTestEnvironment } from '@firebase/rules-unit-testing';
import { collection, deleteDoc, doc, getDoc, getDocs, orderBy, query, setDoc, updateDoc, where } from 'firebase/firestore';
import type { Firestore } from 'firebase/firestore';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { ROOT, VALID, allowed, clientFor, readCount, readDoc, readGroup, readList } from './harness';
import { tacticInput } from '../support/api';
import { OUTSIDER, buildWorld, closeWorld, rulesEnv } from './world';
import type { World } from './world';

/**
 * Numbered negative tests of docs/04 6.7 for the Rules (client side). The API-side halves are in tests/backend/api/*.suite.ts
 * (docs/08 section 12). The generated matrix (matrix.emu.test.ts) already covers every read; these tests name the cases and add
 * the write side: ALL client writes are denied (API-only, gate PP-3 undecided).
 */
let env: RulesTestEnvironment;
let w: World;
const as = (uid: string | null, token = VALID): Firestore => clientFor(env, uid, token);
const T = (t: string): string => `${ROOT}/teams/${t}`;

beforeAll(async () => {
  w = await buildWorld();
  env = await rulesEnv();
}, 120_000);
afterAll(async () => {
  await env.cleanup();
  await closeWorld(w);
});

describe('N1 to N3, N13c: the Admin is blind to content', () => {
  it('N1 Admin (not a member) cannot read any tactic, draft, comment, invitation, count or collection group', async () => {
    const db = as(w.admin);
    for (const id of Object.values(w.tactics)) {
      for (const t of [w.t1, w.t2, w.t3]) expect(await allowed(readDoc(db, `${T(t)}/tactics/${id}`)), `tactic ${id} in ${t}`).toBe(false);
    }
    expect(await allowed(readList(db, `${T(w.t1)}/tactics`, ['visibility', '==', 'team']))).toBe(false);
    expect(await allowed(readCount(db, `${T(w.t1)}/tactics`, ['visibility', '==', 'team']))).toBe(false);
    expect(await allowed(readCount(db, `${T(w.t1)}/tactics`))).toBe(false);
    expect(await allowed(readList(db, `${T(w.t1)}/tactics/${w.tactics.s1}/comments`))).toBe(false);
    expect(await allowed(readCount(db, `${T(w.t1)}/tactics/${w.tactics.s1}/comments`))).toBe(false);
    expect(await allowed(readList(db, `${T(w.t1)}/invites`))).toBe(false);
    expect(await allowed(readDoc(db, `${T(w.t1)}/invites/${w.inviteId}`))).toBe(false);
    for (const g of ['tactics', 'comments', 'invites']) expect(await allowed(readGroup(db, g)), g).toBe(false);
  });

  it('N2 Admin reads team metadata and member lists (positive), and writes nothing', async () => {
    const db = as(w.admin);
    expect(await allowed(readDoc(db, T(w.t1)))).toBe(true);
    expect(await allowed(readList(db, `${ROOT}/teams`))).toBe(true);
    expect(await allowed(readList(db, `${T(w.t1)}/members`, ['revokedAt', '==', null]))).toBe(true);
    expect(await allowed(readDoc(db, `${T(w.t1)}/members/${w.coach1}`))).toBe(true);
    for (const path of [T(w.t1), `${T(w.t1)}/members/${w.coach1}`, `${T(w.t1)}/tactics/x`, `${T(w.t1)}/tactics/${w.tactics.s1}/comments/x`, `${T(w.t1)}/invites/x`]) {
      expect(await allowed(setDoc(doc(db, path), { x: 1 })), `set ${path}`).toBe(false);
    }
  });

  it('N3 and N13c Admin who is also a Player of T1 reads T1 through the membership only: shared yes, others\' drafts no; T2 never', async () => {
    const db = as(w.adminMember);
    expect(await allowed(readDoc(db, `${T(w.t1)}/tactics/${w.tactics.s1}`))).toBe(true);
    expect(await allowed(readDoc(db, `${T(w.t1)}/tactics/${w.tactics.d1}`))).toBe(false);
    expect(await allowed(readList(db, `${T(w.t1)}/tactics`, ['visibility', '==', 'team']))).toBe(true);
    expect(await allowed(readDoc(db, `${T(w.t2)}/tactics/${w.tactics.sQ}`))).toBe(false);
    expect(await allowed(readList(db, `${T(w.t2)}/tactics`, ['visibility', '==', 'team']))).toBe(false);
    expect(await allowed(readList(db, `${T(w.t2)}/tactics/${w.tactics.sQ}/comments`))).toBe(false);
    // the Admin level adds the team document and the member list of T2, nothing below it
    expect(await allowed(readDoc(db, T(w.t2)))).toBe(true);
  });
});

describe('N4 the platform globalRole is ignored', () => {
  it('N4 an account with globalRole admin but no futsal editor has no futsal power; with no futsal app at all it has nothing', async () => {
    const viewer = 'u_globalrole0000000001';
    const none = 'u_globalrole0000000002';
    expect([viewer, none].every((u) => /^u_[a-z0-9]{20}$/.test(u))).toBe(true);
    await w.store.set(`access/${viewer}`, { enabled: true, apps: { futsal: 'viewer' }, globalRole: 'admin' });
    await w.store.set(`access/${none}`, { enabled: true, apps: { familyTree: 'editor' }, globalRole: 'admin' });
    for (const uid of [viewer, none]) {
      const db = as(uid);
      expect(await allowed(readDoc(db, T(w.t1))), uid).toBe(false);
      expect(await allowed(readList(db, `${ROOT}/teams`)), uid).toBe(false);
      expect(await allowed(readList(db, `${T(w.t1)}/members`, ['revokedAt', '==', null])), uid).toBe(false);
      expect(await allowed(readDoc(db, `${T(w.t1)}/tactics/${w.tactics.s1}`)), uid).toBe(false);
      expect(await allowed(readDoc(db, `${ROOT}/users/${uid}`)), uid).toBe(uid === viewer);
    }
  });
});

describe('N5 to N7: team isolation and draft privacy', () => {
  it('N5 a Player of A cannot read B, guess B ids, or list teams', async () => {
    const db = as(w.p1);
    expect(await allowed(readDoc(db, T(w.t2)))).toBe(false);
    expect(await allowed(readDoc(db, `${T(w.t2)}/members/${w.coach2}`))).toBe(false);
    expect(await allowed(readDoc(db, `${T(w.t2)}/tactics/${w.tactics.sQ}`))).toBe(false);
    expect(await allowed(readDoc(db, `${T(w.t2)}/tactics/${w.tactics.sQ}/comments/${w.comments.onQ}`))).toBe(false);
    expect(await allowed(readList(db, `${T(w.t2)}/tactics`, ['visibility', '==', 'team']))).toBe(false);
    expect(await allowed(readList(db, `${ROOT}/teams`))).toBe(false); // other teams are not discoverable
    expect(await allowed(readCount(db, `${ROOT}/teams`))).toBe(false);
    expect(await allowed(readDoc(db, T(w.t1)))).toBe(true); // his own team by id
    // a tactic id of A under B's path does not resolve either
    expect(await allowed(readDoc(db, `${T(w.t2)}/tactics/${w.tactics.s1}`))).toBe(false);
  });

  it('N6 a Team admin of A reads nothing of B (members, invitations, audit) and nothing closed of A', async () => {
    const db = as(w.coach1);
    expect(await allowed(readList(db, `${T(w.t2)}/members`, ['revokedAt', '==', null]))).toBe(false);
    expect(await allowed(readList(db, `${T(w.t2)}/invites`))).toBe(false);
    expect(await allowed(readList(db, `${ROOT}/audit`, ['teamId', '==', w.t2]))).toBe(false);
    expect(await allowed(readList(db, `${T(w.t1)}/invites`))).toBe(false);
    expect(await allowed(readDoc(db, `${T(w.t1)}/invites/${w.inviteId}`))).toBe(false);
    expect(await allowed(readList(db, `${ROOT}/audit`, ['teamId', '==', w.t1]))).toBe(true); // the team's own audit trail (decision)
    // a query that does not name one team cannot be proven and is refused
    expect(await allowed(readList(db, `${ROOT}/audit`))).toBe(false);
  });

  it('N7 nobody but the author reads a draft: not by get, not by a filtered or unfiltered query, not the Team admin, not the Admin', async () => {
    for (const [who, name] of [[w.coach1, 'team admin'], [w.p2, 'teammate'], [w.adminMember, 'Admin and Player'], [w.admin, 'Admin']] as const) {
      const db = as(who);
      expect(await allowed(readDoc(db, `${T(w.t1)}/tactics/${w.tactics.d1}`)), `${name} get`).toBe(false);
      expect(await allowed(readList(db, `${T(w.t1)}/tactics`, ['authorUid', '==', w.p1])), `${name} query by author`).toBe(false);
      expect(await allowed(readList(db, `${T(w.t1)}/tactics`)), `${name} unfiltered`).toBe(false);
      expect(await allowed(readList(db, `${T(w.t1)}/tactics`, ['visibility', '==', 'private'])), `${name} private filter`).toBe(false);
      expect(await allowed(readCount(db, `${T(w.t1)}/tactics`)), `${name} count`).toBe(false);
    }
    const author = as(w.p1);
    expect(await allowed(readDoc(author, `${T(w.t1)}/tactics/${w.tactics.d1}`))).toBe(true);
    expect(await allowed(readList(author, `${T(w.t1)}/tactics`, ['authorUid', '==', w.p1]))).toBe(true);
    // a comment thread under a tactic that became private again is hidden from everybody, its author included
    expect(await allowed(readList(as(w.p2), `${T(w.t1)}/tactics/${w.tactics.sHidden}/comments`))).toBe(false);
    expect(await allowed(readList(author, `${T(w.t1)}/tactics/${w.tactics.sHidden}/comments`))).toBe(false);
  });
});

describe('N8, N12, N41: every client write is denied (API only, PP-3 open)', () => {
  const existing = (): string[] => [
    T(w.t1),
    `${T(w.t1)}/members/${w.p1}`,
    `${T(w.t1)}/tactics/${w.tactics.s1}`,
    `${T(w.t1)}/tactics/${w.tactics.sFormer}`,
    `${T(w.t1)}/tactics/${w.tactics.s1}/comments/${w.comments.onS1}`,
    `${T(w.t1)}/invites/${w.inviteId}`,
    `${ROOT}/users/${w.p1}`,
    `${ROOT}/profiles/${w.p1}`,
    `access/${w.p1}`,
    `access/${w.admin}`,
  ];
  const fresh = (): string[] => [
    `${T(w.t1)}/tactics/new1`,
    `${T(w.t1)}/tactics/new1/comments/c1`,
    `${T(w.t1)}/members/${OUTSIDER}`,
    `${T(w.t1)}/invites/new1`,
    `${ROOT}/inviteIndex/abc`,
    `${ROOT}/teams/newteam`,
    `${ROOT}/audit/new1`,
    `${ROOT}/analytics/new1`,
    `access/u_neverseen000000000a`,
  ];

  it('no actor creates, replaces, updates or deletes any document, including his own tactic and his own comment', async () => {
    const before = await Promise.all(existing().map((p) => w.store.get(p)));
    const actors: Array<[string, string | null]> = [['Admin', w.admin], ['Admin and Player', w.adminMember], ['team admin', w.coach1], ['author p1', w.p1], ['comment author p2', w.p2], ['former member', w.former1], ['outsider', OUTSIDER], ['anonymous', null]];
    const attempts: string[] = [];
    for (const [name, uid] of actors) {
      const db = as(uid);
      for (const p of existing()) {
        if (await allowed(setDoc(doc(db, p), { hijacked: true }))) attempts.push(`${name} set ${p}`);
        if (await allowed(updateDoc(doc(db, p), { hijacked: true }))) attempts.push(`${name} update ${p}`);
        if (await allowed(deleteDoc(doc(db, p)))) attempts.push(`${name} delete ${p}`);
      }
      for (const p of fresh()) {
        if (await allowed(setDoc(doc(db, p), { authorUid: uid, visibility: 'team', title: 'x' }))) attempts.push(`${name} create ${p}`);
      }
    }
    expect(attempts).toEqual([]);
    expect(await Promise.all(existing().map((p) => w.store.get(p)))).toEqual(before);
    for (const p of fresh()) expect(await w.store.get(p), p).toBeNull();
  });

  it('N8 a tactic with another author, a changed authorUid or visibility, or a delete of someone else\'s tactic is refused (also here, the API decides)', async () => {
    const db = as(w.p2);
    expect(await allowed(setDoc(doc(db, `${T(w.t1)}/tactics/forged`), { authorUid: w.p1, visibility: 'team', title: 'x' }))).toBe(false);
    expect(await allowed(updateDoc(doc(db, `${T(w.t1)}/tactics/${w.tactics.s1}`), { visibility: 'private' }))).toBe(false);
    expect(await allowed(deleteDoc(doc(db, `${T(w.t1)}/tactics/${w.tactics.s1}`)))).toBe(false);
    // a team admin of the same team may NOT delete a former member's tactic from a client either: the API does (N50)
    expect(await allowed(deleteDoc(doc(as(w.coach1), `${T(w.t1)}/tactics/${w.tactics.sFormer}`)))).toBe(false);
  });

  it('N41 comment delete by the author, a team admin, another team admin, a player, the tactic author or the Admin: all refused here; the comment stays', async () => {
    const path = `${T(w.t1)}/tactics/${w.tactics.s1}/comments/${w.comments.onS1}`;
    for (const uid of [w.p2, w.coach1, w.coach2, w.p1, w.admin, w.former1]) expect(await allowed(deleteDoc(doc(as(uid), path))), uid).toBe(false);
    expect(await w.store.get(path)).not.toBeNull();
  });

  it('STORY-066 a comment is edited through the API only: no client (author, team admin, player, Admin) may change its body, version or editedAt; the Rules did not change', async () => {
    const path = `${T(w.t1)}/tactics/${w.tactics.s1}/comments/${w.comments.onS1}`;
    const before = await w.store.get(path);
    for (const uid of [w.p1, w.p2, w.coach1, w.coach2, w.admin, w.former1]) {
      const ref = doc(as(uid), path);
      expect(await allowed(updateDoc(ref, { body: 'edited by a client' })), uid).toBe(false);
      expect(await allowed(updateDoc(ref, { version: 9, editedAt: 1 })), uid).toBe(false);
      expect(await allowed(setDoc(ref, { ...before, body: 'forged', editedAt: 1 })), uid).toBe(false);
    }
    expect(await w.store.get(path)).toEqual(before);
  });

  it('N12 nobody grants himself a role: members, access, users, teams are not writable', async () => {
    for (const uid of [w.p1, w.coach1, w.admin]) {
      const db = as(uid);
      expect(await allowed(updateDoc(doc(db, `${T(w.t1)}/members/${uid}`), { role: 'teamAdmin' }))).toBe(false);
      expect(await allowed(setDoc(doc(db, `${T(w.t2)}/members/${uid}`), { role: 'teamAdmin', revokedAt: null }))).toBe(false);
      expect(await allowed(updateDoc(doc(db, `access/${uid}`), { 'apps.futsal': 'editor' }))).toBe(false);
      expect(await allowed(updateDoc(doc(db, `${ROOT}/users/${uid}`), { isAdmin: true }))).toBe(false);
      expect(await allowed(updateDoc(doc(db, T(w.t1)), { status: 'active', name: 'x' }))).toBe(false);
    }
  });
});

describe('STORY-043: account deletion stays server-side', () => {
  it('no client can delete or change his own user, profile, access or privacy documents (the Rules are unchanged by account deletion)', async () => {
    for (const uid of [w.p1, w.coach1, w.admin]) {
      const db = as(uid);
      expect(await allowed(deleteDoc(doc(db, `${ROOT}/users/${uid}`))), `delete users/${uid}`).toBe(false);
      expect(await allowed(updateDoc(doc(db, `${ROOT}/users/${uid}`), { deleting: true })), 'mark deleting').toBe(false);
      expect(await allowed(updateDoc(doc(db, `${ROOT}/users/${uid}`), { privacyAck: { version: 1, at: 1 } })), 'write ack').toBe(false);
      expect(await allowed(deleteDoc(doc(db, `${ROOT}/profiles/${uid}`))), 'delete profile').toBe(false);
      expect(await allowed(deleteDoc(doc(db, `access/${uid}`))), 'delete access').toBe(false);
      expect(await allowed(deleteDoc(doc(db, `${ROOT}/users/${uid}/idem/x`))), 'delete idem').toBe(false);
    }
    expect(await w.store.get(`${ROOT}/users/${w.p1}`)).not.toBeNull();
  });
});

describe('N9, N44: former members', () => {
  it('a removed member reads nothing of the team; his tombstone is invisible; his tactics now have no author and stay readable to members', async () => {
    const db = as(w.former1);
    expect(await allowed(readDoc(db, T(w.t1)))).toBe(false);
    expect(await allowed(readList(db, `${T(w.t1)}/members`, ['revokedAt', '==', null]))).toBe(false);
    expect(await allowed(readDoc(db, `${T(w.t1)}/members/${w.former1}`))).toBe(false);
    expect(await allowed(readDoc(db, `${T(w.t1)}/tactics/${w.tactics.sFormer}`))).toBe(false);
    expect(await allowed(readList(db, `${T(w.t1)}/tactics`, ['visibility', '==', 'team']))).toBe(false);
    expect(await allowed(readList(db, `${T(w.t1)}/tactics`, ['authorUid', '==', w.former1]))).toBe(false);
    const stored = (await w.store.get(`${T(w.t1)}/tactics/${w.tactics.sFormer}`))!;
    expect(stored['authorUid']).toBeNull();
    expect(await allowed(readDoc(as(w.p2), `${T(w.t1)}/tactics/${w.tactics.sFormer}`))).toBe(true);
    expect(await allowed(readDoc(as(w.coach2), `${T(w.t1)}/tactics/${w.tactics.sFormer}`))).toBe(false);
    // the tombstone holds no name
    expect((await w.store.get(`${T(w.t1)}/members/${w.former1}`))!['displayName']).toBe('');
  });
});

describe('N10: a team in deleting closes for its members at once; the Admin still reads its name and members', () => {
  it('members of T3 are refused everything; the Admin reads the team and its member list; nothing else', async () => {
    for (const uid of [w.coach3, w.r1]) {
      const db = as(uid);
      expect(await allowed(readDoc(db, T(w.t3))), uid).toBe(false);
      expect(await allowed(readList(db, `${T(w.t3)}/members`, ['revokedAt', '==', null])), uid).toBe(false);
      expect(await allowed(readDoc(db, `${T(w.t3)}/tactics/${w.tactics.sR}`)), uid).toBe(false);
      expect(await allowed(readList(db, `${T(w.t3)}/tactics`, ['visibility', '==', 'team'])), uid).toBe(false);
      expect(await allowed(readList(db, `${T(w.t3)}/tactics/${w.tactics.sR}/comments`)), uid).toBe(false);
      expect(await allowed(readList(db, `${ROOT}/audit`, ['teamId', '==', w.t3])), uid).toBe(false);
    }
    const admin = as(w.admin);
    expect(await allowed(readDoc(admin, T(w.t3)))).toBe(true);
    expect(await allowed(readList(admin, `${T(w.t3)}/members`, ['revokedAt', '==', null]))).toBe(true);
    expect(await allowed(readDoc(admin, `${T(w.t3)}/tactics/${w.tactics.sR}`))).toBe(false);
  });
});

describe('N11: a disabled or missing access document closes everything', () => {
  it('disabled: no read at all, also of the team the person leads or belongs to; no access document: the same', async () => {
    for (const uid of [w.disabled, w.noAccess]) {
      const db = as(uid);
      expect(await allowed(readDoc(db, T(w.t1))), uid).toBe(false);
      expect(await allowed(readDoc(db, `${T(w.t1)}/tactics/${w.tactics.s1}`)), uid).toBe(false);
      expect(await allowed(readList(db, `${T(w.t1)}/members`, ['revokedAt', '==', null])), uid).toBe(false);
      expect(await allowed(readDoc(db, `${ROOT}/users/${uid}`)), uid).toBe(false);
    }
  });
});

describe('N14 to N16, N46: identity and unlisted paths', () => {
  it('N14 a Google or password account is refused on futsal paths; a futsal token is refused on other apps\' paths', async () => {
    for (const provider of ['google.com', 'password', 'anonymous'] as const) {
      const db = as(w.coach1, { firebase: { sign_in_provider: provider }, futsal: true });
      expect(await allowed(readDoc(db, T(w.t1))), provider).toBe(false);
      expect(await allowed(readDoc(db, `${ROOT}/users/${w.coach1}`)), provider).toBe(false);
    }
    const db = as(w.coach1);
    for (const p of ['apps/familyTree/people/x', 'apps/todo/items/x', 'apps/other/teams/x', 'access/someone']) expect(await allowed(readDoc(db, p)), p).toBe(false);
    expect(await allowed(readList(db, 'apps/familyTree/people'))).toBe(false);
  });

  it('N15 a bad uid, a missing or false futsal claim, and no sign-in are all refused', async () => {
    for (const [uid, token] of [
      ['u_short', VALID],
      ['U_UPPERCASE00000000000', VALID],
      ['tg_890100001', VALID],
      [`${w.coach1}x`, VALID], // 21 characters
      [w.coach1, { firebase: { sign_in_provider: 'custom' as const } }],
      [w.coach1, { firebase: { sign_in_provider: 'custom' as const }, futsal: false }],
      [null, VALID],
    ] as const) {
      const db = as(uid, token);
      expect(await allowed(readDoc(db, T(w.t1))), `${uid} ${JSON.stringify(token)}`).toBe(false);
    }
  });

  it('N16 an unknown app id fails closed; N46 apps/futsal/analytics and any unlisted path are denied for everyone', async () => {
    for (const uid of [w.admin, w.coach1, w.p1]) {
      const db = as(uid);
      for (const p of ['apps/unknown/teams/x', `${ROOT}/analytics/day1`, `${ROOT}/presets/p1`, `${ROOT}/teams/${w.t1}/roster/r1`, `${ROOT}/teams/${w.t1}/stickers/s1`]) expect(await allowed(readDoc(db, p)), `${uid} ${p}`).toBe(false);
      expect(await allowed(readList(db, `${ROOT}/analytics`))).toBe(false);
    }
  });
});

describe('N42, N43: what a client can read holds no Telegram id, username, picture, name inside a tactic or token', () => {
  it('scans every document readable by the Admin, a Player and a Team admin', async () => {
    const forbiddenKeys = ['telegramId', 'username', 'photoUrl', 'tokenHash', 'token', 'firstName', 'lastName', 'image', 'photo', 'theme', 'pieceStyle', 'name'];
    const forbiddenText = ['890100001', '890100002', '810000001', '810000002', '890200001', 'tg:'];
    const found: string[] = [];
    const scan = (label: string, data: unknown, inTactic: boolean): void => {
      const text = JSON.stringify(data);
      for (const f of forbiddenText) if (text.includes(f)) found.push(`${label}: contains ${f}`);
      const walk = (v: unknown, path: string): void => {
        if (Array.isArray(v)) return v.forEach((x, i) => walk(x, `${path}[${i}]`));
        if (v && typeof v === 'object') {
          for (const [k, x] of Object.entries(v)) {
            // `name` is allowed on a team document (team name) only
            const bad = forbiddenKeys.includes(k) && !(k === 'name' && !inTactic);
            if (bad) found.push(`${label}: key ${path}.${k}`);
            walk(x, `${path}.${k}`);
          }
        }
      };
      walk(data, '');
    };
    for (const [who, uid] of [['admin', w.admin], ['player', w.p1], ['team admin', w.coach1]] as const) {
      const db = as(uid);
      const readAll = async (label: string, q: ReturnType<typeof collection> | ReturnType<typeof query>, inTactic: boolean): Promise<void> => {
        try {
          for (const d of (await getDocs(q)).docs) scan(`${who} ${label} ${d.id}`, d.data(), inTactic);
        } catch (e) {
          if ((e as { code?: string }).code !== 'permission-denied') throw e;
        }
      };
      await readAll('teams', collection(db, `${ROOT}/teams`), false);
      for (const t of [w.t1, w.t2, w.t3]) {
        await readAll('members', query(collection(db, `${T(t)}/members`), where('revokedAt', '==', null)), false);
        await readAll('shared tactics', query(collection(db, `${T(t)}/tactics`), where('visibility', '==', 'team')), true);
        await readAll('own tactics', query(collection(db, `${T(t)}/tactics`), where('authorUid', '==', uid)), true);
        await readAll('audit', query(collection(db, `${ROOT}/audit`), where('teamId', '==', t)), false);
      }
      for (const id of [w.tactics.s1, w.tactics.sHidden]) await readAll('comments', collection(db, `${T(w.t1)}/tactics/${id}/comments`), false);
      const own = await getDoc(doc(db, `${ROOT}/users/${uid}`));
      if (own.exists()) scan(`${who} users`, own.data(), false);
    }
    expect(found).toEqual([]);
  });
});

describe('STORY-064: the comment list query the real adapter uses (docs/08 section 16)', () => {
  const thread = (db: Firestore, tactic: string): Promise<unknown> => getDocs(query(collection(db, `${T(w.t1)}/tactics/${tactic}/comments`), orderBy('createdAt', 'asc')));
  it('a member reads the thread of a shared tactic with orderBy("createdAt") and no filter; the same query on a draft, by a non-member or by the Admin is denied', async () => {
    const snap = (await thread(as(w.p2), w.tactics.s1)) as { docs: Array<{ data: () => { createdAt: number } }> };
    const times = snap.docs.map((d) => d.data().createdAt);
    expect(times).toEqual([...times].sort((a, b) => a - b));
    expect(await allowed(thread(as(w.coach1), w.tactics.s1))).toBe(true);
    expect(await allowed(thread(as(w.p2), w.tactics.sHidden))).toBe(false);
    expect(await allowed(thread(as(w.admin), w.tactics.s1))).toBe(false);
    expect(await allowed(thread(as(OUTSIDER), w.tactics.s1))).toBe(false);
    expect(await allowed(thread(as(null), w.tactics.s1))).toBe(false);
  });
});

describe('STORY-140: the per-team counters document is closed to everybody (the Admin sees no counts)', () => {
  const path = (): string => `${T(w.t1)}/meta/counters`;
  it('the document exists (the handlers wrote it) and nobody reads, lists, groups or writes it: Admin, Admin-member, team admin, player, outsider, guest', async () => {
    expect(await w.store.get(`${ROOT}/teams/${w.t1}/meta/counters`)).toMatchObject({ v: 1 });
    for (const who of [w.admin, w.adminMember, w.coach1, w.p1, OUTSIDER, null]) {
      const db = as(who);
      expect(await allowed(readDoc(db, path())), `get as ${who}`).toBe(false);
      expect(await allowed(readList(db, `${T(w.t1)}/meta`)), `list as ${who}`).toBe(false);
      expect(await allowed(readCount(db, `${T(w.t1)}/meta`)), `count as ${who}`).toBe(false);
      expect(await allowed(readGroup(db, 'meta')), `group as ${who}`).toBe(false);
      expect(await allowed(setDoc(doc(db, path()), { v: 1, shared: 0 })), `set as ${who}`).toBe(false);
      expect(await allowed(updateDoc(doc(db, path()), { shared: 0 })), `update as ${who}`).toBe(false);
      expect(await allowed(deleteDoc(doc(db, path()))), `delete as ${who}`).toBe(false);
    }
    expect(await w.store.get(`${ROOT}/teams/${w.t1}/meta/counters`)).toMatchObject({ v: 1 });
  });
});

describe('STORY-141: the idempotency records of a user are closed to everybody, the owner of the account included', () => {
  it('the record exists (the handlers wrote it) and nobody reads, lists, groups or writes it: its owner, the Admin, a team admin, another player, an outsider, a guest', async () => {
    const key = 'req_synthetic_rules_0001';
    const saved = await w.api.call<{ id: string }>(w.p1, 'tactics.save', { params: { teamId: w.t1 }, body: { ...tacticInput('Idem rules', 'private'), requestId: key } });
    expect(saved.ok).toBe(true);
    const recs = await w.store.query(`${ROOT}/users/${w.p1}/idem`);
    expect(recs).toHaveLength(1);
    const path = recs[0]!.path;
    for (const who of [w.p1, w.admin, w.coach1, w.p2, OUTSIDER, null]) {
      const db = as(who);
      expect(await allowed(readDoc(db, path)), `get as ${who}`).toBe(false);
      expect(await allowed(readList(db, `${ROOT}/users/${w.p1}/idem`)), `list as ${who}`).toBe(false);
      expect(await allowed(readCount(db, `${ROOT}/users/${w.p1}/idem`)), `count as ${who}`).toBe(false);
      expect(await allowed(readGroup(db, 'idem')), `group as ${who}`).toBe(false);
      expect(await allowed(setDoc(doc(db, path), { scope: 'tactics.save', bodyHash: 'x', resultId: 'tac_x', createdAt: 1, expiresAt: 2 })), `set as ${who}`).toBe(false);
      expect(await allowed(setDoc(doc(db, `${ROOT}/users/${w.p1}/idem/forged`), { scope: 'tactics.save' })), `create as ${who}`).toBe(false);
      expect(await allowed(updateDoc(doc(db, path), { expiresAt: 3 })), `update as ${who}`).toBe(false);
      expect(await allowed(deleteDoc(doc(db, path))), `delete as ${who}`).toBe(false);
    }
    expect(await w.store.query(`${ROOT}/users/${w.p1}/idem`)).toHaveLength(1);
    // the owner still reads his own mirror document (the rule of the parent is unchanged)
    expect(await allowed(readDoc(as(w.p1), `${ROOT}/users/${w.p1}`))).toBe(true);
    // clean up what this test made, so the other tests of the world see what they expect
    await w.api.call(w.p1, 'tactics.delete', { params: { teamId: w.t1, tacticId: (saved as { value: { id: string } }).value.id } });
    await w.store.delete(path);
  });
});
