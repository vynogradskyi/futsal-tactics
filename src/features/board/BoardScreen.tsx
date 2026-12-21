import { useCallback, useEffect, useMemo, useReducer, useRef, useState, type CSSProperties } from 'react';
import { config } from '@/core/config';
import { displayedLayout, initialSession, reduce, stepsOf } from '@/core/session';
import { positionsAfter } from '@/core/recording';
import { positionsAt } from '@/core/timeline';
import type { PieceId, Point, ThemeKey } from '@/core/types';
import { canUndo } from '@/core/recording';
import { createViewport } from '@/core/viewport';
import { totalSeconds } from '@/core/config';
import type { GifJob } from '@/gif';
import { localBoardStore } from '@/adapters/boardStore';
import { localSettingsStore } from '@/adapters/settingsStore';
import { t } from '@/i18n';
import { THEMES, themeCssVars } from '@/render/tokens';
import { SettingsPanel } from '../settings/SettingsPanel';
import { ConfirmDialog } from './ConfirmDialog';
import { GifDialog } from './GifDialog';
import { PlaybackBar } from './PlaybackBar';
import { StepPanel } from './StepPanel';
import { SvgBoard } from './SvgBoard';
import { Toast } from './Toast';
import { useServiceWorker } from './useServiceWorker';
import { effectiveTime, usePlayback } from './usePlayback';
import { useElementSize } from './useElementSize';

const settingsStore = localSettingsStore();
const boardStore = localBoardStore();

