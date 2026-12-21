import { config } from './config';
import { DEFAULT_COLORS, deriveBall, paletteHex, type LookColors } from './palette';
import { PIECES } from './pieces';
import { cleanText, truncateGraphemes } from './text';
import type { PieceId, PieceInfo } from './types';

/**
 * What the pieces look like, shared by both court views and never touched by Reset or a preset (AC-S008-4): shirt
 * numbers, optional names and which piece is the goalkeeper of each side. Names are board-only (decision 22).
 */
export interface Look {
  readonly pieces: readonly PieceInfo[];
  /** Side 1, Side 2 and goalkeeper colours; the ball colour is derived from them and never stored (STORY-010). */
  readonly colors: LookColors;
}

export function defaultLook(): Look {
  return { pieces: PIECES, colors: DEFAULT_COLORS };
}

const defaultNumber = (id: PieceId): string => PIECES.find((p) => p.id === id)?.number ?? '';

export function normalizeNumber(raw: string, id: PieceId): string {
  const n = truncateGraphemes(cleanText(raw).trim(), config.text.pieceNumberMax);
  return n === '' ? defaultNumber(id) : n; // empty or whitespace only: the default number returns (AC-S009-3)
}

export function normalizeName(raw: string): string {
  return truncateGraphemes(cleanText(raw).trim(), config.text.pieceNameMax);
}

/** New look with the number and/or name of one piece changed. The ball has neither. */
export function editLabel(look: Look, id: PieceId, patch: { readonly number?: string; readonly name?: string }): Look {
  return {
    ...look,
    pieces: look.pieces.map((p) =>
      p.id !== id || p.kind === 'ball'
        ? p
        : { ...p, number: patch.number === undefined ? p.number : normalizeNumber(patch.number, id), name: patch.name === undefined ? p.name : normalizeName(patch.name) },
    ),
  };
}

/** The goalkeeper role moves to this piece; the previous goalkeeper of the side becomes a field player, so each side keeps exactly one (DS 4.3). */
export function setGoalkeeper(look: Look, id: PieceId): Look {
  const target = look.pieces.find((p) => p.id === id);
  if (!target || target.kind === 'ball' || target.gk) return look;
  return { ...look, pieces: look.pieces.map((p) => (p.kind === 'ball' || p.side !== target.side ? p : { ...p, gk: p.id === id })) };
}

/** The effective ball colour of a look. */
export const ballOf = (look: Look): string => deriveBall(look.colors).hex;

export type ColorChoice = 'side1' | 'side2' | 'gk';

/**
 * Choose a palette colour for Side 1, Side 2 or the goalkeepers (`null` = follow the theme). A colour outside the
 * palette is `invalid`; the same colour on both sides is `same` (blocked, AC-S014-2); otherwise the new look.
 */
export function chooseColor(look: Look, which: ColorChoice, hex: string | null): Look | 'invalid' | 'same' {
  const picked = hex === null ? null : paletteHex(hex);
  if (hex !== null && picked === null) return 'invalid';
  if (which !== 'gk') {
    if (picked === null) return 'invalid';
    const other = which === 'side1' ? look.colors.side2 : look.colors.side1;
    if (picked === other) return 'same';
  }
  const key = which === 'gk' ? 'gk' : which;
  if (look.colors[key] === picked) return look;
  return { ...look, colors: { ...look.colors, [key]: picked } };
}
