/**
 * Give the focus back to the control that opened a dialog. The page behind a dialog is `inert`, and it becomes live again only after the
 * dialog has gone, so the focus is returned on the next frame (focusing an inert element does nothing).
 */
export function focusBack(el: HTMLElement | null): void {
  if (!el) return;
  requestAnimationFrame(() => {
    if (el.isConnected) el.focus();
  });
}
