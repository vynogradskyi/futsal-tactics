import * as fc from 'fast-check';
import { GifReader } from 'omggif';
import { describe, expect, it } from 'vitest';
import { GifEncoder } from '@/gif/encoder';
import { lzwEncode } from '@/gif/lzw';
import { addToHistogram, buildPalette, TRANSPARENT_INDEX } from '@/gif/palette';
import { GifWriter } from '@/gif/writer';

const rgba = (w: number, h: number, f: (x: number, y: number) => number): Uint32Array => {
  const px = new Uint32Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) px[y * w + x] = f(x, y);
  return px;
};
// Packed as a little-endian RGBA buffer reads it: 0xAABBGGRR.
const col = (r: number, g: number, b: number): number => ((255 << 24) | (b << 16) | (g << 8) | r) >>> 0;

function decodeAll(bytes: Uint8Array): { w: number; h: number; frames: Uint8Array[]; delays: number[]; loops: number; rects: { w: number; h: number }[] } {
  const rd = new GifReader(Buffer.from(bytes));
  const w = rd.width;
  const h = rd.height;
  const canvas = new Uint8Array(w * h * 4);
  const frames: Uint8Array[] = [];
  const delays: number[] = [];
  const rects: { w: number; h: number }[] = [];
  for (let i = 0; i < rd.numFrames(); i++) {
    const info = rd.frameInfo(i);
    rd.decodeAndBlitFrameRGBA(i, canvas);
    frames.push(canvas.slice());
    delays.push(info.delay);
    rects.push({ w: info.width, h: info.height });
  }
  return { w, h, frames, delays, loops: rd.loopCount(), rects };
}

const toBytes = (px: Uint32Array): Uint8Array => new Uint8Array(px.buffer.slice(px.byteOffset, px.byteOffset + px.byteLength));

function encode(frames: { px: Uint32Array; delay: number }[], w: number, h: number): Uint8Array {
  const hist = new Map<number, number>();
  for (const f of frames) addToHistogram(hist, f.px, 1);
  const enc = new GifEncoder(w, h, buildPalette(hist));
  for (const f of frames) enc.addFrame(f.px, f.delay);
  return enc.finish();
}

describe('LZW and GIF writer decode correctly (AC-S035-2)', () => {
  it('a single frame of every pattern kind round-trips, including table resets', () => {
    for (const make of [
      (i: number) => i % 251, // high entropy, forces the table to fill and clear
      (i: number) => (i >> 5) % 7, // long runs
      () => 3, // constant
      (i: number) => ((i * 2654435761) >>> 24) % 255, // pseudo random (255 is the transparent index)
    ]) {
      const n = 120 * 100;
      const idx = new Uint8Array(n);
      for (let i = 0; i < n; i++) idx[i] = make(i);
      const pal = new Uint8Array(768);
      for (let i = 0; i < 256; i++) pal.set([i, 255 - i, (i * 7) & 255], i * 3);
      const wtr = new GifWriter(120, 100, pal, TRANSPARENT_INDEX);
      wtr.addFrame({ x: 0, y: 0, w: 120, h: 100, indices: idx, delayCs: 7 });
      const rd = new GifReader(Buffer.from(wtr.finish()));
      const out = new Uint8Array(120 * 100 * 4);
      rd.decodeAndBlitFrameRGBA(0, out);
      // The palette's red channel is the index itself, so the decoded red channel is the index stream.
      const red = Array.from({ length: 120 * 100 }, (_, i) => out[i * 4]!);
      expect(red).toEqual(Array.from(idx));
    }
  });

  it('LZW of empty input is a valid stream', () => {
    expect(lzwEncode(new Uint8Array(0)).length).toBeGreaterThan(0);
  });

  it('header, dimensions, delays and a loop-forever extension', () => {
    const a = rgba(40, 20, () => col(228, 183, 135));
    const b = rgba(40, 20, (x, y) => (x > 10 && x < 20 && y > 5 && y < 15 ? col(201, 58, 54) : col(228, 183, 135)));
    const bytes = encode([{ px: a, delay: 50 }, { px: b, delay: 10 }], 40, 20);
    expect(String.fromCharCode(...bytes.slice(0, 6))).toBe('GIF89a');
    const d = decodeAll(bytes);
    expect([d.w, d.h]).toEqual([40, 20]);
    expect(d.delays).toEqual([50, 10]);
    expect(d.loops).toBe(0); // 0 = forever
  });
});

