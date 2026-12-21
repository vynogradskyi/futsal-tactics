import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { config } from '@/core/config';
import { classifyDrag, grabOffset, startThreshold, type PointerKind } from '@/core/gesture';
import { moveThreshold } from '@/core/viewport';

const mt = moveThreshold(800);

describe('drag classification (AC-S003)', () => {
  it('thresholds come from config', () => {
    expect(startThreshold('mouse')).toBe(config.drag.startThresholdMouse);
    expect(startThreshold('touch')).toBe(config.drag.startThresholdTouch);
    expect(startThreshold('pen')).toBe(config.drag.startThresholdTouch); // BD-13: the Pencil uses the finger's 6 px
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

describe('lift offset (AC-S116-3, BD-12)', () => {
  it('moves the piece above a finger, never above a Pencil or a mouse', () => {
    expect(grabOffset('touch', { x: 3, y: 4 }, 24)).toEqual({ x: 3, y: 28 });
    expect(grabOffset('pen', { x: 3, y: 4 }, 24)).toEqual({ x: 3, y: 4 });
    expect(grabOffset('mouse', { x: 3, y: 4 }, 24)).toEqual({ x: 3, y: 4 });
  });
  it('the shipped default is no lift (OQ-14)', () => {
    expect(config.drag.touchLiftOffsetPx).toBe(0);
    expect(grabOffset('touch', { x: 1, y: 2 })).toEqual({ x: 1, y: 2 });
  });
  it('pen and touch share the start threshold and the move threshold with the mouse', () => {
    for (const pointer of ['touch', 'pen'] as const) {
      expect(classifyDrag({ pointer, distance: 5, moveThreshold: mt, cancelled: false }).kind).toBe('tap');
      expect(classifyDrag({ pointer, distance: 6, moveThreshold: mt, cancelled: false }).kind).toBe('cancelled-short');
      expect(classifyDrag({ pointer, distance: mt, moveThreshold: mt, cancelled: false }).kind).toBe('move');
    }
  });
});
