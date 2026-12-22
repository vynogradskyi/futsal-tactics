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
      const next = { width: el.clientWidth, height: el.clientHeight };
      if (next.width === last.current.width && next.height === last.current.height) return; // nothing changed: no render
      last.current = next;
      setSize(next);
    };
    read();
    // The observer's own callback only schedules the read for the next frame. Applying a new size inside the callback re-lays out the
    // board in the same frame, which can resize an observed element again and WebKit then reports "ResizeObserver loop completed with
    // undelivered notifications" (a page error). Deferring the state update lets the frame finish first; the size is the same one.
    let frame = 0;
    const ro = new ResizeObserver(() => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(read);
    });
    ro.observe(el);
    return () => {
      cancelAnimationFrame(frame);
      ro.disconnect();
    };
  }, [ref, frozen]);
  return size;
}
