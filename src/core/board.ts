import { clampToView, cloneLayout, DEFAULT_LAYOUTS } from './pieces';
import { commitPoint } from './viewport';
import type { Layout, PieceId, Point, ViewKind } from './types';

/**
 * Board state outside recording: which court view is shown, the layout of each
 * view and the stacking order. Pure; recording is layered on top (STORY-022).
 */
export interface BoardState {
  readonly view: ViewKind;
  readonly layouts: { readonly full: Layout; readonly half: Layout | null };
  /** Back to front, without the ball (the ball is always on top). */
  readonly order: readonly PieceId[];
}

export function initialBoard(): BoardState {
  return {
    view: 'full',
    layouts: { full: cloneLayout(DEFAULT_LAYOUTS.full), half: null },
    order: Object.keys(DEFAULT_LAYOUTS.full).filter((id) => id !== 'ball') as PieceId[],
  };
}

export function currentLayout(s: BoardState): Layout {
  return (s.view === 'full' ? s.layouts.full : s.layouts.half) ?? DEFAULT_LAYOUTS[s.view];
}

/** Commit a move: clamp into the view and round ONCE to integer cm; the moved piece goes on top. */
export function commitMove(s: BoardState, id: PieceId, to: { x: number; y: number }): BoardState {
  const p: Point = clampToView(s.view, commitPoint(to));
  const next: Layout = { ...currentLayout(s), [id]: p };
  const order = id === 'ball' ? s.order : [...s.order.filter((o) => o !== id), id];
  return {
    ...s,
    layouts: s.view === 'full' ? { ...s.layouts, full: next } : { ...s.layouts, half: next },
    order,
  };
}
