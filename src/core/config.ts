/**
 * The single place for every number of the product: limits, timings, thresholds,
 * geometry. No magic numbers elsewhere; tests import from here (sdlc/project.md).
 * Coordinates are integer centimetres in the canonical full-court frame
 * (x 0..4000, y 0..2000), see docs/06 section 5.
 */
export const config = {
  schemaVersion: 0,

  /** Switches for later phases; phase 1 has no accounts, so a guest sees the board and nothing that needs a login (STORY-101). */
  features: {
    accounts: false,
  },

  court: {
    /** 40 x 20 m, centimetres. */
    width: 4000,
    height: 2000,
    /** Out-of-play margin around the court where piece centres may go (DS 3.4). */
    margin: 200,
    centreCircleRadius: 300,
    centreMarkRadius: 20,
    penaltyAreaRadius: 600,
    /** Goal width 3 m; goal depth 0.8 m drawn outside the goal line. */
    goalWidth: 300,
    goalDepth: 80,
    penaltyMarkDistance: 600,
    secondPenaltyMarkDistance: 1000,
    markRadius: 16,
    cornerArcRadius: 50,
    /** Wood planks: 1 m wide bands, 6 m long, joints staggered by 2 m per row. */
    plankWidth: 100,
    plankLength: 600,
    plankStagger: 200,
    /** Number of straight segments used to draw a quarter circle. */
    arcSegmentsPerQuarter: 16,
    /** Segments of a full circle mark and of a half-circle mark. */
    markArcSegments: 12,
    halfMarkArcSegments: 6,
  },

  /** Half view is a rectangle of the same frame (DS 3.6): x 1920..4160, y -120..2120. */
  half: {
    xMin: 1920,
    xMax: 4160,
    yMin: -120,
    yMax: 2120,
    /** The court drawing starts at the halfway line. */
    courtXMin: 2000,
    /** Stretch cap in either direction (decision 16, R18). */
    stretchCap: 2.2,
  },

  /** How the active step is shown on the court (STORY-032, DS 7.4): a faded ghost at the start, a dashed path and an arrowhead to the end. */
  trail: {
    ghostOpacity: 0.35,
    /** Path width in px; the dark outline under it is this much wider in total. */
    lineWidth: 2.5,
    outlineExtra: 2,
    dash: [7, 5] as readonly number[],
    arrowLength: 11,
    arrowHalfWidth: 6,
    /** Gap in px between the arrowhead and the edge of the piece it points at. */
    arrowGap: 1,
  },

  piece: {
    /** Screen diameter of a player disc: clamp(36, 0.085 x board short side, 56) (DS 4.1). */
    minDiameter: 36,
    maxDiameter: 56,
    diameterRatio: 0.085,
    ballRatio: 0.6,
    /** Design-space (px at base diameter 40) radii, see render/scene/pieces. */
    baseDiameter: 40,
    hitPadding: 4,
    maxLabelLength: 3,
  },

  /** Board chrome in px; the CSS reads the same numbers through custom properties. */
  layout: {
    framePad: 8,
    frameBorder: 1,
    areaPad: 6,
    minHitRadius: 24,
    liftScale: 1.12,
    toastMs: 3500,
    /**
     * Positions panel (STORY-149, design-rules N7): a persistent panel in the right slot from `railMinWidth` (a modal drawer or sheet below), open by default from
     * `railOpenMinWidth` (DS R36; the names are kept, only the side changed).
     */
    railMinWidth: 1024,
    railOpenMinWidth: 1280,
    /** The right slot: ONE column of this width holds either the Positions panel or the step list, so swapping them never moves the court (N7 a). */
    sideSlotWidth: 300,
    /** The Positions drawer below `railMinWidth`: at most this wide (and 62 vw), plus the right safe area (N7 b). */
    positionsDrawerWidth: 320,
    positionsDrawerMaxVw: 62,
    /**
     * Side menu of a signed-in person (STORY-139, 150; design-rules N1, N4): a persistent panel from `menuMinWidth` (a drawer below), expanded by default
     * from `menuOpenMinWidth` (owner, 2026-12-29), else the icon strip. Widths in px. Below `railOpenMinWidth` an open Positions panel keeps the menu on the strip (N7).
     */
    menuMinWidth: 1024,
    menuOpenMinWidth: 1440,
    menuWidth: 232,
    menuStripWidth: 56,
    /** Label editor: gap between the piece and the popover. */
    popoverGap: 6,
    focusInset: 4,
    focusRingOuter: 5,
    focusRingInner: 2.5,
    /** The Full court turns upright (goal at the top) only on a narrow, tall board area, i.e. a phone in portrait; a tablet in portrait keeps the wide court so it fills the width (BD-11, STORY-115). */
    rotateBelowAreaWidth: 600,
    /** Phone step panel as a bottom sheet (DS 7.2): collapsed height in px and expanded share of the viewport height (STORY-133). */
    sheetPeekPx: 112,
    sheetOpenRatio: 0.6,
    /**
     * Settings sheet on a phone in portrait (STORY-153, design-rules N6; viewport below `menuMinWidth` and portrait): at most this share of the dynamic viewport
     * height in dvh, `settingsSheetMaxVhLow` at a viewport height of `settingsSheetLowHeight` px or less; collapsed to a peek of `settingsSheetPeek` px
     * (the one row that holds the title, Collapse and Close). The sheet never covers the court, and the content scrolls inside it.
     */
    settingsSheetMaxVh: 45,
    settingsSheetMaxVhLow: 40,
    settingsSheetLowHeight: 600,
    settingsSheetPeek: 56,
    /**
     * Form dialogs (STORY-156, design-rules N9): a fixed header (x, title, Save), a message strip and one scrolling body. From 600 px wide the box is at most 90 dvh high, and
     * at a viewport height of `settingsSheetLowHeight` px or less 100 dvh minus `dialogMaxGap`; the body keeps at least `dialogBodyMin` px with a two-line strip showing;
     * the header is at least `dialogHeaderMin` px (44 px targets plus 6 px padding each side).
     */
    dialogMaxGap: 16,
    dialogBodyMin: 160,
    dialogHeaderMin: 56,
  },

  /** How long an "Undo" snackbar (preset, reset, first entry into Half) stays (DS 6.7, 8.17). */
  undo: {
    offerMs: 8000,
    /** A dropped title or description is quoted in the merge Undo message up to this many characters, then cut with an ellipsis (AC-S025-2). */
    droppedQuoteMax: 60,
  },

  presets: {
    /** Thumbnails are drawn at phone-board size and scaled down by the card, so pieces keep the board's proportions. */
    thumbWidth: 360,
    thumbFullHeight: 200,
    thumbHalfHeight: 300,
  },

  /** The ball sticks to a player (docs/02 4.4.1). Gaps in screen px between the edge of the ball and the edge of the player. */
  possession: {
    attachGapPx: 8,
    /** A held ball is let go beyond this gap, and never below the move threshold. */
    releaseGapPx: 16,
    snapMs: 80,
  },

  drag: {
    /** Pointer-start thresholds in px: below them the gesture is a tap (STORY-003). */
    startThresholdMouse: 4,
    /** Finger and Apple Pencil share one threshold (BD-13). */
    startThresholdTouch: 6,
    /** A finger covers the piece it drags; the piece may be drawn this many px above the finger. Default 0: OQ-14 says no lift offset unless testing shows the finger hides the piece. A Pencil never gets it (BD-12). */
    touchLiftOffsetPx: 0,
    /** Move threshold: larger of a fixed floor and a share of the drawn court width. */
    moveThresholdMinPx: 12,
    moveThresholdRatio: 0.015,
    /** Return animation of a cancelled drag, ms. */
    returnMs: 120,
  },

  keyboard: {
    stepRatio: 0.0125,
    stepRatioShift: 0.05,
    mergeWindowMs: 600,
    /** The on-screen keyboard counts as open when the visual viewport lost at least this many px at the bottom (a URL bar is less) (STORY-118). */
    minInsetPx: 120,
    /** A focused field must end at least this far above the keyboard, or it is scrolled into view (BUG-001), px. */
    fieldClearancePx: 8,
  },

  recording: {
    maxSteps: 100,
    warnSteps: 80,
    maxActionsPerStep: 11,
    /** Upper bound on the operation log read back from storage (a sanity limit, not a user limit). */
    maxOps: 2000,
    titleMax: 80,
    descriptionMax: 500,
  },

  playback: {
    /** One timeline for playback and GIF (decision 19). */
    startHoldMs: 500,
    moveMs: 1000,
    holdMs: 500,
    speeds: [0.5, 1, 2] as readonly number[],
    /** Scrubber granularity and the tolerance of previous/next jumps, ms. */
    scrubStepMs: 10,
    jumpEpsMs: 10,
  },

  gif: {
    /** Download allowed up to 60 s = 0.5 s + 1.5 s x 39 (decision 21). */
    maxSeconds: 60,
    maxSteps: 39,
    /** ONE frame for Full and Half: a 640 x 320 court area (2:1) plus a caption strip (DS 9.3, C-18, C-25). */
    width: 640,
    courtHeight: 320,
    captionHeight: 58,
    fps: 10,
    /** Credit line in the strip (the product name, OQ-11 answered 25.12.2026). */
    credit: 'Futsal Tactics',
    /** Goal for a 30-step recording and the hard cap (STORY-034). */
    targetBytes: 3 * 1024 * 1024,
    hardCapBytes: 8 * 1024 * 1024,
    /**
     * Soft warning before a large job (AC-S037-2): above this many steps the user is told before the GIF starts. The quality is never reduced.
     * 30 steps is the size the 3 MB goal is set for; the estimate is an upper bound from the worst case measured in QA pass 2 (39 steps with every piece moving: 6.5 MB).
     */
    largeSteps: 30,
    worstBytesPerStep: Math.ceil((6.5 * 1024 * 1024) / 39),
    /** Palette: exact most-frequent colours kept as they are, the rest median-cut. */
    paletteExact: 64,
    paletteSize: 255,
    /** Caption and credit sizes in px. */
    captionFontPx: 22,
    creditFontPx: 12,
    captionPad: 12,
    /** Caption text centre line below the strip top, credit centre line above the strip bottom, and the rule on top of the strip, px. */
    captionBaseline: 22,
    creditBottomOffset: 12,
    captionRuleHeight: 2,
    /** Bundled caption font (STORY-035): give up and use the system stack if it is not loaded within this time, ms. */
    fontLoadMs: 3000,
    /** The Worker must say `ready` within this time, else the export falls back to the main thread. */
    workerStartupMs: 4000,
    /** Screen readers hear the export progress only at these steps (percent), the visible bar updates every frame. */
    announceEveryPercent: 25,
  },

  /** Rounding of SVG transform numbers (decimal places as a multiplier). */
  svg: {
    pxPrecision: 100,
    scalePrecision: 1000,
  },

  colors: {
    /** CIEDE2000 floor between the ball and every player colour (decision 10). */
    ballMinDeltaE: 25,
    minFillContrastOnCourt: 1.5,
    /** Warning thresholds of the colour check (DS 2.5): sides that are too close, a side close to the goalkeeper blue, and luminance contrast after a colour-blind simulation. */
    sidesMinDeltaE: 25,
    goalkeeperMinDeltaE: 20,
    colorBlindMinContrast: 1.5,
    /** Number text must reach this contrast on its disc (DS 2.5, DS 11). */
    minTextContrast: 4.5,
  },

  storage: {
    boardKey: 'futsal.board',
    settingsKey: 'futsal.settings',
  },

  text: {
    pieceNumberMax: 3,
    pieceNameMax: 12,
  },
} as const;

export type Config = typeof config;

/** Seconds a recording of n steps lasts when played or exported. */
export function totalSeconds(n: number): number {
  const { startHoldMs, moveMs, holdMs } = config.playback;
  return (startHoldMs + n * (moveMs + holdMs)) / 1000;
}
