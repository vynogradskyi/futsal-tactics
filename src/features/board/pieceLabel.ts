import type { PieceInfo } from '@/core/types';
import { t } from '@/i18n';

/** Spoken name of a piece: side, role, number and, when it has one, the name. The visible label mode does not change it. */
export function pieceLabel(info: PieceInfo): string {
  const base =
    info.kind === 'ball' ? t('piece.ball') : t(info.gk ? 'piece.goalkeeper' : 'piece.player', { side: info.side ?? 1, number: info.number });
  return info.name !== '' ? t('piece.named', { label: base, name: info.name }) : base;
}
