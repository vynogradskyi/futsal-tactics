import { memo, type CSSProperties, type ReactElement } from 'react';
import { config } from '@/core/config';
import type { Item, PieceNode } from '../scene/types';
import { FONT_STACK } from '../tokens';


function styleAttrs(it: { fill?: string; stroke?: string; width?: number; dash?: readonly number[]; opacity?: number }) {
  return {
    fill: it.fill ?? 'none',
    stroke: it.stroke ?? 'none',
    strokeWidth: it.width,
    strokeDasharray: it.dash?.join(' '),
    opacity: it.opacity,
  };
}

export function itemToSvg(it: Item, key: number): ReactElement {
  switch (it.t) {
    case 'rect':
      return <rect key={key} x={it.x} y={it.y} width={it.w} height={it.h} rx={3} {...styleAttrs(it)} />;
    case 'circle':
      return <circle key={key} cx={it.cx} cy={it.cy} r={it.r} {...styleAttrs(it)} />;
    case 'poly': {
      const pts: string[] = [];
      for (let i = 0; i < it.pts.length; i += 2) pts.push(`${round(it.pts[i]!)},${round(it.pts[i + 1]!)}`);
      return it.closed ? (
        <polygon key={key} points={pts.join(' ')} strokeLinejoin="round" {...styleAttrs(it)} />
      ) : (
        <polyline key={key} points={pts.join(' ')} strokeLinejoin="round" strokeLinecap="round" {...styleAttrs(it)} />
      );
    }
    case 'text':
      return (
        <text
          key={key} x={it.x} y={it.y} textAnchor="middle" dominantBaseline="central" fill={it.fill}
          {...(it.maxWidth !== undefined ? { textLength: it.maxWidth, lengthAdjust: 'spacingAndGlyphs' as const } : {})}
          style={{ font: `${it.weight} ${it.size}px ${FONT_STACK}`, fontVariantNumeric: 'tabular-nums', letterSpacing: '-0.02em', unicodeBidi: 'plaintext' } as CSSProperties}
        >
          {it.text}
        </text>
      );
  }
}

const round = (n: number): number => Math.round(n * config.svg.pxPrecision) / config.svg.pxPrecision;

/** The static court layer: re-rendered only when the scene's court items change. */
export const CourtSvg = memo(function CourtSvg({ items }: { items: readonly Item[] }) {
  return <g aria-hidden="true">{items.map(itemToSvg)}</g>;
});

/** The inside of one piece (design space, scaled by the parent group). */
export const PieceBody = memo(function PieceBody({ items }: { items: readonly Item[] }) {
  return <g>{items.map(itemToSvg)}</g>;
});

export function pieceTransform(p: Pick<PieceNode, 'x' | 'y' | 'scale'>): string {
  return `translate(${round(p.x)} ${round(p.y)}) scale(${Math.round(p.scale * config.svg.scalePrecision) / config.svg.scalePrecision})`;
}
