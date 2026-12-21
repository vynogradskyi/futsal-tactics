import { config } from './config';
import { positionsAfter, type Step } from './recording';
import type { Layout, PieceId, Point } from './types';

/**
 * The single timeline (decision 19): a 0.5 s hold at the start, then per step a
 * 1.0 s move plus a 0.5 s hold. Playback and the GIF both call these functions.
 */
const { startHoldMs, moveMs, holdMs } = config.playback;
const STEP_MS = moveMs + holdMs;

export function totalMs(stepCount: number): number {
  return startHoldMs + stepCount * STEP_MS;
}

export interface StepWindow {
  readonly moveStart: number;
  readonly moveEnd: number;
  readonly holdEnd: number;
}

export function stepWindow(index: number): StepWindow {
  const moveStart = startHoldMs + index * STEP_MS;
  return { moveStart, moveEnd: moveStart + moveMs, holdEnd: moveStart + STEP_MS };
}

/** Which step is current at time t: -1 during the opening hold. */
export function stepIndexAt(t: number, stepCount: number): number {
  if (t < startHoldMs || stepCount === 0) return -1;
  return Math.min(stepCount - 1, Math.floor((t - startHoldMs) / STEP_MS));
}

/**
 * Piece positions at time t (ms): linear interpolation, all actions of a step in
 * parallel; at the end of each move positions are exactly the recorded integers.
 */
export function positionsAt(initial: Layout, steps: readonly Step[], t: number): Record<PieceId, Point> {
  const pos: Record<PieceId, Point> = { ...initial };
  for (let i = 0; i < steps.length; i++) {
    const w = stepWindow(i);
    const step = steps[i]!;
    if (t >= w.moveEnd) {
      for (const a of step.actions) pos[a.pieceId] = a.to;
      continue;
    }
    if (t > w.moveStart) {
      const u = (t - w.moveStart) / moveMs;
      for (const a of step.actions) {
        const from = pos[a.pieceId];
        pos[a.pieceId] = { x: from.x + (a.to.x - from.x) * u, y: from.y + (a.to.y - from.y) * u };
      }
    }
    break;
  }
  return pos;
}

/** End-of-step layouts, derived on demand (never stored). */
export function keyframes(initial: Layout, steps: readonly Step[]): Layout[] {
  return Array.from({ length: steps.length + 1 }, (_, n) => positionsAfter(initial, steps, n));
}

/** Time the recording starts to show the state after step i (end of its move). */
export function timeAfterStep(index: number): number {
  return index < 0 ? 0 : stepWindow(index).moveEnd;
}

export interface GifFrame {
  /** Time (ms) whose positions the frame shows. */
  readonly t: number;
  /** How long the frame is shown, in centiseconds (GIF delay unit). */
  readonly delayCs: number;
}

/**
 * Frame schedule shared by the GIF encoder tests and the exporter: the timeline
 * is cut into frame-sized intervals sampled at their midpoint; every hold is ONE
 * frame (merged by construction) and each 1.0 s move gets fps frames, so n steps
 * give 1 + 11n frames at 10 fps. Delays are exact and sum to totalMs.
 */
export function frameSchedule(stepCount: number, fps: number): GifFrame[] {
  const frameMs = 1000 / fps;
  const total = totalMs(stepCount);
  const frames: { t: number; ms: number; key: string }[] = [];
  const n = Math.ceil(total / frameMs - 1e-9);
  for (let j = 0; j < n; j++) {
    const a = j * frameMs;
    const b = Math.min(total, (j + 1) * frameMs);
    const ts = (a + b) / 2;
    const idx = stepIndexAt(ts, stepCount);
    const holding = idx < 0 || ts >= stepWindow(idx).moveEnd;
    const key = holding ? `h${idx}` : `m${j}`;
    const last = frames[frames.length - 1];
    if (last && last.key === key) last.ms += b - a;
    else frames.push({ t: ts, ms: b - a, key });
  }
  return frames.map((f) => ({ t: f.t, delayCs: Math.round(f.ms / 10) }));
}
