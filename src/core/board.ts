import { defaultLook, type Look } from './look';
import { boundsOf, clampToView, cloneLayout, DEFAULT_LAYOUTS, PIECE_IDS } from './pieces';
import type { Layout, PieceId, Spot, ViewKind } from './types';

/**
 * Board state outside recording: which court view is shown, the layout of each
 * view and the stacking order. Pure; recording is layered on top (STORY-022).
 */
export interface BoardState {
  readonly view: ViewKind;
  readonly layouts: { readonly full: Layout; readonly half: Layout | null };
  /** Back to front, without the ball (the ball is always on top). */
  readonly order: readonly PieceId[];
  /** Numbers, names and goalkeepers: the same on both views, untouched by Reset and presets. */
  readonly look: Look;
}

export function initialBoard(): BoardState {
  return {
    view: 'full',
    layouts: { full: cloneLayout(DEFAULT_LAYOUTS.full), half: null },
    order: Object.keys(DEFAULT_LAYOUTS.full).filter((id) => id !== 'ball') as PieceId[],
    look: defaultLook(),
  };
}

export function currentLayout(s: BoardState): Layout {
  return (s.view === 'full' ? s.layouts.full : s.layouts.half) ?? DEFAULT_LAYOUTS[s.view];
}

/** Commit a move: clamp into the view and round ONCE to integer cm (clampToView is the single rounding step); the moved piece goes on top. */
export function commitMove(s: BoardState, id: PieceId, to: Spot): BoardState {
  const p: Spot = clampToView(s.view, to);
  const next: Layout = { ...currentLayout(s), [id]: p };
  const order = id === 'ball' ? s.order : [...s.order.filter((o) => o !== id), id];
  return {
    ...s,
    layouts: s.view === 'full' ? { ...s.layouts, full: next } : { ...s.layouts, half: next },
    order,
  };
}

/** The placement rule of the first entry into a view (DS 3.3): pieces inside the visible area keep their place, the others go to the view's default slots. */
export function enterView(s: BoardState, view: ViewKind): { readonly board: BoardState; readonly moved: number } {
  if (s.view === view) return { board: s, moved: 0 };
  if (view === 'full' || s.layouts.half !== null) return { board: { ...s, view }, moved: 0 };
  const b = boundsOf('half');
  const from = s.layouts.full;
  const slots = DEFAULT_LAYOUTS.half;
  const out = {} as Record<PieceId, Spot>;
  let moved = 0;
  for (const id of PIECE_IDS) {
    const p = from[id];
    if (p.hold) {
      out[id] = clampToView('half', p); // a held ball stays with its holder, wherever the holder goes
      continue;
    }
    const inside = p.x >= b.xMin && p.x <= b.xMax && p.y >= b.yMin && p.y <= b.yMax;
    if (!inside) moved++;
    out[id] = inside ? { ...p } : { ...slots[id] };
  }
  return { board: { ...s, view, layouts: { ...s.layouts, half: out } }, moved };
}

/** Put the pieces of one view back on that view's default slots (STORY-008). The other view, order, colours and labels are untouched. */
export function resetView(s: BoardState): BoardState {
  const layout = cloneLayout(DEFAULT_LAYOUTS[s.view]);
  return { ...s, layouts: s.view === 'full' ? { ...s.layouts, full: layout } : { ...s.layouts, half: layout } };
}
