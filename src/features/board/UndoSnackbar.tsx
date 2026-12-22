import { useEffect } from 'react';
import { config } from '@/core/config';
import type { UndoOffer } from '@/core/session';
import { truncateGraphemes } from '@/core/text';
import { t } from '@/i18n';

const quote = (s: string): string => {
  const cut = truncateGraphemes(s, config.undo.droppedQuoteMax);
  return cut === s ? s : `${cut.trimEnd()}\u2026`;
};

/** What a merge dropped, named so nothing disappears silently (AC-S025-2). */
function mergeText(offer: Extract<UndoOffer, { kind: 'merge' }>): string {
  const [title, description] = [quote(offer.title), quote(offer.description)];
  if (title !== '' && description !== '') return t('merge.dropped.both', { title, description });
  if (title !== '') return t('merge.dropped.title', { title });
  return description !== '' ? t('merge.dropped.description', { description }) : t('merge.done');
}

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
  const text = !offer ? ''
    : offer.kind === 'preset' ? t('presets.applied') : offer.kind === 'reset' ? t('reset.done') : offer.kind === 'merge' ? mergeText(offer) : t('view.entered', { count: offer.moved });
  const label = !offer ? ''
    : offer.kind === 'preset' ? t('presets.undoLabel') : offer.kind === 'reset' ? t('reset.undoLabel') : offer.kind === 'merge' ? t('merge.undoLabel') : t('view.undoLabel');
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
