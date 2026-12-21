import { Component, useState, type ReactNode } from 'react';
import { config } from '@/core/config';
import { t } from '@/i18n';

/** The screen shown when the app itself fails: what happened, what is kept, what to do (DS 9.1). Exported for tests. */
export function ErrorScreen({ onReload, onFresh }: { readonly onReload: () => void; readonly onFresh: () => void }) {
  const [asking, setAsking] = useState(false);
  return (
    <div className="state-screen" role="alert" data-testid="error-screen">
      <h1>
        <span aria-hidden="true">⚠ </span>
        {t('state.error.title')}
      </h1>
      <p>{t('state.error.body')}</p>
      <div className="row">
        <button type="button" className="btn primary" onClick={onReload}>{t('state.error.reload')}</button>
        {asking ? (
          <>
            <button type="button" className="btn danger" onClick={onFresh}>{t('state.error.freshYes')}</button>
            <button type="button" className="btn" onClick={() => setAsking(false)}>{t('confirm.cancel')}</button>
          </>
        ) : (
          <button type="button" className="btn" onClick={() => setAsking(true)}>{t('state.error.fresh')}</button>
        )}
      </div>
      {asking ? <p className="note" role="status">{t('state.error.freshWarn')}</p> : null}
    </div>
  );
}

interface Props {
  readonly children: ReactNode;
}
interface State {
  readonly failed: boolean;
}

/** Catches a render failure anywhere below it, so a bug never leaves a blank page. The board is kept in the browser, so Reload is safe. */
export class ErrorBoundary extends Component<Props, State> {
  override state: State = { failed: false };

  static getDerivedStateFromError(): State {
    return { failed: true };
  }

  override render(): ReactNode {
    if (!this.state.failed) return this.props.children;
    const fresh = () => {
      try {
        window.localStorage.removeItem(config.storage.boardKey);
      } catch {
        /* nothing to clear */
      }
      window.location.reload();
    };
    return <ErrorScreen onReload={() => window.location.reload()} onFresh={fresh} />;
  }
}
