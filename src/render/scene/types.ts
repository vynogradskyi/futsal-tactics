import type { PieceId, ViewKind } from '@/core/types';

/** Display list in SCREEN space. Painters only translate it to SVG or Canvas2D. */
export interface Style {
  readonly fill?: string;
  readonly stroke?: string;
  /** Stroke width in px, never scaled. */
  readonly width?: number;
  readonly dash?: readonly number[];
  readonly opacity?: number;
}

export type Item =
  | ({ readonly t: 'rect'; readonly x: number; readonly y: number; readonly w: number; readonly h: number } & Style)
  | ({ readonly t: 'poly'; readonly pts: readonly number[]; readonly closed: boolean } & Style)
  | ({ readonly t: 'circle'; readonly cx: number; readonly cy: number; readonly r: number } & Style)
  | {
      readonly t: 'text';
      readonly x: number;
      readonly y: number;
      readonly text: string;
      readonly size: number;
      readonly weight: number;
      readonly fill: string;
      /** Longest the drawn text may be (px in the item's own space): wider text is squeezed to fit, never wrapped or cut. */
      readonly maxWidth?: number;
    };

export interface PieceNode {
  readonly id: PieceId;
  /** Centre in board pixels. */
  readonly x: number;
  readonly y: number;
  /** Items are in design space (disc diameter 40), centred on 0,0; multiply by scale. */
  readonly scale: number;
  /** Hit radius in px. */
  readonly hitRadius: number;
  readonly items: readonly Item[];
  readonly selected: boolean;
}

export interface Scene {
  readonly view: ViewKind;
  readonly width: number;
  readonly height: number;
  /** Out-of-play margin colour, fills the whole board area. */
  readonly background: string;
  readonly court: readonly Item[];
  /** Back to front; the ball is always last (on top). */
  readonly pieces: readonly PieceNode[];
}
