import { useEffect, useRef, type CSSProperties, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { FOCUSABLE, expiryControls, holdInert, isTopLayer, popLayer, pushLayer, releaseInert } from '@/features/shell/pageLock';

interface Props {
  readonly titleId: string;
  readonly onClose: () => void;
  readonly children: ReactNode;
  readonly testId?: string;
  /** Where focus goes on close instead of the opener (for a dialog whose opener is gone by then, as after a delete); null keeps the default. */
  readonly returnFocus?: () => HTMLElement | null;
  /** A modifier class for the box (the form dialogs' frame, STORY-156) and the custom properties it reads. */
  readonly className?: string;
  readonly style?: CSSProperties;
}

/** The account control of the top bar (the Log in button or the account menu button): where focus goes when the opener is gone. */
const ACCOUNT_CONTROL = '[data-account-control]';

/**
 * A modal dialog (DS 8.6): the page behind is inert, focus moves in, Tab stays inside, Escape and a press on the scrim close it, and
 * focus goes back to the control that opened it (or to the account control when that control is gone, as after a login).
 */
export function Modal({ titleId, onClose, children, testId, returnFocus, className, style }: Props) {
  const box = useRef<HTMLDivElement>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  const returnRef = useRef(returnFocus);
  returnRef.current = returnFocus;
  useEffect(() => {
    const prev = document.activeElement as HTMLElement | null;
    const me = pushLayer();
    holdInert(); // counted with the side menu's drawer (pageLock): `inert` comes off when the last layer closes
    const el = box.current;
    // Controls inside a closed <details> cannot take focus (only its summary can), so they are not part of the Tab ring.
    const own = (): HTMLElement[] => (el ? [...el.querySelectorAll<HTMLElement>(FOCUSABLE)].filter((n) => !n.closest('details:not([open])') || n.tagName === 'SUMMARY') : []);
    // The expiry banner (STORY-042) sits outside the page that is held inert and above the scrim: its controls are part of the Tab ring, so a dialog never hides them from the keyboard.
    // A radio group is ONE tab stop (the checked radio, or the first when none is checked): the ring wraps at the last tab stop, not at the last element.
    const stop = (n: HTMLElement): boolean => {
      if (!(n instanceof HTMLInputElement) || n.type !== 'radio' || n.name === '') return true;
      const group = [...(n.form ?? el ?? document).querySelectorAll<HTMLInputElement>('input[type="radio"]')].filter((r) => r.name === n.name && !r.disabled);
      return (group.find((r) => r.checked) ?? group[0]) === n;
    };
    const items = (): HTMLElement[] => [...expiryControls(), ...own()].filter(stop);
    (el?.querySelector<HTMLElement>('[data-autofocus]') ?? own()[0] ?? el)?.focus();
    const onKey = (e: KeyboardEvent): void => {
      if (!isTopLayer(me)) return;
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
      popLayer(me);
      releaseInert();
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
      <div ref={box} className={`settings p2-dialog${className ? ` ${className}` : ''}`} style={style} role="dialog" aria-modal="true" aria-labelledby={titleId} tabIndex={-1} data-testid={testId}>
        {children}
      </div>
    </>,
    document.body,
  );
}
