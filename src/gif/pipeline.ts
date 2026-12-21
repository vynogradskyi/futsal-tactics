import { config } from '@/core/config';
import { frameSchedule } from '@/core/timeline';
import type { Ctx2D } from '@/render/canvas/paintScene';
import { GifEncoder } from './encoder';
import { frameHeight, renderFrame, type GifJob } from './frame';
import { addToHistogram, buildPalette } from './palette';

export interface PipelineHooks {
  /** done of total frames in the encode pass. */
  onProgress(done: number, total: number): void;
  /** Checked between frames; on the main thread this is how Cancel stops the export. */
  cancelled(): boolean;
  /** Lets the page breathe between frames on the main thread; a no-op in a Worker. */
  yieldNow(): Promise<void>;
}

export class GifCancelled extends Error {
  constructor() {
    super('cancelled');
  }
}

export class GifTooBig extends Error {
  constructor(readonly bytes: number) {
    super('too big');
  }
}

/** Canvas-like surface the pipeline reads pixels from. */
export interface FrameSurface {
  readonly ctx: Ctx2D;
}

/**
 * The whole export: sample frames for a palette, then render every scheduled frame and
 * encode it as a delta frame. Memory stays flat: one canvas, one previous frame.
 */
export async function renderGif(job: GifJob, surface: FrameSurface, hooks: PipelineHooks): Promise<Uint8Array> {
  const { width } = config.gif;
  const height = frameHeight();
  const { ctx } = surface;
  const frames = frameSchedule(job.steps.length, config.gif.fps);

  const read = (): Uint32Array => {
    const d = ctx.getImageData(0, 0, width, height).data;
    return new Uint32Array(d.buffer, d.byteOffset, width * height);
  };

  // Pass 1: palette from every 4th frame plus the last one.
  const hist = new Map<number, number>();
  for (let i = 0; i < frames.length; i += 4) {
    if (hooks.cancelled()) throw new GifCancelled();
    renderFrame(ctx, job, frames[i]!.t);
    addToHistogram(hist, read());
  }
  renderFrame(ctx, job, frames[frames.length - 1]!.t);
  addToHistogram(hist, read());
  const encoder = new GifEncoder(width, height, buildPalette(hist));

  // Pass 2: every frame.
  for (let i = 0; i < frames.length; i++) {
    if (hooks.cancelled()) throw new GifCancelled();
    const f = frames[i]!;
    renderFrame(ctx, job, f.t);
    encoder.addFrame(read(), f.delayCs);
    if (encoder.bytes > config.gif.hardCapBytes) throw new GifTooBig(encoder.bytes);
    hooks.onProgress(i + 1, frames.length);
    await hooks.yieldNow();
  }
  const out = encoder.finish();
  if (out.length > config.gif.hardCapBytes) throw new GifTooBig(out.length);
  return out;
}
