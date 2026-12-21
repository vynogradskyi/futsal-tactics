import { contrast, deltaE2000, hexToRgb } from './color';
import { config } from './config';
import { SIDE_PALETTE, type LookColors, type SideColorId } from './palette';

/** Advisory checks behind the colour swatches (DS 2.5, STORY-014). Nothing here blocks except identical side colours. */

const lin = (c: number): number => {
  const v = c / 255;
  return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
};

type Matrix = readonly [readonly [number, number, number], readonly [number, number, number], readonly [number, number, number]];

/** Machado, Oliveira and Fernandes (2009), severity 1.0, applied to linear sRGB. */
const PROTAN: Matrix = [[0.152286, 1.052583, -0.204868], [0.114503, 0.786281, 0.099216], [-0.003882, -0.048116, 1.051998]];
const DEUTAN: Matrix = [[0.367322, 0.860646, -0.227968], [0.280085, 0.672501, 0.047413], [-0.01182, 0.04294, 0.968881]];

function simulatedLuminance(hex: string, m: Matrix): number {
  const rgb = hexToRgb(hex).map(lin) as [number, number, number];
  const [r, g, b] = m.map((row) => Math.min(1, Math.max(0, row[0] * rgb[0] + row[1] * rgb[1] + row[2] * rgb[2]))) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** Luminance contrast of two colours as seen with protanopia or deuteranopia, the worse of the two. */
export function colorBlindContrast(a: string, b: string): number {
  const worst = (m: Matrix): number => {
    const x = simulatedLuminance(a, m);
    const y = simulatedLuminance(b, m);
    return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
  };
  return Math.min(worst(PROTAN), worst(DEUTAN));
}

export type ColorWarning =
  | { readonly kind: 'similar'; readonly suggest: SideColorId | null }
  | { readonly kind: 'nearGoalkeeper' };

/** The colours the goalkeepers are drawn with on the viewed theme. */
const goalkeeperFills = (c: LookColors, themeGk: string): readonly string[] => (c.gk === null ? [themeGk] : [c.gk]);

/**
 * Warnings for the colour of one side: too close to the other side (CIEDE2000 under 25, or low luminance contrast
 * after a colour-blind simulation), with a suggested alternative, and too close to the goalkeeper colour.
 */
export function sideWarnings(which: 'side1' | 'side2', colors: LookColors, themeGk: string): ColorWarning[] {
  const mine = colors[which];
  const other = which === 'side1' ? colors.side2 : colors.side1;
  const gks = goalkeeperFills(colors, themeGk);
  const out: ColorWarning[] = [];
  if (mine.toLowerCase() !== other.toLowerCase() && (deltaE2000(mine, other) < config.colors.sidesMinDeltaE || colorBlindContrast(mine, other) < config.colors.colorBlindMinContrast)) {
    const alt = SIDE_PALETTE.find(
      (c) => c.hex !== other && deltaE2000(c.hex, other) >= config.colors.sidesMinDeltaE && colorBlindContrast(c.hex, other) >= config.colors.colorBlindMinContrast && gks.every((g) => deltaE2000(c.hex, g) >= config.colors.goalkeeperMinDeltaE),
    );
    out.push({ kind: 'similar', suggest: alt?.id ?? null });
  }
  if (gks.some((g) => deltaE2000(mine, g) < config.colors.goalkeeperMinDeltaE)) out.push({ kind: 'nearGoalkeeper' });
  return out;
}

/** The goalkeeper colour against the sides: only the "close to goalkeeper" warning applies to it. */
export function goalkeeperWarnings(colors: LookColors): ColorWarning[] {
  if (colors.gk === null) return [];
  return [colors.side1, colors.side2].some((s) => deltaE2000(s, colors.gk!) < config.colors.goalkeeperMinDeltaE) ? [{ kind: 'nearGoalkeeper' }] : [];
}

export interface Surface {
  readonly court: string;
  readonly key: string;
}

/** Themes on which a fill has less than 1.5:1 luminance contrast with the court or the key area (the worse of the two). Advisory only. */
export function lowContrastThemes<T extends string>(hex: string, surfaces: Readonly<Record<T, Surface>>): T[] {
  return (Object.keys(surfaces) as T[]).filter((k) => Math.min(contrast(hex, surfaces[k].court), contrast(hex, surfaces[k].key)) < config.colors.minFillContrastOnCourt);
}

/** Text colour on a disc and its contrast; the halo of DS 2.5 is needed only when neither reaches the minimum (never, for the palette). */
export function labelContrast(fill: string): { readonly ratio: number; readonly needsHalo: boolean } {
  const ratio = Math.max(contrast('#111111', fill), contrast('#FFFFFF', fill));
  return { ratio, needsHalo: ratio < config.colors.minTextContrast };
}
