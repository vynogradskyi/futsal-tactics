import { describe, expect, it } from 'vitest';
import { config } from '@/core/config';
import { PIECE_IDS } from '@/core/pieces';
import { initialSession, reduce, stepsOf, type Intent, type SessionState } from '@/core/session';
import { positionsAt, totalMs } from '@/core/timeline';

/**
 * AC-PERF-8: a recording of 100 steps with 11 moves each keeps add, merge, split and undo under 200 ms (the core work only; the render
 * budgets are measured in the browser, tests/e2e/perf.spec.ts). The budgets are the product's; the run is allowed a quarter of them.
 */
const BUDGET_MS = 200;
const run = (s: SessionState, ...is: Intent[]) => is.reduce(reduce, s);

function fullRecording(): SessionState {
  let s = run(initialSession(), { type: 'startRecording' });
  for (let step = 0; step < config.recording.maxSteps; step++) {
    const dx = (step % 2 === 0 ? 1 : -1) * (100 + step);
    s = run(s, { type: 'toggleAdd' }); // off: the first move of a step opens it
    if (s.addToStep) s = run(s, { type: 'toggleAdd' });
    PIECE_IDS.forEach((id, i) => {
      const from = id === 'ball' ? { x: 2000, y: 1000 } : (s.rec!.initial[id]);
      const to = { x: Math.min(4100, Math.max(-100, from.x + dx + i)), y: from.y };
      if (i === 1 && !s.addToStep) s = run(s, { type: 'toggleAdd' }); // the rest of the pieces join the step
      s = run(s, { type: 'move', id, to });
    });
    if (s.addToStep) s = run(s, { type: 'toggleAdd' });
  }
  return s;
}

const time = <T,>(f: () => T): { out: T; ms: number } => {
  const t0 = performance.now();
  const out = f();
  return { out, ms: performance.now() - t0 };
};

describe('AC-PERF-8 a 100-step recording with 11 moves per step', () => {
  const s = fullRecording();

  it('is really that big', () => {
    const steps = stepsOf(s);
    expect(steps).toHaveLength(config.recording.maxSteps);
    expect(steps.every((st) => st.actions.length === config.recording.maxActionsPerStep)).toBe(true);
  });

  it('add, merge, split and undo each stay under the budget', () => {
    const n = stepsOf(s).length;
    const add = time(() => run(s, { type: 'move', id: 's1-1', to: { x: 1234, y: 555 } }));
    const merge = time(() => run(s, { type: 'merge', index: n - 1 }));
    const split = time(() => run(s, { type: 'split', index: 0 }));
    const undo = time(() => run(s, { type: 'undo' }));
    for (const [name, r] of Object.entries({ add, merge, split, undo })) expect(r.ms, name).toBeLessThan(BUDGET_MS);
  });

  it('a frame of playback and a scrub across the whole tactic are cheap', () => {
    const steps = stepsOf(s);
    const total = totalMs(steps.length);
    const { ms } = time(() => {
      for (let t = 0; t <= total; t += total / 200) positionsAt(s.rec!.initial, steps, t);
    });
    expect(ms / 200, 'ms per frame').toBeLessThan(4);
  });
});
