import { useEffect, useRef, useState, type CSSProperties, type KeyboardEvent } from 'react';
import { config } from '@/core/config';
import { goalkeeperWarnings, lowContrastThemes, sideWarnings, type ColorWarning } from '@/core/colorCheck';
import { settingsGroups, type SettingsPage } from '@/core/nav';
import { DEFAULT_COLORS, deriveBall } from '@/core/palette';
import type { LabelMode, PieceStyle, ThemeKey } from '@/core/types';
import { sharedSettings } from '@/adapters/settingsStore';
import { LOCALES, UNREVIEWED, t, useLocale, type Locale, type MessageKey } from '@/i18n';
// The texts of the pages that are not the board are account-code keys (`tp`): they are drawn only behind `__PHASE2__ === 'off' ||`, so the `off` build carries none of them.
import { tp } from '@/i18n/phase2';
import { FOCUSABLE, expiryControls, holdInert, isTopLayer, lockScroll, popLayer, pushLayer, releaseInert, unlockScroll } from '../shell/pageLock';
import { setSettingsPeek, settingsPanel, takeSettingsOpener, type BoardSettings } from '../shell/settingsBridge';
import { chooseLanguage } from './language';
import { useSettings } from './useSettings';
import { BallCheck } from './BallCheck';
import { ColorSwatches } from './ColorSwatches';
import { THEME_KEYS, THEMES } from '@/render/tokens';
import { useMediaQuery } from '../board/useMediaQuery';

/** The short sheet of a phone in portrait (design-rules N6, STORY-153): the viewport below the side menu's width and taller than wide. The same breakpoint as `.settings-panel` in styles.css. */
const SHEET_QUERY = `(max-width: ${config.layout.menuMinWidth - 1}px) and (orientation: portrait)`;

interface Props {
  /** What the panel is opened over: the groups it draws follow (design-rules N5). */
  readonly page: SettingsPage;
  /** The board's own state and actions, present only while the board is on screen; the colour groups need it and are drawn on the board only. */
  readonly board: BoardSettings | null;
  readonly onClose: () => void;
}

const LABEL_MODES: readonly LabelMode[] = ['numbers', 'numbersNames', 'none'];
/** Discs is the only style in phase 1; Photos and Stickers are absent, not disabled (AC-S019-1). */
const PIECE_STYLES: readonly PieceStyle[] = ['discs'];

/** Settings: labels and the board theme (the one place to choose it, decision 12, STORY-013/017/009). */
const SURFACES = Object.fromEntries(THEME_KEYS.map((k) => [k, { court: THEMES[k].court, key: THEMES[k].key_ }])) as Record<ThemeKey, { court: string; key: string }>;

