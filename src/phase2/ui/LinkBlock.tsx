import { useId, useRef, useState } from 'react';
import { tp } from '@/i18n/phase2';

/**
 * A freshly made invitation link (DS 8.11): shown once, in a read-only field that can be selected, with a Copy button that says "Copied"
 * as text. If the browser refuses clipboard access the person is told to copy it by hand. The token is part of the text of the field only.
 */
export function LinkBlock({ url, heading, help, testId }: { readonly url: string; readonly heading: string; readonly help: string; readonly testId: string }) {
  const id = useId();
  const input = useRef<HTMLInputElement>(null);
  const [state, setState] = useState<'idle' | 'copied' | 'failed'>('idle');
  const copy = async (): Promise<void> => {
    try {
      await navigator.clipboard.writeText(url);
      setState('copied');
    } catch {
      input.current?.select();
      setState('failed');
    }
  };
  return (
    <section className="p2-fresh" aria-labelledby={`${id}-h`} data-testid={testId}>
      <h3 id={`${id}-h`}>{heading}</h3>
      <div className="p2-copy">
        <label htmlFor={id} className="sr-only">{tp('team.invite.linkLabel')}</label>
        <input ref={input} id={id} readOnly value={url} onFocus={(e) => e.currentTarget.select()} data-testid={`${testId}-url`} />
        <button type="button" className="btn" onClick={() => void copy()} data-testid={`${testId}-copy`}>{tp('copy.copy')}</button>
      </div>
      <p role="status" data-testid={`${testId}-status`}>{state === 'copied' ? tp('copy.copied') : state === 'failed' ? tp('copy.failed') : ''}</p>
      <p className="note">{help}</p>
    </section>
  );
}
