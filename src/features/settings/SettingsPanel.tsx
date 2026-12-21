import { useEffect, useRef, type KeyboardEvent } from 'react';
import { deriveBall, type LookColors } from '@/core/palette';
import type { LabelMode, ThemeKey } from '@/core/types';
import { t, type MessageKey } from '@/i18n';
import { BallCheck } from './BallCheck';
import { THEME_KEYS, THEMES } from '@/render/tokens';

interface Props {
  readonly theme: ThemeKey;
  readonly onTheme: (k: ThemeKey) => void;
  readonly colors: LookColors;
  readonly labels: LabelMode;
  readonly onLabels: (m: LabelMode) => void;
  readonly onClose: () => void;
}

const LABEL_MODES: readonly LabelMode[] = ['numbers', 'numbersNames', 'none'];

/** Settings: labels and the board theme (the one place to choose it, decision 12, STORY-013/017/009). */
export function SettingsPanel({ theme, onTheme, colors, labels, onLabels, onClose }: Props) {
  const ball = deriveBall(colors);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const prev = document.activeElement as HTMLElement | null;
    ref.current?.querySelector<HTMLElement>('[data-close-settings]')?.focus();
    return () => prev?.focus();
  }, []);

  // Esc closes wherever focus is (clicking dialog text moves focus to the body).
  useEffect(() => {
    const onDocKey = (e: globalThis.KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onDocKey);
    return () => document.removeEventListener('keydown', onDocKey);
  }, [onClose]);

  const onKey = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'Tab') {
      // Keep focus inside the dialog: only elements that are really in the tab order.
      const f = Array.from(ref.current?.querySelectorAll<HTMLElement>('button, [tabindex]') ?? []).filter((n) => n.tabIndex >= 0);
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
      <div className="scrim" onClick={onClose} />
      <div ref={ref} className="settings" role="dialog" aria-modal="true" aria-labelledby="settings-title" onKeyDown={onKey}>
        <div className="settings-head">
          <h2 id="settings-title">{t('settings.title')}</h2>
          <button type="button" className="icon-btn" data-close-settings aria-label={t('settings.close')} onClick={onClose}>
            <span aria-hidden="true">×</span>
          </button>
        </div>
        <section aria-labelledby="colors-title">
          <h3 id="colors-title">{t('settings.colors.title')}</h3>
          <p className="note ball-line" role="status" data-testid="ball-line">
            {t('settings.ball.line', { color: t(`ball.${ball.id}` as MessageKey) })}
          </p>
          <h4 className="ball-check-title">{t('settings.ballCheck.title')}</h4>
          <BallCheck colors={colors} />
        </section>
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
        <section aria-labelledby="theme-title">
          <h3 id="theme-title">{t('settings.theme.title')}</h3>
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
          <p className="note" role="status">{t('settings.theme.note')}</p>
        </section>
      </div>
    </>
  );
}
