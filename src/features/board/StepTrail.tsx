import { useMemo } from 'react';
import { config } from '@/core/config';
import type { Action } from '@/core/recording';
import type { LabelMode, Layout, PieceId, PieceInfo, ThemeKey } from '@/core/types';
import type { LookColors } from '@/core/palette';
import type { Viewport } from '@/core/viewport';
import { t } from '@/i18n';
import { buildPieces } from '@/render/scene/buildScene';
import { drawnLayout } from '@/render/scene/possession';
import { PieceBody, pieceTransform } from '@/render/svg/SceneSvg';
import { TOKENS } from '@/render/tokens';

export interface Trail {
  /** Where every piece stood before the active step. */
  readonly before: Layout;
  /** Where every piece stands after it: a pass ends touching the receiver there. */
  readonly after: Layout;
  /** The actions of the active step: up to 11, all drawn at once. */
  readonly actions: readonly Action[];
}

interface Props {
  readonly trail: Trail;
  readonly viewport: Viewport;
  readonly theme: ThemeKey;
  readonly pieces?: readonly PieceInfo[];
  readonly labels?: LabelMode;
  readonly colors?: LookColors;
}

/**
 * The active step on the court (AC-S032-4, DS 7.4): for every action a faded ghost of the piece where it started, a dashed path to where it
 * ended and an arrowhead. Drawn under the pieces, never takes a pointer event, and says nothing to a screen reader (the step list names the move).
 */
export function StepTrail({ trail, viewport: vp, theme, pieces, labels, colors }: Props) {
  const ids = useMemo(() => new Set<PieceId>(trail.actions.map((a) => a.pieceId)), [trail.actions]);
  const ghosts = useMemo(
    () =>
      buildPieces({
        viewport: vp, theme, layout: trail.before, selected: null, gkBadge: t('piece.badge.gk'),
        ...(pieces ? { pieces } : {}), ...(labels ? { labels } : {}), ...(colors ? { colors } : {}),
      }).filter((n) => ids.has(n.id)),
    [vp, theme, trail.before, ids, pieces, labels, colors],
  );
  const c = config.trail;
  return (
    <g className="step-trail" aria-hidden="true" pointerEvents="none" data-testid="step-trail">
      {ghosts.map((n) => (
        <g key={n.id} data-testid="step-ghost" data-piece-ghost={n.id} opacity={c.ghostOpacity} transform={pieceTransform(n)}>
          <PieceBody items={n.items} />
        </g>
      ))}
      {trail.actions.map((a) => {
        const node = ghosts.find((n) => n.id === a.pieceId);
        if (!node) return null;
        const from = { x: node.x, y: node.y };
        const to = vp.toScreen(drawnLayout(vp, trail.after, pieces)[a.pieceId]);
        const len = Math.hypot(to.x - from.x, to.y - from.y);
        if (len === 0) return null;
        const ux = (to.x - from.x) / len;
        const uy = (to.y - from.y) / len;
        const r = (config.piece.baseDiameter / 2) * node.scale + c.arrowGap; // the arrow stops at the edge of the piece it points at
        const tip = { x: to.x - ux * r, y: to.y - uy * r };
        const tipLen = Math.hypot(tip.x - from.x, tip.y - from.y);
        const show = tipLen > c.arrowLength && (tip.x - from.x) * ux + (tip.y - from.y) * uy > 0;
        if (!show) return null;
        const base = { x: tip.x - ux * c.arrowLength, y: tip.y - uy * c.arrowLength };
        const head = `${tip.x},${tip.y} ${base.x - uy * c.arrowHalfWidth},${base.y + ux * c.arrowHalfWidth} ${base.x + uy * c.arrowHalfWidth},${base.y - ux * c.arrowHalfWidth}`;
        const dash = c.dash.join(' ');
        return (
          <g key={a.pieceId} data-testid="step-path" data-piece-path={a.pieceId}>
            <line x1={from.x} y1={from.y} x2={base.x} y2={base.y} stroke={TOKENS.ink} strokeOpacity={0.7} strokeWidth={c.lineWidth + c.outlineExtra} strokeLinecap="round" strokeDasharray={dash} />
            <line x1={from.x} y1={from.y} x2={base.x} y2={base.y} stroke="#FFFFFF" strokeWidth={c.lineWidth} strokeLinecap="round" strokeDasharray={dash} />
            <polygon data-testid="step-arrow" points={head} fill="#FFFFFF" stroke={TOKENS.ink} strokeOpacity={0.7} strokeWidth={c.outlineExtra / 2} strokeLinejoin="round" />
          </g>
        );
      })}
    </g>
  );
}
