/**
 * Browser-side entry of the pixel goldens (bundled by `goldens.spec.ts`; test code only, never shipped).
 * It paints ONE fixed synthetic frame through the same function the GIF Worker uses (`renderFrame`: buildScene
 * plus the Canvas2D painter plus the caption strip) onto a real canvas and returns it as a PNG data URL.
 */
import { DEFAULT_LAYOUTS } from '@/core/pieces';
import type { Step } from '@/core/recording';
import type { ThemeKey } from '@/core/types';
import { loadGifFonts } from '@/gif/fonts';
import { frameHeight, renderFrame, type GifJob } from '@/gif/frame';
import { config } from '@/core/config';

// Synthetic: two moves, a title with Latin and Cyrillic letters. No numbers or badge text on the pieces
// (labels 'none', empty badge), so the only text is the caption, drawn in the bundled font.
const STEPS: readonly Step[] = [
  { title: 'Wing run Тест', description: '', actions: [{ pieceId: 's1-1', to: { x: 2600, y: 500 } }, { pieceId: 's2-2', to: { x: 1500, y: 1300 } }] },
];

export async function render(theme: ThemeKey): Promise<string> {
  const fontsOk = await loadGifFonts(document);
  if (!fontsOk) throw new Error('the bundled font did not load');
  await document.fonts.ready;
  const canvas = document.createElement('canvas');
  canvas.width = config.gif.width;
  canvas.height = frameHeight();
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('no 2d context');
  const job: GifJob = { view: 'full', theme, initial: DEFAULT_LAYOUTS.full, steps: STEPS, labels: 'none', gkBadge: '' };
  renderFrame(ctx, job, config.playback.startHoldMs + config.playback.moveMs + 1);
  return canvas.toDataURL('image/png');
}
