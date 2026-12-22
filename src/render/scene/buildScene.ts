import { config } from '@/core/config';
import { courtShapes, type CourtShape } from '@/core/court';
import { DEFAULT_COLORS, deriveBall, type LookColors } from '@/core/palette';
import { PIECES, PIECE_IDS, pieceInfo } from '@/core/pieces';
import type { LabelMode, Layout, PieceId, PieceInfo, Point, ThemeKey } from '@/core/types';
import type { Viewport } from '@/core/viewport';
import { pieceDiameter } from '@/core/viewport';
import { THEMES, TOKENS } from '../tokens';
import { GK_OUTER_RADIUS, OUTER_RADIUS, pieceItems, type PieceColors } from './pieces';
import { drawnLayout } from './possession';
import type { Item, PieceNode, Scene } from './types';

export interface SceneInput {
  readonly viewport: Viewport;
  readonly theme: ThemeKey;
  /** Positions in canonical centimetres (may be float during a drag preview). */
  readonly layout: Readonly<Record<PieceId, { readonly x: number; readonly y: number }>> | Layout;
  /** Side and goalkeeper colours (goalkeeper null = the theme default); the ball colour is derived from them, never passed in. */
  readonly colors?: LookColors;
  readonly selected?: PieceId | null;
  /** Back-to-front order of non-ball pieces; defaults to the canonical order. */
  readonly order?: readonly PieceId[];
  /** Piece identities (numbers, names, goalkeepers); defaults to the standard set. */
  readonly pieces?: readonly PieceInfo[];
  /** What the pieces show; defaults to the shirt number. */
  readonly labels?: LabelMode;
  /** Text of the goalkeeper badge (a UI string, so the caller supplies it from the catalogue). */
  readonly gkBadge: string;
}

const LINE_WIDTH = 2.5;
const KEYLINE_WIDTH = 4.5;

function mapPts(vp: Viewport, pts: readonly Point[]): number[] {
  const out: number[] = [];
  for (const p of pts) {
    const s = vp.toScreen(p);
    out.push(s.x, s.y);
  }
  return out;
}

/** The static court layer. Depends only on viewport and theme, so painters can cache it while pieces move. */
export function buildCourt(vp: Viewport, themeKey: ThemeKey): Item[] {
  const theme = THEMES[themeKey];
  const court: Item[] = [];
  const shapes = courtShapes(vp.view);

  const bySide = (role: CourtShape['role']) => shapes.filter((s) => s.role === role);
  const poly = (s: CourtShape, extra: Partial<Item>): Item => ({ t: 'poly', pts: mapPts(vp, s.pts), closed: s.closed, ...extra }) as Item;

  for (const s of bySide('court-fill')) court.push(poly(s, { fill: theme.court }));
  if (theme.planks) court.push(...plankItems(vp, shapes));
  for (const s of bySide('key-fill')) court.push(poly(s, { fill: theme.key_ }));
  for (const s of bySide('goal')) {
    court.push(poly(s, { fill: theme.line, opacity: 0.55 }), poly(s, { stroke: TOKENS.ringDark, width: 1.5 }));
  }
  const lines = bySide('line');
  if (theme.keyline !== null) for (const s of lines) court.push(poly(s, { stroke: theme.keyline, width: KEYLINE_WIDTH }));
  for (const s of lines) court.push(poly(s, { stroke: theme.line, width: LINE_WIDTH }));
  // Spots are true circles in screen space: the half court is stretched, a round mark must not become an ellipse.
  const markScale = Math.sqrt(vp.sx * vp.sy);
  for (const s of bySide('mark')) {
    if (s.circle) {
      const c = vp.toScreen({ x: s.circle.cx, y: s.circle.cy });
      court.push({ t: 'circle', cx: c.x, cy: c.y, r: s.circle.r * markScale, fill: theme.line });
    } else court.push(poly(s, { fill: theme.line }));
  }
  return court;
}

/** Pure: no DOM, runs in Node and in a Worker. */
export function buildScene(input: SceneInput): Scene {
  const { viewport: vp } = input;
  const theme = THEMES[input.theme];
  return { view: vp.view, width: vp.width, height: vp.height, background: theme.margin, court: buildCourt(vp, input.theme), pieces: buildPieces(input) };
}

/** The piece layer, back to front with the ball last. */
export function buildPieces(input: SceneInput): PieceNode[] {
  const { viewport: vp } = input;
  const theme = THEMES[input.theme];
  const look = input.colors ?? DEFAULT_COLORS;
  const colors: PieceColors = { side1: look.side1, side2: look.side2, gk: look.gk ?? theme.gk, ball: deriveBall(look).hex };
  const infos = new Map((input.pieces ?? PIECES).map((p) => [p.id, p]));
  const order = (input.order ?? PIECE_IDS).filter((id) => id !== 'ball');
  const seen = new Set(order);
  const full: PieceId[] = [...order, ...PIECE_IDS.filter((id) => id !== 'ball' && !seen.has(id)), 'ball'];

  const shortSide = Math.min(vp.width, vp.height);
  const layout = drawnLayout(vp, input.layout as Layout, input.pieces);
  const disc = pieceDiameter(shortSide);
  return full.map((id) => {
    const info = infos.get(id) ?? pieceInfo(id);
    const pos = layout[id];
    const s = vp.toScreen(pos);
    const scale = (disc / config.piece.baseDiameter) * (info.kind === 'ball' ? config.piece.ballRatio : 1);
    const selected = input.selected === id;
    const outer = info.gk ? GK_OUTER_RADIUS : OUTER_RADIUS;
    return {
      id, x: s.x, y: s.y, scale, selected,
      hitRadius: Math.max(config.layout.minHitRadius, outer * scale + config.piece.hitPadding),
      items: pieceItems(info, colors, selected, input.gkBadge, input.labels),
    };
  });
}

/** Wood planks: 1 m wide bands along the long side, with staggered joints. Drawn through the viewport so rotation and stretch apply. */
function plankItems(vp: Viewport, shapes: readonly CourtShape[]): Item[] {
  const fill = shapes.find((s) => s.role === 'court-fill');
  if (!fill) return [];
  const xs = fill.pts.map((p) => p.x);
  const x0 = Math.min(...xs);
  const x1 = Math.max(...xs);
  const out: Item[] = [];
  const band = config.court.plankWidth;
  const rows = config.court.height / band;
  for (let r = 0; r < rows; r++) {
    const y0 = r * band;
    const y1 = y0 + band;
    const quad = [{ x: x0, y: y0 }, { x: x1, y: y0 }, { x: x1, y: y1 }, { x: x0, y: y1 }];
    out.push({ t: 'poly', pts: mapPts(vp, quad), closed: true, fill: r % 2 === 0 ? TOKENS.plankA : TOKENS.plankB });
    out.push({ t: 'poly', pts: mapPts(vp, [{ x: x0, y: y0 }, { x: x1, y: y0 }]), closed: false, stroke: TOKENS.plankSeam, width: 0.5, opacity: 0.5 });
    // Joints every plankLength, staggered per row.
    const len = config.court.plankLength;
    for (let x = (r % 3) * config.court.plankStagger - len; x < x1; x += len) {
      if (x <= x0) continue;
      out.push({ t: 'poly', pts: mapPts(vp, [{ x, y: y0 }, { x, y: y1 }]), closed: false, stroke: TOKENS.plankSeam, width: 0.5, opacity: 0.35 });
    }
  }
  return out;
}
