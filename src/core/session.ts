import { chooseColor, editLabel, setGoalkeeper, type ColorChoice } from './look';
import { commitMove, currentLayout, enterView, initialBoard, resetView, type BoardState } from './board';
import { config } from './config';
import { clampToView } from './pieces';
import { presetLayout, presetOf, type Preset, type PresetId } from './presets';
import {
  apply, canUndo, foldSteps, newRecording, positionsAfter, undo, type Op, type Recording, type Refusal, type Step,
} from './recording';
import type { Layout, PieceId, Spot, ViewKind } from './types';

/**
 * The whole editing session of one board: idle moves, recording, review, playback.
 * Pure reducer; the UI dispatches intents and renders the result.
 */
export type Mode = 'idle' | 'recording' | 'review' | 'playing';

export type Notice =
  | { readonly kind: 'needSteps' }
  | { readonly kind: 'refused'; readonly why: Refusal; /** The pieces a merge refusal is about. */ readonly pieces?: readonly PieceId[] }
  | { readonly kind: 'moveTooShort' }
  | { readonly kind: 'nothingToUndo' }
  | { readonly kind: 'presetAfterStep' }
  | { readonly kind: 'presetOtherCourt' }
  | { readonly kind: 'viewBlocked' }
  | { readonly kind: 'resetBlocked'; readonly why: 'recording' | 'playing' }
  | { readonly kind: 'labelsLocked' }
  | { readonly kind: 'sameColor' }
  | { readonly kind: 'colorsLocked' }
  | { readonly kind: 'storage' }
  | { readonly kind: 'storageFull' };

/** The session as it was before an action that offers an Undo. */
export interface Snapshot {
  readonly board: BoardState;
  readonly rec: Recording | null;
  readonly mode: Mode;
  readonly activeStep: number;
}

/**
 * One Undo, offered for 8 s after a preset (AC-S109-3, 4), a Reset (AC-S008-1, DS 6.7) or the first entry into Half
 * (AC-S007-2, 3). It restores the whole snapshot in one operation; any other change to the session drops it.
 */
export type UndoOffer =
  | { readonly kind: 'preset'; readonly preset: PresetId; readonly snap: Snapshot }
  | { readonly kind: 'reset'; readonly snap: Snapshot }
  | { readonly kind: 'view'; readonly moved: number; readonly snap: Snapshot }
  /** After a merge: the later step's own title and description are dropped and named here (AC-S025-2); empty when it had none. */
  | { readonly kind: 'merge'; readonly title: string; readonly description: string; readonly snap: Snapshot };

export interface SessionState {
  readonly board: BoardState;
  readonly mode: Mode;
  readonly rec: Recording | null;
  /** The "Add to current step" toggle; off at the start of every recording. */
  readonly addToStep: boolean;
  /** Step whose end state is shown (-1 = the initial layout). */
  readonly activeStep: number;
  readonly notice: Notice | null;
  /** Offered right after a preset, a reset or the first entry into Half; any other change drops it. Never stored. */
  readonly offer: UndoOffer | null;
  /** The last arrow-key move, so a quick run of presses on one piece merges into one action (AC-S004-2). Never stored; any other intent clears it. */
  readonly lastKey: { readonly id: PieceId; readonly at: number; readonly ops: number } | null;
}

