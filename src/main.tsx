import { StrictMode, useEffect } from 'react';
import { createRoot } from 'react-dom/client';
import { t, useLocale } from '@/i18n';
import { followStoredLanguage, restoreLanguage } from '@/features/settings/language';
import { BoardScreen } from '@/features/board/BoardScreen';
import { SettingsHost } from '@/features/settings/SettingsHost';
import { takeAuthRedirect } from '@/features/shell/authRedirect';
import { AccountGate } from '@/features/shell/AccountGate';
import { ErrorBoundary } from '@/features/shell/ErrorBoundary';
import { registerPhase2Locale, tp } from '@/i18n/phase2';
import './styles.css';

// A Telegram login answer in the address (redirect mode) leaves the address bar before anything else runs; account builds only.
if (__PHASE2__ !== 'off') {
  takeAuthRedirect();
  registerPhase2Locale();
}
const root = document.getElementById('root');
if (!root) throw new Error('Missing #root');

// Accounts (login, teams, library) are a separate lazy chunk and exist only in `fake` and `real` builds. With VITE_PHASE2=off (the
// production default) `__PHASE2__` is the literal 'off', the gate and its imports are removed and the board is the phase 1 board with
// no phase 2 code and no backend request (tests/unit/offBuild.test.ts). Otherwise the gate loads the chunk only after Log in, after a
// login on this device (session marker) or when the page is opened on an account path; a pure guest fetches nothing.
/** Sits above everything, so a change of language re-renders the whole tree in place (state, focus and the recording stay). */
function App() {
  const locale = useLocale();
  useEffect(() => {
    document.title = t('app.title');
  }, [locale]);
  return (
    <ErrorBoundary>
      <SettingsHost />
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
  );
}

// The stored language is loaded before the first render (no flash of English); if its chunk cannot be fetched English is shown.
void restoreLanguage().then(() => {
  followStoredLanguage();
  createRoot(root).render(<StrictMode><App /></StrictMode>);
});
