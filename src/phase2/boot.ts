/**
 * Phase 2 composition root (stub in slice 1). Loaded only through `import('@/phase2/boot')` from `src/main.tsx` and
 * only when VITE_PHASE2 is `fake` or `real`. Later slices wire the ports here: fake adapters over the in-memory backend
 * for `fake`, the Firebase adapters (dynamic imports, PP-gated) for `real`. Nothing here talks to a live backend.
 */
export type Phase2Mode = 'fake' | 'real';

export function boot(mode: Phase2Mode): void {
  document.documentElement.dataset['phase2'] = mode;
}
