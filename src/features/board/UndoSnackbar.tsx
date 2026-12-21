import { useEffect } from 'react';
import { config } from '@/core/config';
import type { UndoOffer } from '@/core/session';
import { t } from '@/i18n';

/**
 * "... Undo" for 8 s (DS 6.7, 8.17, 3.3). The three offers have different words and different accessible names, so a
 * screen-reader user can tell the preset, reset and first-entry Undo from the recording Undo (AC-S007-7).
 * The region is a polite live region so the message is heard.
 */
export function UndoSnackbar({ offer, onUndo, onDone }: { offer: UndoOffer | null; onUndo: () => void; onDone: () => void }) {
  useEffect(() => {
    if (!offer) return;
    const id = window.setTimeout(onDone, config.undo.offerMs);
    return () => window.clearTimeout(id);
  }, [offer, onDone]);
  const text = offer
    ? offer.kind === 'preset' ? t('presets.applied') : offer.kind === 'reset' ? t('reset.done') : t('view.entered', { count: offer.moved })
    : '';
  const label = offer ? (offer.kind === 'preset' ? t('presets.undoLabel') : offer.kind === 'reset' ? t('reset.undoLabel') : t('view.undoLabel')) : '';
  return (
    <div className="snackbar-region" role="status" aria-live="polite">
      {offer ? (
        <div className="snackbar" data-testid={`${offer.kind}-snackbar`}>
          <span>{text}</span>
          <button type="button" className="btn" aria-label={label} onClick={onUndo} data-testid={`${offer.kind}-undo`}>
            {t('presets.undo')}
          </button>
        </div>
      ) : null}
    </div>
  );
}
