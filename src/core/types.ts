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
  /** Optional short name, shown in a pill under the disc. Board-only: never stored in a saved tactic (decision 22). */
  readonly name: string;
}

/** What the pieces show: nothing, the shirt number, or the number plus the name (viewer preference, DS 4.2). */
export type LabelMode = 'numbers' | 'numbersNames' | 'none';

/** Possession (docs/02 4.4.1): who holds the ball and on which side of them, in whole degrees of the canonical frame. */
export interface Hold {
  readonly by: PieceId;
  readonly angle: number;
}

/**
 * Where a piece stands. Only the ball may carry `hold`: then it is drawn touching its holder, at the drawn piece sizes,
 * and `x`, `y` are only where it was when it was picked up.
 */
export interface Spot extends Point {
  readonly hold?: Hold;
}

export type Layout = Readonly<Record<PieceId, Spot>>;

/** How a piece is drawn. Photos and Stickers arrive with phase 3 and only where available (STORY-019); until then Discs is the only value. */
export type PieceStyle = 'discs';
