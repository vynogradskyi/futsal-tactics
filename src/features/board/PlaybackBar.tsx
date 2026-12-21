import type { ReactNode } from 'react';
import { config } from '@/core/config';
import { t } from '@/i18n';
import type { Playback } from './usePlayback';

interface Props {
  readonly playback: Playback;
  readonly onClose: () => void;
  readonly extra?: ReactNode;
}

export function PlaybackBar({ playback: pb, onClose, extra }: Props) {
  const secs = (ms: number) => (ms / 1000).toFixed(1);
  return (
    <div className="playback" role="group" aria-label={t('play.position')}>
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
      <button type="button" className="btn" onClick={onClose} data-testid="play-close">{t('play.close')}</button>
    </div>
  );
}
