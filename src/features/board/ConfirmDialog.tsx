import { useEffect, useRef } from 'react';
import { t } from '@/i18n';
import { focusBack } from './focusBack';

interface Props {
  readonly title: string;
  readonly body: string;
  readonly confirmLabel: string;
  /** Defaults to Cancel; leaving a recording says Keep recording (AC-S030-1). */
  readonly cancelLabel?: string;
  /** The confirm button is styled as a warning (a loss); a plain continue is not. Default true. */
  readonly danger?: boolean;
  readonly onConfirm: () => void;
  readonly onCancel: () => void;
}

export function ConfirmDialog({ title, body, confirmLabel, cancelLabel, danger = true, onConfirm, onCancel }: Props) {
  const cancelRef = useRef<HTMLButtonElement>(null);
  // The handler is read through a ref: an effect that depended on it would run again on every render and, the second time, take the
  // Cancel button as the control to give the focus back to.
  const onCancelRef = useRef(onCancel);
  onCancelRef.current = onCancel;
  useEffect(() => {
    const prev = document.activeElement as HTMLElement | null;
    cancelRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCancelRef.current();
    };
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('keydown', onKey);
      focusBack(prev);
    };
  }, []);
  return (
    <>
      <div className="scrim" onClick={onCancel} />
      <div className="settings confirm" role="alertdialog" aria-modal="true" aria-labelledby="confirm-title" aria-describedby="confirm-body">
        <h2 id="confirm-title">{title}</h2>
        <p id="confirm-body">{body}</p>
        <div className="row-end">
          <button ref={cancelRef} type="button" className="btn" onClick={onCancel}>{cancelLabel ?? t('confirm.cancel')}</button>
          <button type="button" className={danger ? 'btn danger' : 'btn primary'} onClick={onConfirm}>{confirmLabel}</button>
        </div>
      </div>
    </>
  );
}
