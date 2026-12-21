import { useEffect, useRef, type KeyboardEvent } from 'react';
import { PRESETS, type PresetId } from '@/core/presets';
import type { PresetBlock } from '@/core/session';
import type { LookColors } from '@/core/palette';
import type { ThemeKey } from '@/core/types';
import { t, type MessageKey } from '@/i18n';
import { PresetThumb } from './PresetThumb';

interface Props {
  /** `rail`: persistent, not modal (1024 px and wider). `overlay`: side drawer or bottom sheet, a modal dialog. */
  readonly variant: 'rail' | 'overlay';
  readonly theme: ThemeKey;
  /** Thumbnails use the board's colours, so a colour change shows at once (AC-S014-6). */
  readonly colors: LookColors;
  readonly mirrored: boolean;
  readonly onMirror: (mirrored: boolean) => void;
  /** Every card is disabled with the panel line (a step exists). */
  readonly locked: boolean;
  /** Per card: why it cannot be applied now, or null. */
  readonly blockOf: (id: PresetId) => PresetBlock | null;
  readonly onApply: (id: PresetId) => void;
  /** Close the dialog or collapse the rail. */
  readonly onClose: () => void;
}

const REASON_ID = 'presets-locked-reason';

/** The Positions side menu (STORY-109, DS 8.17 and R36). */
export function PositionsPanel({ variant, theme, colors, mirrored, onMirror, locked, blockOf, onApply, onClose }: Props) {
  const ref = useRef<HTMLElement>(null);
  const overlay = variant === 'overlay';

  // A dialog moves focus to Close when it opens; the owner gives focus back to the Positions button once the page is no longer inert.
  useEffect(() => {
    if (overlay) ref.current?.querySelector<HTMLElement>('[data-close]')?.focus();
  }, [overlay]);

  useEffect(() => {
    if (!overlay) return;
    const onDocKey = (e: globalThis.KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onDocKey);
    return () => document.removeEventListener('keydown', onDocKey);
  }, [overlay, onClose]);

  const onKeyDown = (e: KeyboardEvent<HTMLElement>) => {
    if (!overlay || e.key !== 'Tab') return;
    const f = Array.from(ref.current?.querySelectorAll<HTMLElement>('button')  ?? []).filter((n) => n.tabIndex >= 0);
    const first = f[0];
    const last = f[f.length - 1];
    if (e.shiftKey && document.activeElement === first) {
      e.preventDefault();
      last?.focus();
    } else if (!e.shiftKey && document.activeElement === last) {
      e.preventDefault();
      first?.focus();
    }
  };

  // Left/Right is a radio group: arrows move and select, only the selected radio is in the tab order.
  const radioKey = (e: KeyboardEvent<HTMLButtonElement>) => {
    const delta = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 0;
    if (!delta) return;
    e.preventDefault();
    const next = !mirrored;
    onMirror(next);
    requestAnimationFrame(() => ref.current?.querySelector<HTMLElement>(`[data-mirror="${next ? 'right' : 'left'}"]`)?.focus());
  };

  const body = (
    <>
      <div className="positions-head">
        <h2 id="positions-title">{t('presets.title')}</h2>
        <button type="button" className="icon-btn" data-close aria-label={t(overlay ? 'presets.close' : 'presets.collapse')} onClick={onClose} data-testid="positions-close">
          <span aria-hidden="true">{overlay ? '×' : '‹'}</span>
        </button>
      </div>
      <p className="note positions-intro">{t('presets.intro')}</p>
      {locked ? <p className="warn positions-locked" id={REASON_ID} data-testid="positions-locked">{t('presets.reason.panel')}</p> : null}
      <div className="mirror-row">
        <span id="mirror-label">{t('presets.mirror.label')}</span>
        <div role="radiogroup" aria-labelledby="mirror-label" className="mirror-group">
          {(['left', 'right'] as const).map((side) => {
            const on = (side === 'right') === mirrored;
            return (
              <button
                key={side} type="button" role="radio" data-mirror={side} aria-checked={on} tabIndex={on ? 0 : -1}
                className="btn mirror-radio" onClick={() => onMirror(side === 'right')} onKeyDown={radioKey}
              >
                {t(side === 'left' ? 'presets.mirror.left' : 'presets.mirror.right')}
              </button>
            );
          })}
        </div>
      </div>
      <ul className="preset-grid" data-testid="preset-list">
        {PRESETS.map((p) => {
          const block = locked ? 'afterStep' : blockOf(p.id);
          const key = (suffix: 'name' | 'idea') => `presets.${p.id}.${suffix}` as MessageKey;
          const reasonId = `preset-reason-${p.id}`;
          return (
            <li key={p.id}>
              <button
                type="button" className="preset-card" aria-disabled={block !== null}
                aria-label={t('presets.card', { name: t(key('name')), court: t(p.view === 'half' ? 'presets.court.half' : 'presets.court.full'), idea: t(key('idea')) })}
                aria-describedby={block === 'otherCourt' ? reasonId : block === 'afterStep' ? REASON_ID : undefined}
                data-testid={`preset-${p.id}`} data-court={p.view}
                onClick={() => onApply(p.id)}
              >
                <PresetThumb preset={p} mirrored={mirrored} theme={theme} colors={colors} />
                <span className="preset-name">{t(key('name'))}</span>
                <span className="preset-idea">{t(key('idea'))}</span>
                <span className="preset-pill">{t(p.view === 'half' ? 'presets.court.half' : 'presets.court.full')}</span>
                {block === 'otherCourt' ? <span className="preset-reason" id={reasonId}>{t('presets.reason.otherCourt')}</span> : null}
              </button>
            </li>
          );
        })}
      </ul>
    </>
  );

  return overlay ? (
    <>
      <div className="scrim" onClick={onClose} />
      <section ref={ref} className="positions positions-overlay" id="positions-panel" role="dialog" aria-modal="true" aria-labelledby="positions-title" onKeyDown={onKeyDown} data-testid="positions-panel">
        {body}
      </section>
    </>
  ) : (
    <aside ref={ref} className="positions positions-rail" id="positions-panel" aria-labelledby="positions-title" data-testid="positions-panel">
      {body}
    </aside>
  );
}
