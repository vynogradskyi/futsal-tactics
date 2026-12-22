import { readFileSync } from 'node:fs';
import { initializeTestEnvironment } from '@firebase/rules-unit-testing';
import type { RulesTestEnvironment } from '@firebase/rules-unit-testing';
import { deleteDoc, doc, setDoc, updateDoc } from 'firebase/firestore';
import type { Firestore } from 'firebase/firestore';
import type { UserId } from '@/core/ports';
import { paths } from '../../backend/src/paths';
import type { EmulatorStore } from '../../backend/src/store/emulator';
import { addPlayer, bootstrapAdmin, buildTeam, makeApi, tacticInput } from '../support/api';
import type { Api } from '../support/api';
import { EMU_PROJECT, firestoreFactory } from '../support/emu';

/**
 * The synthetic world of the rules tests. Everything is written through the REAL handlers over `FirestoreStore` (so documents have
 * exactly the shape the API produces), plus the platform's `access/{uid}` documents (written by hand: the platform owns them).
 * Every id and name is invented.
 */
export const RULES = readFileSync('backend/firestore.rules', 'utf8');

/** One emulator environment with the real rules file. */
export async function rulesEnv(): Promise<RulesTestEnvironment> {
  return initializeTestEnvironment({ projectId: EMU_PROJECT, firestore: { rules: RULES } });
}

export const OUTSIDER = 'u_outsider00000000000a' as UserId;
if (!/^u_[a-z0-9]{20}$/.test(OUTSIDER)) throw new Error('OUTSIDER is not a valid futsal uid');

export interface World {
  readonly api: Api;
  readonly store: EmulatorStore;
  admin: UserId;
  /** Admin AND player of T1. */
  adminMember: UserId;
  t1: string;
  t2: string;
  t3: string; // status `deleting`
  coach1: UserId;
  p1: UserId;
  p2: UserId;
  /** A player of T1 whose `access` is disabled. */
  disabled: UserId;
  /** A player of T1 with no `access` document. */
  noAccess: UserId;
  /** Removed from T1 (tombstone). */
  former1: UserId;
  coach2: UserId;
  q1: UserId;
  coach3: UserId;
  r1: UserId;
  tactics: { s1: string; d1: string; sCoach: string; dCoach: string; sFormer: string; sHidden: string; sQ: string; dQ: string; sR: string };
  comments: { onS1: string; onHidden: string; onQ: string; onR: string };
  inviteId: string;
}

type Saved = { value: { id: string } };