export function SettingsPanel({ page, board, onClose }: Props) {
  // The one live copy of the viewer's settings: every change goes through it and merges into what is stored now (STORY-151, AC 10).
  const { theme, labels, pieceStyle } = useSettings();
  const onTheme = (k: ThemeKey): void => void sharedSettings.patch({ theme: k });
  const onLabels = (m: LabelMode): void => void sharedSettings.patch({ labels: m });
  const groups = settingsGroups(page);
  const colorGroup = groups.colors && board !== null;
  const colors = board?.colors ?? DEFAULT_COLORS;
  const colorsLocked = board?.colorsLocked ?? false;
  const ball = deriveBall(colors);
  // When a colour change moves the ball, say so in the live region (AC-S010-2).
  const [shift, setShift] = useState<{ from: string; to: string } | null>(null);
  const lastBall = useRef(ball.id);
  useEffect(() => {
    if (lastBall.current !== ball.id) {
      setShift({ from: lastBall.current, to: ball.id });
      lastBall.current = ball.id;
    }
  }, [ball.id]);
  const themeGk = THEMES[theme].gk;
  const warningLines = (which: 'side1' | 'side2' | 'gk'): string[] => {
    const list: ColorWarning[] = which === 'gk' ? goalkeeperWarnings(colors) : sideWarnings(which, colors, themeGk);
    const lines: string[] = [];
    for (const w of list) {
      if (w.kind === 'similar') lines.push(t('colors.warn.similar') + (w.suggest ? ` ${t('colors.warn.suggest', { color: t(`color.${w.suggest}` as MessageKey).toLowerCase() })}` : ''));
      else lines.push(t('colors.warn.nearGk'));
    }
    if (which !== 'gk') {
      const low = lowContrastThemes(colors[which], SURFACES);
      if (low.includes(theme)) lines.push(t('colors.warn.lowContrast', { theme: t(`theme.${theme}` as MessageKey) }));
      const others = low.filter((k) => k !== theme);
      if (others.length > 0) lines.push(t('colors.warn.alsoLow', { themes: others.map((k) => t(`theme.${k}` as MessageKey)).join(', ') }));
    }
    return lines;
  };
  const language = useLocale();
  const [langFailed, setLangFailed] = useState(false);
  const pickLanguage = (l: Locale) => {
    if (l === language) return;
    void chooseLanguage(l).then((ok) => setLangFailed(!ok));
  };
  const rows = [
    { which: 'side1' as const, label: t('settings.side1'), taken: { hex: colors.side2, by: t('settings.side2') } },
    { which: 'side2' as const, label: t('settings.side2'), taken: { hex: colors.side1, by: t('settings.side1') } },
    { which: 'gk' as const, label: t('settings.gk'), taken: null },
  ];
  const ref = useRef<HTMLDivElement>(null);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  // The short sheet and its peek state (N6): session memory of this one opening, never stored, so every opening starts expanded.
  const sheet = useMediaQuery(SHEET_QUERY);
  const [collapsed, setCollapsed] = useState(false);
  const peek = sheet && collapsed;
  // Leaving the sheet layout (a turn to landscape) forgets peek, so the sheet is expanded again when it comes back; if Collapse had the focus it is gone with the button,
  // and the focus goes to Close (the title row) instead of falling to the body.
  const wasSheet = useRef(sheet);
  useEffect(() => {
    if (wasSheet.current && !sheet) {
      setCollapsed(false);
      const active = document.activeElement;
      if (active === null || active === document.body) ref.current?.querySelector<HTMLElement>('[data-close-settings]')?.focus();
    }
    wasSheet.current = sheet;
  }, [sheet]);
  // Where the page behind shows the effect of a setting (the board, a tactic's stage) the scrim is clear; elsewhere it stays as it was (PD-38).
  const preview = sheet && (page === 'board' || page === 'tactic');
  // In peek over a preview the page behind is live again (a press on the court reaches the court); expanding makes it inert again. Declared BEFORE the mount effect so that
  // on close this cleanup runs first and the mount effect's release leaves the count as it found it.
  const live = peek && preview;
  useEffect(() => {
    if (!live) return undefined;
    releaseInert();
    setSettingsPeek(true); // the board un-inerts its own top bar and workspace and takes presses again
    return () => {
      holdInert();
      setSettingsPeek(false);
    };
  }, [live]);
  // A modal layer like any dialog: the page behind is inert (counted with the others, so the last layer to close frees it), Escape reaches the top layer
  // only (a dialog opened over Settings closes first, then Settings), and focus goes back to the control that opened it, once the page is live again.
  useEffect(() => {
    const me = pushLayer();
    holdInert();
    lockScroll(); // the page behind does not scroll (N4, AC 12); counted with the drawer and the dialogs
    ref.current?.querySelector<HTMLElement>('[data-close-settings]')?.focus();
    const onDocKey = (e: globalThis.KeyboardEvent) => {
      // Escape closes wherever focus is (clicking dialog text moves focus to the body).
      if (e.key === 'Escape' && isTopLayer(me) && !e.defaultPrevented) {
        e.preventDefault();
        closeRef.current();
      }
    };
    document.addEventListener('keydown', onDocKey);
    return () => {
      document.removeEventListener('keydown', onDocKey);
      popLayer(me);
      releaseInert();
      unlockScroll();
      if (settingsPanel.get().open) return; // a development re-run of the effect, not a close
      // Focus goes back as soon as the page is live: right after this flush of effects (the board frees its own `inert` in the same flush), and once more on the
      // next frame when a browser frees `inert` late. A press of Escape followed at once by a check of the focus sees it already in place.
      const back = takeSettingsOpener();
      queueMicrotask(() => back?.focus());
      requestAnimationFrame(() => {
        if (back?.isConnected && (document.activeElement === document.body || document.activeElement === null)) back.focus();
      });
    };
  }, []);

  const onKey = (e: KeyboardEvent<HTMLDivElement>) => {
    // In peek over a live page (aria-modal false) Tab may leave the sheet for the court; the ring is a trap only while the sheet is modal.
    if (e.key === 'Tab' && !live) {
      // Keep focus inside the dialog: only elements that are really in the tab order.
      // The expiry banner (STORY-042) sits outside the page that is held inert and above the scrim: its controls are part of the ring.
      const own = Array.from(ref.current?.querySelectorAll<HTMLElement>(FOCUSABLE) ?? []).filter((n) => n.tabIndex >= 0 && !n.closest('[data-collapsed]'));
      const f = [...expiryControls(), ...own];
      const first = f[0];
      const last = f[f.length - 1];
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last?.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first?.focus();
      }
    }
  };

  const radioKey = (e: KeyboardEvent<HTMLButtonElement>, k: ThemeKey) => {
    const i = THEME_KEYS.indexOf(k);
    const delta = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 0;
    if (!delta) return;
    e.preventDefault();
    const next = THEME_KEYS[(i + delta + THEME_KEYS.length) % THEME_KEYS.length]!;
    onTheme(next);
    requestAnimationFrame(() => ref.current?.querySelector<HTMLElement>(`[data-theme="${next}"]`)?.focus());
  };

  return (
    <>
      {/* Expanded: an outside press closes. Peek: it does not (only Close and Escape do); over a preview the scrim lets the press through to the court. */}
      <div className={`scrim${preview ? ' scrim-clear' : ''}${live ? ' scrim-through' : ''}`} data-testid="settings-scrim" onClick={peek ? undefined : onClose} />
      <div
        ref={ref} className="settings settings-panel" role="dialog" data-testid="settings" aria-modal={peek && preview ? 'false' : 'true'} aria-labelledby="settings-title" onKeyDown={onKey}
        data-sheet={sheet ? (peek ? 'peek' : 'expanded') : undefined}
        style={{ '--sheet-max-n': config.layout.settingsSheetMaxVh, '--sheet-max-low-n': config.layout.settingsSheetMaxVhLow, '--sheet-peek': `${config.layout.settingsSheetPeek}px` } as CSSProperties}
      >
        {sheet ? <span className="settings-grip" aria-hidden="true" /> : null}
        <div className="settings-head" data-testid="settings-head">
          <h2 id="settings-title">{t('settings.title')}</h2>
          {sheet ? (
            <button
              type="button" className="settings-collapse" data-testid="settings-collapse" aria-expanded={!collapsed} aria-controls="settings-body"
              onClick={(e) => {
                e.currentTarget.focus(); // Safari does not focus a button on a press: the focus stays on Collapse and Expand, as the keyboard has it
                setCollapsed((c) => !c);
              }}
            >
              <span aria-hidden="true" className="settings-chevron">{collapsed ? '▴' : '▾'}</span>
              <span>{collapsed ? t('settings.expand') : t('settings.collapse')}</span>
            </button>
          ) : null}
          <button type="button" className="icon-btn" data-close-settings aria-label={t('settings.close')} onClick={onClose}>
            <span aria-hidden="true">×</span>
          </button>
        </div>
        <div id="settings-body" className="settings-body" data-testid="settings-body" data-collapsed={peek ? '' : undefined}>
        {colorGroup ? (
          <section aria-labelledby="colors-title">
            <h3 id="colors-title">{t('settings.colors.title')}</h3>
            {colorsLocked ? <p className="warn" role="status" data-testid="colors-locked">{t('colors.lockedNote')}</p> : null}
            {rows.map((r) => (
              <div key={r.which} className="color-row">
                <h4 id={`color-${r.which}`} className="color-row-title">{r.label}</h4>
                <ColorSwatches
                  which={r.which} labelId={`color-${r.which}`} value={r.which === 'gk' ? colors.gk : colors[r.which]} taken={r.taken}
                  themeGk={themeGk} locked={colorsLocked} onPick={(hex) => board?.onColor(r.which, hex)} onBlocked={(why) => board?.onColorBlocked(why)}
                />
                <ul className="color-warnings" data-testid={`warnings-${r.which}`}>
                  {warningLines(r.which).map((line) => <li key={line}>{line}</li>)}
                </ul>
              </div>
            ))}
            <p className="note ball-line" role="status" data-testid="ball-line">
              {t('settings.ball.line', { color: t(`ball.${ball.id}` as MessageKey) })}
              {shift ? <span data-testid="ball-shift"> {t('colors.ballShift', { from: t(`ball.${shift.from}` as MessageKey), to: t(`ball.${shift.to}` as MessageKey) })}</span> : null}
            </p>
            <h4 className="ball-check-title">{t('settings.ballCheck.title')}</h4>
            <BallCheck colors={colors} />
          </section>
        ) : null}
        {groups.labels ? (
          <section aria-labelledby="labels-title">
            <h3 id="labels-title">{t('settings.labels.title')}</h3>
            <div role="radiogroup" aria-labelledby="labels-title" className="label-modes">
              {LABEL_MODES.map((m) => (
                <button
                  key={m} type="button" role="radio" data-labels={m} aria-checked={labels === m} tabIndex={labels === m ? 0 : -1}
                  className="btn label-mode" onClick={() => onLabels(m)}
                  onKeyDown={(e) => {
                    const d = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 0;
                    if (!d) return;
                    e.preventDefault();
                    const next = LABEL_MODES[(LABEL_MODES.indexOf(m) + d + LABEL_MODES.length) % LABEL_MODES.length]!;
                    onLabels(next);
                    requestAnimationFrame(() => ref.current?.querySelector<HTMLElement>(`[data-labels="${next}"]`)?.focus());
                  }}
                >
                  {t(`settings.labels.${m}`)}
                </button>
              ))}
            </div>
            <p className="note">{t('settings.labels.note')}</p>
          </section>
        ) : null}
        {groups.theme ? (
          <section aria-labelledby="theme-title">
            <h3 id="theme-title">{__PHASE2__ === 'off' || groups.board ? t('settings.theme.title') : tp('settings.theme.titleViews')}</h3>
            <div role="radiogroup" aria-labelledby="theme-title" className="theme-cards">
              {THEME_KEYS.map((k) => (
                <button
                  key={k} type="button" role="radio" data-theme={k} aria-checked={theme === k}
                  tabIndex={theme === k ? 0 : -1} className="theme-card" onClick={() => onTheme(k)}
                  onKeyDown={(e) => radioKey(e, k)}
                >
                  <span className="swatch" style={{ background: THEMES[k].court, borderColor: THEMES[k].key_ }} aria-hidden="true">
                    <span style={{ background: THEMES[k].key_ }} />
                  </span>
                  <span>{t(`theme.${k}`)}</span>
                  {theme === k ? <span className="check" aria-hidden="true">✓</span> : null}
                </button>
              ))}
            </div>
            <p className="note" role="status">{__PHASE2__ === 'off' || groups.board ? t('settings.theme.note') : tp('settings.theme.noteViews')}</p>
          </section>
        ) : null}
        {groups.board ? (
          <section aria-labelledby="style-title">
            <h3 id="style-title">{t('settings.style.title')}</h3>
            <div role="radiogroup" aria-labelledby="style-title" className="label-modes">
              {PIECE_STYLES.map((k) => (
                <button key={k} type="button" role="radio" data-style={k} aria-checked={pieceStyle === k} aria-describedby="style-note" className="btn label-mode">
                  {t(`settings.style.${k}`)}
                </button>
              ))}
            </div>
            <p className="note" id="style-note">{t('settings.style.note')}</p>
          </section>
        ) : null}
        <section aria-labelledby="language-title">
          <h3 id="language-title">{t('settings.language.title')}</h3>
          <div role="radiogroup" aria-labelledby="language-title" className="label-modes">
            {LOCALES.map((l) => (
              <button
                key={l} type="button" role="radio" data-language={l} lang={l} aria-checked={language === l} tabIndex={language === l ? 0 : -1}
                className="btn label-mode" onClick={() => pickLanguage(l)}
                onKeyDown={(e) => {
                  const d = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 0;
                  if (!d) return;
                  e.preventDefault();
                  const next = LOCALES[(LOCALES.indexOf(l) + d + LOCALES.length) % LOCALES.length]!;
                  pickLanguage(next);
                  requestAnimationFrame(() => ref.current?.querySelector<HTMLElement>(`[data-language="${next}"]`)?.focus());
                }}
              >
                {t(`language.${l}`)}
              </button>
            ))}
          </div>
          <p className="note" role="status" data-testid="language-note">{langFailed ? t('settings.language.failed') : UNREVIEWED.includes(language) ? t('settings.language.unreviewed') : ''}</p>
          <p className="note">{t('settings.language.note')}</p>
        </section>
        {groups.board ? (
          <section aria-labelledby="device-title">
            <h3 id="device-title">{t('settings.device.title')}</h3>
            <p className="note" data-testid="device-note">{t('settings.device.note')}</p>
          </section>
        ) : null}
        {/* A plain anchor to a static page of the account code, opened in a new tab so the board and a recording in progress stay as they are. The `off` build has no such page: no link there. */}
        {groups.board && __PHASE2__ !== 'off' ? (
          <p className="note">
            <a href="/privacy" className="settings-link" target="_blank" rel="noopener" data-testid="settings-privacy">{t('settings.privacy')}</a>
          </p>
        ) : null}
        </div>
      </div>
    </>
  );
}
