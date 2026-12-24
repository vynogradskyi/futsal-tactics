import { describe, expect, it } from 'vitest';
import { createEndWatch, fakeTokenExpiry, isEndAnswer, sessionCheckEnded } from '@/core/sessionEnd';
import { err, ok, TransportFailure } from '@/core/ports';
import type { ApiErrorCode, Result } from '@/core/ports';

const tick = (): Promise<void> => new Promise((r) => setTimeout(r, 0));

describe('STORY-042 session end detection (pure)', () => {
  it('only forbidden and revoked can mean the session ended; nothing else, and no transport failure', () => {
    const codes: ApiErrorCode[] = ['invitation_required', 'invitation_unavailable', 'forbidden', 'not_found', 'quota', 'rate_limited', 'invalid', 'revoked'];
    expect(codes.filter((c) => isEndAnswer({ code: c }))).toEqual(['forbidden', 'revoked']);
    for (const reason of ['unavailable', 'network', 'timeout', 'malformed'] as const) expect(isEndAnswer(new TransportFailure(reason))).toBe(false);
    expect(sessionCheckEnded(ok(1))).toBe(false);
    expect(sessionCheckEnded(err('revoked'))).toBe(true);
  });

  const harness = (check: () => Promise<Result<unknown>>, active = true) => {
    const state = { raised: 0, checks: 0, active };
    const observe = createEndWatch({
      check: () => {
        state.checks++;
        return check();
      },
      raise: () => void state.raised++,
      active: () => state.active,
    });
    return { state, observe };
  };

  it('a refusal alone is a suspicion; the check agreeing raises, the check disagreeing does not', async () => {
    const yes = harness(async () => err('forbidden'));
    yes.observe(err('forbidden'));
    await tick();
    expect(yes.state).toMatchObject({ checks: 1, raised: 1 });
    const no = harness(async () => ok('session'));
    no.observe(err('forbidden'));
    no.observe(err('revoked'));
    await tick();
    expect(no.state.raised).toBe(0);
  });

  it('successes and other refusals start no check; a failing or unreachable check raises nothing', async () => {
    const h = harness(async () => ({ ok: false, error: new TransportFailure('network') }));
    h.observe(ok(1));
    h.observe(err('not_found'));
    h.observe(err('invalid'));
    h.observe({ ok: false, error: new TransportFailure('network') });
    await tick();
    expect(h.state.checks).toBe(0);
    h.observe(err('forbidden'));
    await tick();
    expect(h.state).toMatchObject({ checks: 1, raised: 0 });
    const boom = harness(async () => {
      throw new Error('x');
    });
    boom.observe(err('revoked'));
    await tick();
    expect(boom.state.raised).toBe(0);
  });

  it('one check at a time: a burst of refusals while it runs is covered by it; a later refusal checks again', async () => {
    let release: (r: Result<unknown>) => void = () => undefined;
    const h = harness(() => new Promise((r) => (release = r)));
    h.observe(err('forbidden'));
    h.observe(err('forbidden'));
    h.observe(err('revoked'));
    expect(h.state.checks).toBe(1);
    release(err('forbidden'));
    await tick();
    expect(h.state.raised).toBe(1);
    h.observe(err('forbidden'));
    expect(h.state.checks).toBe(2);
  });

  it('inactive (a guest, a deliberate sign-out): nothing is checked; and a result that turns inactive during the check raises nothing', async () => {
    const off = harness(async () => err('forbidden'), false);
    off.observe(err('forbidden'));
    await tick();
    expect(off.state.checks).toBe(0);
    const h = harness(async () => err('forbidden'));
    h.observe(err('forbidden'));
    h.state.active = false;
    await tick();
    expect(h.state.raised).toBe(0);
  });

  it('reads the expiry of a fake token only', () => {
    expect(fakeTokenExpiry('ft1.u_abcdefgh1234.1700000000000.f.' + '0'.repeat(64))).toBe(1700000000000);
    expect(fakeTokenExpiry('eyJhbGciOi.real.token')).toBeNull();
    expect(fakeTokenExpiry('')).toBeNull();
  });
});
