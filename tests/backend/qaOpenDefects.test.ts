import { afterEach, describe, expect, it } from 'vitest';
import { defaultServerConfig } from '../../backend/src/config';
import { addPlayer, bootstrapAdmin, buildTeam, makeApi, tacticInput } from '../support/api';
import type { Api } from '../support/api';

/**
 * Phase 2 QA pass (22.12.2026): OPEN DEFECTS in the API, each as `it.fails`: the test states the EXPECTED behaviour from the
 * acceptance criterion. QA-D7 is fixed (a regular test now); QA-D6 is a decision (no server dedupe), the test pins it. Defect list with severity: docs/03-qa-review.md, "Phase 2 QA pass".
 */

describe('Phase 2 open defects (API)', () => {
  const open: Api[] = [];
  const make = async (config?: typeof defaultServerConfig): Promise<Api> => {
    const a = await makeApi(undefined, config ? { config } : {});
    open.push(a);
    return a;
  };
  afterEach(async () => {
    for (const a of open.splice(0)) await a.cleanup();
  });

  it('QA-D7 (Major, AC-DEL-2, decision 14) a team admin who leaves takes his pending invitations with him: the link no longer works and is not listed', async () => {
    const a = await make();
    const admin = await bootstrapAdmin(a);
    const { teamId, coach } = await buildTeam(a, admin, 'Falcons', 870_000_001);
    const second = await addPlayer(a, teamId, coach, 870_000_002, 'Second Coach');
    await a.call(admin, 'members.promote', { params: { teamId, uid: second } });
    const link = (await a.call<{ token: string }>(second, 'invitations.create', { params: { teamId }, body: { role: 'player' } })) as { value: { token: string } };
    expect((await a.call(second, 'members.leave', { params: { teamId } })).ok).toBe(true);
    const listed = await a.call<unknown[]>(coach, 'invitations.list', { params: { teamId } });
    expect(listed.ok && listed.value).toEqual([]); // actual: the link is still pending and listed
    const j = await a.login(870_000_003, 'Newcomer', link.value.token);
    expect(j.ok).toBe(false); // actual: the newcomer logs in and joins the team with the link of a person who left
  });

  it('QA-D6 (Minor, AC-S064-4) DECIDED: no server dedupe; a double submit is stopped in the UI (busy guard, field cleared), the API stores two identical comments sent as two requests', async () => {
    const a = await make(defaultServerConfig);
    const admin = await bootstrapAdmin(a);
    const { teamId, coach } = await buildTeam(a, admin, 'Falcons', 870_000_011);
    const t = (await a.call<{ id: string }>(coach, 'tactics.save', { params: { teamId }, body: tacticInput('Shared') })) as { value: { id: string } };
    const first = await a.call(coach, 'comments.add', { params: { teamId, tacticId: t.value.id }, body: { body: 'same text' } });
    const again = await a.call(coach, 'comments.add', { params: { teamId, tacticId: t.value.id }, body: { body: 'same text' } });
    expect(first.ok).toBe(true);
    // Not fixed on the server, on purpose: two identical sentences are a legitimate thing to say, and a dedupe window needs a stored hash of
    // the last comment per author. The accident (one press landing twice) is closed in the UI; the rate limit still bounds a script.
    expect(again.ok).toBe(true);
  });
});
