import { config } from '@/core/config';

/**
 * One global palette per GIF: the most frequent colours are kept EXACTLY (flat court,
 * lines and fills must not drift), the rest is median-cut. Index 255 is reserved as the
 * transparent index used by delta frames. Deterministic: no randomness, stable sorting.
 */
export interface Palette {
  /** 256 entries of r, g, b. */
  readonly rgb: Uint8Array;
  readonly transparentIndex: number;
  /** Nearest palette index of a packed colour (0xAABBGGRR as read from a little-endian RGBA buffer). */
  indexOf(packed: number): number;
}

export const TRANSPARENT_INDEX = 255;

export type Histogram = Map<number, number>;

/** Count opaque colours of an RGBA frame; every `stride`-th pixel keeps the work small. */
export function addToHistogram(h: Histogram, px: Uint32Array, stride = 3): void {
  for (let i = 0; i < px.length; i += stride) {
    const c = px[i]! & 0x00ffffff;
    h.set(c, (h.get(c) ?? 0) + 1);
  }
}

const r = (c: number): number => c & 255;
const g = (c: number): number => (c >> 8) & 255;
const b = (c: number): number => (c >> 16) & 255;

interface Entry { c: number; n: number }

export function buildPalette(hist: Histogram): Palette {
  const entries: Entry[] = [...hist].map(([c, n]) => ({ c, n }));
  // Most frequent first; the colour value breaks ties so the result never depends on insertion order.
  entries.sort((x, y) => y.n - x.n || x.c - y.c);
  const exact = entries.slice(0, config.gif.paletteExact);
  const rest = entries.slice(config.gif.paletteExact);
  const colors: number[] = exact.map((e) => e.c);

  const want = config.gif.paletteSize - colors.length;
  let boxes: Entry[][] = rest.length > 0 ? [rest] : [];
  while (boxes.length < want) {
    // Split the box with the widest channel range and the most pixels.
    let best = -1;
    let bestScore = 0;
    boxes.forEach((box, i) => {
      if (box.length < 2) return;
      const score = range(box).span * box.reduce((a, e) => a + e.n, 0);
      if (score > bestScore) {
        bestScore = score;
        best = i;
      }
    });
    if (best < 0) break;
    const box = boxes[best]!;
    const { channel } = range(box);
    const sorted = [...box].sort((x, y) => channelOf(x.c, channel) - channelOf(y.c, channel) || x.c - y.c);
    const total = sorted.reduce((a, e) => a + e.n, 0);
    let acc = 0;
    let cut = 1;
    for (let i = 0; i < sorted.length - 1; i++) {
      acc += sorted[i]!.n;
      cut = i + 1;
      if (acc >= total / 2) break;
    }
    boxes = [...boxes.slice(0, best), sorted.slice(0, cut), sorted.slice(cut), ...boxes.slice(best + 1)];
  }
  for (const box of boxes) {
    const total = box.reduce((a, e) => a + e.n, 0);
    const mr = Math.round(box.reduce((a, e) => a + r(e.c) * e.n, 0) / total);
    const mg = Math.round(box.reduce((a, e) => a + g(e.c) * e.n, 0) / total);
    const mb = Math.round(box.reduce((a, e) => a + b(e.c) * e.n, 0) / total);
    colors.push(mr | (mg << 8) | (mb << 16));
  }
  if (colors.length === 0) colors.push(0);

  const rgb = new Uint8Array(768);
  colors.forEach((c, i) => {
    rgb[i * 3] = r(c);
    rgb[i * 3 + 1] = g(c);
    rgb[i * 3 + 2] = b(c);
  });
  const count = colors.length;
  const cache = new Map<number, number>();
  colors.forEach((c, i) => {
    if (!cache.has(c)) cache.set(c, i);
  });
  return {
    rgb,
    transparentIndex: TRANSPARENT_INDEX,
    indexOf(packed: number): number {
      const c = packed & 0x00ffffff;
      const hit = cache.get(c);
      if (hit !== undefined) return hit;
      let bi = 0;
      let bd = Infinity;
      for (let i = 0; i < count; i++) {
        const dr = r(c) - rgb[i * 3]!;
        const dg = g(c) - rgb[i * 3 + 1]!;
        const db = b(c) - rgb[i * 3 + 2]!;
        const d = dr * dr * 3 + dg * dg * 4 + db * db * 2; // perceptual-ish weights
        if (d < bd) {
          bd = d;
          bi = i;
        }
      }
      cache.set(c, bi);
      return bi;
    },
  };
}

function channelOf(c: number, ch: 0 | 1 | 2): number {
  return ch === 0 ? r(c) : ch === 1 ? g(c) : b(c);
}

function range(box: Entry[]): { channel: 0 | 1 | 2; span: number } {
  const lo = [255, 255, 255];
  const hi = [0, 0, 0];
  for (const e of box) {
    for (const ch of [0, 1, 2] as const) {
      const v = channelOf(e.c, ch);
      if (v < lo[ch]!) lo[ch] = v;
      if (v > hi[ch]!) hi[ch] = v;
    }
  }
  const spans = [hi[0]! - lo[0]!, hi[1]! - lo[1]!, hi[2]! - lo[2]!];
  const channel = (spans[1]! >= spans[0]! && spans[1]! >= spans[2]! ? 1 : spans[0]! >= spans[2]! ? 0 : 2) as 0 | 1 | 2;
  return { channel, span: spans[channel]! };
}
