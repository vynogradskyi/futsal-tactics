import { useEffect, useRef, type ReactNode } from 'react';
import { createPortal } from 'react-dom';

const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), summary, [tabindex]:not([tabindex="-1"])';

interface Props {
  readonly titleId: string;
  readonly onClose: () => void;
  readonly children: ReactNode;
  readonly testId?: string;
  /** Where focus goes on close instead of the opener (for a dialog whose opener is gone by then, as after a delete); null keeps the default. */
  readonly returnFocus?: () => HTMLElement | null;
}

/** The open modals, the last one is on top: only that one answers to Escape and Tab (a dialog opened over a dialog). */
const stack: symbol[] = [];
/** How many modals hold the page behind inert; `inert` comes off when the last one closes, not when the first does. */
let inertCount = 0;

/** The account control of the top bar (the Log in button or the account menu button): where focus goes when the opener is gone. */
const ACCOUNT_CONTROL = '[data-account-control]';

/**
 * A modal dialog (DS 8.6): the page behind is inert, focus moves in, Tab stays inside, Escape and a press on the scrim close it, and
 * focus goes back to the control that opened it (or to the account control when that control is gone, as after a login).
 */
export function Modal({ titleId, onClose, children, testId, returnFocus }: Props) {
  const box = useRef<HTMLDivElement>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  const returnRef = useRef(returnFocus);
  returnRef.current = returnFocus;
  useEffect(() => {
    const prev = document.activeElement as HTMLElement | null;
    const me = Symbol('modal');
    stack.push(me);
    const root = document.getElementById('root');
    inertCount += 1;
    root?.setAttribute('inert', '');
    const el = box.current;
    // Controls inside a closed <details> cannot take focus (only its summary can), so they are not part of the Tab ring.
    const own = (): HTMLElement[] => (el ? [...el.querySelectorAll<HTMLElement>(FOCUSABLE)].filter((n) => !n.closest('details:not([open])') || n.tagName === 'SUMMARY') : []);
    // The expiry banner (STORY-042) sits outside the page that is held inert and above the scrim: its controls are part of the Tab ring, so a dialog never hides them from the keyboard.
    const items = (): HTMLElement[] => [...document.querySelectorAll<HTMLElement>(FOCUSABLE.split(', ').map((q) => `.p2-expiry-host ${q}`).join(', ')), ...own()];
    (el?.querySelector<HTMLElement>('[data-autofocus]') ?? own()[0] ?? el)?.focus();
    const onKey = (e: KeyboardEvent): void => {
      if (stack[stack.length - 1] !== me) return;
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
      const at = stack.indexOf(me);
      if (at >= 0) stack.splice(at, 1);
      inertCount = Math.max(0, inertCount - 1);
      if (inertCount === 0) root?.removeAttribute('inert');
      requestAnimationFrame(() => {
        const wanted = returnRef.current?.() ?? null;
        const target = wanted?.isConnected ? wanted : prev && prev !== document.body && prev.isConnected ? prev : document.querySelector<HTMLElement>(ACCOUNT_CONTROL);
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
