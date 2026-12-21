import { config } from './config';
import type { Point, ViewKind } from './types';

/**
 * The futsal court as a pure model in canonical centimetres (DS 3.2).
 * Shapes are polylines (arcs are sampled), so any transform, including the
 * non-uniform half-court stretch, maps points and both painters agree.
 */
export type CourtRole =
  | 'court-fill' // the playing surface
  | 'key-fill' // penalty areas
  | 'line' // boundary and markings
  | 'mark' // filled spots
  | 'goal'; // goal box outside the goal line

export interface CourtShape {
  readonly role: CourtRole;
  readonly pts: readonly Point[];
  readonly closed: boolean;
  /** A full round mark: painters draw it as a true circle so a non-uniform stretch cannot turn it into an ellipse. */
  readonly circle?: { readonly cx: number; readonly cy: number; readonly r: number };
}

/** Sample an arc around (cx, cy), angles in radians, end point included. */
export function arc(cx: number, cy: number, r: number, a0: number, a1: number, segments: number): Point[] {
  const out: Point[] = [];
  for (let i = 0; i <= segments; i++) {
    const a = a0 + ((a1 - a0) * i) / segments;
    out.push({ x: cx + r * Math.cos(a), y: cy + r * Math.sin(a) });
  }
  return out;
}

const rect = (x0: number, y0: number, x1: number, y1: number): Point[] => [
  { x: x0, y: y0 }, { x: x1, y: y0 }, { x: x1, y: y1 }, { x: x0, y: y1 },
];

/** Penalty area ("D") at the left (side 0) or right (side 1) goal line. */
export function penaltyArea(rightSide: boolean): Point[] {
  const { court } = config;
  const r = config.court.penaltyAreaRadius;
  const top = court.height / 2 - court.goalWidth / 2; // post y
  const bottom = court.height / 2 + court.goalWidth / 2;
  const n = court.arcSegmentsPerQuarter;
  const gx = rightSide ? court.width : 0;
  // From the goal line around the upper post to the 3 m line, then around the lower post back.
  const upper = arc(gx, top, r, -Math.PI / 2, rightSide ? -Math.PI : 0, n);
  const lower = arc(gx, bottom, r, rightSide ? Math.PI : 0, Math.PI / 2, n);
  return [...upper, ...lower];
}

function corners(view: ViewKind): CourtShape[] {
  const { court, half } = config;
  const r = court.cornerArcRadius;
  const n = court.arcSegmentsPerQuarter / 2;
  const all: { cx: number; cy: number; a0: number; a1: number }[] = [
    { cx: 0, cy: 0, a0: 0, a1: Math.PI / 2 },
    { cx: court.width, cy: 0, a0: Math.PI / 2, a1: Math.PI },
    { cx: court.width, cy: court.height, a0: Math.PI, a1: (3 * Math.PI) / 2 },
    { cx: 0, cy: court.height, a0: (3 * Math.PI) / 2, a1: 2 * Math.PI },
  ];
  return all
    .filter((c) => view === 'full' || c.cx >= half.courtXMin)
    .map((c) => ({ role: 'line' as const, pts: arc(c.cx, c.cy, r, c.a0, c.a1, n), closed: false }));
}

function spot(cx: number, cy: number, r: number, rightHalfOnly = false): CourtShape {
  return rightHalfOnly
    ? { role: 'mark', pts: arc(cx, cy, r, -Math.PI / 2, Math.PI / 2, config.court.halfMarkArcSegments), closed: true }
    : { role: 'mark', pts: arc(cx, cy, r, 0, 2 * Math.PI, config.court.markArcSegments).slice(0, -1), closed: true, circle: { cx, cy, r } };
}

/** All shapes of the court for one view, in canonical cm, drawing order. */
export function courtShapes(view: ViewKind): CourtShape[] {
  const { court, half } = config;
  const cy = court.height / 2;
  const x0 = view === 'full' ? 0 : half.courtXMin;
  const out: CourtShape[] = [];

  out.push({ role: 'court-fill', pts: rect(x0, 0, court.width, court.height), closed: true });

  const rightD = penaltyArea(true);
  out.push({ role: 'key-fill', pts: rightD, closed: true });
  if (view === 'full') out.push({ role: 'key-fill', pts: penaltyArea(false), closed: true });

  // Boundary: the half view draws the halfway line as its left edge.
  out.push({ role: 'line', pts: rect(x0, 0, court.width, court.height), closed: true });
  if (view === 'full') {
    out.push({ role: 'line', pts: [{ x: court.width / 2, y: 0 }, { x: court.width / 2, y: court.height }], closed: false });
  }
  // Centre circle: full circle, or its right half only.
  const cc = config.court.centreCircleRadius;
  const n = court.arcSegmentsPerQuarter * 4;
  out.push(
    view === 'full'
      ? { role: 'line', pts: arc(court.width / 2, cy, cc, 0, 2 * Math.PI, n).slice(0, -1), closed: true }
      : { role: 'line', pts: arc(court.width / 2, cy, cc, -Math.PI / 2, Math.PI / 2, n / 2), closed: false },
  );
  out.push({ role: 'line', pts: rightD, closed: true });
  if (view === 'full') out.push({ role: 'line', pts: penaltyArea(false), closed: true });
  out.push(...corners(view));

  // Spots
  out.push(spot(court.width / 2, cy, court.centreMarkRadius, view === 'half'));
  out.push(spot(court.width - court.penaltyMarkDistance, cy, court.markRadius));
  out.push(spot(court.width - court.secondPenaltyMarkDistance, cy, court.markRadius));
  if (view === 'full') {
    out.push(spot(court.penaltyMarkDistance, cy, court.markRadius));
    out.push(spot(court.secondPenaltyMarkDistance, cy, court.markRadius));
  }

  // Goals: boxes outside the goal lines.
  const g0 = cy - court.goalWidth / 2;
  const g1 = cy + court.goalWidth / 2;
  out.push({ role: 'goal', pts: rect(court.width, g0, court.width + court.goalDepth, g1), closed: true });
  if (view === 'full') out.push({ role: 'goal', pts: rect(-court.goalDepth, g0, 0, g1), closed: true });
  return out;
}
