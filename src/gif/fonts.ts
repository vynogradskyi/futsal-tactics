import { config } from '@/core/config';
import { GIF_FONT_FAMILY } from '@/render/tokens';
import cyrillicUrl from './fonts/inter-cyrillic-700.woff2?url';
import latinUrl from './fonts/inter-latin-700.woff2?url';

/**
 * Bundled caption font (Inter Bold, OFL; licence beside the files). Same-origin static assets, precached by the
 * service worker, so a GIF caption looks the same on every device and offline, in Latin and Cyrillic
 * (Russian and Ukrainian arrive in phase 2). Registered for the weights 500..700: the credit line uses the same face.
 */
const FACES: readonly { readonly url: string; readonly range: string }[] = [
  { url: latinUrl, range: 'U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+0304,U+0308,U+0329,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD' },
  { url: cyrillicUrl, range: 'U+0301,U+0400-045F,U+0490-0491,U+04B0-04B1,U+2116' },
];

/** The part of `document` or a Worker's global scope that holds fonts. */
export interface FontHost {
  readonly fonts?: { add(face: FontFace): unknown };
}

/**
 * Loads the faces into `host` (a document or a Worker scope). Never throws and never blocks an export for long:
 * when the font API is missing, a file cannot be read or it takes longer than `config.gif.fontLoadMs`, the caption
 * falls back to the system stack (`GIF_FONT_STACK`). Resolves to whether the bundled font is in use.
 */
export async function loadGifFonts(host: FontHost): Promise<boolean> {
  if (typeof FontFace === 'undefined' || !host.fonts) return false;
  const fonts = host.fonts;
  const load = Promise.all(
    FACES.map(async (f) => {
      const face = new FontFace(GIF_FONT_FAMILY, `url(${f.url}) format('woff2')`, { weight: '500 700', style: 'normal', unicodeRange: f.range });
      fonts.add(await face.load());
    }),
  ).then(() => true);
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<boolean>((r) => {
    timer = setTimeout(() => r(false), config.gif.fontLoadMs);
  });
  try {
    return await Promise.race([load, timeout]);
  } catch {
    return false;
  } finally {
    clearTimeout(timer);
  }
}
