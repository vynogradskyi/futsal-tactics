import { config } from '@/core/config';
import type { Step } from '@/core/recording';
import { graphemeCount, truncateGraphemes } from '@/core/text';
import { t } from '@/i18n';

interface Props {
  readonly steps: readonly Step[];
  readonly active: number;
  readonly editable: boolean;
  readonly onSelect: (index: number) => void;
  readonly onText: (index: number, v: { title?: string; description?: string }) => void;
  readonly onMerge: (index: number) => void;
  readonly onSplit: (index: number) => void;
}

export const stepName = (s: Step, i: number): string => (s.title !== '' ? s.title : t('step.auto', { n: i + 1 }));

/** Step list (STORY-023) with title and description editing (STORY-028), merge and split (STORY-025, 026). */
export function StepPanel({ steps, active, editable, onSelect, onText, onMerge, onSplit }: Props) {
  const cur = steps[active];
  return (
    <section className="steps" aria-labelledby="steps-title">
      <h2 id="steps-title">{t('steps.title')}</h2>
      <ol className="step-list" data-testid="step-list">
        <li>
          <button type="button" className="step-row" aria-current={active === -1 ? 'step' : undefined} onClick={() => onSelect(-1)}>
            <span className="step-no" aria-hidden="true">0</span>
            <span className="step-name">{t('step.initial')}</span>
          </button>
        </li>
        {steps.map((s, i) => (
          <li key={i}>
            <button type="button" className="step-row" aria-current={active === i ? 'step' : undefined} onClick={() => onSelect(i)}>
              <span className="step-no" aria-hidden="true">{i + 1}</span>
              <span className="step-name">{stepName(s, i)}</span>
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
              type="text" value={cur.title} data-testid="step-title"
              onChange={(e) => onText(active, { title: truncateGraphemes(e.target.value, config.recording.titleMax) })}
            />
            <small>{t('step.counter', { used: graphemeCount(cur.title), max: config.recording.titleMax })}</small>
          </label>
          <label>
            <span>{t('step.descriptionLabel')}</span>
            <textarea
              rows={3} value={cur.description}
              onChange={(e) => onText(active, { description: truncateGraphemes(e.target.value, config.recording.descriptionMax) })}
            />
            <small>{t('step.counter', { used: graphemeCount(cur.description), max: config.recording.descriptionMax })}</small>
          </label>
          <div className="row">
            <button type="button" className="btn" disabled={active < 1} onClick={() => onMerge(active)}>{t('step.merge')}</button>
            <button type="button" className="btn" disabled={cur.actions.length < 2} onClick={() => onSplit(active)}>{t('step.split')}</button>
          </div>
        </div>
      ) : null}
    </section>
  );
}
