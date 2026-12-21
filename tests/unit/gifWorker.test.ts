import { afterEach, describe, expect, it, vi } from 'vitest';
import { config } from '@/core/config';
import { exportGif, milestone, type GifJob } from '@/gif';

const job = {} as GifJob;

class FakeWorker {
  terminated = false;
  onmessage: ((e: MessageEvent) => void) | null = null;
  onerror: (() => void) | null = null;
  postMessage = vi.fn();
  terminate = (): void => { this.terminated = true; };
}

afterEach(() => vi.useRealTimers());

describe('GIF worker startup timeout', () => {
  it('a Worker that never says ready is terminated and the export falls back to the main thread', async () => {
    vi.useFakeTimers();
    const fake = new FakeWorker();
    const exp = exportGif(job, () => undefined, { createWorker: () => fake as unknown as Worker });
    const failed = exp.result.then(() => 'ok', (e: unknown) => e);
    const mode = exp.mode;
    await vi.advanceTimersByTimeAsync(config.gif.workerStartupMs - 1);
    expect(fake.terminated).toBe(false);
    await vi.advanceTimersByTimeAsync(2);
    expect(fake.terminated).toBe(true);
    expect(await mode).toBe('main');
    // No DOM in the node test environment, so the main path then reports an error instead of hanging.
    expect(await failed).toBeInstanceOf(Error);
  });

  it('a Worker that reports ready in time keeps the Worker path and gets the job', async () => {
    vi.useFakeTimers();
    const fake = new FakeWorker();
    const exp = exportGif(job, () => undefined, { createWorker: () => fake as unknown as Worker });
    fake.onmessage?.({ data: { type: 'ready' } } as MessageEvent);
    expect(await exp.mode).toBe('worker');
    expect(fake.postMessage).toHaveBeenCalledWith(job);
    await vi.advanceTimersByTimeAsync(config.gif.workerStartupMs * 3);
    expect(fake.terminated).toBe(false);
    fake.onmessage?.({ data: { type: 'done', bytes: new ArrayBuffer(3) } } as MessageEvent);
    expect((await exp.result).size).toBe(3);
  });

  it('cancel stops the startup timer and rejects as cancelled', async () => {
    vi.useFakeTimers();
    const fake = new FakeWorker();
    const exp = exportGif(job, () => undefined, { createWorker: () => fake as unknown as Worker });
    const out = exp.result.then(() => 'ok', (e: unknown) => (e as Error).message);
    exp.cancel();
    expect(await out).toBe('cancelled');
    expect(vi.getTimerCount()).toBe(0);
  });
});

describe('progress announcements (screen readers)', () => {
  it('a 431-frame export produces only a handful of distinct messages', () => {
    const seen = new Set<number>();
    for (let i = 0; i <= 431; i++) seen.add(milestone(i, 431));
    expect([...seen]).toEqual([0, 25, 50, 75, 100]);
  });
});
