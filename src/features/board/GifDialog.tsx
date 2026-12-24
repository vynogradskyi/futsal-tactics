import { useEffect, useRef, useState } from 'react';
import { config } from '@/core/config';
import { exportGif, GifCancelled, GifTooBig, milestone, type GifJob } from '@/gif';
import { decimal1, t } from '@/i18n';
import { focusBack } from './focusBack';

type State =
  | { readonly kind: 'working'; readonly done: number; readonly total: number }
  | { readonly kind: 'done'; readonly url: string; readonly blob: Blob }
  | { readonly kind: 'failed'; readonly reason: 'tooBig' | 'error' };

const mb = (n: number): string => t('gif.size.mb', { value: decimal1(n / (1024 * 1024)) });

interface Props {
  readonly job: GifJob;
  /** Where the focus goes back to: the control that started it, when a question came in between (AC-S037-2). Default: what was focused. */
  readonly returnTo?: HTMLElement | null;
  readonly onClose: () => void;
}

/** Progress, Cancel, result and Download for one GIF export (STORY-036, 037). */
export function GifDialog({ job, returnTo, onClose }: Props) {
  const [state, setState] = useState<State>({ kind: 'working', done: 0, total: 1 });
  const [attempt, setAttempt] = useState(0);
  const [shareFailed, setShareFailed] = useState(false);
  const cancelRef = useRef<() => void>(() => undefined);
  const dialogRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let url: string | null = null;
    let alive = true;
    setState({ kind: 'working', done: 0, total: 1 });
    const job$ = exportGif(job, (done, total) => alive && setState({ kind: 'working', done, total }));
    cancelRef.current = job$.cancel;
    job$.result
      .then((blob) => {
        if (!alive) return;
        url = URL.createObjectURL(blob);
        setState({ kind: 'done', url, blob });
      })
      .catch((e: unknown) => {
        if (!alive || e instanceof GifCancelled) return;
        setState({ kind: 'failed', reason: e instanceof GifTooBig ? 'tooBig' : 'error' });
      });
    return () => {
      alive = false;
      job$.cancel();
      if (url) URL.revokeObjectURL(url);
    };
  }, [job, attempt]);

  useEffect(() => {
    const prev = returnTo ?? (document.activeElement as HTMLElement | null);
    return () => focusBack(prev); // the trigger, captured once when the dialog opens
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => {
    dialogRef.current?.querySelector<HTMLElement>('button, a')?.focus();
  }, [state.kind]);

  const close = () => {
    cancelRef.current();
    onClose();
  };
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') close();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
    // close only touches refs and the stable onClose
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const canShare = (blob: Blob): boolean => {
    const file = new File([blob], t('gif.fileName'), { type: 'image/gif' });
    return typeof navigator.canShare === 'function' && navigator.canShare({ files: [file] });
  };
  const share = async (blob: Blob) => {
    try {
      await navigator.share({ files: [new File([blob], t('gif.fileName'), { type: 'image/gif' })] });
      setShareFailed(false);
    } catch (e) {
      // Closing the share sheet is not an error; anything else (no permission, no file support) is said, and Save stays.
      if (!(e instanceof DOMException && e.name === 'AbortError')) setShareFailed(true);
    }
  };

  // One live region, whose text changes only at coarse milestones, so a screen reader hears a handful of messages, not one per frame.
  const announcement =
    state.kind === 'working' ? t('gif.announce', { percent: milestone(state.done, state.total) })
      : state.kind === 'done' ? t('gif.ready', { size: mb(state.blob.size) }) : '';

  return (
    <>
      <div className="scrim" />
      <div ref={dialogRef} className="settings gif-dialog" role="dialog" aria-modal="true" aria-labelledby="gif-title" data-testid="gif-dialog">
        <p className="sr-only" role="status" data-testid="gif-announce">{announcement}</p>
        {state.kind === 'working' ? (
          <>
            <h2 id="gif-title">{t('gif.creating')}</h2>
            <progress max={state.total} value={state.done} aria-label={t('gif.creating')} />
            <p aria-hidden="true">{t('gif.progress', { done: state.done, total: state.total })}</p>
            <p className="note">{t('gif.keepOpen')}</p>
            <div className="row-end">
              <button type="button" className="btn" onClick={close} data-testid="gif-cancel">{t('gif.cancel')}</button>
            </div>
          </>
        ) : null}
        {state.kind === 'done' ? (
          <>
            <h2 id="gif-title">{t('gif.ready', { size: mb(state.blob.size) })}</h2>
            <img className="gif-preview" src={state.url} alt={t('gif.preview')} width={config.gif.width / 2} />
            {shareFailed ? <p className="note" role="alert" data-testid="gif-share-failed">{t('gif.shareFailed')}</p> : null}
            <div className="row-end">
              {canShare(state.blob) ? <button type="button" className="btn" onClick={() => void share(state.blob)}>{t('gif.share')}</button> : null}
              <button type="button" className="btn" onClick={close}>{t('gif.close')}</button>
              <a className="btn primary" href={state.url} download={t('gif.fileName')} data-testid="gif-save">{t('gif.save')}</a>
            </div>
          </>
        ) : null}
        {state.kind === 'failed' ? (
          <>
            <h2 id="gif-title">{t('gif.creating')}</h2>
            <p role="alert">{state.reason === 'tooBig' ? t('gif.tooBig', { max: mb(config.gif.hardCapBytes) }) : t('gif.failed')}</p>
            <div className="row-end">
              <button type="button" className="btn" onClick={close}>{t('gif.close')}</button>
              <button type="button" className="btn primary" onClick={() => setAttempt((a) => a + 1)}>{t('gif.retry')}</button>
            </div>
          </>
        ) : null}
      </div>
    </>
  );
}
