/** Integer centimetres in the canonical full-court frame. */
export interface Point {
  readonly x: number;
  readonly y: number;
}

export type Side = 1 | 2;
export type ViewKind = 'full' | 'half';
export type ThemeKey = 'wood' | 'white' | 'blue';

export type PieceId =
  | 's1-1'
  | 's1-2'
  | 's1-3'
  | 's1-4'
  | 's1-gk'
  | 's2-1'
  | 's2-2'
  | 's2-3'
  | 's2-4'
  | 's2-gk'
  | 'ball';

/** Identity of a piece, separate from where it stands. */
export interface PieceInfo {
  readonly id: PieceId;
  readonly kind: 'player' | 'ball';
  /** Ball has no side. */
  readonly side?: Side;
  readonly gk: boolean;
  /** Shirt number shown in the disc; the ball has none. */
  readonly number: string;
}

export type Layout = Readonly<Record<PieceId, Point>>;
