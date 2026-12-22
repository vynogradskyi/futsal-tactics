import { useEffect } from 'react';
import { t } from '@/i18n';
import type { Notice } from '@/core/session';
import { config } from '@/core/config';
import type { PieceInfo } from '@/core/types';
import { isolate } from '@/core/text';
import { pieceTitleName } from './stepTitle';

export function noticeText(n: Notice, pieces?: readonly PieceInfo[]): string {
  switch (n.kind) {
    case 'needSteps': return t('notice.needSteps');
    case 'moveTooShort': return t('notice.tooShort');
    case 'nothingToUndo': return t('notice.nothingToUndo');
    case 'storage': return t('notice.storage');
    case 'storageFull': return t('notice.storageFull');
    case 'presetAfterStep': return t('presets.reason.afterStep');
    case 'presetOtherCourt': return t('presets.reason.otherCourt');
    case 'labelsLocked': return t('label.locked');
    case 'sameColor': return t('colors.same');
    case 'colorsLocked': return t('colors.locked');
    case 'viewBlocked': return t('view.reason');
    case 'resetBlocked': return t(n.why === 'recording' ? 'reset.blocked.recording' : 'reset.blocked.playing');
    case 'refused':
      switch (n.why) {
        case 'stepCap': return t('notice.stepCap', { max: config.recording.maxSteps });
        case 'actionCap': return t('notice.actionCap', { max: config.recording.maxActionsPerStep });
        case 'mergeSharedPiece': {
          const names = (n.pieces ?? []).map((id) => isolate(pieceTitleName(pieces, id)));
          return t(names.length === 1 ? 'notice.mergeShared.one' : 'notice.mergeShared.many', { pieces: names.join(', ') });
        }
        case 'noPrevious': return t('notice.noPrevious');
        case 'badIndex': return t('notice.badIndex');
        case 'noop': return t('notice.noop');
      }
  }
}

/** A polite live region; the message clears itself. */
export function Toast({ notice, pieces, onDone }: { notice: Notice | null; pieces?: readonly PieceInfo[]; onDone: () => void }) {
  useEffect(() => {
    if (!notice) return;
    const id = window.setTimeout(onDone, config.layout.toastMs);
    return () => window.clearTimeout(id);
  }, [notice, onDone]);
  return (
    <div className="toast-region" role="status" aria-live="polite">
      {notice ? <div className="toast" data-testid="toast">{noticeText(notice, pieces)}</div> : null}
    </div>
  );
}
