import { config } from './config';
import { PIECE_IDS } from './pieces';
import { cleanMultiline, cleanText, truncateGraphemes } from './text';
import type { Layout, PieceId, Spot, ViewKind } from './types';

/**
 * Recording model (docs/06 section 6): the initial layout plus an append-only
 * operation log; steps are DERIVED by folding the log. Keyframes and `from` are
 * never stored. One reducer holds every rule.
 */
export interface Action {
  readonly pieceId: PieceId;
  readonly to: Spot;
}

export interface Step {
  /** The user's title. While `autoTitle` is set the title is generated from the actions and this stays empty (STORY-028). */
  readonly title: string;
  /** True until the user edits the title: the shown title is generated from the actions and follows them. Absent = the title is the user's, even when empty (a cleared title hides the caption). */
  readonly autoTitle?: true;
  readonly description: string;
  readonly actions: readonly Action[];
}

export type MoveMode = 'newStep' | 'addToStep';

export type Op =
  | { readonly type: 'move'; readonly piece: PieceId; readonly to: Spot; readonly mode: MoveMode }
  | { readonly type: 'merge'; readonly index: number }
  | { readonly type: 'split'; readonly index: number }
  /** `autoTitle` gives the title back to the generator (Escape in a field that held the generated title); it replaces a `title` in the same edit. */
  | { readonly type: 'text'; readonly index: number; readonly title?: string; readonly description?: string; readonly autoTitle?: true };

export interface Recording {
  readonly view: ViewKind;
  readonly initial: Layout;
  readonly ops: readonly Op[];
}

export type Refusal = 'stepCap' | 'actionCap' | 'mergeSharedPiece' | 'noPrevious' | 'noop' | 'badIndex';

/** The step with an explicit title (a title typed by the user, possibly empty). */
const explicit = (s: Step, title: string): Step => ({ title, description: s.description, actions: s.actions });
const generated = (s: Step): Step => ({ title: '', autoTitle: true, description: s.description, actions: s.actions });

export function newRecording(view: ViewKind, initial: Layout): Recording {
  return { view, initial, ops: [] };
}

/** A held ball is where its holder is, so two held spots are equal when holder and side are; `x`, `y` count only for a free piece. */
const samePoint = (a: Spot, b: Spot): boolean =>
  a.hold || b.hold ? a.hold?.by === b.hold?.by && a.hold?.angle === b.hold?.angle : a.x === b.x && a.y === b.y;

/** Positions after the first `n` steps (n = 0 is the initial layout). Derived, never stored. */
export function positionsAfter(initial: Layout, steps: readonly Step[], n: number): Layout {
  const pos: Record<PieceId, Spot> = { ...initial };
  for (let i = 0; i < Math.min(n, steps.length); i++) {
    for (const a of steps[i]!.actions) pos[a.pieceId] = a.to;
  }
  return pos;
}

interface Result {
  readonly steps: readonly Step[];
  readonly refused?: Refusal;
  /** For a merge refusal: the pieces that move in both steps, so the message can name them (AC-S025-3). */
  readonly pieces?: readonly PieceId[];
}

const refuse = (steps: readonly Step[], refused: Refusal, pieces?: readonly PieceId[]): Result => ({ steps, refused, ...(pieces ? { pieces } : {}) });

