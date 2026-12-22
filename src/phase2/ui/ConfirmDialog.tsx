import { useId, useState, type ReactNode } from 'react';
import { tp } from '@/i18n/phase2';
import { Modal } from './Modal';

interface Props {
  readonly title: string;
  readonly children?: ReactNode;
  readonly confirmLabel: string;
  readonly danger?: boolean;
  /** Disables the confirm button (for example until the team name is typed). */
  readonly disabled?: boolean;
  /** Returns an error text to show inside the dialog, or null when it worked (the dialog is then closed by the caller). */
  readonly onConfirm: () => Promise<string | null>;
  readonly onClose: () => void;
  readonly testId: string;
  /** Replaces "Cancel" where the question is "keep going or stop" (for example "Keep editing"). */
  readonly cancelLabel?: string;
  readonly returnFocus?: () => HTMLElement | null;
}

/** A named confirmation (DS 8.11): the object is in the title, Cancel has the focus, errors stay in the dialog with the next step. */
export function ConfirmDialog({ title, children, confirmLabel, danger, disabled, onConfirm, onClose, testId, returnFocus, cancelLabel }: Props) {
  const titleId = useId();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  return (
    <Modal titleId={titleId} onClose={busy ? () => undefined : onClose} testId={testId} {...(returnFocus ? { returnFocus } : {})}>
      <h2 id={titleId}>{title}</h2>
      {children}
      <p role="alert" data-testid={`${testId}-error`}>{error ?? ''}</p>
      <div className="row-end">
        <button type="button" className="btn" data-autofocus data-testid={`${testId}-cancel`} onClick={onClose} disabled={busy}>{cancelLabel ?? tp('dialog.cancel')}</button>
        <button
          type="button"
          className={`btn ${danger ? 'danger' : 'primary'}`}
          data-testid={`${testId}-confirm`}
          disabled={disabled === true || busy}
          onClick={() => {
            setBusy(true);
            setError(null);
            void onConfirm().then((e) => {
              setBusy(false);
              if (e !== null) setError(e);
            });
          }}
        >
          {busy ? tp('dialog.working') : confirmLabel}
        </button>
      </div>
    </Modal>
  );
}
