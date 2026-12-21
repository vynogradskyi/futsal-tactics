import { useCallback, useEffect, useState } from 'react';

export interface ServiceWorkerState {
  /** A new version finished installing and waits for the user. */
  readonly updateReady: boolean;
  applyUpdate(): void;
}

/** Registers the offline worker in production builds and reports a waiting update (STORY-088). */
export function useServiceWorker(): ServiceWorkerState {
  const [waiting, setWaiting] = useState<ServiceWorker | null>(null);

  useEffect(() => {
    if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return;
    let cancelled = false;
    navigator.serviceWorker
      .register('/sw.js')
      .then((reg) => {
        if (cancelled) return;
        const watch = (w: ServiceWorker | null) => {
          if (!w) return;
          const check = () => {
            if (w.state === 'installed' && navigator.serviceWorker.controller) setWaiting(w);
          };
          w.addEventListener('statechange', check);
          check();
        };
        watch(reg.waiting);
        reg.addEventListener('updatefound', () => watch(reg.installing));
      })
      .catch(() => undefined); // no offline support here (private mode, http): the board still works
    return () => {
      cancelled = true;
    };
  }, []);

  const applyUpdate = useCallback(() => {
    if (!waiting) return;
    navigator.serviceWorker.addEventListener('controllerchange', () => window.location.reload(), { once: true });
    waiting.postMessage('skipWaiting');
  }, [waiting]);

  return { updateReady: waiting !== null, applyUpdate };
}
