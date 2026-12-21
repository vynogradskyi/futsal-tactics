import { config } from './config';
import { boundsOf } from './pieces';
import type { Point, ViewKind } from './types';

/**
 * The only place that knows how canonical court centimetres become screen pixels:
 * portrait rotation (Full view) and the non-uniform half-court stretch are render
 * transforms only and never touch stored coordinates (docs/06 section 5).
 */
export interface Viewport {
  readonly view: ViewKind;
  /** Full view rotated so the attacked goal is at the top. Half is always goal-top. */
  readonly portrait: boolean;
  /** Pixel size of the drawn board area (court plus margin). */
  readonly width: number;
  readonly height: number;
  /** Pixels per centimetre along the two SCREEN axes (equal for Full). */
  readonly sx: number;
  readonly sy: number;
  /** Drawn length of the court's long dimension used by thresholds (px). */
  readonly drawnCourtWidth: number;
  toScreen(p: Point): { x: number; y: number };
  /** Float court position (not rounded) for a screen point. */
  toCourt(x: number, y: number): { x: number; y: number };
  /** Move threshold in px for this viewport (STORY-003). */
  moveThreshold(): number;
}

export interface ViewportInput {
  readonly view: ViewKind;
  /** Pixels available for the board drawing (frame padding already removed). */
  readonly areaWidth: number;
  readonly areaHeight: number;
}

export function createViewport({ view, areaWidth, areaHeight }: ViewportInput): Viewport {
  const b = boundsOf(view);
  const bw = b.xMax - b.xMin;
  const bh = b.yMax - b.yMin;

  if (view === 'full') {
    const portrait = areaHeight > areaWidth;
    const cw = portrait ? bh : bw; // screen-horizontal extent in cm
    const ch = portrait ? bw : bh;
    const k = Math.min(areaWidth / cw, areaHeight / ch);
    const width = Math.floor(cw * k);
    const height = Math.floor(ch * k);
    const toScreen = portrait
      ? (p: Point) => ({ x: (p.y - b.yMin) * k, y: (b.xMax - p.x) * k })
      : (p: Point) => ({ x: (p.x - b.xMin) * k, y: (p.y - b.yMin) * k });
    const toCourt = portrait
      ? (x: number, y: number) => ({ x: b.xMax - y / k, y: x / k + b.yMin })
      : (x: number, y: number) => ({ x: x / k + b.xMin, y: y / k + b.yMin });
    const drawnCourtWidth = config.court.width * k;
    return {
      view, portrait, width, height, sx: k, sy: k, drawnCourtWidth, toScreen, toCourt,
      moveThreshold: () => moveThreshold(drawnCourtWidth),
    };
  }

  // Half: goal at the top, screen x = court y, screen y = court x reversed; stretched
  // to the area, with the stretch capped at 2.2:1 in either direction (letterboxed).
  let w = Math.floor(areaWidth);
  let h = Math.floor(areaHeight);
  const cap = config.half.stretchCap;
  const r = w / h; // the half area is square in the frame (2240 x 2240 cm)
  if (r > cap) w = Math.floor(h * cap);
  else if (r < 1 / cap) h = Math.floor(w * cap);
  const sx = w / bh; // screen x follows court y
  const sy = h / bw; // screen y follows court x
  const drawnCourtWidth = w;
  return {
    view, portrait: true, width: w, height: h, sx, sy, drawnCourtWidth,
    toScreen: (p) => ({ x: (p.y - b.yMin) * sx, y: (b.xMax - p.x) * sy }),
    toCourt: (x, y) => ({ x: b.xMax - y / sy, y: x / sx + b.yMin }),
    moveThreshold: () => moveThreshold(drawnCourtWidth),
  };
}

/** Larger of the fixed floor and a share of the drawn court width (decision 16). */
export function moveThreshold(drawnCourtWidth: number): number {
  return Math.max(config.drag.moveThresholdMinPx, config.drag.moveThresholdRatio * drawnCourtWidth);
}

/** Arrow-key step in px: 1.25 % of the drawn width, 5 % with Shift. */
export function keyboardStepPx(drawnCourtWidth: number, shift: boolean): number {
  return drawnCourtWidth * (shift ? config.keyboard.stepRatioShift : config.keyboard.stepRatio);
}

/** Diameter in px of a player disc for a board of the given short side (DS 4.1). */
export function pieceDiameter(boardShortSide: number): number {
  const { minDiameter, maxDiameter, diameterRatio } = config.piece;
  return Math.min(maxDiameter, Math.max(minDiameter, diameterRatio * boardShortSide));
}

/** Round once, at commit of a move (docs/06 section 5). */
export function commitPoint(p: { x: number; y: number }): Point {
  return { x: Math.round(p.x), y: Math.round(p.y) };
}
