import { useEffect } from 'react';
import { config } from '@/core/config';

/**
 * The on-screen keyboard (STORY-118): Safari does not resize the page for it, but the visual viewport shrinks. The height it covers is
 * published as the CSS variable `--kb` (and `data-keyboard="open"` on the root), which the bottom sheets, the toast and the page padding
 * read. A focused text field is scrolled to the middle of what is left once the keyboard has finished opening. Pinch zoom also changes the
 * visual viewport, so a zoomed page and a small shrink (a URL bar) never count as a keyboard.
 */
export function useKeyboardInset(): void {
  useEffect(() => {
    const vv = window.visualViewport;
    if (!vv) return;
    const root = document.documentElement;
    const apply = () => {
      const inset = Math.max(0, window.innerHeight - vv.height - vv.offsetTop);
      const open = vv.scale <= 1.01 && inset >= config.keyboard.minInsetPx;
      root.style.setProperty('--kb', open ? `${Math.round(inset)}px` : '0px');
      if (open) root.dataset['keyboard'] = 'open';
      else delete root.dataset['keyboard'];
    };
    let timer = 0;
    const onFocus = (e: FocusEvent) => {
      const el = e.target;
      if (!(el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement)) return;
      window.clearTimeout(timer);
      timer = window.setTimeout(() => {
        if (root.dataset['keyboard'] === 'open') el.scrollIntoView({ block: 'center', inline: 'nearest' });
      }, config.keyboard.scrollIntoViewDelayMs);
    };
    apply();
    vv.addEventListener('resize', apply);
    vv.addEventListener('scroll', apply);
    document.addEventListener('focusin', onFocus);
    return () => {
      window.clearTimeout(timer);
      vv.removeEventListener('resize', apply);
      vv.removeEventListener('scroll', apply);
      document.removeEventListener('focusin', onFocus);
      root.style.removeProperty('--kb');
      delete root.dataset['keyboard'];
    };
  }, []);
}