export type Intent =
  | { readonly type: 'startRecording' }
  | { readonly type: 'stop' }
  | { readonly type: 'move'; readonly id: PieceId; readonly to: Spot }
  /** An arrow-key move: `at` is the key event's time in ms. It ignores the move thresholds and merges with the previous press of the same piece inside the merge window. */
  | { readonly type: 'keyMove'; readonly id: PieceId; readonly to: Spot; readonly at: number }
  | { readonly type: 'tooShort' }
  | { readonly type: 'toggleAdd' }
  | { readonly type: 'undo' }
  | { readonly type: 'merge'; readonly index: number }
  | { readonly type: 'split'; readonly index: number }
  | { readonly type: 'text'; readonly index: number; readonly title?: string; readonly description?: string; readonly autoTitle?: true }
  | { readonly type: 'selectStep'; readonly index: number }
  | { readonly type: 'discard' }
  | { readonly type: 'play' }
  | { readonly type: 'closePlayback' }
  | { readonly type: 'storageFailed'; readonly why: 'full' | 'blocked' }
  | { readonly type: 'dismissNotice' }
  | { readonly type: 'setView'; readonly view: ViewKind }
  | { readonly type: 'viewRefused' }
  | { readonly type: 'applyPreset'; readonly id: PresetId; readonly mirrored: boolean }
  | { readonly type: 'presetsRefused' }
  | { readonly type: 'editLabel'; readonly id: PieceId; readonly number?: string; readonly name?: string }
  | { readonly type: 'setGoalkeeper'; readonly id: PieceId }
  | { readonly type: 'setColor'; readonly which: ColorChoice; readonly hex: string | null }
  | { readonly type: 'colorRefused'; readonly why: 'taken' | 'locked' }
  | { readonly type: 'reset' }
  | { readonly type: 'undoOffer' }
  | { readonly type: 'dismissOffer' };

export function initialSession(board: BoardState = initialBoard()): SessionState {
  return { board, mode: 'idle', rec: null, addToStep: false, activeStep: -1, notice: null, offer: null, lastKey: null };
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
  if (r.refused) return { ...s, notice: { kind: 'refused', why: r.refused, ...(r.pieces ? { pieces: r.pieces } : {}) } };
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
  const p = presetOf(id);
  if (!p) return s; // an unknown or not yet available reference changes nothing
  const block = presetBlock(s, p);
  if (block) return { ...s, notice: { kind: block === 'afterStep' ? 'presetAfterStep' : 'presetOtherCourt' } };
  const layout = presetLayout(p, mirrored);
  const offer: UndoOffer = { kind: 'preset', preset: id, snap: snapshot(s) };
  if (s.mode === 'recording' && s.rec) {
    // Zero steps: the preset is the starting position of the recording; no step, no action. Any leftover net-zero ops are dropped with it.
    return { ...s, rec: newRecording(s.rec.view, layout), activeStep: -1, notice: null, offer };
  }
  // Idle: the preset's court is shown and gets this layout; the other court is untouched (a court never opened stays "not yet opened").
  const layouts = p.view === 'full' ? { ...s.board.layouts, full: layout } : { ...s.board.layouts, half: layout };
  return { ...s, board: { ...s.board, view: p.view, layouts }, notice: null, offer };
}

const snapshot = (s: SessionState): Snapshot => ({ board: s.board, rec: s.rec, mode: s.mode, activeStep: s.activeStep });

/** The court can be switched only when no recording exists: the court type belongs to the recording (DS 3.3, AC-S006-6). */
export const viewSwitchable = (s: SessionState): boolean => s.mode === 'idle';

/** Intents that leave the offered preset Undo alone; everything else that changes the session drops it. */
const KEEPS_OFFER: ReadonlySet<Intent['type']> = new Set([
  'applyPreset', 'setView', 'reset', 'undoOffer', 'presetsRefused', 'viewRefused', 'colorRefused', 'dismissOffer', 'dismissNotice', 'storageFailed', 'tooShort', 'selectStep',
]);

export function reduce(s: SessionState, i: Intent): SessionState {
  let next = step(s, i);
  if (next.offer && next !== s && !KEEPS_OFFER.has(i.type) && !(i.type === 'merge' && next.offer.kind === 'merge')) next = { ...next, offer: null };
  // Anything but an arrow key (or a message coming and going) ends a run of key presses.
  if (next.lastKey && i.type !== 'keyMove' && !KEEPS_KEY_RUN.has(i.type)) next = { ...next, lastKey: null };
  return next;
}

const KEEPS_KEY_RUN: ReadonlySet<Intent['type']> = new Set(['dismissNotice', 'storageFailed', 'tooShort', 'dismissOffer']);

/** Whether an arrow press continues the previous one: same piece, nothing else in between, inside the merge window. */
export function continuesKeyRun(s: SessionState, id: PieceId, at: number): boolean {
  const k = s.lastKey;
  return k !== null && s.rec !== null && k.id === id && k.ops === s.rec.ops.length && at - k.at <= config.keyboard.mergeWindowMs && at >= k.at;
}

