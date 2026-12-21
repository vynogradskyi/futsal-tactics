import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { t } from '@/i18n';

// Placeholder page of the scaffold (STORY-094); the board replaces it in STORY-001.
document.title = t('app.title');
const root = document.getElementById('root');
if (!root) throw new Error('Missing #root');
createRoot(root).render(
  <StrictMode>
    <h1>{t('app.title')}</h1>
  </StrictMode>,
);
