import { useId, type CSSProperties, type ReactNode } from 'react';
import { config } from '@/core/config';
import { tp } from '@/i18n/phase2';
import { Icon } from './Icon';
import { Modal } from './Modal';

/** The numbers of the frame come from `config.layout`; the stylesheet reads them through custom properties (design-rules N9). */
const FRAME_VARS = {
  '--dialog-max-gap': `${config.layout.dialogMaxGap}px`,
  '--dialog-body-min': `${config.layout.dialogBodyMin}px`,
  '--dialog-header-min': `${config.layout.dialogHeaderMin}px`,
} as CSSProperties;

interface Props {
  readonly titleId: string;
  readonly title: string;
  readonly testId: string;
  /** Test ids of the x, of Save and of the message strip (kept from the old bottom row and the old alert). */
  readonly cancelTestId: string;
  readonly saveTestId: string;
  readonly errorTestId: string;
  /** The request error or refusal: shown in the strip under the header; the strip is always in the DOM and has no height while empty. */
  readonly error: string | null;
  readonly busy: boolean;
  /** Save is disabled for a reason the form itself shows (an invalid field). */
  readonly saveDisabled?: boolean;
  /**
   * Why Save is disabled right now, so the disabled button points at a reason that is on screen (`aria-describedby`): `'strip'` when the message strip shows it,
   * `{ field }` for the id of a field message, null (or nothing) when Save is not disabled by the form. Nothing is set while the form is valid.
   */
  readonly saveReason?: 'strip' | { readonly field: string } | null;
  /** The x, Escape and a press on the scrim; never called while busy. */
  readonly onCancel: () => void;
  readonly onSubmit: () => void;
  readonly returnFocus?: () => HTMLElement | null;
  readonly children: ReactNode;
  /** Rendered inside the dialog after the body, for a confirmation that opens on top of it (its layer and focus return belong to this dialog, as before the frame). */
  readonly extra?: ReactNode;
}

/**
 * The frame of a form dialog (STORY-156, design-rules N9): a fixed header (x at the left, the title, Save at the right), the message strip, and one
 * scrolling body that holds the `<form>`. Save is a `type="submit"` button of the form by its `form` attribute, outside the `<form>`, so Enter in a
 * single-line field submits exactly as pressing Save. DOM order equals the visual order: x, title, Save, strip, body.
 */
export function FormDialog({ titleId, title, testId, cancelTestId, saveTestId, errorTestId, error, busy, saveDisabled, saveReason, onCancel, onSubmit, returnFocus, children, extra }: Props) {
  const formId = useId();
  const stripId = useId();
  return (
    <Modal titleId={titleId} onClose={busy ? () => undefined : onCancel} testId={testId} className="p2-dialog-form" style={FRAME_VARS} {...(returnFocus ? { returnFocus } : {})}>
      <header className="p2-dialog-head">
        <button type="button" className="p2-dialog-x" onClick={onCancel} disabled={busy} aria-label={tp('dialog.cancel')} title={tp('dialog.cancel')} data-testid={cancelTestId}>
          <Icon name="close" />
        </button>
        <h2 id={titleId}>{title}</h2>
        <button type="submit" form={formId} className="btn primary p2-dialog-save" disabled={busy || saveDisabled === true} aria-busy={busy} aria-describedby={saveReason === 'strip' ? stripId : saveReason ? saveReason.field : undefined} data-testid={saveTestId}>
          <span aria-hidden={busy || undefined}>{tp('dialog.save')}</span>
          <span aria-hidden={!busy || undefined}>{tp('dialog.working')}</span>
        </button>
      </header>
      <p id={stripId} role="alert" className="p2-dialog-strip" data-testid={errorTestId}>{error ? <><Icon name="warn" /><span>{error}</span></> : null}</p>
      <div className="p2-dialog-body">
        <form
          id={formId}
          className="p2-form"
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            onSubmit();
          }}
        >
          {children}
        </form>
      </div>
      {extra}
    </Modal>
  );
}
