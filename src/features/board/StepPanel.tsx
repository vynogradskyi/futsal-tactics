import { useEffect, useRef, type KeyboardEvent as ReactKeyboardEvent } from 'react';
import { config } from '@/core/config';
import type { Step } from '@/core/recording';
import { graphemeCount, truncateGraphemes } from '@/core/text';
import type { PieceInfo } from '@/core/types';
import { t } from '@/i18n';
import { effectiveTitle, stepName } from './stepTitle';

interface Props {
  readonly steps: readonly Step[];
  /** Piece names for the generated titles. */
  readonly pieces: readonly PieceInfo[];
  readonly active: number;
  readonly editable: boolean;
  readonly onSelect: (index: number) => void;
  readonly onText: (index: number, v: { title?: string; description?: string; autoTitle?: true }) => void;
  readonly onMerge: (index: number) => void;
  readonly onSplit: (index: number) => void;
  /** Phone bottom sheet (STORY-133): expanded or at its peek. Other layouts ignore it. */
  readonly sheetOpen: boolean;
  readonly onSheet: (open: boolean) => void;
}

/**
 * A hardware keyboard in a step field: Enter confirms the title and Ctrl or Cmd with Enter confirms the description (a plain Enter there
 * is a line break); Escape puts back what the field held when it got focus. Confirming leaves the field, which closes the on-screen keyboard.
 */
function editKeys(initial: { current: string }, restore: (v: string) => void, onFocusExtra?: () => void) {
  return {
    onFocus: (e: { currentTarget: { value: string } }) => {
      initial.current = e.currentTarget.value;
      onFocusExtra?.();
    },
    onKeyDown: (e: ReactKeyboardEvent<HTMLInputElement | HTMLTextAreaElement>) => {
      const multiline = e.currentTarget instanceof HTMLTextAreaElement;
      if (e.key === 'Escape') {
        e.stopPropagation();
        restore(initial.current);
        e.currentTarget.blur();
      } else if (e.key === 'Enter' && (!multiline || e.ctrlKey || e.metaKey)) {
        e.preventDefault();
        e.currentTarget.blur();
      }
    },
  };
}

/**
 * A merge or a split moves the active step, and the button that was pressed is then often disabled (the merged step is the first one,
 * a split part has a single action). A control that is disabled or gone cannot keep the focus, so it goes to the active step row:
 * a keyboard or screen-reader user stays inside the step list instead of falling back to the top of the page.
 */
export function focusActiveStepRow(root: ParentNode | null): void {
  requestAnimationFrame(() => {
    const el = document.activeElement as HTMLElement | null;
    const lost = !el || el === document.body || (el as HTMLButtonElement).disabled === true || !el.isConnected;
    if (lost) root?.querySelector<HTMLElement>('.step-row[aria-current="step"]')?.focus();
  });
}

/** Step list (STORY-023) with title and description editing (STORY-028), merge and split (STORY-025, 026). */
export function StepPanel({ steps, pieces, active, editable, onSelect, onText, onMerge, onSplit, sheetOpen, onSheet }: Props) {
  const cur = steps[active];
  const curTitle = cur ? effectiveTitle(cur, pieces) : '';
  const ref = useRef<HTMLElement>(null);
  const initialTitle = useRef('');
  /** The title field held the generated title when it got focus: Escape gives it back to the generator instead of typing it in. */
  const titleWasAuto = useRef(false);
  const initialDescription = useRef('');
  // Escape collapses the phone sheet wherever focus is (a tap on a button does not focus it in Safari); a modal dialog takes Escape first.
  useEffect(() => {
    if (!sheetOpen) return;
    const onKey = (e: KeyboardEvent) => {
      const handle = ref.current?.querySelector('.sheet-handle');
      if (e.key !== 'Escape' || !handle || getComputedStyle(handle).display === 'none' || document.querySelector('[aria-modal="true"]')) return;
      onSheet(false);
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [sheetOpen, onSheet]);
  return (
    <section ref={ref} className="steps" aria-labelledby="steps-title" data-sheet={sheetOpen ? 'expanded' : 'peek'} data-testid="step-panel">
      <h2 id="steps-title" tabIndex={-1}>{t('steps.title')}</h2>
      <button type="button" className="btn sheet-handle" aria-expanded={sheetOpen} aria-controls="step-body" onClick={() => onSheet(!sheetOpen)} data-testid="sheet-handle">
        <span className="grip" aria-hidden="true" />
        {sheetOpen ? t('steps.collapse') : t('steps.expand')}
      </button>
      <div id="step-body" className="step-body">
      <ol className="step-list" data-testid="step-list">
        <li data-active={active === -1 ? '' : undefined}>
          <button type="button" className="step-row" aria-current={active === -1 ? 'step' : undefined} onClick={() => onSelect(-1)}>
            <span className="step-no" aria-hidden="true">0</span>
            <span className="step-name">{t('step.initial')}</span>
          </button>
        </li>
        {steps.map((s, i) => (
          <li key={i} data-active={active === i ? '' : undefined}>
            <button type="button" className="step-row" aria-current={active === i ? 'step' : undefined} onClick={() => onSelect(i)}>
              <span className="step-no" aria-hidden="true">{i + 1}</span>
              <span className="step-name">{stepName(s, i, pieces)}</span>
              <span className="step-meta">{t('step.moves', { count: s.actions.length })}</span>
            </button>
          </li>
        ))}
      </ol>
      {cur && editable ? (
        <div className="step-editor">
          <label>
            <span>{t('step.titleLabel')}</span>
            <input
              type="text" value={curTitle} data-testid="step-title" dir="auto"
              {...editKeys(initialTitle, (v) => onText(active, titleWasAuto.current ? { autoTitle: true } : { title: v }), () => void (titleWasAuto.current = cur.autoTitle === true))}
              onChange={(e) => onText(active, { title: truncateGraphemes(e.target.value, config.recording.titleMax) })}
            />
            <small>{t('step.counter', { used: graphemeCount(curTitle), max: config.recording.titleMax })}</small>
          </label>
          <label>
            <span>{t('step.descriptionLabel')}</span>
            <textarea
              rows={3} value={cur.description} dir="auto" data-testid="step-description" {...editKeys(initialDescription, (v) => onText(active, { description: v }))}
              onChange={(e) => onText(active, { description: truncateGraphemes(e.target.value, config.recording.descriptionMax) })}
            />
            <small>{t('step.counter', { used: graphemeCount(cur.description), max: config.recording.descriptionMax })}</small>
          </label>
          <div className="row">
            <button type="button" className="btn" disabled={active < 1} onClick={() => { onMerge(active); focusActiveStepRow(ref.current); }}>{t('step.merge')}</button>
            <button type="button" className="btn" disabled={cur.actions.length < 2} onClick={() => { onSplit(active); focusActiveStepRow(ref.current); }}>{t('step.split')}</button>
          </div>
        </div>
      ) : null}
      {steps.length === 0 ? <p className="note" data-testid="steps-empty">{t('steps.empty')}</p> : null}
      </div>
    </section>
  );
}
