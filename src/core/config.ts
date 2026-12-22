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
    /** Positions menu: persistent left rail from this viewport width, open by default from the second one (DS R36). */
    railMinWidth: 1024,
    railOpenMinWidth: 1280,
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
    /** Credit line in the strip; a constant until the product name exists (OQ-11). */
    credit: 'Futsal Tactics Board',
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

  /**
   * Phase 2 teams, invitations, quotas and the login proof. Numbers marked "documented" come from docs/01 OQ-12, docs/03 5.0 or
   * docs/04 6.6; numbers marked "assumed" are the developer's conservative choice, to confirm with the owner (sdlc/rules.md,
   * "Developer decisions, phase 2 slice 2").
   */
  teams: {
    /** Documented (OQ-12): teams per user (memberships). */
    maxTeamsPerUser: 5,
    /** Documented (OQ-12, STORY-046): team name length, characters. */
    teamNameMin: 3,
    teamNameMax: 40,
    /** Documented (OQ-12): display name. */
    displayNameMax: 30,
    /** Documented (docs/04 6.6): an invitation lives 7 days, single use, revocable; the label is a private note. */
    invitationTtlMs: 7 * 24 * 3600 * 1000,
    invitationLabelMax: 30,
    /** Assumed (>= 128 bits as docs/04 6.6 asks): 24 random bytes = 192 bits, written as 48 lowercase hex characters. */
    invitationTokenBytes: 24,
    /** Documented (STORY-123, rules `u_[a-z0-9]{20}`): random characters after `u_`. */
    userIdChars: 20,
    /** Assumed: random characters of team, invitation, tactic, comment and audit ids. */
    idChars: 20,
    /** Documented (OQ-12): tactics per team. */
    maxTacticsPerTeam: 200,
    /** Assumed: tactics (drafts and shared) one user may author in one team; STORY-091 gives no number. */
    maxTacticsPerAuthor: 100,
    /** Assumed: comments on one tactic; STORY-091 gives no number. */
    maxCommentsPerTactic: 200,
    /** Assumed: members of one team (an amateur futsal club); STORY-091 gives no number. */
    maxMembersPerTeam: 60,
    /** Assumed: pending invitations of one team at a time. */
    maxPendingInvitationsPerTeam: 30,
    /** Documented (OQ-12): tactic name, comment. Tags are the contract's (8 tags of 1 to 24 characters). */
    tacticTitleMax: 60,
    commentMax: 500,
    tagsMax: 8,
    tagMax: 24,
    /** Assumed: at most this many pieces in one saved tactic (11 board pieces; the contract leaves spare room). */
    maxPieces: 32,
  },

  /** Verifier limits of the third-party login proof. The key avoids the vendor's name on purpose: the off build must hold no such text (tests/unit/offBuild.test.ts). */
  loginVerify: {
    /** Documented (docs/04 5.1): `auth_date` is at most 5 minutes old. */
    maxAgeSec: 300,
    /** Assumed: how far in the future `auth_date` may be (clock skew); docs/03 proposes 60 s, the run brief says 30 s. */
    skewSec: 30,
    /** Assumed: the largest Telegram user id accepted, 2^52 - 1 (ids are below 2^52 today and stay exact as a JS number). */
    maxUserId: 4_503_599_627_370_495,
    /** Assumed: longest accepted value of any payload field, characters. */
    maxFieldChars: 512,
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
