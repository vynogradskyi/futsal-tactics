import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { t } from '@/i18n';
import { BoardScreen } from '@/features/board/BoardScreen';
import { takeAuthRedirect } from '@/features/shell/authRedirect';
import { AccountGate } from '@/features/shell/AccountGate';
import { ErrorBoundary } from '@/features/shell/ErrorBoundary';
import { tp } from '@/i18n/phase2';
import './styles.css';

// A Telegram login answer in the address (redirect mode) leaves the address bar before anything else runs; account builds only.
if (__PHASE2__ !== 'off') takeAuthRedirect();
document.title = t('app.title');
const root = document.getElementById('root');
if (!root) throw new Error('Missing #root');

// Accounts (login, teams, library) are a separate lazy chunk and exist only in `fake` and `real` builds. With VITE_PHASE2=off (the
// production default) `__PHASE2__` is the literal 'off', the gate and its imports are removed and the board is the phase 1 board with
// no phase 2 code and no backend request (tests/unit/offBuild.test.ts). Otherwise the gate loads the chunk only after Log in, after a
// login on this device (session marker) or when the page is opened on an account path; a pure guest fetches nothing.
createRoot(root).render(
  <StrictMode>
    <ErrorBoundary>
      {__PHASE2__ === 'off' ? (
        <BoardScreen />
      ) : (
        <AccountGate
          renderBoard={(renderAccount, save) => <BoardScreen renderAccount={renderAccount} save={save} />}
          load={() => import('@/phase2/boot').then((m) => m.loadShell())}
          labels={{ login: tp('account.login'), loading: tp('account.loading'), failed: tp('account.loadFailed'), retry: tp('account.retry'), save: tp('save.button'), saved: tp('save.saved'), testTag: __PHASE2__ === 'fake' ? tp('dev.tag') : null }}
        />
      )}
    </ErrorBoundary>
  </StrictMode>,
);
