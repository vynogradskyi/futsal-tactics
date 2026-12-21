import { commitMove, currentLayout, initialBoard, switchView, type BoardState } from './board';
import { clampToView } from './pieces';
import { presetById, presetLayout, type Preset, type PresetId } from './presets';
import {
  apply, canUndo, foldSteps, newRecording, positionsAfter, undo, type Op, type Recording, type Refusal, type Step,
} from './recording';
import type { Layout, PieceId, Point, ViewKind } from './types';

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
  | { readonly kind: 'presetAfterStep' }
  | { readonly kind: 'presetOtherCourt' }
  | { readonly kind: 'viewBlocked' }
  | { readonly kind: 'storage' };

/** What "Undo" on the preset snackbar restores: the state just before the preset, in one operation (AC-S109-3, AC-S109-4). */
export interface PresetUndo {
  readonly preset: PresetId;
  readonly board: BoardState;
  readonly rec: Recording | null;
}

export interface SessionState {
  readonly board: BoardState;
  readonly mode: Mode;
  readonly rec: Recording | null;
  /** The "Add to current step" toggle; off at the start of every recording. */
  readonly addToStep: boolean;
  /** Step whose end state is shown (-1 = the initial layout). */
  readonly activeStep: number;
  readonly notice: Notice | null;
  /** Offered right after a preset; any other change to the board drops it. Never stored. */
  readonly presetUndo: PresetUndo | null;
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
  | { readonly type: 'dismissNotice' }
  | { readonly type: 'setView'; readonly view: ViewKind }
  | { readonly type: 'viewRefused' }
  | { readonly type: 'applyPreset'; readonly id: PresetId; readonly mirrored: boolean }
  | { readonly type: 'presetsRefused' }
  | { readonly type: 'undoPreset' }
  | { readonly type: 'dismissPresetUndo' };

export function initialSession(board: BoardState = initialBoard()): SessionState {
  return { board, mode: 'idle', rec: null, addToStep: false, activeStep: -1, notice: null, presetUndo: null };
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

export type PresetBlock = 'afterStep' | 'otherCourt';

/**
 * Why a preset cannot be applied now, or null. Presets exist only before the first step (STORY-111): outside
 * recording, or while recording with zero steps. A recording is bound to its court, so a preset of the other court
 * needs the recording to be stopped first (AC-S109-3). Review and playback never allow presets.
 */
export function presetBlock(s: SessionState, p: Preset): PresetBlock | null {
  if (s.mode === 'review' || s.mode === 'playing') return 'afterStep';
  if (s.mode === 'recording') {
    if (stepsOf(s).length > 0) return 'afterStep';
    if (p.view !== s.board.view) return 'otherCourt';
  }
  return null;
}

/** The whole picker is closed for the user (a step exists, review, playback). */
export function presetsLocked(s: SessionState): boolean {
  return s.mode === 'review' || s.mode === 'playing' || (s.mode === 'recording' && stepsOf(s).length > 0);
}

function applyPreset(s: SessionState, id: PresetId, mirrored: boolean): SessionState {
  const p = presetById(id);
  const block = presetBlock(s, p);
  if (block) return { ...s, notice: { kind: block === 'afterStep' ? 'presetAfterStep' : 'presetOtherCourt' } };
  const layout = presetLayout(p, mirrored);
  const undo: PresetUndo = { preset: id, board: s.board, rec: s.rec };
  if (s.mode === 'recording' && s.rec) {
    // Zero steps: the preset is the starting position of the recording; no step, no action. Any leftover net-zero ops are dropped with it.
    return { ...s, rec: newRecording(s.rec.view, layout), activeStep: -1, notice: null, presetUndo: undo };
  }
  // Idle: the preset's court is shown and gets this layout; the other court is untouched (a court never opened stays "not yet opened").
  const layouts = p.view === 'full' ? { ...s.board.layouts, full: layout } : { ...s.board.layouts, half: layout };
  return { ...s, board: { ...s.board, view: p.view, layouts }, notice: null, presetUndo: undo };
}

/** The court can be switched only when no recording exists: the court type belongs to the recording (DS 3.3, AC-S006-6). */
export const viewSwitchable = (s: SessionState): boolean => s.mode === 'idle';

/** Intents that leave the offered preset Undo alone; everything else that changes the session drops it. */
const KEEPS_PRESET_UNDO: ReadonlySet<Intent['type']> = new Set([
  'applyPreset', 'undoPreset', 'presetsRefused', 'viewRefused', 'dismissPresetUndo', 'dismissNotice', 'storageFailed', 'tooShort', 'selectStep',
]);

export function reduce(s: SessionState, i: Intent): SessionState {
  const next = step(s, i);
  return next.presetUndo && next !== s && !KEEPS_PRESET_UNDO.has(i.type) ? { ...next, presetUndo: null } : next;
}

function step(s: SessionState, i: Intent): SessionState {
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
    case 'setView':
      return s.mode === 'idle' ? { ...s, board: switchView(s.board, i.view), notice: null } : s;
    case 'viewRefused':
      return s.mode === 'idle' ? s : { ...s, notice: { kind: 'viewBlocked' } };
    case 'applyPreset':
      return applyPreset(s, i.id, i.mirrored);
    case 'presetsRefused':
      return presetsLocked(s) ? { ...s, notice: { kind: 'presetAfterStep' } } : s;
    case 'undoPreset': {
      if (!s.presetUndo) return s;
      const { board, rec } = s.presetUndo;
      return { ...s, board, rec, activeStep: -1, notice: null, presetUndo: null };
    }
    case 'dismissPresetUndo':
      return s.presetUndo ? { ...s, presetUndo: null } : s;
  }
}

export { canUndo };