export function BoardScreen() {
  const [session, dispatch] = useReducer(reduce, undefined, () => boardStore.load() ?? initialSession());
  const [selected, setSelected] = useState<PieceId | null>(null);
  const [dragId, setDragId] = useState<PieceId | null>(null);
  const [theme, setThemeState] = useState<ThemeKey>(() => settingsStore.load().theme);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [confirm, setConfirm] = useState<'discard' | 'record' | null>(null);
  const [gifJob, setGifJob] = useState<GifJob | null>(null);
  const sw = useServiceWorker();

  const areaRef = useRef<HTMLElement>(null);
  const appRef = useRef<HTMLDivElement>(null);
  const size = useElementSize(areaRef);

  const { framePad, frameBorder, areaPad } = config.layout;
  const inner = (framePad + frameBorder + areaPad) * 2;
  const viewport = useMemo(
    () => createViewport({ view: session.board.view, areaWidth: Math.max(0, size.width - inner), areaHeight: Math.max(0, size.height - inner) }),
    [session.board.view, size.width, size.height, inner],
  );

  const steps = useMemo(() => stepsOf(session), [session]);
  const playing = session.mode === 'playing';
  const playback = usePlayback(steps, playing);

  const layout = useMemo(() => {
    if (playing && session.rec) {
      return positionsAt(session.rec.initial, steps, effectiveTime(playback.t, steps.length, playback.stepMode));
    }
    return displayedLayout(session);
  }, [playing, session, steps, playback.t, playback.stepMode]);

  const order = useMemo(() => (dragId ? [...session.board.order.filter((o) => o !== dragId), dragId] : session.board.order), [dragId, session.board.order]);

  const onMove = useCallback(
    (id: PieceId, to: Point) => {
      let target = to;
      // Add mode: ending within the move threshold of the piece's position at the start of the step is net zero (BD-02).
      if (session.mode === 'recording' && session.addToStep && session.rec && steps.length > 0) {
        const start = positionsAfter(session.rec.initial, steps, steps.length - 1)[id];
        const a = viewport.toScreen(start);
        const b = viewport.toScreen(to);
        if (Math.hypot(a.x - b.x, a.y - b.y) < viewport.moveThreshold()) target = start;
      }
      dispatch({ type: 'move', id, to: target });
    },
    [session, steps, viewport],
  );

  // Keep the board on this device: after every change, and again when the page is hidden (a synchronous write is the reliable one).
  const latest = useRef(session);
  latest.current = session;
  const warnedStorage = useRef(false);
  const persist = useCallback(() => {
    if (!boardStore.save(latest.current) && !warnedStorage.current) {
      warnedStorage.current = true;
      dispatch({ type: 'storageFailed' });
    }
  }, []);
  useEffect(() => {
    persist();
  }, [session, persist]);
  useEffect(() => {
    const onHide = () => boardStore.save(latest.current);
    window.addEventListener('pagehide', onHide);
    document.addEventListener('visibilitychange', onHide);
    return () => {
      window.removeEventListener('pagehide', onHide);
      document.removeEventListener('visibilitychange', onHide);
    };
  }, []);

  // Leaving with an unsaved recording asks first (STORY-030).
  const unsaved = (session.mode === 'recording' || session.mode === 'review' || session.mode === 'playing') && steps.length > 0;
  useEffect(() => {
    if (!unsaved) return;
    const onBefore = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', onBefore);
    return () => window.removeEventListener('beforeunload', onBefore);
  }, [unsaved]);

  const setTheme = (k: ThemeKey) => {
    setThemeState(k);
    settingsStore.save({ theme: k });
  };

  // The background is inert while a dialog is open (focus and screen readers stay in the dialog).
  const modalOpen = settingsOpen || confirm !== null || gifJob !== null;
  useEffect(() => {
    const el = appRef.current?.querySelectorAll<HTMLElement>('.topbar, .workspace');
    el?.forEach((n) => (modalOpen ? n.setAttribute('inert', '') : n.removeAttribute('inert')));
  }, [modalOpen]);

  const th = THEMES[theme];
  const style = { ...themeCssVars(th), '--area-pad': `${areaPad}px`, '--frame-pad': `${framePad}px` } as CSSProperties;
  const ready = size.width > inner && size.height > inner;
  const mode = session.mode;
  const recording = mode === 'recording';
  const hasRec = recording || mode === 'review' || playing;
  const boardLocked = settingsOpen || mode === 'review' || playing;
  const nearLimit = steps.length >= config.recording.warnSteps;
  const gifSeconds = totalSeconds(steps.length);
  const gifTooLong = steps.length > config.gif.maxSteps;
  const gifReason = steps.length === 0 ? t('gif.reason.noSteps') : gifTooLong ? t('gif.reason.tooLong', { total: gifSeconds, max: config.gif.maxSeconds, steps: config.gif.maxSteps }) : null;
  const startGif = () => {
    if (!session.rec || gifReason) return;
    setGifJob({ view: session.rec.view, theme, initial: session.rec.initial, steps, gkBadge: t('piece.badge.gk') });
  };
  const gifButton = hasRec ? (
    <button type="button" className="btn" disabled={gifReason !== null} aria-describedby={gifReason ? 'gif-reason' : undefined} onClick={startGif} data-testid="gif-button">
      {t('gif.download')}
    </button>
  ) : null;

  const onRecord = () => (mode === 'review' ? setConfirm('record') : dispatch({ type: 'startRecording' }));
  const dismiss = useCallback(() => dispatch({ type: 'dismissNotice' }), []);

  return (
    <div className="app" ref={appRef} style={style} data-theme={theme} data-mode={mode}>
      <header className="topbar">
        <h1>{t('app.title')}</h1>
        {recording ? (
          <span className="rec-indicator" data-testid="rec-indicator">
            <span className="dot" aria-hidden="true" />
            {t('rec.indicator')}
          </span>
        ) : null}
        <button type="button" className="icon-btn" aria-label={t('settings.open')} onClick={() => setSettingsOpen(true)} data-testid="open-settings">
          <span aria-hidden="true">⚙</span>
        </button>
      </header>

      <div className="workspace">
        <div className="main-col">
          <div className="toolbar" role="toolbar" aria-label={t('rec.start')}>
            {recording ? (
              <button type="button" className="btn stop" onClick={() => dispatch({ type: 'stop' })} data-testid="stop">
                <span className="sq" aria-hidden="true" />{t('rec.stop')}
              </button>
            ) : (
              <button type="button" className="btn rec" disabled={playing} onClick={onRecord} data-testid="record">
                <span className="cir" aria-hidden="true" />{t('rec.start')}
              </button>
            )}
            {recording ? (
              <button type="button" className="btn toggle" aria-pressed={session.addToStep} onClick={() => dispatch({ type: 'toggleAdd' })} data-testid="add-toggle">
                {t('rec.add')}
              </button>
            ) : null}
            {hasRec && !playing ? (
              <button type="button" className="btn" disabled={!session.rec || !canUndo(session.rec)} onClick={() => dispatch({ type: 'undo' })} data-testid="undo">
                {t('rec.undo')}
              </button>
            ) : null}
            {mode === 'review' ? (
              <>
                <button type="button" className="btn primary" onClick={() => dispatch({ type: 'play' })} data-testid="play">{t('play.play')}</button>
                <button type="button" className="btn" onClick={() => setConfirm('discard')} data-testid="discard">{t('rec.discard')}</button>
              </>
            ) : null}
            {!recording && !playing ? gifButton : null}
            {hasRec ? <span className="count" data-testid="step-count">{t('rec.steps', { count: steps.length })}</span> : null}
            {hasRec && steps.length > 0 ? <span className="count" data-testid="gif-length">{t('gif.length', { seconds: gifSeconds, max: config.gif.maxSeconds })}</span> : null}
          </div>
          {hasRec && gifReason && steps.length > 0 ? <p className="warn" id="gif-reason" role="status" data-testid="gif-reason">{gifReason}</p> : null}
          {nearLimit && recording ? <p className="warn" role="status">{t('rec.warnNearLimit', { count: steps.length, max: config.recording.maxSteps })}</p> : null}

          <main className="board-area" ref={areaRef}>
            {ready ? (
              <div className={`frame${recording ? ' recording' : ''}`} style={{ padding: framePad }}>
                <SvgBoard
                  viewport={viewport} theme={theme} layout={layout} order={order} selected={selected}
                  onSelect={setSelected} onMove={onMove} disabled={boardLocked}
                  onTooShort={() => dispatch({ type: 'tooShort' })} onDragStart={setDragId} onDragEnd={() => setDragId(null)}
                />
              </div>
            ) : null}
          </main>
          {playing ? <PlaybackBar playback={playback} onClose={() => dispatch({ type: 'closePlayback' })} extra={gifButton} /> : null}
        </div>

        {hasRec ? (
          <StepPanel
            steps={steps} active={session.activeStep} editable={recording || mode === 'review'}
            onSelect={(index) => dispatch({ type: 'selectStep', index })}
            onText={(index, v) => dispatch({ type: 'text', index, ...v })}
            onMerge={(index) => dispatch({ type: 'merge', index })}
            onSplit={(index) => dispatch({ type: 'split', index })}
          />
        ) : null}
      </div>

      {sw.updateReady ? (
        <div className="update-bar" role="status" data-testid="update-bar">
          <span>{t('update.ready')}</span>
          <button type="button" className="btn primary" onClick={sw.applyUpdate}>{t('update.reload')}</button>
        </div>
      ) : null}
      <Toast notice={session.notice} onDone={dismiss} />
      {gifJob ? <GifDialog job={gifJob} onClose={() => setGifJob(null)} /> : null}
      {settingsOpen ? <SettingsPanel theme={theme} onTheme={setTheme} onClose={() => setSettingsOpen(false)} /> : null}
      {confirm ? (
        <ConfirmDialog
          title={t('confirm.discard.title')} body={t('confirm.discard.body', { count: steps.length })} confirmLabel={t('confirm.discard.yes')}
          onCancel={() => setConfirm(null)}
          onConfirm={() => {
            dispatch(confirm === 'record' ? { type: 'startRecording' } : { type: 'discard' });
            setConfirm(null);
          }}
        />
      ) : null}
    </div>
  );
}
