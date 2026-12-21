import { GifWriter } from './writer';
import type { Palette } from './palette';

/**
 * Turns a stream of RGBA frames into a GIF with delta frames: only the bounding box of
 * changed pixels is encoded, unchanged pixels inside it use the transparent index.
 * Frames that do not change at all are merged into the previous frame's delay.
 */
export class GifEncoder {
  private readonly writer: GifWriter;
  private prev: Uint32Array | null = null;
  frames = 0;

  constructor(
    readonly width: number,
    readonly height: number,
    private readonly palette: Palette,
  ) {
    this.writer = new GifWriter(width, height, palette.rgb, palette.transparentIndex);
  }

  /** `px` is the RGBA frame viewed as packed 32-bit pixels; it is copied, the caller may reuse its buffer. */
  addFrame(px: Uint32Array, delayCs: number): void {
    const { width: W, height: H, palette } = this;
    const prev = this.prev;
    if (!prev) {
      const idx = new Uint8Array(W * H);
      for (let i = 0; i < idx.length; i++) idx[i] = palette.indexOf(px[i]!);
      this.writer.addFrame({ x: 0, y: 0, w: W, h: H, indices: idx, delayCs });
      this.prev = px.slice();
      this.frames++;
      return;
    }
    let x0 = W, y0 = H, x1 = -1, y1 = -1;
    for (let y = 0; y < H; y++) {
      const row = y * W;
      for (let x = 0; x < W; x++) {
        if (px[row + x] !== prev[row + x]) {
          if (x < x0) x0 = x;
          if (x > x1) x1 = x;
          if (y < y0) y0 = y;
          if (y > y1) y1 = y;
        }
      }
    }
    if (x1 < 0) {
      this.writer.extendLast(delayCs);
      return;
    }
    const w = x1 - x0 + 1;
    const h = y1 - y0 + 1;
    const idx = new Uint8Array(w * h);
    for (let y = 0; y < h; y++) {
      const srcRow = (y0 + y) * W + x0;
      for (let x = 0; x < w; x++) {
        const c = px[srcRow + x]!;
        idx[y * w + x] = c === prev[srcRow + x] ? palette.transparentIndex : palette.indexOf(c);
      }
    }
    this.writer.addFrame({ x: x0, y: y0, w, h, indices: idx, delayCs });
    prev.set(px);
    this.frames++;
  }

  get bytes(): number {
    return this.writer.size;
  }

  finish(): Uint8Array {
    return this.writer.finish();
  }
}
