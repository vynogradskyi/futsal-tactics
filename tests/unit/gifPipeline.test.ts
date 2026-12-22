import { GifReader } from 'omggif';
import { describe, expect, it, vi } from 'vitest';
import { config } from '@/core/config';
import { frameSchedule } from '@/core/timeline';
import type { GifJob } from '@/gif/frame';
import { GifCancelled, GifTooBig, renderGif, type PipelineHooks } from '@/gif/pipeline';

/** The drawing is replaced by a stub so the pipeline can be driven with frames of any content (AC-S037-1, 2). */
vi.mock('@/gif/frame', async (orig) => ({ ...(await orig<Record<string, unknown>>()), renderFrame: vi.fn() }));

const W = config.gif.width;
const H = config.gif.courtHeight + config.gif.captionHeight;

/** A canvas stand-in whose every read returns different noise over 216 colours: the worst case for the encoder. */
function noisyCtx(): { ctx: never; reads: () => number } {
  let n = 0;
  let seed = 1;
  const rnd = () => (((seed = (seed * 1664525 + 1013904223) >>> 0) >>> 8) % 6) * 50;
  return {
    reads: () => n,
    ctx: {
      getImageData: () => {
        n++;
        const px = new Uint32Array(W * H);
        for (let i = 0; i < px.length; i++) px[i] = (0xff000000 | (rnd() << 16) | (rnd() << 8) | rnd()) >>> 0;
        return { data: new Uint8ClampedArray(px.buffer) };
      },
    } as never,
  };
}

const job = (steps: number): GifJob => ({ view: 'full', theme: 'wood', initial: {} as never, steps: Array.from({ length: steps }, () => ({ title: '', description: '', actions: [] })), gkBadge: 'GK' });
const hooks = (over: Partial<PipelineHooks> = {}): PipelineHooks => ({ onProgress: () => undefined, cancelled: () => false, yieldNow: () => Promise.resolve(), ...over });

describe('GIF pipeline limits', () => {
  it('AC-S037-2 an export that grows past the hard cap stops with GifTooBig long before it finishes', async () => {
    const { ctx, reads } = noisyCtx();
    const err = await renderGif(job(10), { ctx }, hooks()).then(() => null, (e: unknown) => e);
    expect(err).toBeInstanceOf(GifTooBig);
    expect((err as GifTooBig).bytes).toBeGreaterThan(config.gif.hardCapBytes);
    // It gave up early: fewer reads than the 111 frames plus the palette pass would take.
    expect(reads()).toBeLessThan(frameSchedule(10, config.gif.fps).length);
  }, 60_000);

  it('AC-S037-1 Cancel is checked between frames: the pipeline throws GifCancelled at the next frame, and no bytes are produced', async () => {
    const { ctx, reads } = noisyCtx();
    let progress = 0;
    const err = await renderGif(job(3), { ctx }, hooks({ onProgress: () => void progress++, cancelled: () => progress >= 2 })).then(() => null, (e: unknown) => e);
    expect(err).toBeInstanceOf(GifCancelled);
    expect(progress).toBe(2);
    expect(reads()).toBeLessThan(frameSchedule(3, config.gif.fps).length + 10);
  }, 60_000);

  it('a cancel before the first frame stops the palette pass', async () => {
    const { ctx, reads } = noisyCtx();
    await expect(renderGif(job(2), { ctx }, hooks({ cancelled: () => true }))).rejects.toBeInstanceOf(GifCancelled);
    expect(reads()).toBe(0);
  });

  it('the frame size, rate and delays are the full quality ones: 640 x 378, 10 fps, delays sum to the timeline, loop forever (no reduced fallback exists)', async () => {
    expect([config.gif.width, config.gif.courtHeight + config.gif.captionHeight, config.gif.fps]).toEqual([640, 378, 10]);
    // A flat frame encodes to almost nothing, so a 39-step export is cheap here; the decoded file is checked with omggif.
    const flat = { getImageData: () => ({ data: new Uint8ClampedArray(W * H * 4).fill(200) }) } as never;
    const bytes = await renderGif(job(config.gif.maxSteps), { ctx: flat }, hooks());
    const rd = new GifReader(Buffer.from(bytes));
    expect([rd.width, rd.height, rd.loopCount()]).toEqual([W, H, 0]);
    expect(rd.numFrames()).toBe(1); // identical frames merge into one with the summed delay
    expect(rd.frameInfo(0).delay).toBe(Math.round((config.playback.startHoldMs + config.gif.maxSteps * (config.playback.moveMs + config.playback.holdMs)) / 10));
  });
});
