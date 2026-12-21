import { useEffect, useRef } from 'react';
import { t } from '@/i18n';
import { focusBack } from './focusBack';

interface Props {
  readonly title: string;
  readonly body: string;
  readonly confirmLabel: string;
  /** Defaults to Cancel; leaving a recording says Keep recording (AC-S030-1). */
  readonly cancelLabel?: string;
  readonly onConfirm: () => void;
  readonly onCancel: () => void;
}

export function ConfirmDialog({ title, body, confirmLabel, cancelLabel, onConfirm, onCancel }: Props) {
  const cancelRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    const prev = document.activeElement as HTMLElement | null;
    cancelRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCancel();
    };
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('keydown', onKey);
      focusBack(prev);
    };
  }, [onCancel]);
  return (
    <>
      <div className="scrim" onClick={onCancel} />
      <div className="settings confirm" role="alertdialog" aria-modal="true" aria-labelledby="confirm-title" aria-describedby="confirm-body">
        <h2 id="confirm-title">{title}</h2>
        <p id="confirm-body">{body}</p>
        <div className="row-end">
          <button ref={cancelRef} type="button" className="btn" onClick={onCancel}>{cancelLabel ?? t('confirm.cancel')}</button>
          <button type="button" className="btn danger" onClick={onConfirm}>{confirmLabel}</button>
        </div>
      </div>
    </>
  );
}
