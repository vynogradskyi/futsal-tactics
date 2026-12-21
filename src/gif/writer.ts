import { lzwEncode } from './lzw';

export interface GifFrameData {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
  /** Palette indices, w * h, row by row. */
  readonly indices: Uint8Array;
  readonly delayCs: number;
}

/**
 * Minimal GIF89a writer: one global palette of 256 entries, loop forever, frames as
 * sub-rectangles that are not disposed (so unchanged pixels use the transparent index).
 * A frame stays pending until the next one arrives so its delay can be extended.
 */
export class GifWriter {
  private readonly chunks: Uint8Array[] = [];
  private pending: GifFrameData | null = null;
  private bytes = 0;

  constructor(
    readonly width: number,
    readonly height: number,
    palette: Uint8Array,
    private readonly transparentIndex: number,
  ) {
    if (palette.length !== 768) throw new Error('GIF palette must have 256 entries');
    const head = new Uint8Array(13);
    head.set([0x47, 0x49, 0x46, 0x38, 0x39, 0x61]); // GIF89a
    head[6] = width & 255; head[7] = width >> 8;
    head[8] = height & 255; head[9] = height >> 8;
    head[10] = 0xf7; // global colour table, 8 bits per channel, 256 entries
    head[11] = 0; // background colour index
    head[12] = 0; // pixel aspect ratio
    this.push(head);
    this.push(palette);
    // NETSCAPE2.0: loop forever
    this.push(new Uint8Array([0x21, 0xff, 0x0b, 0x4e, 0x45, 0x54, 0x53, 0x43, 0x41, 0x50, 0x45, 0x32, 0x2e, 0x30, 0x03, 0x01, 0, 0, 0]));
  }

  get size(): number {
    return this.bytes + (this.pending ? this.pending.indices.length / 4 : 0);
  }

  addFrame(f: GifFrameData): void {
    this.flush();
    this.pending = f;
  }

  /** Show the last frame longer (identical frames are merged into one longer delay). */
  extendLast(delayCs: number): void {
    if (this.pending) this.pending = { ...this.pending, delayCs: this.pending.delayCs + delayCs };
  }

  finish(): Uint8Array {
    this.flush();
    this.push(new Uint8Array([0x3b]));
    const out = new Uint8Array(this.bytes);
    let o = 0;
    for (const c of this.chunks) {
      out.set(c, o);
      o += c.length;
    }
    return out;
  }

  private push(c: Uint8Array): void {
    this.chunks.push(c);
    this.bytes += c.length;
  }

  private flush(): void {
    const f = this.pending;
    if (!f) return;
    this.pending = null;
    const delay = Math.min(65535, f.delayCs);
    // Graphic control extension: disposal 1 (leave in place), transparent colour flag.
    this.push(new Uint8Array([0x21, 0xf9, 0x04, (1 << 2) | 1, delay & 255, delay >> 8, this.transparentIndex, 0]));
    const desc = new Uint8Array(10);
    desc[0] = 0x2c;
    desc[1] = f.x & 255; desc[2] = f.x >> 8;
    desc[3] = f.y & 255; desc[4] = f.y >> 8;
    desc[5] = f.w & 255; desc[6] = f.w >> 8;
    desc[7] = f.h & 255; desc[8] = f.h >> 8;
    desc[9] = 0; // no local palette, not interlaced
    this.push(desc);
    this.push(new Uint8Array([8])); // LZW minimum code size
    const data = lzwEncode(f.indices, 8);
    for (let i = 0; i < data.length; i += 255) {
      const n = Math.min(255, data.length - i);
      const block = new Uint8Array(n + 1);
      block[0] = n;
      block.set(data.subarray(i, i + n), 1);
      this.push(block);
    }
    this.push(new Uint8Array([0]));
  }
}
