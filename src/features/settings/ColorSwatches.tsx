import { useRef, type KeyboardEvent } from 'react';
import { pieceInfo } from '@/core/pieces';
import { SIDE_PALETTE } from '@/core/palette';
import { t, type MessageKey } from '@/i18n';
import { pieceItems } from '@/render/scene/pieces';
import { PieceBody } from '@/render/svg/SceneSvg';
import { TOKENS } from '@/render/tokens';

type Which = 'side1' | 'side2' | 'gk';

interface Props {
  readonly which: Which;
  readonly labelId: string;
  /** The chosen hex, or null for the goalkeeper's "follow the board" option. */
  readonly value: string | null;
  /** Hex that cannot be picked here (the other side's colour), with the name of that side for the reason. */
  readonly taken: { readonly hex: string; readonly by: string } | null;
  /** Colour of the goalkeeper on the viewed theme, for the "auto" swatch preview. */
  readonly themeGk: string;
  readonly locked: boolean;
  readonly onPick: (hex: string | null) => void;
  /** Called when a blocked swatch is pressed, so the page can explain. */
  readonly onBlocked: (reason: 'taken' | 'locked') => void;
}

const SIZE = 44;
const SCALE = 0.78;

/** One radio row of the palette (DS 2.5): every swatch is a real piece preview, the chosen one carries a check mark, not only a ring. */
export function ColorSwatches({ which, labelId, value, taken, themeGk, locked, onPick, onBlocked }: Props) {
  const ref = useRef<HTMLDivElement>(null);
  const options: { hex: string | null; name: string }[] = [
    ...(which === 'gk' ? [{ hex: null, name: t('color.auto') }] : []),
    ...SIDE_PALETTE.map((c) => ({ hex: c.hex, name: t(`color.${c.id}` as MessageKey) })),
  ];
  const info = pieceInfo(which === 'gk' ? 's1-gk' : which === 'side1' ? 's1-1' : 's2-1');
  const isTaken = (hex: string | null): boolean => taken !== null && hex !== null && hex === taken.hex;

  const pick = (hex: string | null) => {
    if (locked) onBlocked('locked');
    else if (isTaken(hex)) onBlocked('taken');
    else onPick(hex);
  };
  const onKey = (e: KeyboardEvent<HTMLButtonElement>, index: number) => {
    const d = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 0;
    if (!d || locked) return;
    e.preventDefault();
    for (let step = 1; step <= options.length; step++) {
      const j = (index + d * step + options.length * step) % options.length;
      if (isTaken(options[j]!.hex)) continue;
      onPick(options[j]!.hex);
      requestAnimationFrame(() => ref.current?.querySelectorAll<HTMLElement>('[role="radio"]')[j]?.focus());
      return;
    }
  };

  return (
    <div ref={ref} role="radiogroup" aria-labelledby={labelId} className="swatches" data-swatches={which}>
      {options.map((o, i) => {
        const checked = o.hex === value;
        const blocked = isTaken(o.hex);
        const fill = o.hex ?? themeGk;
        const colors = { side1: which === 'side1' ? fill : TOKENS.side1, side2: which === 'side2' ? fill : TOKENS.side2, gk: fill, ball: '#FFFFFF' };
        return (
          <button
            key={o.hex ?? 'auto'} type="button" role="radio" className="swatch-btn" aria-checked={checked} aria-disabled={blocked || locked}
            tabIndex={checked ? 0 : -1} data-hex={o.hex ?? 'auto'}
            aria-label={blocked && taken ? t('colors.usedBy', { color: o.name, side: taken.by }) : o.name}
            title={blocked && taken ? t('colors.usedBy', { color: o.name, side: taken.by }) : locked ? t('colors.locked') : o.name}
            onClick={() => pick(o.hex)} onKeyDown={(e) => onKey(e, i)}
          >
            <svg width={SIZE - 6} height={SIZE - 6} viewBox="-26 -26 52 52" aria-hidden="true" focusable="false">
              <g transform={`scale(${SCALE * 1.15})`}>
                <PieceBody items={pieceItems({ ...info, number: which === 'gk' ? '1' : '7' }, colors, false, t('piece.badge.gk'))} />
              </g>
            </svg>
            {checked ? <span className="swatch-check" aria-hidden="true">✓</span> : null}
            {o.hex === null ? <span className="swatch-auto" aria-hidden="true">{t('color.autoShort')}</span> : null}
          </button>
        );
      })}
    </div>
  );
}
