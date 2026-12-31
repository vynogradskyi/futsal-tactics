/**
 * What a modal layer (a dialog, or the side menu's drawer) does to the page behind it, shared so that two layers open together (the drawer, then the login
 * dialog over it from the expiry banner) never undo each other: `inert` comes off #root, and the scroll comes back, when the LAST layer closes.
 */
let inertCount = 0;
let scrollCount = 0;
let savedOverflow = '';

export function holdInert(): void {
  inertCount += 1;
  document.getElementById('root')?.setAttribute('inert', '');
}

export function releaseInert(): void {
  inertCount = Math.max(0, inertCount - 1);
  if (inertCount === 0) document.getElementById('root')?.removeAttribute('inert');
}

/** The page behind a drawer does not scroll (N4). Counted: the value saved is the one before the first lock. */
export function lockScroll(): void {
  if (scrollCount === 0) {
    savedOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
  }
  scrollCount += 1;
}

export function unlockScroll(): void {
  scrollCount = Math.max(0, scrollCount - 1);
  if (scrollCount === 0) document.body.style.overflow = savedOverflow;
}

/** Focusable controls, and the same inside the expiry banner (STORY-042): it sits outside #root and above any scrim, so a Tab ring that skips it hides "Sign in" from the keyboard. */
export const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), summary, [tabindex]:not([tabindex="-1"])';
export const expiryControls = (): HTMLElement[] => [...document.querySelectorAll<HTMLElement>(FOCUSABLE.split(', ').map((q) => `.p2-expiry-host ${q}`).join(', '))];
