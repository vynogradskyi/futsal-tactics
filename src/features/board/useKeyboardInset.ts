import { useEffect } from 'react';
import { config } from '@/core/config';

/**
 * The on-screen keyboard (STORY-118): Safari does not resize the page for it, but the visual viewport shrinks. The height it covers is
 * published as the CSS variable `--kb` (and `data-keyboard="open"` on the root), which the bottom sheets, the toast and the page padding
 * read. A focused text field that is not fully above the keyboard is scrolled to the middle of what is left, measured again on every change of
 * the visual viewport, on focus and when a size transition ends (never on a timer: the keyboard opens when it opens, BUG-001). Pinch zoom also changes the
 * visual viewport, so a zoomed page and a small shrink (a URL bar) never count as a keyboard.
 */
export function useKeyboardInset(): void {
  useEffect(() => {
    const vv = window.visualViewport;
    if (!vv) return;
    const root = document.documentElement;
    /** A focused text field that the keyboard (or a sheet that has not yet resized) leaves partly hidden is scrolled to the middle of what is left. */
    const reveal = () => {
      const el = document.activeElement;
      if (root.dataset['keyboard'] !== 'open' || !(el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement)) return;
      const r = el.getBoundingClientRect();
      const clear = config.keyboard.fieldClearancePx;
      if (r.top >= vv.offsetTop && r.bottom <= vv.offsetTop + vv.height - clear) return;
      el.scrollIntoView({ block: 'center', inline: 'nearest' });
    };
    const apply = () => {
      const inset = Math.max(0, window.innerHeight - vv.height - vv.offsetTop);
      const open = vv.scale <= 1.01 && inset >= config.keyboard.minInsetPx;
      root.style.setProperty('--kb', open ? `${Math.round(inset)}px` : '0px');
      if (open) root.dataset['keyboard'] = 'open';
      else delete root.dataset['keyboard'];
      // The keyboard opens after the focus, at a time no timer can know: measure again on every change of the visual viewport. The CSS
      // that makes room (--kb) applies at the next frame, so look then.
      requestAnimationFrame(reveal);
    };
    const onFocus = () => requestAnimationFrame(reveal);
    apply();
    vv.addEventListener('resize', apply);
    vv.addEventListener('scroll', apply);
    document.addEventListener('focusin', onFocus);
    document.addEventListener('transitionend', onFocus);
    return () => {
      vv.removeEventListener('resize', apply);
      vv.removeEventListener('scroll', apply);
      document.removeEventListener('focusin', onFocus);
      document.removeEventListener('transitionend', onFocus);
      root.style.removeProperty('--kb');
      delete root.dataset['keyboard'];
    };
  }, []);
}
