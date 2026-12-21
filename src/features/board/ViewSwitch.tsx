import type { KeyboardEvent } from 'react';
import type { ViewKind } from '@/core/types';
import { t } from '@/i18n';

interface Props {
  readonly view: ViewKind;
  /** False while a recording exists: the radios stay visible, announce why and ignore input (DS 3.3). */
  readonly enabled: boolean;
  readonly onChange: (view: ViewKind) => void;
  /** Called when the user presses a disabled control, so the page can explain with a toast. */
  readonly onRefused: () => void;
}

const VIEWS: readonly ViewKind[] = ['full', 'half'];

/** The Full / Half court switch (STORY-006): a radio group with text, not only an icon. */
export function ViewSwitch({ view, enabled, onChange, onRefused }: Props) {
  const choose = (v: ViewKind) => (enabled ? (v !== view ? onChange(v) : undefined) : onRefused());
  const onKey = (e: KeyboardEvent<HTMLButtonElement>) => {
    const delta = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 0;
    if (!delta) return;
    e.preventDefault();
    const next = VIEWS[(VIEWS.indexOf(view) + delta + VIEWS.length) % VIEWS.length]!;
    choose(next);
    if (enabled) requestAnimationFrame(() => document.querySelector<HTMLElement>(`[data-view-radio="${next}"]`)?.focus());
  };
  return (
    <div role="radiogroup" aria-label={t('view.label')} className="view-switch" data-testid="view-switch">
      {VIEWS.map((v) => (
        <button
          key={v} type="button" role="radio" className="btn view-radio" data-view-radio={v} data-testid={`view-${v}`}
          aria-checked={v === view} aria-disabled={!enabled} tabIndex={v === view ? 0 : -1}
          title={enabled ? undefined : t('view.reason')} onClick={() => choose(v)} onKeyDown={onKey}
        >
          {t(`view.${v}`)}
        </button>
      ))}
    </div>
  );
}