export async function buildWorld(): Promise<World> {
  const api = await makeApi(firestoreFactory);
  const store = api.store as EmulatorStore;
  const call = async <T>(uid: UserId, id: string, params: Record<string, string>, body: unknown = {}): Promise<T> => {
    const r = await api.call(uid, id, { params, body });
    if (!r.ok) throw new Error(`${id} failed: ${r.error.code}`);
    return (r as unknown as { value: T }).value;
  };
  const save = async (uid: UserId, teamId: string, title: string, vis: 'team' | 'private'): Promise<string> =>
    ((await api.call(uid, 'tactics.save', { params: { teamId }, body: tacticInput(title, vis) })) as unknown as Saved).value.id;

  const admin = await bootstrapAdmin(api, 810_000_001, 'Admin');
  const adminMember = await bootstrapAdmin(api, 810_000_002, 'AdminPlayer');
  const t1c = await buildTeam(api, admin, 'Alpha', 890_100_001, 'Coach One');
  const t2c = await buildTeam(api, admin, 'Beta', 890_200_001, 'Coach Two');
  const t3c = await buildTeam(api, admin, 'Gamma', 890_300_001, 'Coach Three');
  const p1 = await addPlayer(api, t1c.teamId, t1c.coach, 890_100_002, 'Ann');
  const p2 = await addPlayer(api, t1c.teamId, t1c.coach, 890_100_003, 'Bo');
  const disabled = await addPlayer(api, t1c.teamId, t1c.coach, 890_100_004, 'Dee');
  const noAccess = await addPlayer(api, t1c.teamId, t1c.coach, 890_100_005, 'Eve');
  const former1 = await addPlayer(api, t1c.teamId, t1c.coach, 890_100_006, 'Fay');
  const q1 = await addPlayer(api, t2c.teamId, t2c.coach, 890_200_002, 'Quinn');
  const r1 = await addPlayer(api, t3c.teamId, t3c.coach, 890_300_002, 'Rae');
  // the Admin is also a Player of T1: the Admin's own invitation to join as a player
  const inv = await call<{ token: string }>(t1c.coach, 'invitations.create', { teamId: t1c.teamId }, { role: 'player' });
  const accepted = await api.call(adminMember, 'invitations.accept', { body: { token: inv.token } });
  if (!accepted.ok) throw new Error('admin member join failed');

  const s1 = await save(p1, t1c.teamId, 'Shared by Ann', 'team');
  const d1 = await save(p1, t1c.teamId, 'Draft of Ann', 'private');
  const sCoach = await save(t1c.coach, t1c.teamId, 'Shared by coach', 'team');
  const dCoach = await save(t1c.coach, t1c.teamId, 'Draft of coach', 'private');
  const sHidden = await save(p1, t1c.teamId, 'Made private again', 'team');
  const sFormer = await save(former1, t1c.teamId, 'Shared by Fay', 'team');
  await save(former1, t1c.teamId, 'Draft of Fay', 'private');
  const sQ = await save(q1, t2c.teamId, 'Shared by Quinn', 'team');
  const dQ = await save(q1, t2c.teamId, 'Draft of Quinn', 'private');
  const sR = await save(r1, t3c.teamId, 'Shared by Rae', 'team');

  const comment = async (uid: UserId, teamId: string, tacticId: string, body: string): Promise<string> =>
    (await call<{ id: string }>(uid, 'comments.add', { teamId, tacticId }, { body })).id;
  const onS1 = await comment(p2, t1c.teamId, s1, 'Nice play');
  await comment(t1c.coach, t1c.teamId, s1, 'Agreed');
  const onHidden = await comment(p2, t1c.teamId, sHidden, 'Before it went private');
  const onQ = await comment(q1, t2c.teamId, sQ, 'Own comment');
  const onR = await comment(r1, t3c.teamId, sR, 'Comment in a team that will be deleting');
  // the author makes the tactic private again: the thread stays but is hidden
  const cur = await call<{ version: number }>(p1, 'tactics.get', { teamId: t1c.teamId, tacticId: sHidden });
  await call(p1, 'tactics.update', { teamId: t1c.teamId, tacticId: sHidden }, { input: tacticInput('Made private again', 'private'), expectedVersion: cur.version });
  // removal: tombstone, draft deleted, shared tactic anonymised
  await call(t1c.coach, 'members.remove', { teamId: t1c.teamId, uid: former1 });
  // a half-done team delete: the team is `deleting`, the content is still there
  await store.update(paths.team(t3c.teamId), { status: 'deleting' });

  // the platform's access documents (written by the platform, not by the app)
  const access = async (uid: string, enabled: boolean, futsal: 'viewer' | 'editor', globalRole = 'user'): Promise<void> => {
    await store.set(`access/${uid}`, { enabled, apps: { futsal }, globalRole, email: '' });
  };
  for (const uid of [p1, p2, former1, q1, r1, t1c.coach, t2c.coach, t3c.coach, OUTSIDER]) await access(uid, true, 'viewer');
  await access(admin, true, 'editor');
  await access(adminMember, true, 'editor');
  await access(disabled, false, 'viewer');
  // `noAccess` gets no document at all: the handlers write one at account creation now (docs/08 delta), so it is removed here
  await store.delete(`access/${noAccess}`);

  const invites = await store.query(paths.invites(t1c.teamId));
  return {
    api, store, admin, adminMember, t1: t1c.teamId, t2: t2c.teamId, t3: t3c.teamId, coach1: t1c.coach, p1, p2, disabled, noAccess, former1,
    coach2: t2c.coach, q1, coach3: t3c.coach, r1,
    tactics: { s1, d1, sCoach, dCoach, sFormer, sHidden, sQ, dQ, sR },
    comments: { onS1, onHidden, onQ, onR },
    inviteId: invites[0]?.id ?? 'none',
  };
}

export async function closeWorld(w: World): Promise<void> {
  await w.store.clearAll();
  await w.store.close();
}

/** A client Firestore that is signed in as `uid` with a futsal custom token (provider custom, claim futsal). */
export const futsalToken = { firebase: { sign_in_provider: 'custom' as const }, futsal: true };

// Small helpers for tests that need a write attempt through a client.
export const tryWrite = {
  set: (db: Firestore, path: string, data: object) => setDoc(doc(db, path), data),
  update: (db: Firestore, path: string, data: object) => updateDoc(doc(db, path), data),
  delete: (db: Firestore, path: string) => deleteDoc(doc(db, path)),
};