function applyOp(initial: Layout, steps: readonly Step[], op: Op): Result {
  switch (op.type) {
    case 'move': {
      const useNew = op.mode === 'newStep' || steps.length === 0; // first drag creates the step normally
      if (useNew) {
        if (steps.length >= config.recording.maxSteps) return refuse(steps, 'stepCap');
        const current = positionsAfter(initial, steps, steps.length)[op.piece];
        if (samePoint(current, op.to)) return refuse(steps, 'noop');
        return { steps: [...steps, { title: '', autoTitle: true, description: '', actions: [{ pieceId: op.piece, to: op.to }] }] };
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
      const shared = cur.actions.filter((a) => prev.actions.some((b) => b.pieceId === a.pieceId)).map((a) => a.pieceId);
      if (shared.length > 0) return refuse(steps, 'mergeSharedPiece', shared);
      const merged: Step = { ...prev, actions: [...prev.actions, ...cur.actions] }; // previous title and description win
      return { steps: [...steps.slice(0, i - 1), merged, ...steps.slice(i + 1)] };
    }
    case 'split': {
      const s = steps[op.index];
      if (!s) return refuse(steps, 'badIndex');
      if (s.actions.length < 2) return refuse(steps, 'noop');
      if (steps.length - 1 + s.actions.length > config.recording.maxSteps) return refuse(steps, 'stepCap');
      const parts: Step[] = s.actions.map((a, k) => ({
        title: k === 0 ? s.title : '', ...(k > 0 || s.autoTitle ? { autoTitle: true as const } : {}), description: k === 0 ? s.description : '', actions: [a],
      }));
      return { steps: [...steps.slice(0, op.index), ...parts, ...steps.slice(op.index + 1)] };
    }
    case 'text': {
      const s = steps[op.index];
      if (!s) return refuse(steps, 'badIndex');
      const description =
        op.description === undefined ? s.description : truncateGraphemes(cleanMultiline(op.description), config.recording.descriptionMax);
      const titled = op.autoTitle ? generated(s) : op.title === undefined ? s : explicit(s, truncateGraphemes(cleanText(op.title), config.recording.titleMax));
      return { steps: [...steps.slice(0, op.index), { ...titled, description }, ...steps.slice(op.index + 1)] };
    }
  }
}

/** Fold the log into steps. Ops that no longer apply (after an undo) are skipped deterministically. */
export function foldSteps(rec: Recording): readonly Step[] {
  let steps: readonly Step[] = [];
  for (const op of rec.ops) steps = applyOp(rec.initial, steps, op).steps;
  return steps;
}

/**
 * Replay a whole log once, linear in its length: the steps are carried along instead of being re-folded for every op.
 * Returns the recording, or the first refusal (a log that does not replay cleanly). Same coalescing as `apply`.
 */
export function replay(initial: Layout, view: ViewKind, ops: readonly Op[]): { rec: Recording; refused?: Refusal } {
  let steps: readonly Step[] = [];
  const out: Op[] = [];
  for (const op of ops) {
    const r = applyOp(initial, steps, op);
    if (r.refused) return { rec: { view, initial, ops: out }, refused: r.refused };
    steps = r.steps;
    pushOp(out, op);
  }
  return { rec: { view, initial, ops: out } };
}

/** Append, coalescing consecutive text edits of the same step (typing is one edit). */
function pushOp(ops: Op[], op: Op): void {
  const last = ops[ops.length - 1];
  if (op.type === 'text' && last?.type === 'text' && last.index === op.index) {
    const retitled = op.title !== undefined || op.autoTitle === true; // a newer title choice replaces the older one
    const description = op.description ?? last.description;
    const title = retitled ? op.title : last.title;
    const auto = retitled ? op.autoTitle === true : last.autoTitle === true;
    ops[ops.length - 1] = {
      type: 'text', index: last.index, ...(title !== undefined ? { title } : {}), ...(auto ? { autoTitle: true as const } : {}),
      ...(description !== undefined ? { description } : {}),
    };
  } else ops.push(op);
}

/** Try an operation; a refused one leaves the recording unchanged and says why. */
export function apply(rec: Recording, op: Op): { rec: Recording; refused?: Refusal; pieces?: readonly PieceId[] } {
  const r = applyOp(rec.initial, foldSteps(rec), op);
  if (r.refused) return { rec, refused: r.refused, ...(r.pieces ? { pieces: r.pieces } : {}) };
  const ops = [...rec.ops];
  pushOp(ops, op);
  return { rec: { ...rec, ops } };
}

export const isUndoable = (op: Op): boolean => op.type !== 'text';

export function canUndo(rec: Recording): boolean {
  return rec.ops.some(isUndoable);
}

/**
 * Undo drops the last structural operation and re-folds. Text edits are not on the undo stack, but text edits
 * made after the undone operation addressed steps by index in the state that included it: those that would now
 * point at a missing or different step are dropped with it, so no title ever lands on another step.
 */
export function undo(rec: Recording): Recording | null {
  for (let k = rec.ops.length - 1; k >= 0; k--) {
    const gone = rec.ops[k]!;
    if (!isUndoable(gone)) continue;
    const before = rec.ops.slice(0, k);
    const after = rec.ops.slice(k + 1); // text ops only, k is the last structural one
    const limit = gone.type === 'merge' ? gone.index : gone.type === 'split' ? gone.index + 1 : foldSteps({ ...rec, ops: before }).length;
    const kept = after.filter((o) => o.type === 'text' && o.index < limit);
    return { ...rec, ops: [...before, ...kept] };
  }
  return null;
}

/**
 * The shortest log that folds to the same steps: each step is one `newStep` move, one `addToStep` move per further action,
 * and one text op. Used when a log has grown past the size the app reads back (`config.recording.maxOps`); the undo history
 * inside the recording is what is given up, never a step, an action or a text.
 */
export function compact(rec: Recording): Recording {
  const ops: Op[] = [];
  foldSteps(rec).forEach((s, i) => {
    s.actions.forEach((a, k) => ops.push({ type: 'move', piece: a.pieceId, to: a.to, mode: k === 0 ? 'newStep' : 'addToStep' }));
    if (!s.autoTitle || s.description !== '') {
      ops.push({ type: 'text', index: i, ...(s.autoTitle ? {} : { title: s.title }), description: s.description });
    }
  });
  return { ...rec, ops };
}

/**
 * What a recording IS, as a string that does not depend on how the log was written: the court, the initial layout and the folded steps.
 * Two logs that fold to the same steps (a reload may store the compact form) have the same fingerprint. Used to remember which recording
 * was saved to a team, so the board stops warning about leaving with it.
 */
export function recFingerprint(rec: Recording): string {
  const spot = (p: Spot): string => `${p.x},${p.y}${p.hold ? `,${p.hold.by},${p.hold.angle}` : ''}`;
  return JSON.stringify([
    rec.view,
    PIECE_IDS.map((id) => spot(rec.initial[id])),
    foldSteps(rec).map((s) => [s.autoTitle === true, s.autoTitle ? '' : s.title, s.description, s.actions.map((a) => [a.pieceId, spot(a.to)])]),
  ]);
}
