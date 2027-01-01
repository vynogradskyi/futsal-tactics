import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { Link, useLocation } from 'wouter';
import { config, totalSeconds } from '@/core/config';
import { initialBoard } from '@/core/board';
import type { Member, Session, Tactic, Team } from '@/core/ports';
import { TransportFailure } from '@/core/ports';
import { can, cleanLine, colorsOf, isPlainText, layoutOf, piecesOf, sessionFromContent, stepsOf, validateTactic } from '@/core/teams';
import { teamsConfig } from '@/core/teams/config';
import { cleanMultiline, cleanText, graphemeCount, truncateGraphemes } from '@/core/text';
import { positionsAt } from '@/core/timeline';
import type { ThemeKey } from '@/core/types';
import { createViewport } from '@/core/viewport';
import type { GifJob } from '@/gif';
import { localBoardStore } from '@/adapters/boardStore';
import { savedMarker } from '@/adapters/savedMarker';
import { GifDialog } from '@/features/board/GifDialog';
import { PlaybackBar } from '@/features/board/PlaybackBar';
import { SvgBoard } from '@/features/board/SvgBoard';
import { effectiveTitle, stepName } from '@/features/board/stepTitle';
import { effectiveTime, usePlayback } from '@/features/board/usePlayback';
import { useElementSize } from '@/features/board/useElementSize';
import { useOnline } from '@/features/shell/useOnline';
import { t } from '@/i18n';
import { tp, type Phase2Key } from '@/i18n/phase2';
import { drawnLayout } from '@/render/scene/possession';
import { THEMES, themeCssVars } from '@/render/tokens';
import { errorKey, useActiveTeam } from '../data';
import { useServices, useWatch } from '../session';
import { NoAccessAdmin } from '../screens/NoAccessAdmin';
import { NotFound } from '../screens/pages';
import { ConfirmDialog } from '../ui/ConfirmDialog';
import { Modal } from '../ui/Modal';
import { PageFrame } from '../ui/PageFrame';
import { TagChips } from '../ui/TagChips';
import { TagEditor } from '../ui/TagEditor';
import { VisibilityPill } from '../ui/VisibilityPill';
import { CommentsSection } from './Comments';
import { authorName, fmtDate } from './format';
import { lookupTactic } from './lookup';
import { boardAfterSavedGone, boardContent, type BoardContent } from './boardState';
import { usePrefs } from './prefs';

type Found = { readonly tactic: Tactic; readonly team: Team };

/**
 * Tactic detail (STORY-060, STORY-061, STORY-063): playback of the saved steps with the shared timeline, the step list, Download GIF through
 * the phase 1 pipeline, the viewer's own theme, and, by right, Edit and Delete. The tactic id is all the address has, so it is looked up in the
 * person's teams (active one first); a draft of someone else, another team's tactic, a deleted one, a malformed id and a missing access all
 * end in the same "not found" page, and an Admin who is in no team gets the no-access page. A failure that is not an answer about the tactic
 * (offline, rate limit, server trouble) is NOT "not found": it shows an error with Retry (`lookupTactic`).
 */
