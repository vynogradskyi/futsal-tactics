import { useEffect, useRef, type ReactNode } from 'react';
import { createPortal } from 'react-dom';

const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), summary, [tabindex]:not([tabindex="-1"])';

interface Props {
  readonly titleId: string;
  readonly onClose: () => void;
  readonly children: ReactNode;
  readonly testId?: string;
}

/**
 * A modal dialog (DS 8.6): the page behind is inert, focus moves in, Tab stays inside, Escape and a press on the scrim close it, and
 * focus goes back to the control that opened it (or to the account control when that control is gone, as after a login).
 */
export function Modal({ titleId, onClose, children, testId }: Props) {
  const box = useRef<HTMLDivElement>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  useEffect(() => {
    const prev = document.activeElement as HTMLElement | null;
    const root = document.getElementById('root');
    root?.setAttribute('inert', '');
    const el = box.current;
    // Controls inside a closed <details> cannot take focus (only its summary can), so they are not part of the Tab ring.
    const items = (): HTMLElement[] => (el ? [...el.querySelectorAll<HTMLElement>(FOCUSABLE)].filter((n) => !n.closest('details:not([open])') || n.tagName === 'SUMMARY') : []);
    (el?.querySelector<HTMLElement>('[data-autofocus]') ?? items()[0] ?? el)?.focus();
    const onKey = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onCloseRef.current();
      } else if (e.key === 'Tab') {
        const list = items();
        const first = list[0];
        const last = list[list.length - 1];
        if (!first || !last) return;
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('keydown', onKey);
      root?.removeAttribute('inert');
      requestAnimationFrame(() => {
        const target = prev && prev !== document.body && prev.isConnected ? prev : document.querySelector<HTMLElement>('[data-testid="account-button"], [data-testid="login-button"]');
        target?.focus();
      });
    };
  }, []);
  return createPortal(
    <>
      <div className="scrim" onClick={() => onClose()} />
      <div ref={box} className="settings p2-dialog" role="dialog" aria-modal="true" aria-labelledby={titleId} tabIndex={-1} data-testid={testId}>
        {children}
      </div>
    </>,
    document.body,
  );
}
