import { useCallback, useEffect, useLayoutEffect, useMemo, useReducer, useRef, useState, type CSSProperties } from 'react';
import { config } from '@/core/config';
import type { Access } from '@/core/nav';
import { clampToView } from '@/core/pieces';
import { displayedLayout, initialSession, presetBlock, presetsLocked, reduce, stepsOf, viewSwitchable } from '@/core/session';
import { presetOf, type PresetId } from '@/core/presets';
import { positionsAfter, recFingerprint } from '@/core/recording';
import { positionsAt } from '@/core/timeline';
import type { PieceId, Spot } from '@/core/types';
import { drawnLayout } from '@/render/scene/possession';
import { canUndo } from '@/core/recording';
import { createViewport, pieceDiameter } from '@/core/viewport';
import { totalSeconds } from '@/core/config';
import type { GifJob } from '@/gif';
import { localBoardStore } from '@/adapters/boardStore';
import { decimal1, t } from '@/i18n';
import { THEMES, themeCssVars } from '@/render/tokens';
import { PositionsPanel } from '../presets/PositionsPanel';
import { useSettings } from '../settings/useSettings';
import { ConfirmDialog } from './ConfirmDialog';
import { PiecePopover } from './PiecePopover';
import { pieceLabel } from './pieceLabel';
import { effectiveTitle } from './stepTitle';
import { GifDialog } from './GifDialog';
import { PlaybackBar } from './PlaybackBar';
import { StepPanel } from './StepPanel';
import { SvgBoard } from './SvgBoard';
import type { Trail } from './StepTrail';
import { Toast } from './Toast';
import { UndoSnackbar } from './UndoSnackbar';
import { ViewSwitch } from './ViewSwitch';
import { useServiceWorker } from './useServiceWorker';
import { effectiveTime, usePlayback } from './usePlayback';
import { useElementSize } from './useElementSize';
import { useMediaQuery } from './useMediaQuery';
import { useKeyboardInset } from './useKeyboardInset';
import { AppNav } from '../shell/AppNav';
import { OfflineChip } from '../shell/OfflineChip';
import type { RenderAccount, SaveHook } from '../shell/AccountGate';
import { boardMenu, boardMenuActions, useBoardMenu } from '../shell/menuBridge';
import { boardSettings, openSettings, useSettingsPanel } from '../shell/settingsBridge';

const pieceDiameterOf = (vp: { width: number; height: number }): number => pieceDiameter(Math.min(vp.width, vp.height));
const boardStore = localBoardStore();
/** Phase 1 has no login: everyone is a guest. */
const GUEST: Access = { kind: 'guest' };
/** The two slots of the side menu of a signed-in person (STORY-150): stable, so the ref is not torn down and set again on every render. */
const setButtonSlot = (el: HTMLElement | null): void => boardMenu.set({ buttonSlot: el });
const setContextSlot = (el: HTMLElement | null): void => boardMenu.set({ contextSlot: el });
const setPanelSlot = (el: HTMLElement | null): void => boardMenu.set({ panelSlot: el });

/**
 * `renderAccount` fills the slot in the top bar (the Log in button or the account menu); `save` adds the Save button of a finished recording.
 * Both are absent in a build without accounts, which is then the phase 1 board.
 */
