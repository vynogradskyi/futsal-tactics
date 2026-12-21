import { useCallback, useEffect, useRef, useState } from 'react';
import { config } from '@/core/config';
import type { Step } from '@/core/recording';
import { stepIndexAt, stepWindow, totalMs } from '@/core/timeline';

const prefersReducedMotion = (): boolean =>
  typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Under reduced motion a move is instant: inside a move window time snaps to its end. */
export function effectiveTime(t: number, stepCount: number, reduced: boolean): number {
  if (!reduced) return t;
  const i = stepIndexAt(t, stepCount);
  if (i < 0) return t;
  const w = stepWindow(i);
  return t >= w.moveStart && t < w.moveEnd ? w.moveEnd : t;
}

export interface Playback {
  readonly t: number;
  readonly playing: boolean;
  readonly total: number;
  toggle(): void;
  seek(t: number): void;
  jump(dir: 1 | -1): void;
}

/** One clock for playback; positions come from the shared timeline (STORY-031). It loops forever (decision 19). */
export function usePlayback(steps: readonly Step[], active: boolean): Playback {
  const total = totalMs(steps.length);
  const [t, setT] = useState(0);
  const [playing, setPlaying] = useState(true);
  const last = useRef(0);
  const tRef = useRef(0);
  tRef.current = t;

  useEffect(() => {
    if (active) {
      setT(0);
      setPlaying(true);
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
  const jump = useCallback(
    (dir: 1 | -1) => {
      setPlaying(false);
      const cur = tRef.current;
      const ends = steps.map((_, i) => stepWindow(i).moveEnd);
      const eps = config.playback.moveMs / 100;
      if (dir > 0) setT(ends.find((e) => e > cur + eps) ?? total);
      else setT([...ends].reverse().find((e) => e < cur - eps) ?? 0);
    },
    [steps, total],
  );
  return { t, playing, total, toggle, seek, jump };
}

export { prefersReducedMotion };
