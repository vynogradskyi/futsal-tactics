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
