import { useEffect } from 'react';
import { config } from '@/core/config';
import type { PresetUndo } from '@/core/session';
import { t } from '@/i18n';

/** "Preset applied. Undo", for 8 s (DS 8.17); the region is a polite live region so a screen reader hears it. */
export function PresetSnackbar({ undo, onUndo, onDone }: { undo: PresetUndo | null; onUndo: () => void; onDone: () => void }) {
  useEffect(() => {
    if (!undo) return;
    const id = window.setTimeout(onDone, config.presets.undoMs);
    return () => window.clearTimeout(id);
  }, [undo, onDone]);
  return (
    <div className="snackbar-region" role="status" aria-live="polite">
      {undo ? (
        <div className="snackbar" data-testid="preset-snackbar">
          <span>{t('presets.applied')}</span>
          <button type="button" className="btn" aria-label={t('presets.undoLabel')} onClick={onUndo} data-testid="preset-undo">
            {t('presets.undo')}
          </button>
        </div>
      ) : null}
    </div>
  );
}
