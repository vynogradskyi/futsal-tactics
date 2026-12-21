import { config } from './config';
import { deltaE2000 } from './color';

/**
 * The colour vocabulary of the board (DS 2.5): ten side colours, the default goalkeeper blues and the ordered ball
 * candidates. The ball is never chosen: it is derived from the other colours (decision 10, STORY-010).
 */
export type SideColorId = 'red' | 'yellow' | 'blue' | 'green' | 'orange' | 'white' | 'black' | 'purple' | 'cyan' | 'pink';

export interface PaletteColor<Id extends string = string> {
  readonly id: Id;
  readonly hex: string;
}

export const SIDE_PALETTE: readonly PaletteColor<SideColorId>[] = [
  { id: 'red', hex: '#C93A36' },
  { id: 'yellow', hex: '#F2DD40' },
  { id: 'blue', hex: '#1166C4' },
  { id: 'green', hex: '#2E9E4F' },
  { id: 'orange', hex: '#F28C28' },
  { id: 'white', hex: '#FFFFFF' },
  { id: 'black', hex: '#1A1A1A' },
  { id: 'purple', hex: '#7B4BB7' },
  { id: 'cyan', hex: '#26C6DA' },
  { id: 'pink', hex: '#EC6FA8' },
];

export const DEFAULT_SIDE1 = '#C93A36';
export const DEFAULT_SIDE2 = '#F2DD40';

/** Default goalkeeper blue on Wood and White, and the navy override of the Blue theme (DS 2.6). Both are always checked. */
export const GK_DEFAULT_BLUES: readonly string[] = ['#1166C4', '#14206B'];

export type BallColorId = 'white' | 'lime' | 'orange' | 'magenta' | 'cyan' | 'yellow' | 'black' | 'silver';

/** In order of preference: the first one far enough from every player colour is the ball (DS 2.5). */
export const BALL_CANDIDATES: readonly PaletteColor<BallColorId>[] = [
  { id: 'white', hex: '#FFFFFF' },
  { id: 'lime', hex: '#B5E61D' },
  { id: 'orange', hex: '#FF7A00' },
  { id: 'magenta', hex: '#D6209B' },
  { id: 'cyan', hex: '#26C6DA' },
  { id: 'yellow', hex: '#FFD60A' },
  { id: 'black', hex: '#1A1A1A' },
  { id: 'silver', hex: '#B8BEC6' },
];

/** The colours a piece can be filled with: Side 1, Side 2 and the goalkeeper colour(s); `gk` null means the theme defaults. */
export interface LookColors {
  readonly side1: string;
  readonly side2: string;
  readonly gk: string | null;
}

export const DEFAULT_COLORS: LookColors = { side1: DEFAULT_SIDE1, side2: DEFAULT_SIDE2, gk: null };

/** Every fill a piece can have for these colours: with the default goalkeeper both default blues count, so a theme change never needs a new ball. */
export function playerFills(c: LookColors): readonly string[] {
  return [c.side1, c.side2, ...(c.gk === null ? GK_DEFAULT_BLUES : [c.gk])];
}

/** Distance of a colour from the nearest player fill (CIEDE2000). */
export function nearestPlayerDistance(hex: string, c: LookColors): number {
  return Math.min(...playerFills(c).map((f) => deltaE2000(hex, f)));
}

/**
 * The ball colour for the given piece colours: white when it is at least `ballMinDeltaE` from Side 1, Side 2 and the
 * goalkeeper colour, otherwise the first candidate that is; if none is (not possible with the palette, see the
 * exhaustive test) the candidate with the largest minimum distance. Theme independent.
 */
export function deriveBall(c: LookColors): PaletteColor<BallColorId> {
  let best = BALL_CANDIDATES[0]!;
  let bestDistance = -1;
  for (const cand of BALL_CANDIDATES) {
    const d = nearestPlayerDistance(cand.hex, c);
    if (d >= config.colors.ballMinDeltaE) return cand;
    if (d > bestDistance) {
      best = cand;
      bestDistance = d;
    }
  }
  return best;
}

/** The palette colour with this hex (any case), or null: only palette colours can be chosen (a palette, not a colour wheel). */
export function paletteHex(hex: string): string | null {
  return SIDE_PALETTE.find((c) => c.hex.toLowerCase() === hex.toLowerCase())?.hex ?? null;
}
