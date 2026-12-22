import { initialBoard } from '@/core/board';
import { config } from '@/core/config';
import { DEFAULT_COLORS } from '@/core/palette';
import { DEFAULT_LAYOUTS, PIECES, PIECE_IDS } from '@/core/pieces';
import { foldSteps, replay, type Op, type Step } from '@/core/recording';
import { initialSession, type SessionState } from '@/core/session';
import type { Layout, PieceId, PieceInfo, Spot, ViewKind } from '@/core/types';
import type { LookColors } from '@/core/palette';
import type { TacticContent, TacticPiece, TacticPreview, TacticSpot } from '@/core/ports';

/**
 * The mapping between the board and a saved tactic (STORY-057, docs/01 5.1, decision 22).
 *
 * A saved tactic holds the court type, the side colours, the pieces' identity (side, role, shirt number), the INITIAL layout in integer
 * centimetres and, per step, its title, description and actions. Keyframes (`from`, `after`) are derived and never stored; no name, image,
 * theme, piece style or goalkeeper colour is stored. The viewer's own settings decide how a tactic is drawn.
 */

/** A label of 1 to 3 digits is stored as the shirt number; anything else is stored as NO number, never stripped to its digits (PM ruling 2). */
export const SHIRT_LABEL_RE = /^[0-9]{1,3}$/;

export interface MappedTactic {
  readonly content: TacticContent;
  /** Players whose label is not a number: stored without one. The save dialog says how many (non-blocking). */
  readonly numberless: number;
}

const spotOf = (s: Spot): TacticSpot => ({ x: s.x, y: s.y, ...(s.hold ? { hold: { by: s.hold.by, angle: s.hold.angle } } : {}) });

/**
 * The board's finished recording as tactic content. `null` when there is no recording with at least one step. A step whose title is
 * generated (the user never edited it) is stored with an EMPTY title: the generated text can contain the user's piece names, which are
 * board-only, and it is derived again on opening. A title the user typed is stored as typed.
 */
export function toTacticContent(s: SessionState): MappedTactic | null {
  if (!s.rec) return null;
  const steps = foldSteps(s.rec);
  if (steps.length === 0) return null;
  let numberless = 0;
  const pieces: TacticPiece[] = s.board.look.pieces.map((p) => {
    const kind = p.kind === 'ball' ? 'ball' : p.gk ? 'gk' : 'player';
    if (kind === 'ball') return { id: p.id, side: 1, kind };
    if (SHIRT_LABEL_RE.test(p.number)) return { id: p.id, side: p.side ?? 1, kind, number: p.number };
    numberless++;
    return { id: p.id, side: p.side ?? 1, kind };
  });
  const initial: Record<string, TacticSpot> = {};
  for (const id of PIECE_IDS) initial[id] = spotOf(s.rec.initial[id]);
  const { side1, side2 } = s.board.look.colors;
  return {
    numberless,
    content: {
      schemaVersion: config.schemaVersion,
      courtType: s.rec.view,
      sideColors: { s1: side1, s2: side2 },
      pieces,
      initial,
      steps: steps.map((st) => ({
        title: st.autoTitle ? '' : st.title,
        description: st.description,
        actions: st.actions.map((a) => ({ pieceId: a.pieceId, to: spotOf(a.to) })),
      })),
    },
  };
}

const pieceId = (v: string): PieceId | null => PIECE_IDS.find((id) => id === v) ?? null;

const spotFrom = (s: TacticSpot): Spot => ({ x: s.x, y: s.y, ...(s.hold && pieceId(s.hold.by) ? { hold: { by: pieceId(s.hold.by)!, angle: s.hold.angle } } : {}) });

/** The part of a tactic a list card draws: the first position only (court, side colours, pieces' numbers, initial layout). */
export const previewOf = (c: TacticContent): TacticPreview => ({ courtType: c.courtType, sideColors: c.sideColors, pieces: c.pieces, initial: c.initial });

/** The initial layout; a piece the content does not place stands on the court's default slot. */
export function layoutOf(c: TacticPreview): Layout {
  const out = {} as Record<PieceId, Spot>;
  const view: ViewKind = c.courtType;
  for (const id of PIECE_IDS) {
    const s = c.initial[id];
    out[id] = s ? spotFrom(s) : DEFAULT_LAYOUTS[view][id];
  }
  return out;
}

/** The steps of a saved tactic: an empty title is generated again from the actions (`autoTitle`). */
export function stepsOf(c: TacticContent): readonly Step[] {
  return c.steps.map((st) => ({
    title: st.title,
    ...(st.title === '' ? { autoTitle: true as const } : {}),
    description: st.description,
    actions: st.actions.flatMap((a) => {
      const id = pieceId(a.pieceId);
      return id ? [{ pieceId: id, to: spotFrom(a.to) }] : [];
    }),
  }));
}

/** Piece identities for drawing: the stored number, or the piece's default number when none was stored; never a name. */
export function piecesOf(c: TacticPreview): readonly PieceInfo[] {
  return PIECES.map((d) => {
    const stored = c.pieces.find((p) => p.id === d.id);
    if (!stored || d.kind === 'ball') return d;
    return { ...d, number: stored.number !== undefined && stored.number !== '' ? stored.number : d.number, gk: stored.kind === 'gk' };
  });
}

export const colorsOf = (c: TacticPreview): LookColors => ({ ...DEFAULT_COLORS, side1: c.sideColors.s1, side2: c.sideColors.s2, gk: null });

/** The operations that fold to exactly these steps (one `newStep` move, `addToStep` moves, then the texts). */
function opsOf(steps: readonly Step[]): Op[] {
  const ops: Op[] = [];
  steps.forEach((s, i) => {
    s.actions.forEach((a, k) => ops.push({ type: 'move', piece: a.pieceId, to: a.to, mode: k === 0 ? 'newStep' : 'addToStep' }));
    if (s.autoTitle) {
      if (s.description !== '') ops.push({ type: 'text', index: i, description: s.description });
    } else ops.push({ type: 'text', index: i, title: s.title, description: s.description });
  });
  return ops;
}

/**
 * "Edit a copy" (STORY-063): the board state that shows this tactic as a new, unsaved, finished recording on its court. `null` when the
 * steps do not replay cleanly through the board's reducer (the caller then says so; nothing is changed).
 */
export function sessionFromContent(c: TacticContent): SessionState | null {
  const base = initialBoard();
  const layout = layoutOf(c);
  const view = c.courtType;
  const look = { pieces: piecesOf(c), colors: colorsOf(c) };
  const board = {
    ...base,
    view,
    layouts: { full: view === 'full' ? layout : DEFAULT_LAYOUTS.full, half: view === 'half' ? layout : null },
    look,
  };
  const res = replay(layout, view, opsOf(stepsOf(c)));
  if (res.refused) return null;
  const n = foldSteps(res.rec).length;
  return { ...initialSession(board), mode: 'review', rec: res.rec, activeStep: n - 1 };
}
