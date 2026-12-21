import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type KeyboardEvent } from 'react';
import { config } from '@/core/config';
import { graphemeCount, truncateGraphemes } from '@/core/text';
import type { PieceInfo } from '@/core/types';
import { t } from '@/i18n';

interface Props {
  readonly info: PieceInfo;
  /** Spoken name of the piece, for the title. */
  readonly label: string;
  /** Anchor in the board area, px: the piece centre, the radius to clear and the height of the area the popover must stay inside. */
  readonly anchor: { readonly x: number; readonly y: number; readonly r: number; readonly areaHeight: number };
  /** Labels are locked while a recording exists (AC-S009-6). */
  readonly locked: boolean;
  /** Opened from the keyboard: focus goes into the field; a tap leaves the keyboard closed on a phone. */
  readonly focusField: boolean;
  readonly onCommit: (v: { number: string; name: string }) => void;
  readonly onGoalkeeper: () => void;
  readonly onClose: () => void;
}

/**
 * Quick editor of one piece (DS 6.6, STORY-009): number (up to 3 characters), optional short name (up to 12) and the
 * goalkeeper toggle. Text is edited as a draft: Enter or Done confirms, Escape cancels. Length is counted in grapheme
 * clusters and over-limit input is cut with a message, never accepted silently.
 */
export function PiecePopover({ info, label, anchor, locked, focusField, onCommit, onGoalkeeper, onClose }: Props) {
  const [number, setNumber] = useState(info.number);
  const [name, setName] = useState(info.name);
  const [cut, setCut] = useState<'number' | 'name' | null>(null);
  const numberRef = useRef<HTMLInputElement>(null);
  const boxRef = useRef<HTMLDivElement>(null);
  const [top, setTop] = useState<number | null>(null);
  const { pieceNumberMax, pieceNameMax } = config.text;

  // Above the piece when it fits, else under it, always inside the board area: measured, not guessed.
  useLayoutEffect(() => {
    const h = boxRef.current?.offsetHeight ?? 0;
    const above = anchor.y - anchor.r - h;
    setTop(above >= 0 ? above : Math.max(0, Math.min(anchor.y + anchor.r, anchor.areaHeight - h)));
  }, [anchor.x, anchor.y, anchor.r, anchor.areaHeight, locked, cut]);

  const placed = top !== null; // a hidden box cannot take focus
  useEffect(() => {
    if (focusField && placed) numberRef.current?.focus();
  }, [focusField, placed]);

  const edit = (which: 'number' | 'name', raw: string) => {
    const max = which === 'number' ? pieceNumberMax : pieceNameMax;
    const next = truncateGraphemes(raw, max);
    setCut(next !== raw ? which : null);
    (which === 'number' ? setNumber : setName)(next);
  };
  const confirm = () => {
    if (!locked) onCommit({ number, name });
    onClose();
  };
  const onKey = (e: KeyboardEvent<HTMLElement>) => {
    if (e.key === 'Escape') {
      e.stopPropagation();
      onClose();
    } else if (e.key === 'Enter' && (e.target as HTMLElement).tagName === 'INPUT') {
      e.preventDefault();
      confirm();
    }
  };

  const row = (which: 'number' | 'name', value: string, max: number) => (
    <label className="pop-field">
      <span>{t(which === 'number' ? 'label.number' : 'label.name')}</span>
      <input
        ref={which === 'number' ? numberRef : undefined} type="text" value={value} disabled={locked} autoComplete="off" autoCorrect="off"
        inputMode={which === 'number' ? 'text' : undefined} data-testid={`piece-${which}`} aria-describedby={`pop-${which}-count`}
        dir="auto" onChange={(e) => edit(which, e.target.value)}
      />
      <small id={`pop-${which}-count`}>
        {t('label.counter', { used: graphemeCount(value), max })}
        {cut === which ? <span role="status"> {t('label.limit', { max })}</span> : null}
      </small>
    </label>
  );

  return (
    <div
      ref={boxRef} className="piece-popover" role="dialog" aria-label={t('label.title', { label })} data-testid="piece-popover"
      style={{ '--px': `${Math.round(anchor.x)}px`, '--py': `${Math.round(top ?? 0)}px`, visibility: top === null ? 'hidden' : 'visible' } as CSSProperties}
      onKeyDown={onKey}
    >
      <p className="pop-title">{label}</p>
      {row('number', number, pieceNumberMax)}
      {row('name', name, pieceNameMax)}
      <button
        type="button" className="btn toggle" aria-pressed={info.gk} disabled={locked || info.gk} onClick={onGoalkeeper}
        aria-describedby={info.gk ? 'pop-gk-hint' : undefined} data-testid="piece-gk"
      >
        {t('label.goalkeeper')}
      </button>
      {info.gk ? <p className="note" id="pop-gk-hint">{t('label.goalkeeperHint')}</p> : null}
      {locked ? <p className="note" data-testid="piece-locked">{t('label.lockedNote')}</p> : null}
      <div className="row-end">
        <button type="button" className="btn" onClick={onClose}>{t('label.cancel')}</button>
        <button type="button" className="btn primary" disabled={locked} onClick={confirm} data-testid="piece-done">{t('label.done')}</button>
      </div>
    </div>
  );
}
