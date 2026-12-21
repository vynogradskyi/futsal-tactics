import { config } from './config';
import { cleanText, truncateGraphemes } from './text';
import type { Layout, PieceId, Point, ViewKind } from './types';

/**
 * Recording model (docs/06 section 6): the initial layout plus an append-only
 * operation log; steps are DERIVED by folding the log. Keyframes and `from` are
 * never stored. One reducer holds every rule.
 */
export interface Action {
  readonly pieceId: PieceId;
  readonly to: Point;
}

export interface Step {
  readonly title: string;
  readonly description: string;
  readonly actions: readonly Action[];
}

export type MoveMode = 'newStep' | 'addToStep';

export type Op =
  | { readonly type: 'move'; readonly piece: PieceId; readonly to: Point; readonly mode: MoveMode }
  | { readonly type: 'merge'; readonly index: number }
  | { readonly type: 'split'; readonly index: number }
  | { readonly type: 'text'; readonly index: number; readonly title?: string; readonly description?: string };

export interface Recording {
  readonly view: ViewKind;
  readonly initial: Layout;
  readonly ops: readonly Op[];
}

export type Refusal = 'stepCap' | 'actionCap' | 'mergeSharedPiece' | 'noPrevious' | 'noop' | 'badIndex';

export function newRecording(view: ViewKind, initial: Layout): Recording {
  return { view, initial, ops: [] };
}

const samePoint = (a: Point, b: Point): boolean => a.x === b.x && a.y === b.y;

/** Positions after the first `n` steps (n = 0 is the initial layout). Derived, never stored. */
export function positionsAfter(initial: Layout, steps: readonly Step[], n: number): Layout {
  const pos: Record<PieceId, Point> = { ...initial };
  for (let i = 0; i < Math.min(n, steps.length); i++) {
    for (const a of steps[i]!.actions) pos[a.pieceId] = a.to;
  }
  return pos;
}

interface Result {
  readonly steps: readonly Step[];
  readonly refused?: Refusal;
}

const refuse = (steps: readonly Step[], refused: Refusal): Result => ({ steps, refused });

function applyOp(initial: Layout, steps: readonly Step[], op: Op): Result {
  switch (op.type) {
    case 'move': {
      const useNew = op.mode === 'newStep' || steps.length === 0; // first drag creates the step normally
      if (useNew) {
        if (steps.length >= config.recording.maxSteps) return refuse(steps, 'stepCap');
        const current = positionsAfter(initial, steps, steps.length)[op.piece];
        if (samePoint(current, op.to)) return refuse(steps, 'noop');
        return { steps: [...steps, { title: '', description: '', actions: [{ pieceId: op.piece, to: op.to }] }] };
      }
      const last = steps[steps.length - 1]!;
      const start = positionsAfter(initial, steps, steps.length - 1)[op.piece];
      const existing = last.actions.findIndex((a) => a.pieceId === op.piece);
      if (samePoint(start, op.to)) {
        // Net zero: the action is removed; an empty step disappears (BD-02).
        if (existing < 0) return refuse(steps, 'noop');
        const actions = last.actions.filter((a) => a.pieceId !== op.piece);
        return { steps: actions.length === 0 ? steps.slice(0, -1) : [...steps.slice(0, -1), { ...last, actions }] };
      }
      if (existing >= 0) {
        const actions = last.actions.map((a, i) => (i === existing ? { pieceId: op.piece, to: op.to } : a)); // replace-end rule
        return { steps: [...steps.slice(0, -1), { ...last, actions }] };
      }
      if (last.actions.length >= config.recording.maxActionsPerStep) return refuse(steps, 'actionCap');
      return { steps: [...steps.slice(0, -1), { ...last, actions: [...last.actions, { pieceId: op.piece, to: op.to }] }] };
    }
    case 'merge': {
      const i = op.index;
      if (i < 1 || i >= steps.length) return refuse(steps, i === 0 ? 'noPrevious' : 'badIndex');
      const prev = steps[i - 1]!;
      const cur = steps[i]!;
      if (cur.actions.some((a) => prev.actions.some((b) => b.pieceId === a.pieceId))) return refuse(steps, 'mergeSharedPiece');
      const merged: Step = { ...prev, actions: [...prev.actions, ...cur.actions] }; // previous title and description win
      return { steps: [...steps.slice(0, i - 1), merged, ...steps.slice(i + 1)] };
    }
    case 'split': {
      const s = steps[op.index];
      if (!s) return refuse(steps, 'badIndex');
      if (s.actions.length < 2) return refuse(steps, 'noop');
      const parts: Step[] = s.actions.map((a, k) => ({
        title: k === 0 ? s.title : '', description: k === 0 ? s.description : '', actions: [a],
      }));
      return { steps: [...steps.slice(0, op.index), ...parts, ...steps.slice(op.index + 1)] };
    }
    case 'text': {
      const s = steps[op.index];
      if (!s) return refuse(steps, 'badIndex');
      const title = op.title === undefined ? s.title : truncateGraphemes(cleanText(op.title), config.recording.titleMax);
      const description =
        op.description === undefined ? s.description : truncateGraphemes(cleanText(op.description), config.recording.descriptionMax);
      return { steps: [...steps.slice(0, op.index), { ...s, title, description }, ...steps.slice(op.index + 1)] };
    }
  }
}

/** Fold the log into steps. Ops that no longer apply (after an undo) are skipped deterministically. */
export function foldSteps(rec: Recording): readonly Step[] {
  let steps: readonly Step[] = [];
  for (const op of rec.ops) steps = applyOp(rec.initial, steps, op).steps;
  return steps;
}

/** Try an operation; a refused one leaves the recording unchanged and says why. */
export function apply(rec: Recording, op: Op): { rec: Recording; refused?: Refusal } {
  const r = applyOp(rec.initial, foldSteps(rec), op);
  if (r.refused) return { rec, refused: r.refused };
  return { rec: { ...rec, ops: [...rec.ops, op] } };
}

export const isUndoable = (op: Op): boolean => op.type !== 'text';

export function canUndo(rec: Recording): boolean {
  return rec.ops.some(isUndoable);
}

/** Undo drops the last structural operation and re-folds. Text edits are not on the undo stack. */
export function undo(rec: Recording): Recording | null {
  for (let k = rec.ops.length - 1; k >= 0; k--) {
    if (isUndoable(rec.ops[k]!)) return { ...rec, ops: [...rec.ops.slice(0, k), ...rec.ops.slice(k + 1)] };
  }
  return null;
}
