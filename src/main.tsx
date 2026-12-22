import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { t } from '@/i18n';
import { BoardScreen } from '@/features/board/BoardScreen';
import { ErrorBoundary } from '@/features/shell/ErrorBoundary';
import './styles.css';

document.title = t('app.title');
const root = document.getElementById('root');
if (!root) throw new Error('Missing #root');
createRoot(root).render(
  <StrictMode>
    <ErrorBoundary>
      <BoardScreen />
    </ErrorBoundary>
  </StrictMode>,
);

// Phase 2 (login, teams, library) is a separate lazy chunk and exists only in `fake` and `real` builds. With
// VITE_PHASE2=off (the production default) `__PHASE2__` is the literal 'off', this branch is removed and the guest
// board contains no phase 2 code and makes no backend request (tests/unit/offBuild.test.ts).
if (__PHASE2__ !== 'off') {
  void import('@/phase2/boot').then((m) => m.boot(__PHASE2__));
}
