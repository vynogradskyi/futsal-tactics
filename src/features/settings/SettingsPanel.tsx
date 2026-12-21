import { useEffect, useRef, type KeyboardEvent } from 'react';
import type { ThemeKey } from '@/core/types';
import { t } from '@/i18n';
import { THEME_KEYS, THEMES } from '@/render/tokens';

interface Props {
  readonly theme: ThemeKey;
  readonly onTheme: (k: ThemeKey) => void;
  readonly onClose: () => void;
}

/** Settings shell with the board theme as the single place to choose it (decision 12, STORY-013/017). */
export function SettingsPanel({ theme, onTheme, onClose }: Props) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const prev = document.activeElement as HTMLElement | null;
    ref.current?.querySelector<HTMLElement>('[role="radio"][aria-checked="true"]')?.focus();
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
          <button type="button" className="icon-btn" aria-label={t('settings.close')} onClick={onClose}>
            <span aria-hidden="true">×</span>
          </button>
        </div>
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
