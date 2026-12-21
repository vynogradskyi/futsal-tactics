import { config } from '@/core/config';
import { loadGifFonts, type FontHost } from './fonts';
import { frameHeight, type GifJob } from './frame';
import { GifTooBig, renderGif } from './pipeline';

/** Worker entry: renders and encodes off the main thread. Cancel = `worker.terminate()`. */
export type WorkerOut =
  | { readonly type: 'ready' }
  | { readonly type: 'progress'; readonly done: number; readonly total: number }
  | { readonly type: 'done'; readonly bytes: ArrayBuffer }
  | { readonly type: 'failed'; readonly reason: 'tooBig' | 'unsupported' | 'error'; readonly bytes?: number };

const post = (m: WorkerOut, transfer: Transferable[] = []): void => (self as unknown as { postMessage(m: WorkerOut, t: Transferable[]): void }).postMessage(m, transfer);

self.onmessage = (e: MessageEvent<GifJob>) => {
  const job = e.data;
  void run(job);
};

async function run(job: GifJob): Promise<void> {
  if (typeof OffscreenCanvas === 'undefined') return post({ type: 'failed', reason: 'unsupported' });
  const canvas = new OffscreenCanvas(config.gif.width, frameHeight());
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return post({ type: 'failed', reason: 'unsupported' });
  await loadGifFonts(self as unknown as FontHost); // a failure only means the system font is used
  await renderGif(job, { ctx }, {
    onProgress: (done, total) => post({ type: 'progress', done, total }),
    cancelled: () => false,
    yieldNow: () => Promise.resolve(),
  })
    .then((bytes) => post({ type: 'done', bytes: bytes.buffer as ArrayBuffer }, [bytes.buffer as ArrayBuffer]))
    .catch((err: unknown) => post(err instanceof GifTooBig ? { type: 'failed', reason: 'tooBig', bytes: err.bytes } : { type: 'failed', reason: 'error' }));
}
post({ type: 'ready' });