function keyMove(s: SessionState, i: Extract<Intent, { type: 'keyMove' }>): SessionState {
  if (s.mode === 'idle') return { ...s, board: commitMove(s.board, i.id, i.to), notice: null };
  if (s.mode !== 'recording' || !s.rec) return s;
  const to = clampToView(s.board.view, i.to);
  const merge = continuesKeyRun(s, i.id, i.at);
  const next = op(s, { type: 'move', piece: i.id, to, mode: s.addToStep || merge ? 'addToStep' : 'newStep' });
  if (next === s || next.rec === s.rec) return next;
  return { ...next, lastKey: { id: i.id, at: i.at, ops: next.rec?.ops.length ?? 0 } };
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
    case 'keyMove':
      return keyMove(s, i);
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
      const done = wasReview ? { ...next, mode: 'review' as const } : next;
      if (i.type !== 'merge' || done.rec === s.rec) return done;
      // The later step's own texts are dropped by a merge: say which, with an Undo (a generated title is not the user's text).
      const dropped = stepsOf(s)[i.index];
      const offer: UndoOffer = {
        kind: 'merge', title: dropped?.autoTitle ? '' : (dropped?.title ?? ''), description: dropped?.description ?? '', snap: snapshot(s),
      };
      return { ...done, offer };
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
      return { ...s, notice: { kind: i.why === 'full' ? 'storageFull' : 'storage' } };
    case 'dismissNotice':
      return s.notice ? { ...s, notice: null } : s;
    case 'setView': {
      if (s.mode !== 'idle' || s.board.view === i.view) return s;
      const { board, moved } = enterView(s.board, i.view);
      // Only the first entry into a view places pieces, and only then is an Undo offered (AC-S007-2).
      return { ...s, board, notice: null, offer: moved > 0 ? { kind: 'view', moved, snap: snapshot(s) } : null };
    }
    case 'editLabel':
    case 'setGoalkeeper': {
      // Labels and the goalkeeper role belong to the look of the whole recording, so they are locked once one exists (AC-S009-6).
      if (s.mode !== 'idle') return { ...s, notice: { kind: 'labelsLocked' } };
      const look =
        i.type === 'setGoalkeeper'
          ? setGoalkeeper(s.board.look, i.id)
          : editLabel(s.board.look, i.id, { ...(i.number !== undefined ? { number: i.number } : {}), ...(i.name !== undefined ? { name: i.name } : {}) });
      return look === s.board.look ? s : { ...s, board: { ...s.board, look }, notice: null };
    }
    case 'setColor': {
      // Colours are fixed for the whole recording so every step keeps the same look (STORY-021); they unlock on Stop.
      if (s.mode === 'recording') return { ...s, notice: { kind: 'colorsLocked' } };
      const look = chooseColor(s.board.look, i.which, i.hex);
      if (look === 'invalid') return s;
      if (look === 'same') return { ...s, notice: { kind: 'sameColor' } };
      return look === s.board.look ? s : { ...s, board: { ...s.board, look }, notice: null };
    }
    case 'colorRefused':
      return { ...s, notice: { kind: i.why === 'taken' ? 'sameColor' : 'colorsLocked' } };
    case 'reset': {
      if (s.mode === 'recording' || s.mode === 'playing') return { ...s, notice: { kind: 'resetBlocked', why: s.mode } };
      // Only the current view returns to its defaults; a finished recording is dropped with it (the UI confirms first, AC-S008-2).
      return { ...initialSession(resetView(s.board)), offer: { kind: 'reset', snap: snapshot(s) } };
    }
    case 'viewRefused':
      return s.mode === 'idle' ? s : { ...s, notice: { kind: 'viewBlocked' } };
    case 'applyPreset':
      return applyPreset(s, i.id, i.mirrored);
    case 'presetsRefused':
      return presetsLocked(s) ? { ...s, notice: { kind: 'presetAfterStep' } } : s;
    case 'undoOffer': {
      if (!s.offer) return s;
      const { board, rec, mode, activeStep } = s.offer.snap;
      return { ...s, board, rec, mode, activeStep, notice: null, offer: null };
    }
    case 'dismissOffer':
      return s.offer ? { ...s, offer: null } : s;
  }
}

export { canUndo };
