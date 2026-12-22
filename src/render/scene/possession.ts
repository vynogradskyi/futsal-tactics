import { config } from '@/core/config';
import { PIECES, PIECE_IDS } from '@/core/pieces';
import type { Hold, Layout, PieceId, PieceInfo, Spot } from '@/core/types';
import { pieceDiameter, type Viewport } from '@/core/viewport';
import { BALL_OUTER_RADIUS, GK_OUTER_RADIUS, OUTER_RADIUS } from './pieces';

/**
 * The geometry of possession (docs/02 4.4.1). Pieces are not drawn to scale, so where a held ball stands follows from the
 * drawn sizes of this viewport: it is computed here, never stored.
 */
interface XY {
  readonly x: number;
  readonly y: number;
}

const unit = (vp: Viewport): number => pieceDiameter(Math.min(vp.width, vp.height)) / config.piece.baseDiameter;

/** Radius of a player's visible disc, px. */
export function playerRadius(vp: Viewport, id: PieceId, pieces: readonly PieceInfo[] = PIECES): number {
  return (pieces.find((p) => p.id === id)?.gk ? GK_OUTER_RADIUS : OUTER_RADIUS) * unit(vp);
}

const ballRadius = (vp: Viewport): number => BALL_OUTER_RADIUS * config.piece.ballRatio * unit(vp);

/** Court position of a ball held this way, when the holder stands at `at`. */
function heldPoint(vp: Viewport, at: XY, hold: Hold, gap: number, pieces: readonly PieceInfo[]): XY {
  const rad = (hold.angle * Math.PI) / 180;
  const c = vp.toScreen(at);
  const toward = vp.toScreen({ x: at.x + Math.cos(rad) * 100, y: at.y + Math.sin(rad) * 100 });
  const len = Math.hypot(toward.x - c.x, toward.y - c.y);
  const d = playerRadius(vp, hold.by, pieces) + ballRadius(vp) + gap;
  return vp.toCourt(c.x + ((toward.x - c.x) / len) * d, c.y + ((toward.y - c.y) / len) * d);
}

/** The layout as it is drawn: a held ball becomes a plain position touching its holder. */
export function drawnLayout(vp: Viewport, layout: Layout, pieces: readonly PieceInfo[] = PIECES): Layout {
  const hold = layout.ball.hold;
  return hold ? { ...layout, ball: heldPoint(vp, layout[hold.by], hold, 0, pieces) } : layout;
}

export function releaseGapPx(vp: Viewport): number {
  return Math.max(config.possession.releaseGapPx, vp.moveThreshold());
}

/**
 * Where the ball goes when it is at screen point `ball`: the spot held by the nearest player in reach, or null. `current`
 * keeps its ball up to the wider release gap, so the ball does not flicker at the border. A tie goes to the topmost.
 */
export function snapBall(
  vp: Viewport, layout: Layout, ball: XY, current: PieceId | null,
  pieces: readonly PieceInfo[] = PIECES, order: readonly PieceId[] = PIECE_IDS,
): Spot | null {
  let best: { id: PieceId; gap: number } | null = null;
  for (const id of order) {
    if (id === 'ball') continue;
    const c = vp.toScreen(layout[id]);
    const gap = Math.hypot(ball.x - c.x, ball.y - c.y) - playerRadius(vp, id, pieces) - ballRadius(vp);
    const reach = id === current ? releaseGapPx(vp) : config.possession.attachGapPx;
    if (gap <= reach && (!best || gap <= best.gap)) best = { id, gap };
  }
  if (!best) return null;
  const from = layout[best.id];
  const to = vp.toCourt(ball.x, ball.y);
  const angle = (Math.round((Math.atan2(to.y - from.y, to.x - from.x) * 180) / Math.PI) + 360) % 360;
  const hold: Hold = { by: best.id, angle };
  return { ...heldPoint(vp, from, hold, 0, pieces), hold };
}

/**
 * An arrow key on the ball: `dir` is a screen direction, `step` the key step in px. A held ball is let go just beyond the
 * release gap of its holder; wherever the ball arrives, the usual attach rule applies.
 */
export function keyBall(
  vp: Viewport, layout: Layout, dir: XY, step: number,
  pieces: readonly PieceInfo[] = PIECES, order: readonly PieceId[] = PIECE_IDS,
): Spot {
  const hold = layout.ball.hold;
  let at: XY;
  if (hold) {
    const c = vp.toScreen(layout[hold.by]);
    const d = playerRadius(vp, hold.by, pieces) + ballRadius(vp) + releaseGapPx(vp) + 1;
    at = { x: c.x + dir.x * d, y: c.y + dir.y * d };
  } else {
    const b = vp.toScreen(layout.ball);
    at = { x: b.x + dir.x * step, y: b.y + dir.y * step };
  }
  return snapBall(vp, layout, at, null, pieces, order) ?? vp.toCourt(at.x, at.y);
}
