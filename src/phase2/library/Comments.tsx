import { useEffect, useId, useMemo, useRef, useState } from 'react';
import type { Member, Session, Tactic, TacticComment, Team } from '@/core/ports';
import type { ApiErrorCode } from '@/core/ports';
import { TransportFailure } from '@/core/ports';
import { can, COMMENT_PAGE, draftState, isPlainText, lastComments, validateComment } from '@/core/teams';
import { teamsConfig } from '@/core/teams/config';
import { useOnline } from '@/features/shell/useOnline';
import { tp, type Phase2Key } from '@/i18n/phase2';
import { useServices, useWatch } from '../session';
import { ConfirmDialog } from '../ui/ConfirmDialog';
import { authorName, fmtDateTime } from './format';

type Facts = Parameters<typeof can>[2];

const sendError = (code: ApiErrorCode, online: boolean): Phase2Key =>
  !online
    ? 'comments.err.offline'
    : code === 'rate_limited'
      ? 'comments.err.rateLimited'
      : code === 'quota'
        ? 'comments.err.quota'
        : code === 'invalid'
          ? 'comments.err.invalid'
          : code === 'forbidden' || code === 'not_found' || code === 'revoked'
            ? 'comments.err.gone'
            : 'comments.err.generic';

/** The `{max}` of an error message: the comment count limit for `quota`, the text length limit for everything else. */
const errArgs = (key: Phase2Key): { readonly max: number } => ({ max: key === 'comments.err.quota' ? teamsConfig.maxCommentsPerTactic : teamsConfig.commentMax });

/**
 * The comment thread of a shared tactic (STORY-064, 065; DS 8.5): ONE flat thread for the whole tactic, oldest first, each comment with its
 * author's display name (or "Former member") and time. Plain text only: the body is a text node (never markup, never a link), line breaks are
 * kept. A draft has no thread at all (nothing is drawn, no request is made). Who may delete is decided by `can()` (the author of the comment,
 * a team admin of the team; never the tactic's author as such); who may EDIT too (the author only, STORY-066): an inline editor with Save and
 * Cancel replaces the text, a conflict (`expectedVersion`) says the comment was changed elsewhere, an edited comment carries an "(edited)" mark.
 * No id of anybody is shown or put in an attribute.
 */
export function CommentsSection({ session, team, tactic, facts, people }: {
  readonly session: Session;
  readonly team: Team;
  readonly tactic: Tactic;
  readonly facts: Facts;
  readonly people: readonly Member[] | undefined;
}) {
  if (tactic.visibility !== 'team') return null;
  return <Thread session={session} team={team} tactic={tactic} facts={facts} people={people} />;
}

