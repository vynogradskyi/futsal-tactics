import { useId, useState, type ReactNode } from 'react';
import { tp } from '@/i18n/phase2';
import { FormDialog } from './FormDialog';
import { Modal } from './Modal';

interface Common {
  readonly title: string;
  readonly children?: ReactNode;
  /** Disables the confirm button (for example until the team name is typed). */
  readonly disabled?: boolean;
  /** Returns an error text to show inside the dialog, or null when it worked (the dialog is then closed by the caller). */
  readonly onConfirm: () => Promise<string | null>;
  readonly onClose: () => void;
  readonly testId: string;
  readonly returnFocus?: () => HTMLElement | null;
}

/** A confirmation: Cancel has the focus, Cancel and Confirm at the bottom. */
interface ConfirmMode extends Common {
  readonly confirmLabel: string;
  readonly danger?: boolean;
  /** Replaces "Cancel" where the question is "keep going or stop" (for example "Keep editing"). */
  readonly cancelLabel?: string;
  readonly form?: false;
}

/**
 * Form mode (STORY-156, design-rules N9): the children are a form whose submit runs `onConfirm`; the frame has the x at the left, the title and Save at the
 * right (`dialog.save`), no bottom row, and focus starts in the field marked `data-autofocus`. For a dialog whose point is to type (Rename team). The
 * bottom-row props do not exist here, so a caller cannot pass a label or `danger` that would be ignored.
 */
interface FormMode extends Common {
  readonly form: true;
  readonly confirmLabel?: never;
  readonly danger?: never;
  readonly cancelLabel?: never;
}

type Props = ConfirmMode | FormMode;

/** A named confirmation (DS 8.11): the object is in the title, Cancel has the focus, errors stay in the dialog with the next step. */
export function ConfirmDialog({ title, children, confirmLabel, danger, disabled, onConfirm, onClose, testId, returnFocus, cancelLabel, form }: Props) {
  const titleId = useId();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const run = (): void => {
    setBusy(true);
    setError(null);
    void onConfirm().then((e) => {
      setBusy(false);
      if (e !== null) setError(e);
    });
  };
  if (form) {
    return (
      <FormDialog
        titleId={titleId} title={title} testId={testId} cancelTestId={`${testId}-cancel`} saveTestId={`${testId}-confirm`} errorTestId={`${testId}-error`}
        error={error} busy={busy} saveDisabled={disabled === true} onCancel={onClose} onSubmit={() => (busy || disabled === true ? undefined : run())}
        {...(returnFocus ? { returnFocus } : {})}
      >
        {children}
      </FormDialog>
    );
  }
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
          onClick={run}
        >
          {busy ? tp('dialog.working') : confirmLabel}
        </button>
      </div>
    </Modal>
  );
}
