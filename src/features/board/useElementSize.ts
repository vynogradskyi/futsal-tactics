import { useLayoutEffect, useRef, useState, type RefObject } from 'react';

export interface Size {
  readonly width: number;
  readonly height: number;
}

/** Observes an element's content box; `frozen` keeps the last size unless the width changes. Layout decisions use size, never the user agent. */
export function useElementSize(ref: RefObject<HTMLElement | null>, frozen = false): Size {
  const [size, setSize] = useState<Size>({ width: 0, height: 0 });
  const last = useRef<Size>({ width: 0, height: 0 });
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    // While a pointer is down the size is frozen: a URL bar collapsing mid-drag must not re-lay out the board (AC-S005-4).
    // Unfreezing reads the real size again, so nothing is lost.
    // A change of width is a rotation or a window resize and still applies (it cancels the drag, AC-S003-6); a change of height alone is the URL bar.
    const read = () => {
      if (frozen && el.clientWidth === last.current.width) return;
      last.current = { width: el.clientWidth, height: el.clientHeight };
      setSize(last.current);
    };
    read();
    const ro = new ResizeObserver(read);
    ro.observe(el);
    return () => ro.disconnect();
  }, [ref, frozen]);
  return size;
}
