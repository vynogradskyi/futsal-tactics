import { config } from '@/core/config';
import type { Step } from '@/core/recording';
import { truncateGraphemes } from '@/core/text';
import type { PieceId, PieceInfo } from '@/core/types';
import { PIECES } from '@/core/pieces';
import { t } from '@/i18n';
import { pieceLabel } from './pieceLabel';

/** How a piece is named in a generated title and in a message: its name when it has one, otherwise its spoken label ("Side 1 player 3"). */
export function pieceTitleName(pieces: readonly PieceInfo[] | undefined, id: PieceId): string {
  const info = (pieces ?? PIECES).find((p) => p.id === id);
  if (!info) return id;
  return info.name !== '' ? info.name : pieceLabel(info);
}

/**
 * The title generated from the actions of a step (AC-S028-3): one piece or two are named, three or more are counted.
 * It is derived every time, so it follows the actions (AC-S028-2); it is never stored.
 */
export function autoTitle(step: Step, pieces?: readonly PieceInfo[]): string {
  const names = step.actions.map((a) => pieceTitleName(pieces, a.pieceId));
  const n = names.length;
  const text =
    n === 1 ? t('step.auto.one', { a: names[0]! })
    : n === 2 ? t('step.auto.two', { a: names[0]!, b: names[1]! })
    : t('step.auto.many', { count: n });
  return truncateGraphemes(text, config.recording.titleMax);
}

/** The title that is shown and drawn in the GIF caption: the generated one until the user edits it, then their own text (empty hides the caption). */
export const effectiveTitle = (step: Step, pieces?: readonly PieceInfo[]): string => (step.autoTitle ? autoTitle(step, pieces) : step.title);

/** The name of a step in lists and the playback caption: its title, or "Step n" when the user cleared it. */
export const stepName = (s: Step, i: number, pieces?: readonly PieceInfo[]): string => {
  const title = effectiveTitle(s, pieces);
  return title !== '' ? title : t('step.auto', { n: i + 1 });
};
