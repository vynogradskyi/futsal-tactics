import { config } from './config';

export type PointerKind = 'mouse' | 'touch' | 'pen';

/** Pointer-start threshold in px: below it the gesture is a tap (STORY-003 a). */
export function startThreshold(kind: PointerKind): number {
  return kind === 'touch' ? config.drag.startThresholdTouch : config.drag.startThresholdMouse;
}

export type DragOutcome =
  | { readonly kind: 'tap' } // never passed the start threshold: select or edit label
  | { readonly kind: 'cancelled-short' } // passed (a) but not (b): piece returns, no action
  | { readonly kind: 'cancelled' } // Esc, pointercancel, blur, second finger, rotation
  | { readonly kind: 'move' };

export interface DragEnd {
  readonly pointer: PointerKind;
  /** Screen distance from the start to the drop point, px. */
  readonly distance: number;
  /** The move threshold of the current viewport, px. */
  readonly moveThreshold: number;
  readonly cancelled: boolean;
}

/** Pure decision for the end of a drag (two thresholds, STORY-003; DS 3.6). */
export function classifyDrag(e: DragEnd): DragOutcome {
  if (e.cancelled) return { kind: 'cancelled' };
  if (e.distance < startThreshold(e.pointer)) return { kind: 'tap' };
  if (e.distance < e.moveThreshold) return { kind: 'cancelled-short' };
  return { kind: 'move' };
}
