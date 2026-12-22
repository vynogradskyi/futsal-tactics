import { useId, useRef, useState } from 'react';
import type { Member, Session, Tactic, TacticComment, Team } from '@/core/ports';
import type { ApiErrorCode } from '@/core/ports';
import { can, COMMENT_PAGE, draftState, lastComments } from '@/core/teams';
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

/**
 * The comment thread of a shared tactic (STORY-064, 065; DS 8.5): ONE flat thread for the whole tactic, oldest first, each comment with its
 * author's display name (or "Former member") and time. Plain text only: the body is a text node (never markup, never a link), line breaks are
 * kept. A draft has no thread at all (nothing is drawn, no request is made). Who may delete is decided by `can()` (the author of the comment,
 * a team admin of the team; never the tactic's author as such). No id of anybody is shown or put in an attribute.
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

  const actor = { uid: session.uid, isAdmin: session.isAdmin };
  const mayPost = can(actor, 'comment.create', facts);
  const draft = draftState(text);
  const rows = list.data;
  const view = rows ? lastComments(rows, shown) : null;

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
                const mayDelete = can(actor, 'comment.delete', { ...facts, comment: { authorUid: c.authorUid } });
                return (
                  <li key={c.id} data-testid="comment" data-mine={mine ? 'true' : undefined}>
                    <p className="p2-comment-meta">
                      <strong data-testid="comment-author">{name}</strong>
                      {c.authorUid !== null && c.authorUid === tactic.authorUid ? <span className="p2-badge" data-testid="comment-tactic-author">{tp('comments.author')}</span> : null}
                      <time dateTime={new Date(c.createdAt).toISOString()} data-testid="comment-time">{fmtDateTime(c.createdAt)}</time>
                    </p>
                    <p className="p2-comment-body" dir="auto" data-testid="comment-body">{c.body}</p>
                    {mayDelete ? (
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
          <p role="alert" id={ids.err} className="p2-warn" data-testid="comment-error">{error ? tp(error, { max: teamsConfig.maxCommentsPerTactic }) : ''}</p>
          <div className="row-end">
            <button type="submit" className="btn primary" disabled={busy || !draft.canSend || !online} aria-label={busy ? undefined : tp('comments.send.label')} data-testid="comment-send">
              {busy ? tp('comments.sending') : tp('comments.send')}
            </button>
          </div>
          {!online ? <p className="note" data-testid="comment-offline">{tp('comments.err.offline')}</p> : null}
        </form>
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
