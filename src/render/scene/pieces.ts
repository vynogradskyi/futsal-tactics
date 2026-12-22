import { textOn } from '@/core/color';
import { graphemeCount } from '@/core/text';
import type { LabelMode, PieceInfo } from '@/core/types';
import { TOKENS } from '../tokens';
import type { Item } from './types';

export interface PieceColors {
  readonly side1: string;
  readonly side2: string;
  /** Goalkeeper fill; theme default when not overridden. */
  readonly gk: string;
  readonly ball: string;
}

/** Outer radius (design space) of a piece including its rings, used for hit area and selection. */
export const OUTER_RADIUS = 22.75;
export const GK_OUTER_RADIUS = 27.25;
/** The ball's outermost ring, before `config.piece.ballRatio`. */
export const BALL_OUTER_RADIUS = 17.65;

/**
 * Piece drawing in design space: disc diameter 40, centre 0,0 (DS 4.1, 4.3, 4.4).
 * Goalkeepers differ from field players by a side ring and a "GK" badge, not by
 * colour alone; Side 2 has a dashed inner ring so the sides differ in greyscale.
 */
export function pieceItems(info: PieceInfo, colors: PieceColors, selected: boolean, gkBadge: string, labels: LabelMode = 'numbers'): Item[] {
  if (info.kind === 'ball') return ballItems(colors.ball);

  const sideHex = info.side === 1 ? colors.side1 : colors.side2;
  const fill = info.gk ? colors.gk : sideHex;
  const ink = textOn(fill);
  const items: Item[] = [];
  const R = info.gk ? GK_OUTER_RADIUS : OUTER_RADIUS;
  items.push({ t: 'circle', cx: 0, cy: 3, r: R - 1, fill: '#000000', opacity: 0.3 });
  if (selected) items.push({ t: 'circle', cx: 0, cy: 0, r: R + 3, stroke: TOKENS.accent, width: 3 });
  items.push({ t: 'circle', cx: 0, cy: 0, r: 20, fill });
  items.push({ t: 'circle', cx: 0, cy: 0, r: 17.5, stroke: '#FFFFFF', width: 4, opacity: 0.12 });
  if (info.gk) {
    items.push({ t: 'circle', cx: 0, cy: 0, r: 20.75, stroke: '#FFFFFF', width: 1.5 });
    items.push({ t: 'circle', cx: 0, cy: 0, r: 23, stroke: sideHex, width: 3 });
    items.push({ t: 'circle', cx: 0, cy: 0, r: 25.5, stroke: '#FFFFFF', width: 2 });
    items.push({ t: 'circle', cx: 0, cy: 0, r: 27.25, stroke: TOKENS.ringDark, width: 1.5 });
  } else {
    items.push({ t: 'circle', cx: 0, cy: 0, r: 21, stroke: '#FFFFFF', width: 2 });
    items.push({ t: 'circle', cx: 0, cy: 0, r: 22.75, stroke: TOKENS.ringDark, width: 1.5 });
  }
  items.push({
    t: 'circle', cx: 0, cy: 0, r: 15.5, stroke: ink, width: 1.5, opacity: 0.45,
    ...(info.side === 2 ? { dash: [3, 2.2] as const } : {}),
  });
  if (info.number !== '' && labels !== 'none') {
    items.push({ t: 'text', x: 0, y: 1, text: info.number, size: graphemeCount(info.number) >= 3 ? 15 : 22, weight: 800, fill: ink });
  }
  if (info.name !== '' && labels === 'numbersNames') items.push(...namePill(info.name));
  if (info.gk) {
    items.push({ t: 'rect', x: 12, y: -30, w: 19, h: 12, fill: TOKENS.ringDark, stroke: '#FFFFFF', width: 1 });
    items.push({ t: 'text', x: 21.5, y: -23.5, text: gkBadge, size: 8, weight: 800, fill: '#FFFFFF' });
  }
  return items;
}

/** Name pill geometry in design space (disc diameter 40): a white pill under the disc, at most 72 wide (DS 4.2). */
const PILL = { top: 29, height: 14, maxWidth: 72, padding: 4, size: 10, narrow: 0.58, wide: 1 } as const;

/** Rough text width without a font: wide glyphs (CJK, emoji) count as one em, the rest as 0.58 em. Deterministic, so Node, Worker and browser agree. */
function estimateWidth(text: string, size: number): number {
  let w = 0;
  for (const ch of text) w += (ch.codePointAt(0) ?? 0) >= 0x1100 ? PILL.wide * size : PILL.narrow * size;
  return w;
}

function namePill(name: string): Item[] {
  const room = PILL.maxWidth - PILL.padding * 2;
  const est = estimateWidth(name, PILL.size);
  const textWidth = Math.min(est, room);
  const w = textWidth + PILL.padding * 2;
  return [
    { t: 'rect', x: -w / 2, y: PILL.top, w, h: PILL.height, fill: '#FFFFFF', stroke: TOKENS.ringDark, width: 1 },
    {
      t: 'text', x: 0, y: PILL.top + PILL.height / 2 + 0.5, text: name, size: PILL.size, weight: 700, fill: TOKENS.ink,
      ...(est > room ? { maxWidth: room } : {}),
    },
  ];
}

function ballItems(ballHex: string): Item[] {
  const ink = textOn(ballHex);
  const items: Item[] = [];
  items.push({ t: 'circle', cx: 0, cy: 2.5, r: 13, fill: '#000000', opacity: 0.28 });
  items.push({ t: 'circle', cx: 0, cy: 0, r: 14, fill: ballHex });
  items.push({ t: 'circle', cx: 0, cy: 0, r: 15, stroke: '#FFFFFF', width: 2 });
  items.push({ t: 'circle', cx: 0, cy: 0, r: 16.9, stroke: TOKENS.ringDark, width: 1.5 });
  // Centre pentagon and seams, then five patches: a pattern distinct from numbered discs even in greyscale.
  items.push({ t: 'poly', pts: [0, -5, 4.8, -1.5, 3, 4, -3, 4, -4.8, -1.5], closed: true, fill: ink });
  const seams: number[][] = [[0, -5, 0, -12], [4.8, -1.5, 11, -4], [3, 4, 7, 10], [-3, 4, -7, 10], [-4.8, -1.5, -11, -4]];
  for (const s of seams) items.push({ t: 'poly', pts: s, closed: false, stroke: ink, width: 1.6 });
  const patches: number[][] = [
    [0, -14.2, -4, -11.6, 4, -11.6], [13.6, -3.4, 11, 1.2, 10.4, -4.6], [-13.6, -3.4, -11, 1.2, -10.4, -4.6],
    [8.4, 11.4, 4, 9.6, 8.6, 6.6], [-8.4, 11.4, -4, 9.6, -8.6, 6.6],
  ];
  for (const pts of patches) items.push({ t: 'poly', pts, closed: true, fill: ink });
  return items;
}