function Thread({ session, team, tactic, facts, people }: {
  readonly session: Session;
  readonly team: Team;
  readonly tactic: Tactic;
  readonly facts: Facts;
  readonly people: readonly Member[] | undefined;
}) {
  const { comments } = useServices();
  const online = useOnline();
  const [attempt, setAttempt] = useState(0);
  const list = useWatch<readonly TacticComment[]>(`comments:${team.id}:${tactic.id}:${attempt}`, (d, e) => comments.watchComments(team.id, tactic.id, d, e));
  const ids = { head: useId(), field: useId(), help: useId(), count: useId(), err: useId() };
  const heading = useRef<HTMLHeadingElement>(null);
  const field = useRef<HTMLTextAreaElement>(null);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<Phase2Key | null>(null);
  const [announce, setAnnounce] = useState('');
  const [shown, setShown] = useState(COMMENT_PAGE);
  const [removing, setRemoving] = useState<TacticComment | null>(null);
  const deleted = useRef(false);
  const inFlight = useRef(false);
  // Inline edit of ONE own comment (STORY-066): the version seen when the editor opened is the `expectedVersion` of the save.
  const [editing, setEditing] = useState<{ readonly id: string; readonly version: number; readonly text: string } | null>(null);
  const [editBusy, setEditBusy] = useState(false);
  const [editError, setEditError] = useState<Phase2Key | null>(null);
  const editField = useRef<HTMLTextAreaElement>(null);
  const editButtons = useRef(new Map<string, HTMLButtonElement>());
  const [focusEdit, setFocusEdit] = useState<string | null>(null);
  const editInFlight = useRef(false);
  // The text of an editor whose comment was deleted elsewhere: the editor goes away with its comment, the typed words stay in view (QA-P2C-3).
  const [lost, setLost] = useState<string | null>(null);
  const lostField = useRef<HTMLTextAreaElement>(null);
  const editId = useId();
  const editingId = editing?.id ?? null;
  // Focus: opening puts it in the editor, closing (Save or Cancel) gives it back to that comment's Edit button.
  useEffect(() => {
    if (editingId !== null) editField.current?.focus();
  }, [editingId]);
  useEffect(() => {
    if (focusEdit !== null && editingId === null) {
      editButtons.current.get(focusEdit)?.focus();
      setFocusEdit(null);
    }
  }, [focusEdit, editingId]);

  const actor = { uid: session.uid, isAdmin: session.isAdmin };
  const mayPost = can(actor, 'comment.create', facts);
  const draft = draftState(text);
  // A comment this person just saved, as the server answered: shown (and used for the next edit's version) until the live list catches up.
  const [saved, setSaved] = useState<ReadonlyMap<string, TacticComment>>(new Map());
  const rows = useMemo(
    () => list.data?.map((c) => {
      const mine = saved.get(c.id);
      return mine !== undefined && (mine.version ?? 1) > (c.version ?? 1) ? mine : c;
    }),
    [list.data, saved],
  );
  const view = rows ? lastComments(rows, shown) : null;
  // A comment that vanishes from the live list under an open editor was deleted elsewhere: say so and keep what was typed.
  useEffect(() => {
    if (editing === null || !rows || rows.some((c) => c.id === editing.id)) return;
    setLost(editing.text);
    setEditing(null);
    setEditError(null);
    setAnnounce(tp('comments.edit.gone'));
  }, [rows, editing]);
  useEffect(() => {
    if (lost !== null) lostField.current?.focus();
  }, [lost]);

  const send = async (): Promise<void> => {
    if (!draft.canSend || inFlight.current) return;
    inFlight.current = true;
    setBusy(true);
    setError(null);
    setAnnounce('');
    const r = await comments.addComment(team.id, tactic.id, text);
    inFlight.current = false;
    setBusy(false);
    if (!r.ok) return void setError(sendError(r.error.code, online));
    setText('');
    setAnnounce(tp('comments.sent'));
    field.current?.focus();
  };

  const closeEdit = (id: string, note: string): void => {
    setEditing(null);
    setEditError(null);
    setAnnounce(note);
    setFocusEdit(id);
  };
  const saveEdit = async (): Promise<void> => {
    if (!editing || editInFlight.current) return;
    const text = editing.text.replace(/\r\n/g, '\n');
    if (!draftState(text).canSend) return;
    // The text is checked here the way the server checks it, so what is left of `invalid` after the call is a newer version (a conflict).
    if (!isPlainText(text, true) || !validateComment(text).ok) return void setEditError('comments.err.invalid');
    if (!online) return void setEditError('comments.err.offline');
    editInFlight.current = true;
    setEditBusy(true);
    setEditError(null);
    const r = await comments.updateComment(team.id, tactic.id, editing.id, text, editing.version);
    editInFlight.current = false;
    setEditBusy(false);
    if (!r.ok) {
      // `invalid` after a text that was checked here is a newer version (a conflict); a dropped connection or a server fault also reads as
      // `invalid` but says why (`TransportFailure`): that is "try again", never "changed elsewhere".
      if (r.error instanceof TransportFailure) return void setEditError('comments.edit.err.generic');
      return void setEditError(r.error.code === 'invalid' ? 'comments.edit.conflict' : sendError(r.error.code, online));
    }
    setSaved((m) => new Map(m).set(r.value.id, r.value));
    closeEdit(editing.id, tp('comments.edit.saved'));
  };

  return (
    <section className="p2-thread" aria-labelledby={ids.head} data-testid="comments">
      <div className="p2-thread-head">
        <h2 id={ids.head} ref={heading} tabIndex={-1}>{tp('comments.title', { count: rows?.length ?? 0 })}</h2>
        <span className="p2-badge" data-testid="comments-pill">{tp('comments.pill')}</span>
      </div>
      <p className="p2-sub">{tp('comments.lead', { team: team.name })}</p>

      {list.error ? (
        list.error.code === 'forbidden' || list.error.code === 'not_found' || list.error.code === 'revoked' ? (
          <p role="alert" data-testid="comments-gone">{tp('comments.gone')}</p>
        ) : (
          <div role="alert" data-testid="comments-error">
            <p>{online ? tp('comments.error') : tp('comments.offline')}</p>
            <button type="button" className="btn" onClick={() => setAttempt((n) => n + 1)} data-testid="comments-retry">{tp('comments.retry')}</button>
          </div>
        )
      ) : !view ? (
        <p role="status" data-testid="comments-loading">{tp('comments.loading')}</p>
      ) : (
        <>
          {view.hidden > 0 ? (
            <button type="button" className="btn" onClick={() => setShown((n) => n + COMMENT_PAGE)} data-testid="comments-earlier">{tp('comments.earlier', { count: view.hidden })}</button>
          ) : null}
          {view.items.length === 0 ? (
            <p data-testid="comments-empty">{tp('comments.empty')}</p>
          ) : (
            <ul className="p2-comments" data-testid="comment-list">
              {view.items.map((c) => {
                const name = authorName(c.authorUid, people);
                const mine = c.authorUid !== null && c.authorUid === session.uid;
                const mayEdit = can(actor, 'comment.update', { ...facts, comment: { authorUid: c.authorUid } });
                const mayDelete = can(actor, 'comment.delete', { ...facts, comment: { authorUid: c.authorUid } });
                return (
                  <li key={c.id} data-testid="comment" data-mine={mine ? 'true' : undefined}>
                    <p className="p2-comment-meta">
                      <strong data-testid="comment-author">{name}</strong>
                      {c.authorUid !== null && c.authorUid === tactic.authorUid ? <span className="p2-badge" data-testid="comment-tactic-author">{tp('comments.author')}</span> : null}
                      <time dateTime={new Date(c.createdAt).toISOString()} data-testid="comment-time">{fmtDateTime(c.createdAt)}</time>
                      {c.editedAt !== undefined ? <span className="p2-comment-edited" data-testid="comment-edited">{tp('comments.edited', { time: fmtDateTime(c.editedAt) })}</span> : null}
                    </p>
                    {editing?.id === c.id ? (
                      <EditBox
                        id={`${editId}-${c.id}`} text={editing.text} busy={editBusy} online={online} error={editError} field={editField}
                        unchanged={editing.text.replace(/\r\n/g, '\n').trim() === c.body}
                        onChange={(v) => (setEditing({ ...editing, text: v }), setEditError(null))}
                        onSave={() => void saveEdit()}
                        onCancel={() => closeEdit(c.id, tp('comments.edit.cancelled'))}
                      />
                    ) : (
                      <p className="p2-comment-body" dir="auto" data-testid="comment-body">{c.body}</p>
                    )}
                    {mayEdit && editing?.id !== c.id ? (
                      <button
                        type="button" className="btn" disabled={!online || editing !== null}
                        ref={(el) => (el ? editButtons.current.set(c.id, el) : editButtons.current.delete(c.id))}
                        onClick={() => (setEditing({ id: c.id, version: c.version ?? 1, text: c.body }), setEditError(null), setAnnounce(''))}
                        aria-label={tp('comments.edit.label', { name })} data-testid="comment-edit"
                      >
                        {tp('comments.edit')}
                      </button>
                    ) : null}
                    {mayDelete && editing?.id !== c.id ? (
                      <button
                        type="button" className="btn danger-outline" disabled={!online} onClick={() => setRemoving(c)}
                        aria-label={tp('comments.delete.label', { name })} data-testid="comment-delete"
                      >
                        {tp('comments.delete')}
                      </button>
                    ) : null}
                  </li>
                );
              })}
            </ul>
          )}
        </>
      )}

      {mayPost ? (
        <form
          className="p2-form" noValidate
          onSubmit={(e) => {
            e.preventDefault();
            void send();
          }}
        >
          <div className="p2-field">
            <label htmlFor={ids.field}>{tp('comments.field')}</label>
            <textarea
              id={ids.field} ref={field} value={text} rows={3} placeholder={tp('comments.placeholder')} data-testid="comment-input"
              aria-describedby={`${ids.help} ${ids.count}${error ? ` ${ids.err}` : ''}`} aria-invalid={draft.over > 0}
              onChange={(e) => (setText(e.target.value), setError(null))}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) {
                  e.preventDefault();
                  void send();
                }
              }}
            />
            <small id={ids.count} className={draft.over > 0 ? 'p2-warn' : undefined} data-testid="comment-counter">
              {draft.over > 0 ? tp('comments.tooLong', { over: draft.over }) : tp('comments.counter', { used: draft.used, max: draft.max })}
            </small>
            <small id={ids.help} className="note">{tp('comments.who', { team: team.name })}</small>
          </div>
          <p role="alert" id={ids.err} className="p2-warn" data-testid="comment-error">{error ? tp(error, errArgs(error)) : ''}</p>
          <div className="row-end">
            <button type="submit" className="btn primary" disabled={busy || !draft.canSend || !online} aria-label={busy ? undefined : tp('comments.send.label')} data-testid="comment-send">
              {busy ? tp('comments.sending') : tp('comments.send')}
            </button>
          </div>
          {!online ? <p className="note" data-testid="comment-offline">{tp('comments.err.offline')}</p> : null}
        </form>
      ) : null}
      {lost !== null ? (
        <div className="p2-field p2-lost" data-testid="comment-lost">
          <p className="p2-warn">{tp('comments.edit.gone')}</p>
          <label htmlFor={`${editId}-lost`}>{tp('comments.edit.lostField')}</label>
          <textarea id={`${editId}-lost`} ref={lostField} value={lost} rows={3} readOnly dir="auto" data-testid="comment-lost-text" />
          <div className="row-end">
            <button type="button" className="btn" onClick={() => (setLost(null), heading.current?.focus())} data-testid="comment-lost-dismiss">{tp('comments.edit.lostDismiss')}</button>
          </div>
        </div>
      ) : null}
      <p role="status" className="sr-only" data-testid="comment-live">{announce}</p>

      {removing ? (
        <ConfirmDialog
          testId="comment-delete-dialog" danger title={tp('comments.delete.title')} confirmLabel={tp('comments.delete')}
          // The button that opened this is gone after a delete: focus goes to the thread heading, so a keyboard or screen reader user stays in place.
          returnFocus={() => (deleted.current ? heading.current : null)}
          onClose={() => setRemoving(null)}
          onConfirm={async () => {
            const r = await comments.deleteComment(team.id, tactic.id, removing.id);
            if (!r.ok) return tp(r.error.code === 'not_found' ? 'comments.err.gone' : r.error.code === 'rate_limited' ? 'comments.err.rateLimited' : 'comments.err.generic');
            deleted.current = true;
            setAnnounce(tp('comments.deletedNote'));
            setRemoving(null);
            return null;
          }}
        >
          <p>{tp('comments.delete.body', { team: team.name })}</p>
          <p className="p2-comment-body" dir="auto">{removing.body}</p>
        </ConfirmDialog>
      ) : null}
    </section>
  );
}

