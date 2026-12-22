import { config } from './config';
import { positionsAfter, type Step } from './recording';
import type { Layout, PieceId, Spot } from './types';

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
 * `resolve` turns a held ball into a plain position (it depends on the drawn piece
 * sizes, so the renderer supplies it). It is applied to both ends of a move, so a
 * carried ball travels with its holder and a pass lands where the receiver ends.
 */
export function positionsAt(initial: Layout, steps: readonly Step[], t: number, resolve: (l: Layout) => Layout = (l) => l): Layout {
  const pos: Record<PieceId, Spot> = { ...initial };
  for (let i = 0; i < steps.length; i++) {
    const w = stepWindow(i);
    const step = steps[i]!;
    if (t >= w.moveEnd) {
      for (const a of step.actions) pos[a.pieceId] = a.to;
      continue;
    }
    if (t > w.moveStart) {
      const u = (t - w.moveStart) / moveMs;
      const end: Record<PieceId, Spot> = { ...pos };
      for (const a of step.actions) end[a.pieceId] = a.to;
      const from = resolve(pos);
      const to = resolve(end);
      const out: Record<PieceId, Spot> = { ...from };
      for (const id of Object.keys(out) as PieceId[]) {
        const p = from[id];
        const q = to[id];
        if (p.x !== q.x || p.y !== q.y) out[id] = { x: p.x + (q.x - p.x) * u, y: p.y + (q.y - p.y) * u };
      }
      return out;
    }
    break;
  }
  return resolve(pos);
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
