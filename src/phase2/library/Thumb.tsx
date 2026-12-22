import { useMemo } from 'react';
import type { TacticPreview } from '@/core/ports';
import { colorsOf, layoutOf, piecesOf } from '@/core/teams';
import type { ThemeKey } from '@/core/types';
import { createViewport } from '@/core/viewport';
import { t } from '@/i18n';
import { buildCourt, buildPieces } from '@/render/scene/buildScene';
import { CourtSvg, PieceBody, pieceTransform } from '@/render/svg/SceneSvg';
import { THEMES } from '@/render/tokens';

/** Drawn at board size and scaled down by the browser, so the pieces keep the board's proportions (the piece size has a floor in pixels). */
const W = 960;
const H = 540;

/**
 * The first position of a tactic, drawn by the shared scene builder and SVG painter in the VIEWER's theme (AC-S058-1). Static: no
 * handlers, no focus; the card around it is the control. Without a `label` the drawing is decorative (hidden from assistive technology): a card
 * link already has the tactic's name and must not say it twice.
 */
export function Thumb({ content, theme, label }: { readonly content: TacticPreview; readonly theme: ThemeKey; readonly label?: string }) {
  const vp = useMemo(() => createViewport({ view: content.courtType, areaWidth: W, areaHeight: H }), [content.courtType]);
  const court = useMemo(() => buildCourt(vp, theme), [vp, theme]);
  const nodes = useMemo(
    () => buildPieces({ viewport: vp, theme, layout: layoutOf(content), pieces: piecesOf(content), colors: colorsOf(content), labels: 'none', gkBadge: t('piece.badge.gk') }),
    [vp, theme, content],
  );
  return (
    <svg className="p2-thumb" viewBox={`0 0 ${vp.width} ${vp.height}`} width="100%" {...(label ? { role: 'img', 'aria-label': label } : { 'aria-hidden': true })} data-testid="thumb" data-view={content.courtType}>
      <rect width={vp.width} height={vp.height} fill={THEMES[theme].margin} />
      <CourtSvg items={court} />
      {nodes.map((n) => (
        <g key={n.id} transform={pieceTransform(n)} aria-hidden="true">
          <PieceBody items={n.items} />
        </g>
      ))}
    </svg>
  );
}
