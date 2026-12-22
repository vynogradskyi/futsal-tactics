import { config } from './config';
import type { Layout, PieceId, PieceInfo, Point, Spot, ViewKind } from './types';

export const PIECE_IDS: readonly PieceId[] = [
  's1-gk', 's1-1', 's1-2', 's1-3', 's1-4',
  's2-gk', 's2-1', 's2-2', 's2-3', 's2-4',
  'ball',
];

/** Default identity: GK is number 1, field players 2 to 5 (DS 4.2). */
export const PIECES: readonly PieceInfo[] = PIECE_IDS.map((id): PieceInfo => {
  if (id === 'ball') return { id, kind: 'ball', gk: false, number: '', name: '' };
  const side = id.startsWith('s1') ? 1 : 2;
  const gk = id.endsWith('gk');
  const idx = gk ? 1 : Number(id.slice(-1)) + 1;
  return { id, kind: 'player', side, gk, number: String(idx), name: '' };
});

const byId = new Map<PieceId, PieceInfo>(PIECES.map((p) => [p.id, p]));
export function pieceInfo(id: PieceId): PieceInfo {
  const p = byId.get(id);
  if (!p) throw new Error(`Unknown piece ${id}`);
  return p;
}

const P = (x: number, y: number): Point => ({ x, y });

/**
 * Default layouts (DS 4.5), ported from the prototype by multiplying its 10 cm
 * units by 10. Side 1 attacks to the right (x = 4000) in a 1-2-1 diamond.
 */
export const DEFAULT_LAYOUTS: Readonly<Record<ViewKind, Layout>> = {
  full: {
    's1-gk': P(120, 1000), 's1-1': P(700, 1000), 's1-2': P(1100, 520), 's1-3': P(1100, 1480), 's1-4': P(1500, 1000),
    's2-gk': P(3880, 1000), 's2-1': P(3300, 1000), 's2-2': P(2900, 520), 's2-3': P(2900, 1480), 's2-4': P(2500, 1000),
    ball: P(2000, 1000),
  },
  half: {
    's1-gk': P(2150, 1000), 's1-1': P(3000, 400), 's1-2': P(3000, 1600), 's1-3': P(3220, 1000), 's1-4': P(2620, 1000),
    's2-gk': P(3900, 1000), 's2-1': P(3720, 620), 's2-2': P(3720, 1380), 's2-3': P(3520, 860), 's2-4': P(3520, 1140),
    ball: P(3940, 80),
  },
};

/** Piece centres may go to the court plus the margin (full) or to the half rectangle. */
export function boundsOf(view: ViewKind): { xMin: number; xMax: number; yMin: number; yMax: number } {
  const { court, half } = config;
  return view === 'full'
    ? { xMin: -court.margin, xMax: court.width + court.margin, yMin: -court.margin, yMax: court.height + court.margin }
    : { xMin: half.xMin, xMax: half.xMax, yMin: half.yMin, yMax: half.yMax };
}

export function clampToView(view: ViewKind, p: Spot): Spot {
  const b = boundsOf(view);
  return {
    x: Math.min(b.xMax, Math.max(b.xMin, Math.round(p.x))),
    y: Math.min(b.yMax, Math.max(b.yMin, Math.round(p.y))),
    ...(p.hold ? { hold: p.hold } : {}),
  };
}

export function cloneLayout(l: Layout): Layout {
  const out = {} as Record<PieceId, Point>;
  for (const id of PIECE_IDS) out[id] = { ...l[id] };
  return out;
}
