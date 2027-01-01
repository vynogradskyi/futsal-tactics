import { config } from './config';
import type { Layout, Point, ViewKind } from './types';

/**
 * The six built-in preset layouts (STORY-110, DS 8.17). Pure data: integer centimetres in the canonical
 * full-court frame (x 0..4000, y 0..2000, Side 1 attacks to x = 4000), so the numbers are correct for the Half
 * view too (goal at the top, canonical y runs left to right on screen). A preset only moves pieces: identity
 * (numbers, colours, goalkeeper badge) lives elsewhere and is never touched.
 *
 * Piece ids per side: `gk` is the goalkeeper (number 1); `-1` to `-4` are the field players 2 to 5 of the DS table.
 */
export type BuiltinPresetId = 'corner' | 'out' | 'startAttack' | 'startDefence' | 'attack5' | 'defence5';

/**
 * What the panel, the apply operation and the Undo offer carry (STORY-149 AC 9): the id of a built-in position or, later (STORY-113), of a team position.
 * Only `builtin` is resolved here; a `team` reference resolves to nothing until the account code supplies team positions.
 */
export type PresetId =
  | { readonly kind: 'builtin'; readonly id: BuiltinPresetId }
  | { readonly kind: 'team'; readonly id: string };

export const builtinId = (id: BuiltinPresetId): PresetId => ({ kind: 'builtin', id });

export interface Preset {
  readonly id: BuiltinPresetId;
  /** The one court the preset exists on (decision 21, OQ-P2). */
  readonly view: ViewKind;
  /** Corner and Out have a Left/Right option (STORY-112). */
  readonly mirrorable: boolean;
  readonly layout: Layout;
}

const P = (x: number, y: number): Point => ({ x, y });

/** Build a layout from the DS table rows (GK, then players 2 to 5 of each side, then the ball). */
type Five = readonly [Point, Point, Point, Point, Point];
function layoutOf(s1: Five, s2: Five, ball: Point): Layout {
  const [a0, a1, a2, a3, a4] = s1;
  const [b0, b1, b2, b3, b4] = s2;
  return {
    's1-gk': a0, 's1-1': a1, 's1-2': a2, 's1-3': a3, 's1-4': a4,
    's2-gk': b0, 's2-1': b1, 's2-2': b2, 's2-3': b3, 's2-4': b4,
    ball,
  };
}

export const PRESETS: readonly Preset[] = [
  {
    id: 'corner', view: 'half', mirrorable: true,
    layout: layoutOf(
      // The taker (5) stands behind the ball on the diagonal through the ball and the corner point (4000, 0), in the
      // out-of-play margin, ready to kick, 125 cm behind the ball. The ball (3985, 15) lies on that diagonal inside the corner arc.
      [P(2300, 1000), P(3380, 960), P(3620, 1380), P(3660, 580), P(4110, -110)],
      [P(3910, 1000), P(3840, 680), P(3840, 1320), P(3520, 760), P(3520, 1180)],
      P(3985, 15),
    ),
  },
  {
    id: 'out', view: 'half', mirrorable: true,
    layout: layoutOf(
      [P(2300, 1000), P(2720, 580), P(3180, 400), P(2850, -60), P(3520, 980)],
      [P(3910, 1000), P(3300, 580), P(3550, 1400), P(2880, 720), P(3360, 1100)],
      P(3000, 10),
    ),
  },
  {
    id: 'startAttack', view: 'full', mirrorable: false,
    layout: layoutOf(
      [P(140, 1000), P(800, 1000), P(1300, 400), P(1300, 1600), P(1760, 1000)],
      [P(3880, 1000), P(3160, 1000), P(2620, 620), P(2620, 1380), P(2300, 1000)],
      P(440, 1000),
    ),
  },
  {
    id: 'startDefence', view: 'full', mirrorable: false,
    layout: layoutOf(
      [P(120, 1000), P(840, 1000), P(1360, 560), P(1360, 1440), P(1700, 1000)],
      [P(3880, 1000), P(3040, 1000), P(2520, 520), P(2520, 1480), P(2280, 1000)],
      P(1990, 1000),
    ),
  },
  {
    id: 'attack5', view: 'half', mirrorable: false,
    layout: layoutOf(
      [P(3000, 1320), P(3000, 680), P(3520, 380), P(3520, 1620), P(3600, 1000)],
      [P(3910, 1000), P(3660, 680), P(3660, 1320), P(3340, 780), P(3340, 1220)],
      P(3140, 1280),
    ),
  },
  {
    id: 'defence5', view: 'full', mirrorable: false,
    layout: layoutOf(
      [P(120, 1000), P(440, 620), P(440, 1380), P(840, 720), P(840, 1280)],
      [P(1780, 1340), P(1780, 660), P(1300, 360), P(1300, 1640), P(1360, 1000)],
      P(1600, 1440),
    ),
  },
];

const byId = new Map<BuiltinPresetId, Preset>(PRESETS.map((p) => [p.id, p]));

export function presetById(id: BuiltinPresetId): Preset {
  const p = byId.get(id);
  if (!p) throw new Error(`Unknown preset ${id}`);
  return p;
}

/** The preset a reference names, or undefined (a team position has no source yet, STORY-113). */
export function presetOf(ref: PresetId): Preset | undefined {
  return ref.kind === 'builtin' ? byId.get(ref.id) : undefined;
}

/** Mirror across the long axis of the court: canonical y becomes height - y. An involution; x never changes. */
export function mirrorLayout(l: Layout): Layout {
  const out = {} as Record<keyof Layout, Point>;
  for (const id of Object.keys(l) as (keyof Layout)[]) out[id] = { x: l[id].x, y: config.court.height - l[id].y };
  return out;
}

/** The layout a preset puts on its court; the Left/Right option applies to mirrorable presets only. */
export function presetLayout(p: Preset, mirrored: boolean): Layout {
  return p.mirrorable && mirrored ? mirrorLayout(p.layout) : p.layout;
}
