import { commitMove, currentLayout, initialBoard, type BoardState } from './board';
import { clampToView } from './pieces';
import {
  apply, canUndo, foldSteps, newRecording, positionsAfter, undo, type Op, type Recording, type Refusal, type Step,
} from './recording';
import type { Layout, PieceId, Point } from './types';

/**
 * The whole editing session of one board: idle moves, recording, review, playback.
 * Pure reducer; the UI dispatches intents and renders the result.
 */
export type Mode = 'idle' | 'recording' | 'review' | 'playing';

export type Notice =
  | { readonly kind: 'needSteps' }
  | { readonly kind: 'refused'; readonly why: Refusal }
  | { readonly kind: 'moveTooShort' }
  | { readonly kind: 'nothingToUndo' }
  | { readonly kind: 'storage' };

export interface SessionState {
  readonly board: BoardState;
  readonly mode: Mode;
  readonly rec: Recording | null;
  /** The "Add to current step" toggle; off at the start of every recording. */
  readonly addToStep: boolean;
  /** Step whose end state is shown (-1 = the initial layout). */
  readonly activeStep: number;
  readonly notice: Notice | null;
}

export type Intent =
  | { readonly type: 'startRecording' }
  | { readonly type: 'stop' }
  | { readonly type: 'move'; readonly id: PieceId; readonly to: Point }
  | { readonly type: 'tooShort' }
  | { readonly type: 'toggleAdd' }
  | { readonly type: 'undo' }
  | { readonly type: 'merge'; readonly index: number }
  | { readonly type: 'split'; readonly index: number }
  | { readonly type: 'text'; readonly index: number; readonly title?: string; readonly description?: string }
  | { readonly type: 'selectStep'; readonly index: number }
  | { readonly type: 'discard' }
  | { readonly type: 'play' }
  | { readonly type: 'closePlayback' }
  | { readonly type: 'storageFailed' }
  | { readonly type: 'dismissNotice' };

export function initialSession(board: BoardState = initialBoard()): SessionState {
  return { board, mode: 'idle', rec: null, addToStep: false, activeStep: -1, notice: null };
}

export const stepsOf = (s: SessionState): readonly Step[] => (s.rec ? foldSteps(s.rec) : []);

/** The layout the board shows now (outside playback, which animates on its own clock). */
export function displayedLayout(s: SessionState): Layout {
  if (!s.rec) return currentLayout(s.board);
  return positionsAfter(s.rec.initial, foldSteps(s.rec), s.activeStep + 1);
}

/** The board keeps where the pieces stand when a recording is left. */
function settle(s: SessionState): BoardState {
  if (!s.rec) return s.board;
  const layout = displayedLayout(s);
  return s.board.view === 'full'
    ? { ...s.board, layouts: { ...s.board.layouts, full: layout } }
    : { ...s.board, layouts: { ...s.board.layouts, half: layout } };
}

function op(s: SessionState, o: Op): SessionState {
  if (!s.rec || s.mode !== 'recording') return s;
  const r = apply(s.rec, o);
  if (r.refused) return { ...s, notice: { kind: 'refused', why: r.refused } };
  const steps = foldSteps(r.rec);
  const activeStep = o.type === 'text' ? s.activeStep : Math.min(steps.length - 1, o.type === 'merge' ? o.index - 1 : o.type === 'split' ? o.index : steps.length - 1);
  return { ...s, rec: r.rec, activeStep, notice: null };
}

export function reduce(s: SessionState, i: Intent): SessionState {
  switch (i.type) {
    case 'startRecording': {
      if (s.mode === 'recording' || s.mode === 'playing') return s;
      const board = settle(s);
      return { ...s, board, mode: 'recording', rec: newRecording(board.view, currentLayout(board)), addToStep: false, activeStep: -1, notice: null };
    }
    case 'stop': {
      if (s.mode !== 'recording') return s;
      const n = stepsOf(s).length;
      if (n === 0) return { ...s, notice: { kind: 'needSteps' } }; // recording continues
      return { ...s, mode: 'review', addToStep: false, activeStep: n - 1, notice: null };
    }
    case 'move': {
      if (s.mode === 'idle') return { ...s, board: commitMove(s.board, i.id, i.to), notice: null };
      if (s.mode !== 'recording') return s;
      const to = clampToView(s.board.view, i.to);
      return op(s, { type: 'move', piece: i.id, to, mode: s.addToStep ? 'addToStep' : 'newStep' });
    }
    case 'tooShort':
      return s.mode === 'recording' ? { ...s, notice: { kind: 'moveTooShort' } } : s;
    case 'toggleAdd':
      return s.mode === 'recording' ? { ...s, addToStep: !s.addToStep } : s;
    case 'undo': {
      if (!s.rec || (s.mode !== 'recording' && s.mode !== 'review')) return s;
      const u = undo(s.rec);
      if (!u) return { ...s, notice: { kind: 'nothingToUndo' } };
      const n = foldSteps(u).length;
      return { ...s, rec: u, mode: n === 0 ? 'recording' : s.mode, activeStep: n - 1, notice: null };
    }
    case 'merge':
    case 'split':
    case 'text': {
      if (!s.rec || (s.mode !== 'recording' && s.mode !== 'review')) return s;
      const wasReview = s.mode === 'review';
      const next = wasReview ? op({ ...s, mode: 'recording' }, i) : op(s, i);
      return wasReview ? { ...next, mode: 'review' } : next;
    }
    case 'selectStep': {
      if (!s.rec || (s.mode !== 'recording' && s.mode !== 'review')) return s;
      const n = stepsOf(s).length;
      return { ...s, activeStep: Math.max(-1, Math.min(n - 1, i.index)) };
    }
    case 'discard': {
      if (!s.rec || s.mode === 'playing') return s;
      return { ...initialSession(settle(s)) };
    }
    case 'play':
      return s.rec && s.mode === 'review' ? { ...s, mode: 'playing' } : s;
    case 'closePlayback':
      return s.mode === 'playing' ? { ...s, mode: 'review' } : s;
    case 'storageFailed':
      return { ...s, notice: { kind: 'storage' } };
    case 'dismissNotice':
      return s.notice ? { ...s, notice: null } : s;
  }
}

export { canUndo };