export function TacticPage({ session, id }: { readonly session: Session; readonly id: string }) {
  const { tactics } = useServices();
  const { teams, active, setActive } = useActiveTeam(session);
  const [found, setFound] = useState<Found | 'missing' | 'error' | undefined>(undefined);
  const [reload, setReload] = useState(0);
  const key = teams?.map((x) => x.id).join(',');
  useEffect(() => {
    if (!teams) return;
    let alive = true;
    setFound(undefined);
    const order = [...(active ? [active] : []), ...teams.filter((x) => x.id !== active?.id)];
    void lookupTactic(tactics, order, id, () => alive).then((r) => {
      if (r !== null && alive) setFound(r);
    });
    return () => {
      alive = false;
    };
    // `key` stands for the list of teams; the array itself changes identity on every live update.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, id, reload, tactics]);

  // A link to a tactic of another own team makes that team the active one (AC-S053-2): the chip, "Team tactics" and Save follow the tactic.
  const foundTeam = found && found !== 'missing' && found !== 'error' ? found.team.id : null;
  useEffect(() => {
    if (foundTeam !== null) setActive(foundTeam);
    // Only when the tactic found is in another team; a later switch by hand on this page is the person's own.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [foundTeam]);

  if (teams && teams.length === 0 && session.isAdmin) return <NoAccessAdmin />;
  if (found === 'missing') return <NotFound />;
  if (found === 'error') {
    return (
      <PageFrame title={tp('tactic.loading')} testId="tactic-page">
        <div role="alert" data-testid="tactic-error">
          <p>{tp('tactic.error')}</p>
          <button type="button" className="btn" onClick={() => setReload((n) => n + 1)} data-testid="tactic-retry">{tp('page.retry')}</button>
        </div>
      </PageFrame>
    );
  }
  if (!found) {
    return (
      <PageFrame title={tp('tactic.loading')} testId="tactic-page">
        <p role="status">{tp('page.loading')}</p>
      </PageFrame>
    );
  }
  return <TacticView key={`${found.tactic.id}:${found.tactic.version}`} session={session} team={found.team} tactic={found.tactic} onChanged={() => setReload((n) => n + 1)} />;
}

const stateKey = (n: number): string => String(n);

function TacticView({ session, team, tactic, onChanged }: { readonly session: Session; readonly team: Team; readonly tactic: Tactic; readonly onChanged: () => void }) {
  const { teams } = useServices();
  const [, navigate] = useLocation();
  const online = useOnline();
  const { settings, setTheme } = usePrefs();
  const people = useWatch<readonly Member[]>(`members:${team.id}`, (d, e) => teams.watchMembers(team.id, d, e));
  const { content } = tactic;
  const theme = settings.theme;
  const steps = useMemo(() => stepsOf(content), [content]);
  const pieces = useMemo(() => piecesOf(content), [content]);
  const colors = useMemo(() => colorsOf(content), [content]);
  const initial = useMemo(() => layoutOf(content), [content]);
  const order = useMemo(() => initialBoard().order, []);

  const role = team.teamAdmins.some((a) => a.uid === session.uid) ? 'teamAdmin' : 'player';
  const facts = { team: { status: team.status }, membership: { role, active: true } as const, tactic: { authorUid: tactic.authorUid, visibility: tactic.visibility } };
  const actor = { uid: session.uid, isAdmin: session.isAdmin };
  const canEdit = can(actor, 'tactic.update', facts);
  const canDelete = can(actor, 'tactic.delete', facts);
  const former = tactic.authorUid === null;

  // The page IS the playback: it starts at once and loops, like the board's playback (decision 19).
  const pb = usePlayback(steps, true);
  const areaRef = useRef<HTMLDivElement>(null);
  const size = useElementSize(areaRef);
  const { framePad, frameBorder, areaPad } = config.layout;
  const inner = (framePad + frameBorder + areaPad) * 2;
  const viewport = useMemo(
    () => createViewport({ view: content.courtType, areaWidth: Math.max(0, size.width - inner), areaHeight: Math.max(0, size.height - inner) }),
    [content.courtType, size.width, size.height, inner],
  );
  const layout = useMemo(
    () => positionsAt(initial, steps, effectiveTime(pb.t, steps.length, pb.stepMode), (l) => drawnLayout(viewport, l, pieces)),
    [initial, steps, pb.t, pb.stepMode, viewport, pieces],
  );
  const ready = size.width > inner && size.height > inner;

  const [dialog, setDialog] = useState<'edit' | 'delete' | 'copy' | 'gifLarge' | null>(null);
  const [gifJob, setGifJob] = useState<GifJob | null>(null);
  const [note, setNote] = useState<Phase2Key | null>(null);
  const gifOpener = useRef<HTMLElement | null>(null);

  const gifSeconds = totalSeconds(steps.length);
  const gifReason = steps.length === 0 ? t('gif.reason.noSteps') : steps.length > config.gif.maxSteps ? t('gif.reason.tooLong', { total: gifSeconds, max: config.gif.maxSeconds, steps: config.gif.maxSteps }) : null;
  const startGif = (confirmed = false): void => {
    if (gifReason) return;
    if (!confirmed && steps.length > config.gif.largeSteps) {
      gifOpener.current = document.activeElement as HTMLElement | null;
      return void setDialog('gifLarge');
    }
    setGifJob({
      view: content.courtType, theme, initial, steps: steps.map((s) => ({ ...s, title: effectiveTitle(s, pieces) })),
      gkBadge: t('piece.badge.gk'), pieces, colors, labels: settings.labels,
    });
  };

  const board = localBoardStore();
  const [copyOver, setCopyOver] = useState<BoardContent>({ kind: 'empty' });
  const openCopy = (): void => {
    const copy = sessionFromContent(content);
    if (!copy) return void setNote('tactic.copy.failed');
    if (board.save(copy) !== 'ok') return void setNote('err.generic');
    navigate('/');
  };
  const onCopy = (): void => {
    setNote(null);
    // Whatever of the person's own is on the board is replaced only after a question: a recording (saved or not), or any other change.
    const over = boardContent(board.load(), savedMarker.read());
    if (over.kind === 'empty') return openCopy();
    setCopyOver(over);
    setDialog('copy');
  };

  const author = authorName(tactic.authorUid, people.data);
  const active = stepIndexOf(pb.t, steps.length);

  return (
    <PageFrame title={tactic.title} testId="tactic-page" wide>
      <nav className="p2-tabs" aria-label={tp('lib.tabs.label')}>
        <Link href="/tactics" className="btn" data-testid="tactic-back-mine">{tp('tactic.back.mine')}</Link>
        <Link href="/tactics/team" className="btn" data-testid="tactic-back-team">{tp('tactic.back.team')}</Link>
      </nav>
      <p className="p2-sub" data-testid="tactic-meta">
        <VisibilityPill visibility={tactic.visibility} testId="tactic-visibility" />{' '}
        {tactic.visibility === 'private' ? tp('tactic.meta.draft') : tp('tactic.meta.team', { team: team.name })} ·{' '}
        <span data-testid="tactic-author">{tp('tactic.meta.by', { name: author })}</span> · {tp('tactic.meta.updated', { date: fmtDate(tactic.updatedAt) })} ·{' '}
        {tp('lib.card.steps', { count: tactic.stepCount })} · {tp(content.courtType === 'half' ? 'lib.card.court.half' : 'lib.card.court.full')}
      </p>
      <TagChips tags={tactic.tags} label={tp('tactic.tags')} testId="tactic-tags" />
      {former ? <p className="note" data-testid="tactic-former">{tp('tactic.former')}</p> : null}

      <div className="p2-stage" ref={areaRef} data-theme={theme} style={{ ...themeCssVars(THEMES[theme]), '--area-pad': `${areaPad}px` } as React.CSSProperties} role="region" aria-label={tp('tactic.stage')} data-testid="tactic-stage">
        {ready ? (
          <div className="frame" style={{ padding: framePad }}>
            <SvgBoard
              viewport={viewport} theme={theme} layout={layout} order={order} selected={null} pieces={pieces} colors={colors} labels={settings.labels}
              disabled onSelect={() => undefined} onMove={() => undefined}
            />
          </div>
        ) : null}
      </div>
      {steps.length > 0 ? <PlaybackBar playback={pb} steps={steps} pieces={pieces} /> : null}

      <div className="p2-actions" role="group" aria-label={tactic.title}>
        <button type="button" className="btn primary" disabled={gifReason !== null} aria-describedby={gifReason ? 'tactic-gif-reason' : undefined} onClick={() => startGif()} data-testid="gif-button">
          {t('gif.download')}
        </button>
        <button type="button" className="btn" onClick={onCopy} data-testid="tactic-copy">{tp('tactic.copy')}</button>
        {canEdit ? <button type="button" className="btn" disabled={!online} onClick={() => setDialog('edit')} data-testid="tactic-edit">{tp('tactic.edit')}</button> : null}
        {canDelete ? <button type="button" className="btn danger-outline" disabled={!online} onClick={() => setDialog('delete')} data-testid="tactic-delete">{tp('tactic.delete')}</button> : null}
      </div>
      {gifReason && steps.length > 0 ? <p className="warn" id="tactic-gif-reason" role="status">{gifReason}</p> : null}
      {note ? <p role="alert" className="p2-warn" data-testid="tactic-note">{tp(note)}</p> : null}

      <fieldset className="p2-radios p2-themes">
        <legend>{t('settings.theme.title')}</legend>
        {(['wood', 'white', 'blue'] as const satisfies readonly ThemeKey[]).map((k) => (
          <label key={k} className="p2-radio">
            <input type="radio" name="theme" checked={theme === k} onChange={() => setTheme(k)} data-testid={`theme-${k}`} />
            <span>{t(`theme.${k}`)}</span>
          </label>
        ))}
        <small>{tp('tactic.theme.note')}</small>
      </fieldset>

      <section aria-labelledby="tactic-steps" data-testid="tactic-steps">
        <h2 id="tactic-steps">{tp('tactic.steps.title', { count: steps.length })}</h2>
        {steps.length === 0 ? (
          <p>{tp('tactic.steps.none')}</p>
        ) : (
          <>
            <p className="p2-sub">{tactic.visibility === 'team' ? tp('comments.stepsNote') : tp('tactic.steps.note')}</p>
            <ol className="p2-steps">
              {steps.map((s, i) => (
                <li key={stateKey(i)} aria-current={i === active ? 'step' : undefined} data-testid={`tactic-step-${i}`}>
                  <strong>{stepName(s, i, pieces)}</strong>
                  {s.description !== '' ? <span dir="auto">{s.description}</span> : null}
                </li>
              ))}
            </ol>
          </>
        )}
      </section>

      <CommentsSection session={session} team={team} tactic={tactic} facts={facts} people={people.data} />

      {dialog === 'edit' ? (
        <EditDialog team={team} tactic={tactic} pieces={pieces} onClose={() => setDialog(null)} onSaved={() => { setDialog(null); onChanged(); }} />
      ) : null}
      {dialog === 'delete' ? <DeleteDialog team={team} tactic={tactic} former={former} onClose={() => setDialog(null)} onDeleted={() => { boardAfterSavedGone({ tactic: tactic.id }); navigate(tactic.visibility === 'team' ? '/tactics/team' : '/tactics', { replace: true }); }} /> : null}
      {dialog === 'copy' ? (
        <ConfirmDialog
          title={tp('tactic.copy.title')} confirmLabel={tp('tactic.copy.yes')} danger testId="copy-confirm" onClose={() => setDialog(null)}
          onConfirm={async () => {
            openCopy();
            return null;
          }}
        >
          <p data-testid="copy-confirm-body">
            {copyOver.kind === 'recording'
              ? tp(copyOver.saved ? 'tactic.copy.body.saved' : 'tactic.copy.body', { count: copyOver.steps })
              : tp('tactic.copy.body.custom')}
          </p>
        </ConfirmDialog>
      ) : null}
      {dialog === 'gifLarge' ? (
        <ConfirmDialog
          title={t('gif.large.title')} confirmLabel={t('gif.large.yes')} testId="gif-large"
          onClose={() => setDialog(null)}
          onConfirm={async () => {
            setDialog(null);
            startGif(true);
            return null;
          }}
        >
          <p>{t('gif.large.body', { steps: steps.length, seconds: gifSeconds, mb: Math.ceil((steps.length * config.gif.worstBytesPerStep) / (1024 * 1024)) })}</p>
        </ConfirmDialog>
      ) : null}
      {gifJob ? <GifDialog job={gifJob} returnTo={gifOpener.current} onClose={() => { gifOpener.current = null; setGifJob(null); }} /> : null}
    </PageFrame>
  );
}

function stepIndexOf(t: number, n: number): number {
  if (n === 0) return -1;
  const { startHoldMs, moveMs, holdMs } = config.playback;
  return t < startHoldMs ? -1 : Math.min(n - 1, Math.floor((t - startHoldMs) / (moveMs + holdMs)));
}

function EditDialog({ team, tactic, pieces, onClose, onSaved }: {
  readonly team: Team;
  readonly tactic: Tactic;
  readonly pieces: ReturnType<typeof piecesOf>;
  readonly onClose: () => void;
  readonly onSaved: () => void;
}) {
  const { tactics } = useServices();
  const ids = { title: useId(), name: useId(), vis: useId() };
  const [name, setName] = useState(tactic.title);
  const [visibility, setVisibility] = useState(tactic.visibility);
  const [tags, setTags] = useState<readonly string[]>(tactic.tags);
  const [tagsPending, setTagsPending] = useState(false);
  const tagInput = useRef<HTMLInputElement>(null);
  const [stepTitles, setStepTitles] = useState(() => tactic.content.steps.map((s) => s.title));
  const [stepDescs, setStepDescs] = useState(() => tactic.content.steps.map((s) => s.description));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<Phase2Key | null>(null);
  const inFlight = useRef(false);
  const [asking, setAsking] = useState(false);
  const title = cleanLine(name);
  const valid = title.length >= 1 && title.length <= teamsConfig.tacticTitleMax;
  const stepsView = stepsOf(tactic.content);
  /** The person emptied a title that had text: a saved step always has a caption, an empty title shows the generated one. */
  const cleared = (i: number): boolean => (stepTitles[i] ?? '').trim() === '' && (tactic.content.steps[i]?.title ?? '') !== '';

  // What would be sent: control characters are removed, everything else is checked the way the backend checks it.
  const content = {
    ...tactic.content,
    steps: tactic.content.steps.map((s, i) => ({
      ...s,
      title: truncateGraphemes(cleanText(stepTitles[i] ?? ''), config.recording.titleMax),
      description: truncateGraphemes(cleanMultiline(stepDescs[i] ?? ''), config.recording.descriptionMax),
    })),
  };
  const plain = isPlainText(title) && content.steps.every((s) => isPlainText(s.title) && isPlainText(s.description, true));
  const shownError: Phase2Key | null = plain ? error : 'edit.badText';

  // Escape, a press outside, Cancel: with changed text they ask first (AC-S061-6); with nothing changed they just close.
  const dirty =
    tagsPending || name !== tactic.title || visibility !== tactic.visibility || tags.length !== tactic.tags.length || tags.some((g, i) => g !== tactic.tags[i]) ||
    stepTitles.some((v, i) => v !== (tactic.content.steps[i]?.title ?? '')) || stepDescs.some((v, i) => v !== (tactic.content.steps[i]?.description ?? ''));
  const requestClose = (): void => (dirty ? setAsking(true) : onClose());

  const submit = async (): Promise<void> => {
    if (!valid || !plain || inFlight.current) return;
    if (tagsPending) return void tagInput.current?.focus(); // unfinished text in the tag field: its message is shown
    // A tactic saved under older rules can carry more tags than the server accepts now (the contract bounds a request at 5): say so, send nothing.
    if (tags.length > teamsConfig.tagsMax) return void setError('edit.tags.tooMany');
    inFlight.current = true;
    setBusy(true);
    setError(null);
    const input = { title, tags: [...tags], visibility, content };
    // The stored tags (maybe from older, looser rules) are accepted as they are when the person did not change them.
    const checked = validateTactic(input, { keepTags: tactic.tags });
    const r = checked.ok ? await tactics.updateTactic(team.id, tactic.id, checked.value, tactic.version) : null;
    inFlight.current = false;
    setBusy(false);
    if (!r) return void setError(checked.ok ? 'err.generic' : checked.issues.includes('tags') ? 'edit.tags.legacy' : 'err.generic');
    // A dropped connection or a server fault reads as `invalid` too but says why (`TransportFailure`): that is "not saved, try again", never a conflict.
    if (!r.ok && r.error instanceof TransportFailure) return void setError('edit.err.notSaved');
    // The text was checked above, so what is left of `invalid` is a newer version stored by someone else.
    if (!r.ok) return void setError(r.error.code === 'invalid' ? 'edit.conflict' : errorKey(r.error.code));
    onSaved();
  };

  return (
    <Modal titleId={ids.title} onClose={busy ? () => undefined : requestClose} testId="edit-dialog">
      <h2 id={ids.title}>{tp('edit.title')}</h2>
      <form className="p2-form" noValidate onSubmit={(e) => (e.preventDefault(), void submit())}>
        <div className="p2-field">
          <label htmlFor={ids.name}>{tp('edit.name')}</label>
          <input id={ids.name} value={name} maxLength={teamsConfig.tacticTitleMax} onChange={(e) => setName(e.target.value)} aria-invalid={!valid} autoComplete="off" data-autofocus data-testid="edit-name" />
          <small>{tp('save.name.counter', { used: name.length, max: teamsConfig.tacticTitleMax })}</small>
        </div>
        <fieldset className="p2-radios" aria-labelledby={ids.vis}>
          <legend id={ids.vis}>{tp('edit.vis')}</legend>
          <label className="p2-radio">
            <input type="radio" name="edit-vis" checked={visibility === 'private'} onChange={() => setVisibility('private')} data-testid="edit-vis-private" />
            <span><strong>{tp('save.vis.private')}</strong><small>{tp('save.vis.private.desc')}</small></span>
          </label>
          <label className="p2-radio">
            <input type="radio" name="edit-vis" checked={visibility === 'team'} onChange={() => setVisibility('team')} data-testid="edit-vis-team" />
            <span><strong>{tp('save.vis.team')}</strong><small>{tp('save.vis.team.desc', { team: team.name })}</small></span>
          </label>
        </fieldset>
        <TagEditor tags={tags} onChange={setTags} onPending={setTagsPending} inputRef={tagInput} testId="edit-tags" />
        {tactic.visibility === 'team' && visibility === 'private' ? <p className="note" role="status" data-testid="edit-to-draft">{tp('edit.toDraft')}</p> : null}
        <h3>{tp('edit.steps')}</h3>
        {tactic.content.steps.map((_, i) => (
          <div className="p2-field" key={stateKey(i)}>
            <label htmlFor={`${ids.name}-t${i}`}>{tp('edit.stepTitle', { n: i + 1 })}</label>
            <input
              id={`${ids.name}-t${i}`} value={stepTitles[i] ?? ''} autoComplete="off" data-testid={`edit-step-title-${i}`}
              placeholder={stepName(stepsView[i]!, i, pieces)} maxLength={config.recording.titleMax * 2}
              aria-describedby={cleared(i) ? `${ids.name}-h${i}` : undefined}
              onChange={(e) => setStepTitles((a) => a.map((v, j) => (j === i ? e.target.value : v)))}
            />
            {cleared(i) ? <small id={`${ids.name}-h${i}`} role="status" data-testid={`edit-step-title-hint-${i}`}>{tp('edit.titleHint')}</small> : null}
            <label htmlFor={`${ids.name}-d${i}`}>{tp('edit.stepDesc', { n: i + 1 })}</label>
            <textarea
              id={`${ids.name}-d${i}`} value={stepDescs[i] ?? ''} rows={2} data-testid={`edit-step-desc-${i}`}
              onChange={(e) => setStepDescs((a) => a.map((v, j) => (j === i ? e.target.value : v)))}
            />
            <small>{graphemeCount(stepDescs[i] ?? '')}/{config.recording.descriptionMax}</small>
          </div>
        ))}
        <p className="p2-sub">{tp('edit.court')}</p>
        <p role="alert" className="p2-warn" data-testid="edit-error">{shownError ? tp(shownError) : ''}</p>
        <div className="row-end">
          <button type="button" className="btn" onClick={requestClose} disabled={busy} data-testid="edit-cancel">{tp('dialog.cancel')}</button>
          <button type="submit" className="btn primary" disabled={busy || !valid || !plain} data-testid="edit-save">{busy ? tp('dialog.working') : tp('edit.save')}</button>
        </div>
      </form>
      {asking ? (
        <ConfirmDialog
          testId="edit-discard" title={tp('edit.discard.title')} confirmLabel={tp('edit.discard.yes')} cancelLabel={tp('edit.discard.keep')} danger
          returnFocus={() => document.querySelector<HTMLElement>('[data-testid="edit-name"]')}
          onClose={() => setAsking(false)}
          onConfirm={async () => {
            onClose();
            return null;
          }}
        >
          <p>{tp('edit.discard.body')}</p>
        </ConfirmDialog>
      ) : null}
    </Modal>
  );
}

function DeleteDialog({ team, tactic, former, onClose, onDeleted }: {
  readonly team: Team;
  readonly tactic: Tactic;
  readonly former: boolean;
  readonly onClose: () => void;
  readonly onDeleted: () => void;
}) {
  const { tactics } = useServices();
  const body: Phase2Key = former ? 'delete.body.former' : tactic.visibility === 'team' ? 'delete.body.team' : 'delete.body.private';
  return (
    <ConfirmDialog
      title={tp('delete.title', { title: tactic.title })} confirmLabel={tp('delete.confirm')} danger testId="delete-dialog" onClose={onClose}
      onConfirm={async () => {
        const r = await tactics.deleteTactic(team.id, tactic.id);
        if (!r.ok) return tp(errorKey(r.error.code));
        onDeleted();
        return null;
      }}
    >
      <p>{tp(body)}</p>
    </ConfirmDialog>
  );
}
