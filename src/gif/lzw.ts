/**
 * GIF LZW compression (variable code size 9..12, clear on a full table), ported
 * from the classic compress algorithm with typed arrays. Returns the raw code
 * stream; the writer cuts it into 255-byte sub-blocks.
 */
const HSIZE = 5003;
const HSHIFT = 4;
const MAX_BITS = 12;
const MAX_MAXCODE = 1 << MAX_BITS;

export function lzwEncode(pixels: Uint8Array, minCodeSize = 8): Uint8Array {
  const clearCode = 1 << minCodeSize;
  const eofCode = clearCode + 1;
  const htab = new Int32Array(HSIZE).fill(-1);
  const codetab = new Int32Array(HSIZE);
  let out = new Uint8Array(Math.max(1024, pixels.length >> 2));
  let outLen = 0;
  let accum = 0;
  let curBits = 0;
  let nBits = minCodeSize + 1;
  let maxcode = (1 << nBits) - 1;
  let freeEnt = clearCode + 2;
  let clearFlag = false;

  const push = (b: number): void => {
    if (outLen === out.length) {
      const bigger = new Uint8Array(out.length * 2);
      bigger.set(out);
      out = bigger;
    }
    out[outLen++] = b;
  };

  const output = (code: number): void => {
    accum |= code << curBits;
    curBits += nBits;
    while (curBits >= 8) {
      push(accum & 0xff);
      accum >>>= 8;
      curBits -= 8;
    }
    if (freeEnt > maxcode || clearFlag) {
      if (clearFlag) {
        nBits = minCodeSize + 1;
        maxcode = (1 << nBits) - 1;
        clearFlag = false;
      } else {
        nBits++;
        maxcode = nBits === MAX_BITS ? MAX_MAXCODE : (1 << nBits) - 1;
      }
    }
    if (code === eofCode) {
      while (curBits > 0) {
        push(accum & 0xff);
        accum >>>= 8;
        curBits -= 8;
      }
      curBits = 0;
    }
  };

  output(clearCode);
  if (pixels.length === 0) {
    output(eofCode);
    return out.slice(0, outLen);
  }
  let ent = pixels[0]!;
  outer: for (let p = 1; p < pixels.length; p++) {
    const c = pixels[p]!;
    const fcode = (c << MAX_BITS) + ent;
    let i = (c << HSHIFT) ^ ent;
    if (htab[i] === fcode) {
      ent = codetab[i]!;
      continue;
    }
    if (htab[i]! >= 0) {
      let disp = HSIZE - i;
      if (i === 0) disp = 1;
      do {
        i -= disp;
        if (i < 0) i += HSIZE;
        if (htab[i] === fcode) {
          ent = codetab[i]!;
          continue outer;
        }
      } while (htab[i]! >= 0);
    }
    output(ent);
    ent = c;
    if (freeEnt < MAX_MAXCODE) {
      codetab[i] = freeEnt++;
      htab[i] = fcode;
    } else {
      htab.fill(-1);
      freeEnt = clearCode + 2;
      clearFlag = true;
      output(clearCode);
    }
  }
  output(ent);
  output(eofCode);
  return out.slice(0, outLen);
}
