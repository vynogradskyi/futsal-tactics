import { useCallback, useEffect, useRef, useState } from 'react';
import { config } from '@/core/config';
import type { Step } from '@/core/recording';
import { stepIndexAt, stepWindow, totalMs } from '@/core/timeline';

const prefersReducedMotion = (): boolean =>
  typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/**
 * Step mode (reduced motion): a move is instant. Inside a move window time shows the step end,
 * so the pieces jump; playback itself is content and is not dropped (docs/02).
 */
export function effectiveTime(t: number, stepCount: number, stepMode: boolean): number {
  if (!stepMode) return t;
  const i = stepIndexAt(t, stepCount);
  if (i < 0) return t;
  const w = stepWindow(i);
  return t >= w.moveStart && t < w.moveEnd ? w.moveEnd : t;
}

/** The time a Next (1) or Previous (-1) jump lands on: the next or previous step end. */
export function jumpTarget(t: number, stepCount: number, dir: 1 | -1): number {
  const ends = Array.from({ length: stepCount }, (_, i) => stepWindow(i).moveEnd);
  const eps = config.playback.jumpEpsMs;
  if (dir > 0) return ends.find((e) => e > t + eps) ?? totalMs(stepCount);
  return [...ends].reverse().find((e) => e < t - eps) ?? 0;
}

export interface Playback {
  readonly t: number;
  readonly playing: boolean;
  /** Reduced motion: step by step, each Next is instant, no loop, until startAuto(). */
  readonly stepMode: boolean;
  readonly total: number;
  toggle(): void;
  startAuto(): void;
  seek(t: number): void;
  jump(dir: 1 | -1): void;
}

/** One clock for playback; positions come from the shared timeline (STORY-031). It loops forever (decision 19). */
export function usePlayback(steps: readonly Step[], active: boolean): Playback {
  const total = totalMs(steps.length);
  const [t, setT] = useState(0);
  const [playing, setPlaying] = useState(true);
  const [stepMode, setStepMode] = useState(false);
  const last = useRef(0);
  const tRef = useRef(0);
  tRef.current = t;

  useEffect(() => {
    if (active) {
      const reduced = prefersReducedMotion();
      setT(0);
      setStepMode(reduced);
      setPlaying(!reduced);
    }
  }, [active]);

  useEffect(() => {
    if (!active || !playing) return;
    let raf = 0;
    last.current = performance.now();
    const tick = (now: number) => {
      const dt = now - last.current;
      last.current = now;
      setT((cur) => (total > 0 ? (cur + dt) % total : 0));
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [active, playing, total]);

  const seek = useCallback((v: number) => setT(Math.max(0, Math.min(total, v))), [total]);
  const toggle = useCallback(() => setPlaying((p) => !p), []);
  const startAuto = useCallback(() => {
    setStepMode(false);
    setPlaying(true);
  }, []);
  const jump = useCallback(
    (dir: 1 | -1) => {
      setPlaying(false);
      setT(jumpTarget(tRef.current, steps.length, dir));
    },
    [steps.length],
  );
  return { t, playing, stepMode, total, toggle, startAuto, seek, jump };
}

export { prefersReducedMotion };
