import { DEFAULT_SIDE1, DEFAULT_SIDE2 } from '@/core/palette';
import type { ThemeKey } from '@/core/types';

/** Design tokens (DS 2.1, 2.6). One source for DOM (CSS variables) and canvas painters. */
export interface BoardTheme {
  readonly key: ThemeKey;
  readonly court: string;
  readonly key_: string; // penalty area fill
  readonly line: string;
  readonly keyline: string | null;
  readonly margin: string;
  readonly frame: string;
  readonly frameEdge: string;
  readonly bezel: string;
  readonly bezelWidth: number;
  readonly gk: string;
  readonly planks: boolean;
}

export const THEMES: Readonly<Record<ThemeKey, BoardTheme>> = {
  wood: {
    key: 'wood', court: '#E4B787', key_: '#56485F', line: '#FFFFFF', keyline: '#6B4423', margin: '#D6A878',
    frame: '#F5F3F0', frameEdge: '#D9D5CC', bezel: '#101010', bezelWidth: 3, gk: '#1166C4', planks: true,
  },
  white: {
    key: 'white', court: '#FFFFFF', key_: '#E8ECF1', line: '#1F2933', keyline: null, margin: '#F4F6F8',
    frame: '#FFFFFF', frameEdge: '#C9CED6', bezel: 'transparent', bezelWidth: 0, gk: '#1166C4', planks: false,
  },
  blue: {
    key: 'blue', court: '#5171B6', key_: '#6895C7', line: '#FFFFFF', keyline: null, margin: '#342F7D',
    frame: '#DDDDDC', frameEdge: '#CBCBCA', bezel: 'transparent', bezelWidth: 0, gk: '#14206B', planks: false,
  },
};

export const THEME_KEYS: readonly ThemeKey[] = ['wood', 'white', 'blue'];

/** Theme-independent tokens. */
export const TOKENS = {
  side1: DEFAULT_SIDE1,
  side2: DEFAULT_SIDE2,
  ringWhite: '#FFFFFF',
  ringDark: '#1A1A1A',
  ink: '#1A1A1A',
  inkMuted: '#5B6168',
  surface: '#FFFFFF',
  appBg: '#EEF0F3',
  accent: '#1456C8',
  rec: '#D91E36',
  plankA: '#E8BC8D',
  plankB: '#E0B282',
  plankSeam: '#C99E6E',
} as const;

/** CSS variables for the board chrome (frame, bezel) of a theme. */
export function themeCssVars(theme: BoardTheme): Record<string, string> {
  return {
    '--court': theme.court,
    '--key': theme.key_,
    '--line': theme.line,
    '--margin': theme.margin,
    '--frame': theme.frame,
    '--frame-edge': theme.frameEdge,
    '--bezel': theme.bezel,
    '--bezel-w': `${theme.bezelWidth}px`,
  };
}

/** Font stack for piece numbers and captions. A bundled face replaces it once fonts are added (STORY-035, determinism). */
export const FONT_STACK = 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';

/** GIF captions: the bundled Inter (src/gif/fonts.ts) first, the system stack when it could not be loaded. */
export const GIF_FONT_FAMILY = 'Inter GIF';
export const GIF_FONT_STACK = `"${GIF_FONT_FAMILY}", ${FONT_STACK}`;
