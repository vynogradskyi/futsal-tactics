import { config } from '@/core/config';

/** Progress rounded down to a multiple of the announcement step (0, 25, 50, 75, 100 by default). */
export function milestone(done: number, total: number): number {
  const step = config.gif.announceEveryPercent;
  return Math.floor(Math.min(100, (done / Math.max(1, total)) * 100) / step) * step;
}
