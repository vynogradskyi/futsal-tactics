import { config } from '@/core/config';
import { loadGifFonts } from './fonts';
import { frameHeight, type GifJob } from './frame';
import { GifCancelled, GifTooBig, renderGif } from './pipeline';
import type { WorkerOut } from './worker';

export type { GifJob } from './frame';
export type GifFailure = 'tooBig' | 'error';

export interface GifExport {
  /** Resolves with the GIF, rejects with `GifCancelled`, `GifTooBig` or an Error. */
  readonly result: Promise<Blob>;
  cancel(): void;
  /** Which path runs: the Worker, or the sliced main-thread fallback. */
  readonly mode: Promise<'worker' | 'main'>;
}
export { GifCancelled, GifTooBig };
export { milestone } from './progress';

/** Injection points (ports) for tests: a fake Worker and a shorter startup timeout. */
export interface GifDeps {
  readonly createWorker?: () => Worker;
  readonly startupTimeoutMs?: number;
}

/** Worker -> page messages are typed in `worker.ts`; kept here so the dialog never sees them. */

/**
 * Export a GIF. The Worker path is used when module workers and OffscreenCanvas 2D exist;
 * otherwise (or if the Worker fails to start) the same pipeline runs on the main thread,
 * one frame per task, so the page stays responsive (docs/06 section 7).
 */
export function exportGif(job: GifJob, onProgress: (done: number, total: number) => void, deps: GifDeps = {}): GifExport {
  const makeWorker = deps.createWorker ?? (() => new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' }));
  const startupMs = deps.startupTimeoutMs ?? config.gif.workerStartupMs;
  let cancelled = false;
  let worker: Worker | null = null;
  let abort: (() => void) | null = null;
  let setMode: (m: 'worker' | 'main') => void = () => undefined;
  const mode = new Promise<'worker' | 'main'>((r) => (setMode = r));

  const viaMain = async (): Promise<Blob> => {
    setMode('main');
    const canvas = document.createElement('canvas');
    canvas.width = config.gif.width;
    canvas.height = frameHeight();
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) throw new Error('no 2d context');
    await loadGifFonts(document);
    const bytes = await renderGif(job, { ctx }, {
      onProgress,
      cancelled: () => cancelled,
      yieldNow: () => new Promise<void>((r) => setTimeout(r, 0)),
    });
    return new Blob([bytes as BlobPart], { type: 'image/gif' });
  };

  const viaWorker = (): Promise<Blob> =>
    new Promise<Blob>((resolve, reject) => {
      let started = false;
      let w: Worker;
      try {
        w = makeWorker();
      } catch {
        reject(new Error('unsupported'));
        return;
      }
      worker = w;
      // A Worker that never says `ready` (blocked, stuck loading) must not hang the dialog: use the main thread.
      const startup = setTimeout(() => {
        w.terminate();
        reject(new Error('unsupported'));
      }, startupMs);
      abort = () => {
        clearTimeout(startup);
        reject(new GifCancelled());
      };
      w.onmessage = (e: MessageEvent<WorkerOut>) => {
        const m = e.data;
        if (m.type === 'ready') {
          clearTimeout(startup);
          started = true;
          setMode('worker');
          w.postMessage(job);
        } else if (m.type === 'progress') onProgress(m.done, m.total);
        else if (m.type === 'done') {
          w.terminate();
          resolve(new Blob([m.bytes], { type: 'image/gif' }));
        } else {
          w.terminate();
          reject(m.reason === 'tooBig' ? new GifTooBig(m.bytes ?? 0) : new Error(m.reason));
        }
      };
      w.onerror = () => {
        clearTimeout(startup);
        w.terminate();
        reject(new Error(started ? 'error' : 'unsupported'));
      };
    });

  const result = (async () => {
    const hasWorker = deps.createWorker !== undefined || typeof Worker !== 'undefined' && typeof OffscreenCanvas !== 'undefined';
    if (hasWorker) {
      try {
        return await viaWorker();
      } catch (e) {
        if (cancelled) throw new GifCancelled();
        if (!(e instanceof Error) || e.message !== 'unsupported') throw e;
        // The Worker could not start here: fall back to the main thread, same pipeline.
      }
    }
    if (cancelled) throw new GifCancelled();
    return viaMain();
  })();

  return {
    result,
    mode,
    cancel: () => {
      cancelled = true;
      worker?.terminate(); // cancel = terminate: it stops at once, mid-frame
      abort?.();
    },
  };
}