describe('GifEncoder delta frames', () => {
  it('only the changed rectangle is encoded and frames decode to the originals', () => {
    const bg = col(228, 183, 135);
    const red = col(201, 58, 54);
    const frames = [0, 5, 12, 20].map((x) => ({ px: rgba(64, 32, (px, y) => (px >= x && px < x + 6 && y >= 10 && y < 16 ? red : bg)), delay: 10 }));
    const bytes = encode(frames, 64, 32);
    const d = decodeAll(bytes);
    expect(d.frames).toHaveLength(4);
    expect(d.rects[0]).toEqual({ w: 64, h: 32 });
    for (const r of d.rects.slice(1)) expect(r.w * r.h).toBeLessThan(64 * 32 / 2);
    frames.forEach((f, i) => expect(Array.from(d.frames[i]!)).toEqual(Array.from(toBytes(f.px))));
  });

  it('identical frames merge into one longer delay', () => {
    const a = rgba(20, 10, () => col(1, 2, 3));
    const bytes = encode([{ px: a, delay: 50 }, { px: a, delay: 50 }, { px: a, delay: 10 }], 20, 10);
    const d = decodeAll(bytes);
    expect(d.frames).toHaveLength(1);
    expect(d.delays).toEqual([110]);
  });

  it('the output is deterministic (AC-S035-8)', () => {
    const f = [0, 4, 9].map((x) => ({ px: rgba(30, 20, (px, y) => col((px * 9 + x) & 255, (y * 5) & 255, 77)), delay: 10 }));
    expect(Array.from(encode(f, 30, 20))).toEqual(Array.from(encode(f, 30, 20)));
  });

  it('random small animations decode to what was encoded (property)', () => {
    const palette = [col(0, 0, 0), col(255, 255, 255), col(201, 58, 54), col(242, 221, 64), col(17, 102, 196)];
    fc.assert(
      fc.property(
        fc.array(fc.array(fc.integer({ min: 0, max: 4 }), { minLength: 11 * 7, maxLength: 11 * 7 }), { minLength: 1, maxLength: 6 }),
        (images) => {
          const frames = images.map((img) => ({ px: rgba(11, 7, (x, y) => palette[img[y * 11 + x]!]!), delay: 10 }));
          const d = decodeAll(encode(frames, 11, 7));
          // Identical neighbours merge, so compare against the de-duplicated list.
          const unique = frames.filter((f, i) => i === 0 || Array.from(f.px).join() !== Array.from(frames[i - 1]!.px).join());
          expect(d.frames).toHaveLength(unique.length);
          unique.forEach((f, i) => expect(Array.from(d.frames[i]!)).toEqual(Array.from(toBytes(f.px))));
        },
      ),
      { numRuns: 60 },
    );
  });
});

describe('quantised palette with delta frames', () => {
  it('more than 255 colours: every frame decodes to the quantised reference', () => {
    const W = 64, H = 40;
    // A gradient of 2560 distinct colours plus a moving block of further distinct colours: palette must quantise.
    const make = (shift: number) => rgba(W, H, (x, y) => {
      const inBlock = x >= shift && x < shift + 10 && y >= 12 && y < 24;
      return inBlock ? col(200 + ((x + y) % 50), (x * 5) & 255, (y * 9 + shift) & 255) : col((x * 4) & 255, (y * 6) & 255, ((x + y) * 3) & 255);
    });
    const frames = [0, 7, 19, 31].map((s) => ({ px: make(s), delay: 10 }));
    const hist = new Map<number, number>();
    for (const f of frames) addToHistogram(hist, f.px, 1);
    expect(hist.size).toBeGreaterThan(255);
    const palette = buildPalette(hist);
    const enc = new GifEncoder(W, H, palette);
    for (const f of frames) enc.addFrame(f.px, f.delay);
    const d = decodeAll(enc.finish());
    expect(d.frames).toHaveLength(frames.length);
    for (const r of d.rects.slice(1)) expect(r.w * r.h).toBeLessThan(W * H); // real delta frames
    frames.forEach((f, i) => {
      const ref = new Uint8Array(W * H * 4);
      for (let p = 0; p < W * H; p++) {
        const k = palette.indexOf(f.px[p]!) * 3;
        ref.set([palette.rgb[k]!, palette.rgb[k + 1]!, palette.rgb[k + 2]!, 255], p * 4);
      }
      expect(Array.from(d.frames[i]!)).toEqual(Array.from(ref));
    });
  });
});

describe('palette', () => {
  it('keeps the most frequent colours exactly and never uses the transparent index for a colour', () => {
    const hist = new Map<number, number>();
    const flat = col(228, 183, 135);
    hist.set(flat, 100000);
    for (let i = 0; i < 3000; i++) hist.set(col(i & 255, (i * 3) & 255, (i * 7) & 255), 1);
    const p = buildPalette(hist);
    expect(p.indexOf(flat)).toBeLessThan(TRANSPARENT_INDEX);
    const i = p.indexOf(flat);
    expect([p.rgb[i * 3], p.rgb[i * 3 + 1], p.rgb[i * 3 + 2]]).toEqual([228, 183, 135]);
    for (let k = 0; k < 500; k++) expect(p.indexOf(col(k & 255, k & 255, 255 - (k & 255)))).toBeLessThan(TRANSPARENT_INDEX);
  });

  it('is deterministic regardless of insertion order', () => {
    const colors = Array.from({ length: 800 }, (_, i) => col((i * 37) & 255, (i * 11) & 255, (i * 101) & 255));
    const a = new Map<number, number>(colors.map((c, i) => [c, 1 + (i % 5)]));
    const b = new Map<number, number>([...a].reverse());
    expect(Array.from(buildPalette(a).rgb)).toEqual(Array.from(buildPalette(b).rgb));
  });
});
