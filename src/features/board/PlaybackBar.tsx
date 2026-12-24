import type { ReactNode } from 'react';
import { config } from '@/core/config';
import type { Step } from '@/core/recording';
import { stepIndexAt } from '@/core/timeline';
import { decimal1, t } from '@/i18n';
import type { PieceInfo } from '@/core/types';
import { stepName } from './stepTitle';
import type { Playback } from './usePlayback';

interface Props {
  readonly playback: Playback;
  readonly steps: readonly Step[];
  readonly pieces: readonly PieceInfo[];
  /** Absent where playback is the page itself (a saved tactic): there is nothing to close. */
  readonly onClose?: () => void;
  readonly extra?: ReactNode;
}

export function PlaybackBar({ playback: pb, steps, pieces, onClose, extra }: Props) {
  const secs = (ms: number) => decimal1(ms / 1000);
  // The caption names the step the timeline is in (STORY-033): the opening hold is the start position.
  const index = stepIndexAt(pb.t, steps.length);
  const step = steps[index];
  return (
    <div className="playback" role="group" aria-label={t('play.controls')}>
      <div className="caption" data-testid="play-caption" tabIndex={0} role="region" aria-label={t('play.caption')} aria-live={pb.playing ? 'off' : 'polite'}>
        <p className="caption-title" data-testid="play-caption-title">
          {step ? stepName(step, index, pieces) : t('step.initial')}
        </p>
        {step && step.description !== '' ? <p className="caption-text" data-testid="play-caption-text" dir="auto">{step.description}</p> : null}
      </div>
      <button type="button" className="btn" onClick={() => pb.jump(-1)} aria-label={t('play.previous')}>⏮</button>
      {pb.stepMode ? (
        <button type="button" className="btn primary" onClick={pb.startAuto} data-testid="play-toggle">{t('play.auto')}</button>
      ) : (
        <button type="button" className="btn primary" onClick={pb.toggle} data-testid="play-toggle" aria-label={pb.playing ? t('play.pause') : t('play.play')}>
          {pb.playing ? '⏸' : '▶'}
        </button>
      )}
      <button type="button" className="btn" onClick={() => pb.jump(1)} aria-label={t('play.next')}>⏭</button>
      <input
        type="range" min={0} max={pb.total} step={config.playback.scrubStepMs} value={Math.round(pb.t)} aria-label={t('play.position')}
        aria-valuetext={t('play.time', { current: secs(pb.t), total: secs(pb.total) })}
        onChange={(e) => pb.seek(Number(e.target.value))}
      />
      {pb.stepMode ? <span className="time" role="status">{t('play.stepMode')}</span> : null}
      <span className="time" aria-hidden="true">{secs(pb.t)} / {secs(pb.total)}</span>
      {extra}
      {onClose ? <button type="button" className="btn" onClick={onClose} data-testid="play-close">{t('play.close')}</button> : null}
    </div>
  );
}