/** The inline editor of one comment: a labelled text area with the same counter as a new comment, Save and Cancel; Escape cancels, Ctrl or Cmd plus Enter saves. */
function EditBox({ id, text, busy, online, error, field, unchanged, onChange, onSave, onCancel }: {
  readonly id: string;
  readonly text: string;
  readonly busy: boolean;
  readonly online: boolean;
  readonly error: Phase2Key | null;
  readonly field: React.RefObject<HTMLTextAreaElement>;
  readonly unchanged: boolean;
  readonly onChange: (v: string) => void;
  readonly onSave: () => void;
  readonly onCancel: () => void;
}) {
  const draft = draftState(text);
  const empty = text.trim() === '';
  return (
    <form
      className="p2-form p2-comment-edit" noValidate data-testid="comment-edit-form"
      onSubmit={(e) => {
        e.preventDefault();
        onSave();
      }}
    >
      <div className="p2-field">
        <label htmlFor={`${id}-f`}>{tp('comments.edit.field')}</label>
        <textarea
          id={`${id}-f`} ref={field} value={text} rows={3} data-testid="comment-edit-input" dir="auto"
          aria-describedby={`${id}-c${error || empty ? ` ${id}-e` : ''}`} aria-invalid={draft.over > 0 || empty}
          onChange={(e) => onChange(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Escape') {
              e.preventDefault();
              e.stopPropagation();
              onCancel();
            } else if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) {
              e.preventDefault();
              onSave();
            }
          }}
        />
        <small id={`${id}-c`} className={draft.over > 0 ? 'p2-warn' : undefined} data-testid="comment-edit-counter">
          {draft.over > 0 ? tp('comments.tooLong', { over: draft.over }) : tp('comments.counter', { used: draft.used, max: draft.max })}
        </small>
      </div>
      <p id={`${id}-e`} role="alert" className="p2-warn" data-testid="comment-edit-error">{error ? tp(error, errArgs(error)) : empty ? tp('comments.edit.empty') : ''}</p>
      <div className="row-end">
        <button type="button" className="btn" onClick={onCancel} disabled={busy} data-testid="comment-edit-cancel">{tp('comments.edit.cancel')}</button>
        <button type="submit" className="btn primary" disabled={busy || !draft.canSend || unchanged || !online} aria-busy={busy} data-testid="comment-edit-save">
          {busy ? tp('comments.edit.saving') : tp('comments.edit.save')}
        </button>
      </div>
    </form>
  );
}
