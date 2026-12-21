import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { config } from '@/core/config';
import { classifyDrag, startThreshold, type PointerKind } from '@/core/gesture';
import { moveThreshold } from '@/core/viewport';

const mt = moveThreshold(800);

describe('drag classification (AC-S003)', () => {
  it('thresholds come from config', () => {
    expect(startThreshold('mouse')).toBe(config.drag.startThresholdMouse);
    expect(startThreshold('touch')).toBe(config.drag.startThresholdTouch);
    expect(startThreshold('pen')).toBe(config.drag.startThresholdMouse);
  });

  it('below the start threshold is a tap', () => {
    expect(classifyDrag({ pointer: 'mouse', distance: 3, moveThreshold: mt, cancelled: false }).kind).toBe('tap');
    expect(classifyDrag({ pointer: 'touch', distance: 5, moveThreshold: mt, cancelled: false }).kind).toBe('tap');
  });

  it('between the thresholds is a cancelled short move', () => {
    expect(classifyDrag({ pointer: 'mouse', distance: 8, moveThreshold: mt, cancelled: false }).kind).toBe('cancelled-short');
  });

  it('at or beyond the move threshold is a move', () => {
    expect(classifyDrag({ pointer: 'mouse', distance: mt, moveThreshold: mt, cancelled: false }).kind).toBe('move');
  });

  it('cancel events always cancel, whatever the distance', () => {
    fc.assert(
      fc.property(fc.constantFrom<PointerKind>('mouse', 'touch', 'pen'), fc.double({ min: 0, max: 5000, noNaN: true }), (pointer, distance) => {
        expect(classifyDrag({ pointer, distance, moveThreshold: mt, cancelled: true }).kind).toBe('cancelled');
      }),
    );
  });

  it('outcome is monotone in distance: tap < short < move', () => {
    fc.assert(
      fc.property(fc.constantFrom<PointerKind>('mouse', 'touch'), fc.double({ min: 0, max: 100, noNaN: true }), fc.double({ min: 0, max: 100, noNaN: true }), (pointer, a, b) => {
        const rank = { tap: 0, 'cancelled-short': 1, move: 2, cancelled: 3 } as const;
        const lo = Math.min(a, b);
        const hi = Math.max(a, b);
        const rl = rank[classifyDrag({ pointer, distance: lo, moveThreshold: mt, cancelled: false }).kind];
        const rh = rank[classifyDrag({ pointer, distance: hi, moveThreshold: mt, cancelled: false }).kind];
        expect(rl).toBeLessThanOrEqual(rh);
      }),
    );
  });
});
