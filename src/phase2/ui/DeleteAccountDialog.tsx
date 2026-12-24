import { useId, useState } from 'react';
import { tp } from '@/i18n/phase2';
import { DELETE_WORD, failureOf, typedOk } from '../accountDelete';
import type { DeleteFailure } from '../accountDelete';
import { useAccount } from '../session';
import { Modal } from './Modal';

/**
 * "Delete my account" (STORY-043, 080, 081; ruling 2): what goes at once, what happens to shared content, the box for deleting it too (off), the word
 * DELETE to type. A refusal names the teams only this person administers; a failure keeps the button, because a repeat finishes the job (the server resumes).
 * On success the session is gone and the page behind redirects; the dialog has nothing more to do.
 */
export function DeleteAccountDialog({ onClose, returnFocus }: { readonly onClose: () => void; readonly returnFocus: () => HTMLElement | null }) {
  const { deleteAccount } = useAccount();
  const ids = { title: useId(), type: useId(), content: useId() };
  const [typed, setTyped] = useState('');
  const [content, setContent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<DeleteFailure | null>(null);
  const run = (): void => {
    setBusy(true);
    setFailure(null);
    void deleteAccount({ deleteContent: content }).then((r) => {
      setBusy(false);
      if (!r.ok) setFailure(failureOf(r.error));
    });
  };
  return (
    <Modal titleId={ids.title} onClose={busy ? () => undefined : onClose} testId="delete-account-dialog" returnFocus={returnFocus}>
      <h2 id={ids.title}>{tp('account.delete.title')}</h2>
      <p>{tp('account.delete.now')}</p>
      <p>{tp('account.delete.shared')}</p>
      <div className="p2-field">
        <label className="p2-radio" htmlFor={ids.content}>
          <input id={ids.content} type="checkbox" checked={content} disabled={busy} onChange={(e) => setContent(e.target.checked)} data-testid="delete-account-content" />
          {' '}{tp('account.delete.content')}
        </label>
        <small>{tp('account.delete.contentHelp')}</small>
      </div>
      <div className="p2-field">
        <label htmlFor={ids.type}>{tp('account.delete.type', { word: DELETE_WORD })}</label>
        <input id={ids.type} value={typed} disabled={busy} onChange={(e) => setTyped(e.target.value)} autoComplete="off" autoCapitalize="off" spellCheck={false} data-testid="delete-account-type" />
      </div>
      <div role="alert" data-testid="delete-account-error">
        {failure?.kind === 'blocked' ? failure.teams.map((team, i) => <p key={i}>{tp('account.delete.blocked', { team })}</p>) : null}
        {failure?.kind === 'lastAdmin' ? <p>{tp('account.delete.lastAdmin')}</p> : null}
        {failure?.kind === 'retry' ? <p>{tp('account.delete.failed')}</p> : null}
      </div>
      <p role="status" data-testid="delete-account-working">{busy ? tp('account.delete.working') : ''}</p>
      <div className="row-end">
        <button type="button" className="btn" data-autofocus data-testid="delete-account-cancel" onClick={onClose} disabled={busy}>{tp('dialog.cancel')}</button>
        <button type="button" className="btn danger" data-testid="delete-account-confirm" disabled={busy || !typedOk(typed)} onClick={run}>{tp('account.delete.confirm')}</button>
      </div>
    </Modal>
  );
}
