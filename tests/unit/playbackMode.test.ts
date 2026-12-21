import { describe, expect, it } from 'vitest';
import { effectiveTime, jumpTarget } from '@/features/board/usePlayback';
import { stepWindow, totalMs } from '@/core/timeline';
import { t } from '@/i18n';

describe('step mode (reduced motion)', () => {
  it('inside a move window time shows the step end; elsewhere it is unchanged', () => {
    const w = stepWindow(1);
    expect(effectiveTime(w.moveStart + 300, 3, true)).toBe(w.moveEnd);
    expect(effectiveTime(w.moveStart, 3, true)).toBe(w.moveEnd);
    expect(effectiveTime(w.moveEnd, 3, true)).toBe(w.moveEnd);
    expect(effectiveTime(w.moveEnd + 100, 3, true)).toBe(w.moveEnd + 100);
    expect(effectiveTime(100, 3, true)).toBe(100); // opening hold
  });
  it('without step mode time is untouched', () => {
    const w = stepWindow(0);
    expect(effectiveTime(w.moveStart + 300, 3, false)).toBe(w.moveStart + 300);
  });
  it('Next and Previous land on step ends, from the start to the end and back', () => {
    const n = 3;
    let cur = 0;
    const seen: number[] = [];
    for (let i = 0; i < n; i++) {
      cur = jumpTarget(cur, n, 1);
      seen.push(cur);
    }
    expect(seen).toEqual([0, 1, 2].map((i) => stepWindow(i).moveEnd));
    expect(jumpTarget(cur, n, 1)).toBe(totalMs(n));
    expect(jumpTarget(seen[2]!, n, -1)).toBe(seen[1]);
    expect(jumpTarget(seen[0]!, n, -1)).toBe(0);
    expect(jumpTarget(0, n, -1)).toBe(0);
  });
});

describe('confirm dialog text names the step count (docs/01 5.11)', () => {
  it('uses an ICU plural', () => {
    expect(t('confirm.discard.body', { count: 1 })).toContain('1 step ');
    expect(t('confirm.discard.body', { count: 5 })).toContain('5 steps');
  });
});