export function BoardScreen({ renderAccount, save }: { readonly renderAccount?: RenderAccount; readonly save?: SaveHook } = {}) {
  const [session, dispatch] = useReducer(reduce, undefined, () => boardStore.load() ?? initialSession());
  const [selected, setSelected] = useState<PieceId | null>(null);
  const [dragId, setDragId] = useState<PieceId | null>(null);
  // The viewer's settings are the one live copy the Settings panel writes too (STORY-151): the board keeps no copy of its own and writes nothing back.
  const { theme, labels } = useSettings();
  // The piece whose editor is open (STORY-009); `viaKey` is true when it was opened from the keyboard.
  const [editing, setEditing] = useState<{ id: PieceId; viaKey: boolean } | null>(null);
  const settings = useSettingsPanel();
  // Modal while the panel is open, except in the sheet's peek over the board (STORY-153): the court is then live and the person can touch it.
  const settingsOpen = settings.open && !settings.peek;
  // Phone step sheet: collapsed to its peek unless opened. It sits in the page flow under the board, so the board shrinks above it and a piece is never hidden (STORY-133).
  const [sheetOpen, setSheetOpen] = useState(false);
  const [confirm, setConfirm] = useState<'discard' | 'record' | 'reset' | 'gifLarge' | null>(null);
  const [gifJob, setGifJob] = useState<GifJob | null>(null);
  /** The control that asked for a large GIF: the question closes before the progress dialog opens, so the focus is handed over by name. */
  const gifOpener = useRef<HTMLElement | null>(null);
  const sw = useServiceWorker();
  useKeyboardInset();

  // Positions (DS 8.17, R36, design-rules N7): a persistent panel in the right slot from 1024 px, a modal right drawer or bottom sheet below. Left/Right is kept for the session only.
  const menu = useBoardMenu();
  const wide = useMediaQuery(`(min-width: ${config.layout.railMinWidth}px)`);
  const openByDefault = useMediaQuery(`(min-width: ${config.layout.railOpenMinWidth}px)`);
  const [panelUser, setPanelUser] = useState<boolean | null>(null);
  const [overlayOpen, setOverlayOpen] = useState(false);
  const [mirrored, setMirrored] = useState(false);
  const positionsRef = useRef<HTMLButtonElement>(null);
  const gearRef = useRef<HTMLButtonElement>(null);

  const areaRef = useRef<HTMLElement>(null);
  const appRef = useRef<HTMLDivElement>(null);
  // The pointer is down on the board: the layout is frozen until it is released or cancelled (AC-S005-4).
  const [pressed, setPressed] = useState(false);
  useEffect(() => {
    if (!pressed) return;
    const up = () => setPressed(false);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', up);
    return () => {
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', up);
    };
  }, [pressed]);
  const size = useElementSize(areaRef, pressed);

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
      return positionsAt(session.rec.initial, steps, effectiveTime(playback.t, steps.length, playback.stepMode), (l) => drawnLayout(viewport, l, session.board.look.pieces));
    }
    return displayedLayout(session);
  }, [playing, session, steps, playback.t, playback.stepMode, viewport]);

  // The active step on the court: a ghost, a dashed path and an arrow for every action (AC-S032-4). Not while it plays: then the pieces themselves move.
  const trail = useMemo<Trail | null>(() => {
    const active = steps[session.activeStep];
    if (playing || !session.rec || !active) return null;
    const { initial } = session.rec;
    return { before: positionsAfter(initial, steps, session.activeStep), after: positionsAfter(initial, steps, session.activeStep + 1), actions: active.actions };
  }, [playing, session.rec, session.activeStep, steps]);

  const order = useMemo(() => (dragId ? [...session.board.order.filter((o) => o !== dragId), dragId] : session.board.order), [dragId, session.board.order]);

  // Picking the ball up or letting it go is said in its own polite region, so the recording's message does not replace it.
  const [ballNote, setBallNote] = useState('');
  const noteBall = useCallback(
    (to: Spot) => {
      const holder = session.board.look.pieces.find((p) => p.id === to.hold?.by);
      if (holder) setBallNote(t('ball.picked', { holder: pieceLabel(holder) }));
      else if (layout.ball.hold) setBallNote(t('ball.released'));
    },
    [session.board.look.pieces, layout],
  );

  const onMove = useCallback(
    (id: PieceId, to: Spot) => {
      if (id === 'ball') noteBall(to);
      let target = to;
      // Add mode: ending within the move threshold of the piece's position at the start of the step is net zero (BD-02).
      if (session.mode === 'recording' && session.addToStep && session.rec && steps.length > 0) {
        const start = positionsAfter(session.rec.initial, steps, steps.length - 1)[id];
        const a = viewport.toScreen(start);
        const b = viewport.toScreen(to);
        // A held ball has no position of its own: the reducer compares holder and side instead.
        if (!start.hold && !to.hold && Math.hypot(a.x - b.x, a.y - b.y) < viewport.moveThreshold()) target = start;
      }
      dispatch({ type: 'move', id, to: target });
    },
    [session, steps, viewport, noteBall],
  );

  // Arrow keys (STORY-004): the move is committed by the reducer; what happened is said in a polite live region.
  const [announcement, setAnnouncement] = useState('');
  const onKeyMove = useCallback(
    (id: PieceId, to: Spot, at: number) => {
      const info = session.board.look.pieces.find((p) => p.id === id);
      const label = info ? pieceLabel(info) : id;
      const next = clampToView(session.board.view, to);
      const here = layout[id];
      const held = next.hold ?? here.hold;
      if (next.x === here.x && next.y === here.y && next.hold?.by === here.hold?.by && next.hold?.angle === here.hold?.angle) {
        setAnnouncement(t('key.edge', { label }));
        return;
      }
      dispatch({ type: 'keyMove', id, to, at });
      if (id === 'ball' && held) noteBall(to);
      // The Half court is schematic and not to scale: no distance in metres is spoken there (AC-S006-3).
      if (id === 'ball' && held) setAnnouncement('');
      else setAnnouncement(session.board.view === 'half' ? t('key.movedHalf', { label }) : t('key.moved', { label, x: decimal1(next.x / 100), y: decimal1(next.y / 100) }));
      // A moved piece goes on top, which reorders the SVG nodes and drops focus: give it back after the render.
      requestAnimationFrame(() => (document.querySelector(`[data-piece="${id}"]`) as SVGElement | null)?.focus());
    },
    [session.board.look.pieces, session.board.view, layout, noteBall],
  );

  // What a recording just did, said politely and once (AC-S084-4): a step recorded, a move added to or taken out of a step, merge, split, undo.
  // Drags say nothing while they happen; arrow keys announce themselves (above), so a run of key presses is skipped here.
  const prevRec = useRef({ rec: session.rec, steps });
  useEffect(() => {
    const prev = prevRec.current;
    prevRec.current = { rec: session.rec, steps };
    if (!session.rec || !prev.rec || prev.rec === session.rec || session.lastKey) return;
    const [before, after] = [prev.rec.ops, session.rec.ops];
    const last = after[after.length - 1];
    if (after.length < before.length) setAnnouncement(t('announce.undone', { count: steps.length }));
    else if (last?.type === 'merge') setAnnouncement(t('announce.merged', { count: steps.length }));
    else if (last?.type === 'split') setAnnouncement(t('announce.split', { count: steps.length }));
    else if (last?.type === 'move') {
      const n = steps.length;
      if (n > prev.steps.length) setAnnouncement(t('announce.step', { n }));
      else if (n < prev.steps.length) setAnnouncement(t('announce.removed', { n: prev.steps.length }));
      else {
        const grew = (steps[n - 1]?.actions.length ?? 0) > (prev.steps[n - 1]?.actions.length ?? 0);
        setAnnouncement(t(grew ? 'announce.added' : 'announce.replaced', { n }));
      }
    }
  }, [session.rec, session.lastKey, steps]);

  // Keep the board on this device: after every change, and again when the page is hidden (a synchronous write is the reliable one).
  const latest = useRef(session);
  latest.current = session;
  const warnedStorage = useRef(false);
  const persist = useCallback(() => {
    const saved = boardStore.save(latest.current);
    if (saved !== 'ok' && !warnedStorage.current) {
      warnedStorage.current = true; // said once, then quiet: the board keeps working (STORY-120)
      dispatch({ type: 'storageFailed', why: saved });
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
  // A recording that was saved to a team is no longer "unsaved": the same recording (by content) does not ask before leaving.
  const savedAlready = useMemo(() => save?.saved != null && session.rec !== null && recFingerprint(session.rec) === save.saved, [save?.saved, session.rec]);
  // The mark belongs to one recording: a reset or a new recording (no steps yet) ends it.
  const forget = save?.forget;
  const hasMark = save?.saved != null;
  useEffect(() => {
    if (hasMark && forget && (session.rec === null || steps.length === 0)) forget();
  }, [hasMark, forget, session.rec, steps.length]);
  const unsaved = (session.mode === 'recording' || session.mode === 'review' || session.mode === 'playing') && steps.length > 0 && !savedAlready;
  useEffect(() => {
    if (!unsaved) return;
    const onBefore = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', onBefore);
    return () => window.removeEventListener('beforeunload', onBefore);
  }, [unsaved]);

  // The background is inert while a dialog is open (focus and screen readers stay in the dialog).
  const locked = presetsLocked(session);
  const hidden = session.mode === 'review' || session.mode === 'playing'; // the menu is hidden in review and playback
  // The panel needs presets to be allowed: no recording, or a recording with no step yet. The first step hands its place to the step list (the one right slot, N7).
  const showPanel = wide && !locked && (panelUser ?? openByDefault);
  const showOverlay = !wide && !hidden && overlayOpen;
  const modalOpen = settingsOpen || confirm !== null || gifJob !== null || showOverlay;
  useEffect(() => {
    const el = appRef.current?.querySelectorAll<HTMLElement>('.topbar, .workspace');
    el?.forEach((n) => (modalOpen ? n.setAttribute('inert', '') : n.removeAttribute('inert')));
  }, [modalOpen]);

  // The drawer or sheet gives focus back to the Positions button when it closes (the page is no longer inert by then).
  const wasOverlay = useRef(false);
  useEffect(() => {
    if (wasOverlay.current && !showOverlay) positionsRef.current?.focus();
    wasOverlay.current = showOverlay;
  }, [showOverlay]);

  // Focus follows the swap of the panel for the step list only when it was inside the panel (N7 a); a keyboard open of the panel puts focus on its heading.
  const headingFocus = useRef<'steps' | 'positions' | null>(null);
  useEffect(() => {
    if (headingFocus.current === 'steps' && !showPanel) document.getElementById('steps-title')?.focus();
    else if (headingFocus.current === 'positions' && showPanel) document.getElementById('positions-title')?.focus();
    headingFocus.current = null;
  }, [showPanel, steps.length]);

  // The side menu (account code) is told what it needs of the board, and may ask it to close the Positions panel; nothing here reaches a server.
  useEffect(() => {
    boardMenuActions.closePositions = () => setPanelUser(false);
    return () => {
      delete boardMenuActions.closePositions;
    };
  }, []);
  const isRecording = session.mode === 'recording';
  // What the Settings panel (shell level) needs of the board for the groups that are the board's own, kept only while the board is on screen (STORY-151).
  const lookColors = session.board.look.colors;
  useEffect(() => {
    boardSettings.set({
      colors: lookColors, colorsLocked: isRecording,
      onColor: (which, hex) => dispatch({ type: 'setColor', which, hex }),
      onColorBlocked: (why) => dispatch({ type: 'colorRefused', why }),
    });
  }, [lookColors, isRecording]);
  useEffect(() => () => boardSettings.set(null), []);
  useEffect(() => {
    boardMenu.set({ recording: isRecording, positionsOpen: showPanel });
  }, [isRecording, showPanel]);
  useEffect(() => () => boardMenu.set({ recording: false, positionsOpen: false }), []);

  const th = THEMES[theme];
  const { sideSlotWidth, positionsDrawerWidth, positionsDrawerMaxVw } = config.layout;
  const style = {
    ...themeCssVars(th), '--area-pad': `${areaPad}px`, '--frame-pad': `${framePad}px`,
    '--slot-w': `${sideSlotWidth}px`, '--drawer-w': `${positionsDrawerWidth}px`, '--drawer-vw': positionsDrawerMaxVw,
  } as CSSProperties;
  const ready = size.width > inner && size.height > inner;
  const mode = session.mode;
  const recording = mode === 'recording';
  const hasRec = recording || mode === 'review' || playing;
  const boardLocked = settingsOpen || mode === 'review' || playing;
  const nearLimit = steps.length >= config.recording.warnSteps;
  const gifSeconds = totalSeconds(steps.length);
  const gifTooLong = steps.length > config.gif.maxSteps;
  const gifReason = steps.length === 0 ? t('gif.reason.noSteps') : gifTooLong ? t('gif.reason.tooLong', { total: gifSeconds, max: config.gif.maxSeconds, steps: config.gif.maxSteps }) : null;
  const startGif = (confirmed = false) => {
    if (!session.rec || gifReason) return;
    // A large job says so before it starts (AC-S037-2); the quality is never lowered to make it smaller.
    if (!confirmed && steps.length > config.gif.largeSteps) {
      gifOpener.current = document.activeElement as HTMLElement | null;
      setConfirm('gifLarge');
      return;
    }
    setGifJob({ view: session.rec.view, theme, initial: session.rec.initial, steps: steps.map((st) => ({ ...st, title: effectiveTitle(st, session.board.look.pieces) })), gkBadge: t('piece.badge.gk'), pieces: session.board.look.pieces, colors: session.board.look.colors, labels });
  };
  const gifButton = hasRec ? (
    <button type="button" className="btn" disabled={gifReason !== null} aria-describedby={gifReason ? 'gif-reason' : undefined} onClick={() => startGif()} data-testid="gif-button">
      {t('gif.download')}
    </button>
  ) : null;

  const onPositions = (byKeyboard: boolean) => {
    if (locked) dispatch({ type: 'presetsRefused' });
    else if (wide) {
      const open = !(panelUser ?? openByDefault);
      if (open && byKeyboard) headingFocus.current = 'positions';
      setPanelUser(open);
    } else setOverlayOpen(true);
  };
  const onApplyPreset = (id: PresetId) => {
    dispatch({ type: 'applyPreset', id, mirrored });
    const p = presetOf(id);
    if (!wide && p && presetBlock(session, p) === null) setOverlayOpen(false); // the drawer or sheet closes on apply; the persistent panel stays
  };
  const closePositions = () => {
    if (wide) {
      setPanelUser(false);
      positionsRef.current?.focus();
    } else setOverlayOpen(false);
  };
  const undoOffer = useCallback(() => dispatch({ type: 'undoOffer' }), []);
  const dismissOffer = useCallback(() => dispatch({ type: 'dismissOffer' }), []);
  const positionsPanel = (variant: 'panel' | 'overlay') => (
    <PositionsPanel
      variant={variant} theme={theme} colors={session.board.look.colors} mirrored={mirrored} onMirror={setMirrored}
      blockOf={(id) => { const p = presetOf(id); return p ? presetBlock(session, p) : null; }} onApply={onApplyPreset} onClose={closePositions}
      // only the swap at the first step moves focus on (not a resize or a review that unmounts the panel)
      onReplacedWithFocus={() => { if (latest.current.mode === 'recording' && stepsOf(latest.current).length > 0) headingFocus.current = 'steps'; }}
    />
  );

  // Reset (STORY-008): nothing recorded resets at once with an Undo; a finished recording asks first and names its steps; recording and playback refuse.
  const resetBlocked = recording || playing;
  const onReset = () => (mode === 'review' ? setConfirm('reset') : dispatch({ type: 'reset' }));
  // Selecting a piece opens its label editor (a tap, or Enter, Space or F2); the ball has no label.
  const onSelect = useCallback((id: PieceId | null, via?: 'key') => {
    setSelected(id);
    setEditing(id && id !== 'ball' ? { id, viaKey: via === 'key' } : null);
  }, []);
  const editInfo = editing ? session.board.look.pieces.find((p) => p.id === editing.id) : undefined;
  const [anchor, setAnchor] = useState<{ x: number; y: number; r: number; areaHeight: number } | null>(null);
  const editingId = editing?.id;
  useLayoutEffect(() => {
    const area = areaRef.current;
    const svg = area?.querySelector('svg.board-svg');
    if (!editingId || !area || !svg || boardLocked) {
      setAnchor(null);
      return;
    }
    const a = area.getBoundingClientRect();
    const b = svg.getBoundingClientRect();
    const c = viewport.toScreen(layout[editingId]);
    const x = b.left - a.left + c.x;
    const y = b.top - a.top + c.y;
    setAnchor({ x, y, r: pieceDiameterOf(viewport) / 2 + config.layout.popoverGap, areaHeight: a.height });
  }, [editingId, viewport, layout, boardLocked, size.width, size.height]);
  const editor =
    editing && editInfo && anchor && !boardLocked ? (
      <PiecePopover
        key={editing.id} info={editInfo} label={pieceLabel(editInfo)} anchor={anchor} locked={recording} focusField={editing.viaKey}
        onCommit={(v) => {
          if (v.number !== editInfo.number || v.name !== editInfo.name) dispatch({ type: 'editLabel', id: editing.id, number: v.number, name: v.name });
        }}
        onGoalkeeper={() => dispatch({ type: 'setGoalkeeper', id: editing.id })}
        onClose={() => {
          setEditing(null);
          setSelected(null);
          (document.querySelector(`[data-piece="${editing.id}"]`) as HTMLElement | null)?.focus();
        }}
      />
    ) : null;

  const onRecord = () => (mode === 'review' ? setConfirm('record') : dispatch({ type: 'startRecording' }));
  const dismiss = useCallback(() => dispatch({ type: 'dismissNotice' }), []);

  return (
    <div className="app" ref={appRef} style={style} data-theme={theme} data-mode={mode} data-menu={menu.on ? '' : undefined}>
      <header className="topbar">
        {menu.on ? <span className="menu-btn-slot" ref={setButtonSlot} /> : null}
        {menu.on ? (
          <div className="title-cell">
            <h1>{t('app.title')}</h1>
            <div className="context-slot" ref={setContextSlot} />
          </div>
        ) : (
          <h1>{t('app.title')}</h1>
        )}
        {menu.on ? null : <AppNav access={GUEST} />}
        <OfflineChip />
        {recording ? (
          <span className="rec-indicator" data-testid="rec-indicator">
            <span className="dot" aria-hidden="true" />
            {t('rec.indicator')}
          </span>
        ) : null}
        <div className="toolbar" role="toolbar" aria-label={t('toolbar.label')}>
          <button
            type="button" className="btn" aria-disabled={resetBlocked} onClick={onReset} data-testid="reset"
            title={recording ? t('reset.blocked.recording') : playing ? t('reset.blocked.playing') : undefined}
          >
            {t('reset.button')}
          </button>
          <button
            type="button" className="btn positions-btn" ref={positionsRef} aria-disabled={locked}
            aria-expanded={wide ? showPanel : showOverlay} aria-controls={showPanel || showOverlay ? 'positions-panel' : undefined}
            aria-haspopup={wide ? undefined : 'dialog'} title={locked ? t('presets.reason.afterStep') : undefined}
            onClick={(e) => onPositions(e.detail === 0)} data-testid="positions"
          >
            {t('presets.button')}
          </button>
          <ViewSwitch
            view={session.board.view} enabled={viewSwitchable(session)}
            onChange={(view) => dispatch({ type: 'setView', view })} onRefused={() => dispatch({ type: 'viewRefused' })}
          />
          {session.board.view === 'half' ? <span className="schematic" data-testid="schematic">{t('view.schematic')}</span> : null}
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
              {save ? <button type="button" className="btn primary" onClick={save.onSave} data-testid="save-button" data-saved={savedAlready}>{savedAlready ? save.savedLabel : save.label}</button> : null}
            </>
          ) : null}
          {!recording && !playing ? gifButton : null}
          {hasRec ? (
            <div className="counts">
              <span className="count" data-testid="step-count">{t('rec.steps', { count: steps.length })}</span>
              {/* Its room is kept from the start of the recording (hidden, so not read out), so the first step does not add a toolbar row and shift the court. */}
              <span className="count" data-testid="gif-length" data-empty={steps.length === 0 ? '' : undefined}>{t('gif.length', { seconds: gifSeconds, max: config.gif.maxSeconds })}</span>
            </div>
          ) : null}
        </div>
        {renderAccount ? renderAccount({ flush: () => void boardStore.save(latest.current), getSession: () => latest.current }) : null}
        <button type="button" className="icon-btn" ref={gearRef} aria-label={t('settings.open')} onClick={() => openSettings(() => gearRef.current)} data-testid="open-settings">
          <span aria-hidden="true">⚙</span>
        </button>
      </header>

      <div className="workspace">
        {menu.on ? <div className="menu-slot" ref={setPanelSlot} /> : null}
        <div className="main-col">
          {hasRec && gifReason && steps.length > 0 ? <p className="warn" id="gif-reason" role="status" data-testid="gif-reason">{gifReason}</p> : null}
          {nearLimit && recording ? <p className="warn" role="status">{t('rec.warnNearLimit', { count: steps.length, max: config.recording.maxSteps })}</p> : null}

          <main className="board-area" ref={areaRef} onPointerDownCapture={() => setPressed(true)}>
            {ready ? (
              <div className={`frame${recording ? ' recording' : ''}`} style={{ padding: framePad }}>
                <SvgBoard
                  viewport={viewport} theme={theme} layout={layout} order={order} selected={selected}
                  pieces={session.board.look.pieces} colors={session.board.look.colors} labels={labels}
                  trail={trail} onSelect={onSelect} onMove={onMove} onKeyMove={onKeyMove} disabled={boardLocked}
                  onTooShort={() => dispatch({ type: 'tooShort' })}
                  onDragStart={(id) => {
                    setDragId(id);
                    setEditing(null); // a drag never opens the editor and closes an open one (AC-S009-5)
                  }}
                  onDragEnd={() => setDragId(null)}
                />
              </div>
            ) : null}
            {editor}
          </main>
          {playing ? <PlaybackBar playback={playback} steps={steps} pieces={session.board.look.pieces} onClose={() => dispatch({ type: 'closePlayback' })} extra={gifButton} /> : null}
        </div>

        {/* ONE right slot of one width: the Positions panel while presets are allowed and open, else the step list of a recording (design-rules N7). */}
        {showPanel ? positionsPanel('panel') : null}
        {hasRec && !showPanel ? (
          <StepPanel
            steps={steps} pieces={session.board.look.pieces} active={session.activeStep} editable={recording || mode === 'review'}
            onSelect={(index) => dispatch({ type: 'selectStep', index })}
            onText={(index, v) => dispatch({ type: 'text', index, ...v })}
            onMerge={(index) => dispatch({ type: 'merge', index })}
            onSplit={(index) => dispatch({ type: 'split', index })} sheetOpen={sheetOpen} onSheet={setSheetOpen}
          />
        ) : null}
      </div>

      {sw.updateReady ? (
        <div className="update-bar" role="status" data-testid="update-bar">
          <span>{t('update.ready')}</span>
          <button type="button" className="btn primary" onClick={sw.applyUpdate}>{t('update.reload')}</button>
        </div>
      ) : null}
      <p className="sr-only" role="status" aria-live="polite" data-testid="move-announcement">{announcement}</p>
      <p className="sr-only" role="status" aria-live="polite" data-testid="ball-announcement">{ballNote}</p>
      <Toast notice={session.notice} pieces={session.board.look.pieces} onDone={dismiss} />
      <UndoSnackbar offer={session.offer} onUndo={undoOffer} onDone={dismissOffer} />
      {showOverlay ? positionsPanel('overlay') : null}
      {gifJob ? <GifDialog job={gifJob} returnTo={gifOpener.current} onClose={() => { gifOpener.current = null; setGifJob(null); }} /> : null}
      {confirm === 'gifLarge' ? (
        <ConfirmDialog
          title={t('gif.large.title')}
          body={t('gif.large.body', { steps: steps.length, seconds: gifSeconds, mb: Math.ceil((steps.length * config.gif.worstBytesPerStep) / (1024 * 1024)) })}
          confirmLabel={t('gif.large.yes')} danger={false}
          onCancel={() => setConfirm(null)}
          onConfirm={() => {
            setConfirm(null);
            startGif(true);
          }}
        />
      ) : null}
      {confirm && confirm !== 'gifLarge' ? (
        <ConfirmDialog
          title={confirm === 'reset' ? t('reset.confirm.title') : t('confirm.discard.title')}
          body={confirm === 'reset' ? t('reset.confirm.body', { count: steps.length }) : t('confirm.discard.body', { count: steps.length })}
          confirmLabel={confirm === 'reset' ? t('reset.confirm.yes') : t('confirm.discard.yes')}
          {...(confirm === 'reset' ? {} : { cancelLabel: t('confirm.keep') })}
          onCancel={() => setConfirm(null)}
          onConfirm={() => {
            dispatch(confirm === 'record' ? { type: 'startRecording' } : confirm === 'reset' ? { type: 'reset' } : { type: 'discard' });
            setConfirm(null);
          }}
        />
      ) : null}
    </div>
  );
}
