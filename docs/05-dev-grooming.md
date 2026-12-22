# Futsal Tactics Board: Developer Grooming (phase 1 first, phases 2 and 4 lighter; the roster and photos phase was called phase 3 when this was written, renumbered 22.12.2026)

Author: developer role. Date: 2026-12-21. Status: grooming input for the product manager, architect, devops and QA. Nothing was built, installed, committed, pushed or deployed. No repository exists yet. I did not run the prototype or any browser; every statement about the prototype is a reading of its source.

Sources read in full or in the parts that matter: `sdlc/backlog.md`, `sdlc/project.md`, `docs/01-pm-requirements.md`, `docs/02-design-draft.md` (DS; sections 3, 9.3, 10, 11 in detail, the rest skimmed), `docs/03-qa-review.md` (sections 0 to 5.4, 7 to 14), `docs/04-platform-integration.md`, `docs/design-prototype.html` (state, geometry, drag, recording, playback, GIF encoder, presets, init).

Files named in the role brief that do NOT exist in this directory: `AGENTS.md`, `sdlc/rules.md`, `sdlc/sdlc.md`, `sdlc/design-rules.md`, `sdlc/deploy.md`, `sdlc/history.md`, `.kit/rules/common.md`, `.kit/rules/platform.md`. `sdlc/project.md` has no "Commands" section. So I could not read the project's own rules on process, design or deploy. Where this document proposes a rule (Definition of Ready, Definition of Done, commands) it is a proposal to be ratified, not an existing rule.

## 0. How to read

- Verdict codes: **R** = ready as written. **R+** = ready after the small edits listed (no owner decision). **B** = blocked on a named decision or input. 
- Size: S, M, L, XL with rough developer hours. Hours are ROUGH, plus or minus 50%, for one developer, including unit tests and self-check, excluding review, waiting for design, and real-device sessions unless stated. They will be recalibrated after the first sprint. I have no velocity data; the sprint plan (section 8) rests on an assumption of about 45 productive hours per two-week sprint that the owner must confirm.
- "Proposed split" names (for example 035-A) are proposals; the PM assigns real story IDs.
- Story IDs refer to `sdlc/backlog.md`; DS = `docs/02`; AC-Snnn = QA's criteria in `docs/03` section 5.

## 1. Summary: the ten things the team should know first

1. **The GIF numbers do not obviously work.** The DS (9.3) says a 3-step demo GIF in the prototype had 34 distinct frames and about 1.2 MB on Wood (0.9 MB on White). That is about 26 to 35 KB per distinct frame. A 30-step recording has roughly 300 distinct frames (10 frames per 1.0 s move, holds merged). Naive scaling gives about 8 to 10 MB for 30 steps, against a 3 MB target and an 8 MB hard cap, and about 13 MB at the 39-step limit that STORY-035 says must be allowed. The prototype encodes full frames (no changed-region frames, no transparency). This is my arithmetic from a figure quoted in the DS, not a measurement; the spike (SP-1) must replace it with real numbers. A delta-frame encoder or a lower frame rate is probably needed, and the acceptance test "39 steps enable the button and a GIF is produced" (AC-S035-11) may collide with the 8 MB cap.
2. **"Pure renderer shared by board and GIF, encoded in a Web Worker" hides an architecture choice.** The prototype rasterises SVG through an `Image` on the main thread. A Worker has no DOM, no `Image`, and cannot rasterise SVG. Options: (a) rasterise on the main thread and encode in the Worker; (b) a Canvas 2D twin of the renderer running in an OffscreenCanvas in the Worker; (c) a scene description (display list) drawn by two backends. Each has a parity cost. This must be decided before STORY-001 fixes the renderer's shape. The DS (3.5) already says "developer/architect choice".
3. **The first sprint in the backlog is about three sprints of work** (section 2.1: roughly 100 to 110 hours for STORY-094, 001, 002, 003, 022, 031, 034 plus the GIF pipeline that makes STORY-034 worth doing). I propose calling it "the first slice" and delivering it across sprints 1 to 3.
4. **Real-device testing has no delivery path yet.** The remote repository, hosting and deploy are gated (PP-4, PP-5, OQ-11), yet the iPad and iPhone are Tier 1 and the GIF spike is meaningless on a desktop. A LAN dev server over plain HTTP works for pointer, Worker, canvas and download tests but not for secure-context features (Service Worker, `navigator.share`, clipboard). Devops and the owner must decide how a build reaches the devices (SP-8).
5. **The older iPad is the budget.** The owner's iPad is a 10.5-inch model (iPad Pro 10.5 or Air 3 class). I believe, unverified, that the Pro 10.5 stops at an older iPadOS; the Air 3 may run newer. Its Safari decides whether WebP encode, OffscreenCanvas 2D, `createImageBitmap` options and Web Share files exist. One 30-minute capability probe (SP-0) on both Tier-1 devices should precede any renderer, worker or image-pipeline design.
6. **Offline after first load (M4, STORY-088) needs a Service Worker**, which docs/01 OQ-I3 words as "no service-worker promise beyond offline use". That is a contradiction, a hidden L-size task with update-strategy risk, and Safari clears site data after a week without a visit.
7. **Hidden contradiction in STORY-003/022.** The backlog says a drag shorter than the move threshold "returns the piece, no action" without saying when. The prototype returns it only while recording; when idle the piece stays where dropped. If the piece also returned when idle, nobody could nudge a piece 10 px during setup. Needs a PM answer (section 7).
8. **Dependencies in the backlog are not quite the real order.** GIF: 035 (encode) needs the progress dialog of 037 to be acceptable (AC-S035-1), so the real order is 035, 037, 036. STORY-109 (presets) lists STORY-027 (recording Undo) but its own Undo is a separate board-level Undo. STORY-034 (spike) lists 031 (playback) but needs only the renderer and `timeline()`.
9. **Cross-cutting items nobody owns**: i18n mechanism (STORY-085 is Backlog but every first-slice story has UI text), accessibility (STORY-084 is a baseline, but keyboard and live-region work is spread through 003, 004, 022, 031), bundled fonts for GIF determinism (Cyrillic captions!), schema versioning of locally persisted state, and a request-guard test for guests (M4). I propose pulling small parts into STORY-094.
10. **Phases 2 and 3 are much larger than their story count suggests.** The single biggest hidden costs: the isolation and rules test matrix (devops N1 to N50), the resumable hard-delete cascade, the invitation flow (hash tokens, neutral-response equality, races), the Telegram verifier and custom-token minting in a shared service, the image pipeline (iOS canvas limits, WebP fallback), and RU/UK i18n with plurals. Details in section 3.

## 2. Phase 1 and the first slice

### 2.1 Summary table (first slice and its closest neighbours)

| Story | Title | Verdict | Size (rough h) | Main reason | Proposed split |
|---|---|---|---|---|---|
| 094 | Local scaffold | B (one stack decision) then R+ | M (10-16) | stack not chosen; QA's testability hooks missing from the AC | 094-A toolchain and unit, 094-B e2e and guards, 094-C core skeleton, config, clock, i18n stub (can stay one story, three commits) |
| 001 | Full court, true to scale | R+ | M (10-16) | portrait rotation, numeric marking AC, tokens and goldens missing | none; sub-tasks only |
| 002 | Eleven pieces, defaults, GK | R+ | M (8-12) | positions table, aria and tab order, GK toggle has no story | none |
| 003 | Drag, bounds, thresholds | R+ (one question) | L (14-22) | idle sub-threshold behaviour, cancel list, hit areas | 003-A gesture state machine (pure), 003-B board integration |
| 022 | Record steps | R+ | L (16-24) | model and state machine are the real work; AC lacks indicator and locks | 022-A model and reducer, 022-B recording UI and mode state |
| 031 | Playback | R+ | M (10-16) | loop vs prototype, clock handling, view lock | none |
| 034 | GIF spike | R+ (re-scope) | L (20-28 incl. devices) | needs devices, benchmark inputs, decision on SVG vs canvas | one spike, time-boxed (SP-1) |
| 035 | GIF generation | B (spike) | XL (28-44) | worker architecture, encoder, fonts, parity | 035-A encoder core, 035-B frame renderer and worker pipeline, 035-C length guard and indicator |
| 037 | Progress, cancel, limits | R+ | M (8-12) | needed for 035 acceptance | none |
| 036 | Download GIF button | R+ | S-M (5-8) | placement, disabled reasons, share path | none |

Subtotal for 094, 001, 002, 003, 022, 031, 034 about 90 to 130 hours; adding the GIF pipeline (035, 037, 036) about 40 to 65 more. "First sprint" in the backlog therefore means about 130 to 190 hours if the GIF is included and not just spiked. At about 45 hours per sprint that is three to four sprints (section 8 has the plan).

### 2.2 Story by story

#### STORY-094 Local project scaffold

Ready? **B on one decision, then R+.** The stack is not decided (`sdlc/project.md` only says "web app, mobile-first, pure renderer"). Section 7 asks the architect. If nobody objects I will propose, as a default only: TypeScript strict, Vite, Vitest, Playwright (Chromium and WebKit), ESLint and a formatter, Node pinned with a lockfile, and a framework-free core (`src/core`, `src/render`, `src/gif`) with a thin UI layer on top, so the UI framework choice is cheap to reverse. The initial JavaScript budget is 200 KB compressed (AC-PERF-3), which favours a very small UI layer.

Small enough? Yes if kept to the toolchain; M.

Missing from the backlog text (QA's improved AC in docs/03 section 3 is right and should be copied into the story):
- one command each for install, build, lint, unit test, e2e test; pinned Node; lockfile;
- a pure renderer entry `renderFrame(state, t, {view, theme, size, pieceStyle})` with no DOM or `window`, tested in plain Node;
- one `config` module holding every number tests need (12 px, 1.5%, 4 and 6 px, 1.25% and 5%, 600 ms, 100 steps, 11 actions, 0.5/1.0/0.5 s, 60 s, GIF sizes, text limits); tests import it;
- injectable clock and ID generator modules (needed by playback, GIF delays, undo windows, Telegram verifier later);
- the placeholder page makes zero third-party and zero backend requests, asserted by a Playwright test (the M4 guard); console errors, unhandled rejections and failed requests fail e2e tests;
- test-hook policy: `data-testid` naming, a read-only state export only in test builds.
My additions: (1) an i18n message-catalogue function and a lint rule against literal UI strings, so STORY-085 is not a retrofit (2 to 3 h; section 7 asks the PM whether to move that part into 094); (2) the "Commands" section of `sdlc/project.md`, which does not exist; (3) one aggregate command (`test`) that runs type check, lint, unit and the e2e smoke, because the role rule says run the full suite before every commit; (4) a pre-commit or pre-push hook decision (devops).

Dependencies: none, but the stack decision. Gates: none; the remote repository stays out of scope.
Technical subtasks: repo layout and package manifest; TypeScript, lint, format config; bundler config with a `worker` entry and a CSP-friendly build (no inline scripts, worker as a separate file, not a blob URL); Vitest config and the first pure-renderer test; Playwright config with a request-guard fixture; `config`, `clock`, `ids` modules; i18n stub; `.gitignore` (private data, `.env.local`); the Commands section.

#### STORY-001 Full court, true to scale

Ready? **R+.** M, 10 to 16 h.

Gaps:
- **Portrait rotation of the Full court** is not in the story AC. docs/01 section 5 item 5 and DS 3.3 say the court is drawn vertical on a tall board and horizontal on a wide one, Side 1 attacking up or right. QA's AC-S001-1 measures 2.0 plus or minus 0.5% "after the portrait rotation". The prototype derives portrait from the board area's aspect (`ah>aw`), not from device orientation, so a tall desktop window also rotates the court. Add to the AC. Rotation is a render transform only; stored positions stay canonical.
- "Correct markings" is untestable; take QA's numeric AC (halfway line at 50%, centre circle 3 m, penalty arcs 6 m, penalty mark 6 m, second mark 10 m, goal 3 m, tolerance 1%). QA flags that DS 3.2 says a 3 m line joining the arcs while QA recalls 3.16 m in the Laws of the Game; the designer must cite the source. Open since v1.
- "Matches DS 2.6" is a visual claim with no baseline: golden images need a pinned environment and designer approval (QA 7.1). A WebKit rendering of the same SVG will differ from Chromium; decide whether goldens are Chromium-only.
- Wood tokens and the plank pattern come from DS 2.6 and the prototype `THEMES`; confirm the designer's token file is the source, not the photo (third-party branding is not reproduced; the photo is "reference only", docs/01 3a).
- Frame, padding, 2 m out-of-play margin (court drawing 440 x 240 units), and "resize is debounced and frozen while a pointer is down" (AC-S005-4, iOS URL bar) are DS requirements that belong here or to 003.
- The renderer shape (SVG-only, or scene description, see Summary item 2) must be decided first.

Subtasks: court model in 10 cm units (400 x 200 plus margins); pure `courtScene(view, theme)`; SVG backend; Wood token set; fit and rotation function (board area to scale and transform; exposes `drawnWidth()` for thresholds); `ResizeObserver` with debounce and freeze; unit tests for marking geometry; resize and rotation invariance test (normalised positions within 0.001); one golden image per standard size after designer approval.
Dependencies: 094. Gates: none.

#### STORY-002 Eleven pieces, default layout, goalkeepers

Ready? **R+.** M, 8 to 12 h.

Gaps:
- The default positions are not in the story. DS 4.5 and the prototype `DEF.full` give them (GK 1, field 2 to 5, a 1-2-1 diamond per OQ-22, Side 1 attacks right or up, ball at the centre). Link them in the AC. QA wants a 0.5% tolerance.
- The AC says "11 pieces appear on the right halves" and nothing on **focus and tab order** (DS 11: Side 1 GK first, then by number, Side 2, ball), **aria-label format**, **hit area** (48 px hit versus 36 to 40 px visual; clustered presets such as Corner will have overlapping hit areas, so "topmost wins" must be tested) or the **number contrast helper** (auto black or white on custom fills).
- The "Goalkeeper" toggle that moves the GK role to another piece (DS 4.3; QA AC-S002-2 expects it) belongs to no story AC. I suggest attaching it to STORY-009 (piece popover). Ask PM.
- The default ball is white with a pattern (DS 4.4). STORY-010 (derived colour) comes later; ship the fixed white default now and leave the derivation as an interface.
- A GK badge "hidden below 36 px, ring and blue remain" is a size-dependent rendering rule: the renderer takes piece pixel size as input.
Subtasks: piece model and IDs (`a1..a5`, `b1..b5`, `ball`); default layout data; piece scene (disc, side ring, GK ring and badge, ball pattern); labels (number only in this story); aria and focus order; "Side 1 / Side 2" string lint.
Dependencies: 001. Gates: none.

#### STORY-003 Drag with bounds and move threshold

Ready? **R+ with one question.** L, 14 to 22 h, because the pointer state machine and the cancel cases are the hard part, and real-device iPad work is separate (STORY-116).

Gaps and decisions:
- **Idle sub-threshold.** See Summary item 7. Proposal: the "Move too short, piece returns" rule applies only while recording; when not recording a short drag simply moves the piece (a tap below the start threshold still selects). Needs PM and QA (AC-S003-3, AC-S022-7).
- The AC lists two thresholds but not the cancel list that QA lists (Esc, `pointercancel`, window blur, second finger, rotation mid-drag) or the 600 ms keyboard merge (that is STORY-004). Adopt QA's AC-S003-3 to -10.
- "Last dragged on top" conflicts with DS 4.4, which keeps the ball always on top (the prototype's `raise()` keeps the ball last). Pick: the ball is always on top.
- Bounds: Full court clamps to court plus 2 m. Half court uses a normalised per-axis margin (x 192 to 416, y -12 to 212 canonical units, DS 3.6), never metres. The Half court itself is STORY-006, but the clamp function should take the view geometry from the start.
- Touch plumbing (all in DS 10): `touch-action: none` on the board, `overscroll-behavior: none`, `-webkit-touch-callout: none`, `user-select: none`, pointer capture, `preventDefault` on pointer down. Pinch and double-tap zoom must stay possible outside the board. I cannot prove from the source that `touch-action: none` alone stops iOS Safari from rubber-banding or zooming on a board nested in a scrolling page; SP-2 tests it.
- The prototype tests thresholds only at commit and does not handle Esc or blur. Do not copy that.
- The lift offset (OQ-14: "no lift offset unless testing shows a problem") has no hook; add a config value with default 0.
Subtasks: pointer state machine as a pure function (idle, pressed, dragging, cancelled) with injected thresholds; `drawnWidth()` consumer; clamp function; board integration (capture, z-order, cursor); Playwright tests with mouse, and touch where WebKit allows it; keyboard cancel (Esc).
Split: 003-A (state machine, pure, 6 to 8 h) and 003-B (integration, bounds, DOM, tests, 8 to 14 h). Dependencies: 002 (and 001). Gates: none.

#### STORY-022 Record steps (one drag, one step)

Ready? **R+.** L, 16 to 24 h. Splitting is the right move because the data model decides everything that follows (merge, split, undo, GIF, save).

Gaps:
- The AC covers the happy path. QA's AC-S022-1..10 add what is missing: initial frame equals the current view layout; counter counts steps, not actions; four recording cues (dot, word, frame, button shape) that are not colour alone; lock list while recording (view, labels, colours, GK role, identity) with a visible reason; confirm before Record when a finished unsaved recording exists; a step stores `after` keyframes and a `schemaVersion` and round-trips unchanged.
- **Keyframes versus derived positions.** docs/04 stores `after: number[]` per step; the prototype derives positions from `start + actions`. Storing both gives a consistency problem (an edit that updates one and not the other). Proposal: store actions and a start layout, treat `after` as a validated cache, and test equality. Ask the architect.
- **Coordinate unit.** DS and prototype use units of 10 cm (court 400 x 200). docs/04 says integers in 1/100 m. These differ by a factor of ten and decide rounding and the Rules size limits. Ask the architect and devops to pick one.
- The state machine (idle, recording, review, playing) is not described anywhere as one thing; the prototype scatters it across `S.mode`. Define it once, with a table of which controls are enabled in which mode.
- Ghost, dashed path and arrow for the active step (DS 7.4, AC-S032-4) are in no AC but are part of the designed experience and of the GIF frame (the prototype draws arrows in the GIF). Decide whether they are in 022 or 023.
- Presets, 100-step cap and 80-step warning are referenced from here but belong to 111 and 029. The cap check must be in the reducer from the start.
- Undo (027) needs the model to be an operation log or snapshot stack from day one. Design 022-A for it even though 027 is later.
Subtasks (022-A): types (`Piece`, `Action`, `Step`, `Recording`); pure reducer for `startRecording`, `commitDrag`, `stop`, with cap and threshold from `config`; schema version and a validator; property tests; (022-B): mode machine, Record and Stop controls, counter, indicator, lock hooks, zero-step message, confirm dialog, announcements.
Dependencies: 003. Gates: none.

#### STORY-031 Playback

Ready? **R+.** M, 10 to 16 h.

Gaps:
- The AC says playback **loops**; the prototype stops at the end and has no loop. AC-S031-7 states "no extra end hold", loops forever, total 0.5 + 1.5 n seconds. Implement exactly one `timeline(recording)` returning segments, and derive playback position, scrub, step jump, GIF delays and tests from it. The prototype hard-codes 0.5, 1.5 and 1.0 in at least four places (`totalTime`, `stepStart`, `posAt`, `gifSecs`).
- **Playback must not overwrite the stored layout.** The prototype's `setT` assigns `V().pos`, so playing back changes the view's stored positions. Keep the board layout separate from the playback frame.
- Clock handling: after the tab was hidden, `requestAnimationFrame` resumes with a large delta; use a clamped delta or an absolute start time. Pause and resume must continue from the same time (AC-S031-3).
- Controls disabled in playback (drag, view switch, Reset, Record), Settings reachable, `prefers-reduced-motion` behaviour (AC-S031-6), pieces without an action stay still, linear interpolation tested at 0, 25, 50, 75, 100% within 1 px.
- Step highlight on the court, a caption area (title, description up to four lines) and the transport controls belong partly to 033.
Subtasks: `timeline()`; `positionsAt(recording, t)`; playback controller (clock, play, pause, stop, restart, loop); mode wiring and control locks; reduced-motion path; unit tests (interpolation, final positions equal recorded, no drift for N = 1..100).
Dependencies: 022 (data), config. Gates: none.

#### STORY-034 GIF feasibility spike

Ready? **R+, but re-scope.** L, 20 to 28 h including device sessions. See SP-1 for the full plan. Changes to the story:
- Depends on the renderer and `timeline()`, not on playback UI; it can start as soon as 001, 002 and 031's `timeline()` exist.
- Benchmark inputs B1 to B4 from QA (30 single-action steps Wood; 30 steps with 11 moving pieces Blue; the same on Half; phase 4 with photos) must be fixtures in the repository, so two runs are comparable.
- It must also test 39 steps (the allowed maximum), 10 consecutive exports, cancel, and the tab being hidden (iOS suspends a backgrounded tab; a Worker may be killed).
- Pass thresholds: at most 20 s and 3 MB on the reference device, hard cap 8 MB (backlog). The desktop is not a reference. The owner's 10.5-inch iPad is the worst case.
- The spike result is recorded where? QA says a note in `docs/`; the developer role says no separate reports. Section 7 asks the PM.
Gates: needs a delivery path to the devices (SP-8), the owner's iPad and iPhone (QA O-2).

#### STORY-035 GIF generation

Ready? **B** until the spike chooses the architecture. XL, 28 to 44 h. Proposed split:
- **035-A encoder core** (pure, unit-tested, no DOM): GIF89a writer with loop extension, frame delays in centiseconds from `timeline()` (rounding drift: 10 fps is exact, but delays must sum to the total within one frame, AC-S035-3), palette builder, quantiser, LZW with a typed-array output, identical-frame merging, and the changed-region plus transparent-index optimisation if the spike shows it is needed. 
- **035-B frame renderer and Worker pipeline**: whatever backend the spike picks; the caption strip (`i/n Title`, ellipsis), credit line from `config`, bundled font (see below), `ImageBitmap` or `ImageData` transfer, progress messages, cancel by terminating the Worker, memory discipline (encode frame by frame; the prototype keeps every frame's index array).
- **035-C length guard and indicator** (S, 4 to 6 h): total = 0.5 + 1.5 n; "Animation N s / 60 s" indicator in recording, review, playback and detail; warning at the 40th step; disabled Download GIF and Share with the reason; merge back re-enables. This is in AC-S035-11 and DS but only half-written in the backlog.
Hidden work:
- **Fonts.** AC-S035-8 requires two exports to be pixel-identical, which needs a bundled font; the prototype uses `system-ui`. A font drawn inside an SVG rasterised as an image cannot load external fonts, so it must be embedded as a data URL inside the SVG, or the canvas twin must load a `FontFace` (supported in Workers? unverified on the iPad). The caption must render Cyrillic and Ukrainian, so the font must include those glyphs.
- **Half-court GIF** frame (stretched 2:1 area, goal at the top, Side 1's attacking half) is part of the frame renderer, not an afterthought.
- **Theme** is a renderer input; palette banding per theme (yellow on wood) must be checked.
- Colour palette: the prototype builds one 256-colour palette from four sample frames. Anything moving that was not in those samples quantises badly. The spike checks it.
- Size versus the 60 s rule: see Summary item 1.
- Determinism (AC-S035-8), decoder-based verification (an `omggif`-like decoder in tests, licence check), pixel parity with the board within a tolerance QA must define (anti-aliasing differs between SVG and canvas).
Dependencies: 034, 031 (`timeline()`), 001, 002. Gates: none.

#### STORY-037 GIF progress, cancel, limits

Ready? **R+.** M, 8 to 12 h. Treat as part of the GIF slice: 035 cannot meet AC-S035-1 without a determinate progress dialog. Gaps: focus trap and restore, `progressbar` role, 10% live announcements, Escape cancels, result over 8 MB message, worker error with Retry, double press, navigation away, tab hidden, ten exports with bounded heap (AC-S037-1..6), and "Keep this tab open" wording for iOS. Dependencies: 035-B.

#### STORY-036 Download GIF button

Ready? **R+.** S to M, 5 to 8 h plus device time. Gaps: placement on the board after Stop and in playback (DS 7.1, 8.1); disabled with a visible reason (no steps, over 60 s); generic file name; Safari and Telegram in-app browsers differ in how a download works, so the DS plans a second "Share or save to Photos" button using `navigator.canShare({files})` (needs HTTPS; unverified on the iPad). The backlog AC does not mention Share at all, while AC-S035-11 disables both "Download GIF and Share GIF". Align. Dependencies: 035, 037.

### 2.3 Neighbours in phase 1 (lighter)

| Story | Verdict | Size (rough h) | Note |
|---|---|---|---|
| 004 Keyboard moves | R+ | M (8-12) | PM says P2 but docs/01 and QA phase 1 plan include it; a11y baseline needs it. Merge window 600 ms; live-region announcement; focus ring on three themes |
| 005 Wide desktop board | B (designer layout) | M (10-16) | depends on the final desktop layout (panel collapse or overlay); goldens at three desktop sizes |
| 006 Half court | R+ | L (14-22) | stretch cap 2.2:1, letterbox, circles stay round, "schematic" marker, Side 1's attacking half, goal at top in every orientation; first-entry rule is 007 |
| 007 Per-view state | R+ | M (8-12) | one `Board` state with two layouts; first-entry placement and its Undo toast |
| 008 Reset per view | R+ | S-M (5-8) | confirm with step count, 8 s snackbar, disabled while recording and playing; needs a board-level Undo mechanism (below) |
| 009 Labels and popover | R+ | M (10-14) | include the GK toggle (see 002); keyboard and iPad on-screen keyboard (118); grapheme counting for limits |
| 010 Ball always distinct | R+ | M (10-16) | CIEDE2000 and contrast helpers exist in the prototype (`dE00`, `contrast`); port with unit tests against published CIEDE2000 reference pairs; per-theme safe set from the designer |
| 011 Guest persistence | R+ | M (8-14) | schema version and migration from day one; quota and blocked-storage handling; two tabs overwriting each other (last write wins, or `storage` event); Safari 7-day clearing (DS 10.1); throttled writes during drag |
| 013-017, 019 Settings and themes | R+ | M each (013 8-12, 014 8-12, 015 6-8, 016 10-14, 017 3-5, 019 2-3) | the prototype's header theme strip is prototype chrome (C-20); contrast checks per theme; three goldens sets |
| 021 Colour lock | R | S (3-4) | trivial once the mode machine exists |
| 023 Step list | R+ | M (10-14) | 100 rows responsive; phone strip or sheet, desktop panel |
| 024 Add to current step | R+ | M (8-12) | replace and net-zero rules are subtle; property tests with 027 |
| 025 Merge, 026 Split | R+ | S-M (5-8), S (3-5) | refusal rule, toast text with dropped title |
| 027 Undo | R+ | M-L (12-18) | operation-based; property test with random operation sequences (AC-S027-1); three other undos exist (below) |
| 028 Title and description | R+ | M (8-12) | counters by grapheme cluster; `dir="auto"`; auto-title regeneration rule |
| 029, 030 Limits, leave warning | R | S (3-5) each | `beforeunload` plus in-app dialog; restore after a hard kill needs 011 |
| 032 Simultaneous playback | R | S (2-4) | free if the model and `timeline()` are right; mostly tests |
| 033 Playback controls | R+ | S-M (6-10) | previous, next, scrub; 44 px targets |
| 084 Accessibility baseline | R+ | L (16-24, spread) | do not leave it to the end; see section 2.4 |
| 085 i18n | R+ | M (8-12) | mechanism in 094; ICU plurals for RU and UK come in phase 2 |
| 087, 088, 089 | see 2.4 | | |
| 101 Shell and navigation | R+ | M (10-16) | guests see Board and Login only (BD-21) |
| 102 States | R+ | M (8-12) | |
| 109 Preset picker | R+ | M (12-18) | dependency on 027 not needed; side menu by designer |
| 110 Six layouts | B (data from designer) | M (6-10) | geometry invariants as tests (inside bounds, pairwise distance at least one piece diameter at 360 and 1280 px) |
| 111, 112 | R+ | S-M (5-8), S (3-5) | |
| 115-120 iPad stories | R+ | 115 M-L (12-20), 116 M (8-14 plus device), 117 M (8-12), 118 M (8-12), 119 M (10-16 plus device), 120 S (4-6) | all need the physical iPad; schedule device time |
| 122 iPad pass | QA-led | dev support S (4-8) | |

### 2.4 Hidden work and cross-cutting items in phase 1

- **Four different "Undo" mechanisms**, with different lifetimes: recording operations (027, no time limit, inside a recording); the half-entry toast (007, returns to Full and leaves Half "not yet opened"); the preset toast (109, restores previous positions and possibly the previous court); the Reset snackbar (008, 8 s, restores a discarded recording). Design a small board-level operation stack with toast actions separate from the recording stack; otherwise they will be implemented four times and conflict. The prototype's `applyPreset` closure-based Undo is a warning of what happens.
- **Board state shape.** One `BoardState` with two view layouts, settings, recording, mode. Persisted form equals the future saved-tactic form where possible (plus `schemaVersion`), so STORY-057 later is a mapping, not a redesign.
- **Accessibility** is spread across stories: pieces as `role=button` with labels, one tab stop each, arrow-key moves, live announcements, focus trap and restore in dialogs, 44 px targets, reduced motion. Give each story an a11y line in its Definition of Done and keep STORY-084 as the audit, not as the place the work starts.
- **iPad Safari quirks** to plan for (all unverified here, to be tested in SP-0, SP-2): URL bar collapse resizing the board during a drag; `100vh` versus visual viewport; `visualViewport` and the on-screen keyboard; safe-area insets; rubber-banding; double-tap zoom on buttons (use `touch-action: manipulation`); the long-press callout; storage clearing after seven days; Split View down to 320 px; whether the Apple Pencil triggers Scribble inside the label fields; canvas memory limits.
- **Offline (088)** needs a Service Worker. Questions: cache strategy and versioning, how a new build replaces a cached shell without trapping users on a stale version, how it coexists with Hosting `no-cache` for HTML (docs/04 9), Telegram in-app browser behaviour, and whether the guest request guard (M4) counts SW fetches. Estimate M-L, 12 to 20 h. Needs a secure context, so it cannot even be tried over plain LAN HTTP (SP-7).
- **Performance (087)**: 2.5 s drag-ready at p75 on the reference phone; initial JavaScript at most 200 KB compressed; drag input to paint at most 16 ms median on desktop. A reference Android phone is not named (QA O-1), so CI uses Chromium with 4x throttling as a proxy.
- **Golden images and parity tests** need a pinned environment and bundled fonts, and a written tolerance. They are real work for me (hooks) and for QA (baselines).
- **No monitoring in MVP** (STORY-098 is v1) and no analytics. Field failures in the Telegram in-app browser or on the iPad will be invisible. Cheap mitigation: a hidden local diagnostics panel (browser capabilities, last error) the owner can screenshot. I propose it as a small task, not a story.

## 3. Phases 2 and 3, lighter pass

Hours are even rougher here (plus or minus 70%). I have no platform clone and no emulator; sizes follow `docs/04`.

### 3.1 Phase 2

| Epic and stories | Size (rough h) | Risk | Flags and hidden work |
|---|---|---|---|
| **EPIC-005 Login.** 040 Telegram login | XL (30-50) | High | Verifier (hash, `auth_date` freshness, replay), custom-token minting with an opaque `u_` UID and a server-only `telegramIndex`, `invitation_required` with no account creation, client widget, error UX, webview behaviour. Needs IAM `signBlob` permission, Secret Manager and a bot per environment (all owner or devops approvals). Split: 040-A pure verifier with a synthetic token and fake clock; 040-B API endpoint on emulator; 040-C client widget and session; 040-D staging smoke in the Telegram in-app browsers |
| 041 Login keeps the board | M (8-12) | Medium | a redirect flow reloads the page: pending-action state and the 011 persistence must survive; invitation token survives login without being logged |
| 042, 043 | S-M (5-8), M (8-12) | Low | account deletion is really STORY-080 |
| **EPIC-006 Teams.** 045 first Admin | S-M (4-8) | Low | two documents on the emulator; production procedure later |
| 046 Create and rename team | M (14-20) | Medium | API plus Admin screens plus tests |
| 047 Team admin appointment, promote, audit | L (16-24) | Medium | separate promote call, self-promotion by design (audited), last-admin guard, creator cannot accept own invitation |
| 048 Delete team | L (20-30) | **High** | `deleting` state closes the team first; resumable cascade in batches of at most 500; request time limits; idempotent repeat; typed-name confirmation; no restore. Fault-injection tests |
| 049 Invitations | L (24-36) | **High** | 128-bit token, hash-only storage, fragment link, neutral-response byte equality (status, body, headers, timing tolerance), single-use race, expiry boundary, revoke race, rate limits. Test numbers N17 to N20 and N35 to N40 |
| 050 Join | L (16-24) | High | one transaction; cap of 5 teams; creates account and membership together; already-member no-op |
| 051, 053, 054 | M (8-12), M (8-12), S-M (5-8) | Low | no Telegram ID in any list (123) |
| 052 Leave and remove | L (20-30) | **High** | anonymising pass sets `authorUid` null on tactics and comments in resumable batches; membership revocation within 5 s including open listeners; account disable within 30 s |
| 055, 056 | M (tests, 8-12), S-M (5-8) | Medium | mostly tests |
| **EPIC-007 Library.** 057 Save | L (20-30) | High | write path PP-3 decides Rules or API work; tactic validation; limits; login interruption on Save |
| 058, 059 | M (10-16), M (8-12) | Low-medium | thumbnails drawn by the shared renderer in the viewer's theme; many thumbnails can be slow, so lazy draw |
| 060 Detail | L (14-20) | Medium | playback, GIF, comments container, uniform "not found" |
| 061 Edit, delete | M-L (12-18) | Medium | former-member delete exception |
| **EPIC-008 Comments.** 064, 065 | M (10-14), S-M (5-8) | Medium | rate limits (5 per minute, 30 per hour); delete matrix N41 |
| **EPIC-010.** 079 Notice | S-M (4-8) | Low | legal wording is the owner's |
| 080 Immediate deletion | L (24-36) | **High** | many paths (leave, remove, roster, team delete); marker-scan tests over database export, storage and DOM |
| 081, 082, 100 | M (8-12), S (ops), M (8-12) | Medium | OQ-D3 outcome shapes the notice and restore procedure |
| **EPIC-012.** 090 Isolation tests | XL (40-60) | **High** | the devops matrix N1 to N50 is about 50 groups; data-driven role matrix; emulator suite in the `platform` repo; QA owns the mapping, I write much of the harness |
| 091 to 093 | M each (8-12) | Medium | quotas, rate limits, validation |
| 123 Opaque UID and no ID leak | M-L (14-22) | Medium | ID-leak scanner over every readable document and API answer |
| 086 Russian and Ukrainian | M-L (12-20 dev, plus translator time) | Medium | plural forms (RU has three, UK has three), pseudo-locale at +40% text, layout at 200% text zoom, translations must come from the owner or reviewers |
| 096, 097 CI and deploy | S-M (6-10), L (devops) | Medium | PP-5 decides CI minutes and automatic versus manual deploy |

Phase 2 hidden work worth naming:
- **Two repositories.** The Rules, API and Auth changes live in `platform`, which is private and not visible to the current `gh` account (docs/04 section 1), and whose default branch is not `main`. My work there is gated by PP-4 and PP-1; it must be a separate task with its own tests.
- **The Rules test matrix is the product's real quality gate** (R7, QA top risk). Budget a quarter to a third of phase 2 effort for it, and build it data-driven (one role-by-capability table drives rules tests, API tests and a UI smoke, QA 7.5).
- **Pinned platform contract.** The UI imports shared client and policy code from `platform` at a pinned commit (docs/04 9). Version drift is a risk (P10).
- **Telegram in-app browser** behaviours (popup blocking, back button, swipe to minimise, session persistence per tab) make "login works" a device task, not a unit-test task.
- **Admin screens versus hand-run procedure** (OQ-R9): hand-run team CRUD would remove roughly 40 to 60 hours (046, parts of 047, 048 UI); docs/01 already names this as the first cheaper option. I support keeping it as a pre-agreed fallback.

### 3.2 Phase 4 (called phase 3 when this section was written; renumbered 22.12.2026)

| Epic and stories | Size (rough h) | Risk | Flags and hidden work |
|---|---|---|---|
| 067 Roster, 068 Squads, 069 Apply squad | M-L (14-20), M (10-14), M (8-12) | Medium | squad validation (exactly 4, unique, same team, 12 per team) needs the API if Rules cannot check it; Undo for apply; locked while recording |
| 070 Roster reference in tactics | M (8-12) | Medium | overrides DS 4.7 (copies pictures) and docs/04 name snapshot; renderer must fall back to a numbered disc on a missing id; ID leakage tests |
| 071 Photo upload and crop | XL (30-45) | **High** | crop UI that works with touch, Pencil and keyboard; EXIF orientation; WebP encode detection with JPEG fallback (SP-3); **iOS canvas area limits** (reported 16.7 megapixels, so the 24 MP input limit needs a downscale step, `createImageBitmap` resize options or stepwise draw; unverified, SP-3); memory on the old iPad; consent checkbox and record; rules for data URLs; 128 x 128 output within 60,000 characters |
| 072 Photos style | M (10-14) | Medium | ring contrast 3:1 on three themes; lazy image decode; numbered-disc fallback; never a broken image |
| 073 Built-in stickers | M (8-12) | Low | needs the designer's assets, about 12 heads, one manifest; no ball-like image |
| 074 Uploaded stickers | M-L (14-20) | Medium | same pipeline, PNG with alpha fallback may exceed the 60,000-character limit |
| 075 GIF with photos | M (10-16) | **High** | decoded `ImageBitmap`s transferred to the Worker; palette and size pressure (R25); automatic flat-disc fallback; with and without choice |
| 076 Link roster to account | M (8-12) | Low-medium | |
| 080, 081 (from phase 2), 083 | | | immediate-deletion paths for roster and photos are the gate |

Gates for phase 4: OQ-9 (legal check on minors' photos) and OQ-D3 (backups against "immediate deletion"). Both are owner or devops actions, not mine; I only note that they sit on the critical path at the end.

## 4. Technical spikes to run first

Each spike has one question, a time-box, exit criteria, and what the answer changes. Time-boxes are working days of one developer; at the end of the box I report a verdict even if it is "not proven". The order below is the order I would run them. SP-0 and SP-8 come before any sprint work that depends on devices.

### SP-0 Capability probe on both Tier-1 devices (and QA's AC-CAP-1)

- **Question:** which of these exist and behave on the 10.5-inch iPad and the iPhone 17 Pro in Safari, and in the Telegram in-app browser later: Pointer Events and pointer capture; `touch-action: none` effect; Web Worker; module workers; `OffscreenCanvas` and its 2D context in a Worker; `createImageBitmap` with options; canvas `toBlob('image/webp')` (does the blob type come back `image/webp` or `image/png`?); WebP decode; `FontFace` in a Worker; `navigator.canShare({files})` and `share`; `visualViewport`; `localStorage` quota; `devicePixelRatio`; iOS and iPadOS version; Service Worker availability (needs HTTPS).
- **Time-box:** 0.5 day to write a one-page static probe that prints a table (QA runs it, I read the table); plus 30 minutes on each device.
- **Exit criteria:** a filled table of "yes, no, unknown" per feature and device, pasted into the task. It answers: SVG-on-main versus canvas twin (SP-1), WebP or JPEG path (SP-3), whether OffscreenCanvas is available on the older iPad.
- **Needs:** SP-8 (delivery), the devices (QA O-2).

### SP-1 GIF encoding feasibility (STORY-034, the biggest unknown)

- **Question:** can a 30-step recording (and a 39-step one) be turned into a GIF in a Worker within 20 s and 3 MB (hard cap 8 MB) on the older 10.5-inch iPad, with the page staying responsive, without crashing the tab, ten times in a row?
- **Time-box:** 3 working days (about 24 h): day 1 desktop with a Node harness and a size study; day 2 variants in the browser; day 3 the two devices. Stop at day 3.
- **Method:**
  - Fixtures B1 to B3 from QA (B4 in phase 4) plus a 39-step case, in the repository.
  - Variants: **V-A** a straight port of the prototype's encoder (full frames, main-thread raster) as the baseline; **V-B** main-thread SVG raster, Worker quantise and LZW with typed arrays and frame-by-frame streaming; **V-C** Canvas 2D twin in `OffscreenCanvas` in the Worker (only if SP-0 says it exists on the iPad); **V-D** V-B or V-C plus changed-region frames with a transparent index; **V-E** lower frame rate during moves (8 or 6 fps) and a smaller frame, if V-D is not enough.
  - Measure per variant and device: total time, longest main-thread task, file size, peak memory if available, whether Cancel stops within 1 s, 10 consecutive runs, behaviour when the tab is hidden mid-export, whether the file can be downloaded and shared.
  - Check text: embedded font in the SVG versus `FontFace` in the Worker, with a Cyrillic caption.
- **Exit criteria:** a go, a conditional go, or a no-go table.
  - Go: B1 at most 20 s and 3 MB on the iPad, B2 and B3 under the 8 MB cap, no tab crash in ten runs.
  - Conditional: size or time only met by V-D or V-E; list the quality cost and ask the owner.
  - No-go: the fallback ladder is smaller frame, fewer fps, a lower step limit than 39, or server render (which needs the platform and PP-1; owner decision).
- **What it changes:** the renderer's shape, the Worker design, the 39-step rule (AC-S035-11), and the 3 MB and 8 MB figures. 
- **Honest uncertainty:** my size estimate in Summary item 1 may be off by a factor of two either way. The Wood plank pattern compresses worst; a flat floor in the GIF might be allowed by the designer.

### SP-2 Touch drag, Pencil and gestures on the iPad

- **Question:** with `touch-action: none`, pointer capture and the DS 10 settings, does a finger or Pencil drag on the SVG board move a piece accurately, without scrolling, rubber-banding, zooming, edge-swipe back, or the callout, in portrait, landscape and Split View; and does 11-piece dragging hold at least 45 fps on the older iPad?
- **Time-box:** 1 day (build a minimal page with the real court and eleven pieces; then a device session).
- **Exit criteria:** a checklist per device: drop precision within 1 px of the pointer (finger: plus the lift offset, none by default; Pencil: pointer), no page movement, second finger ignored, `pointercancel` handling, URL-bar collapse effect, drag near the 16 px screen edge, Telegram in-app browser later. Frame rate by Web Inspector from the owner's Mac. If a finger covers a 36 px piece badly, report with a screenshot so the lift offset (OQ-14) can be decided.
- **What it changes:** STORY-003 details, STORY-116, whether a lift offset is a setting.

### SP-3 WebP encode probe and image limits (feeds phase 4, but cheap, so inside SP-0)

- **Question:** does canvas on these devices encode WebP or silently return PNG (QA believes Safari returns PNG); how large are 128 x 128 outputs for a real photo, a flat drawing and a transparent PNG sticker in WebP, JPEG and PNG; what is the largest image the canvas can handle (the 24 MP input limit versus the iOS canvas area limit)?
- **Time-box:** 0.5 day, in SP-0's page.
- **Exit criteria:** which format wins on each device; the output size table against 60,000 base64 characters (about 45 KB binary); whether `createImageBitmap(file, {resizeWidth,...})` works to downscale before drawing; the largest tested input that did not crash.
- **What it changes:** STORY-071 and 074 design and the "JPEG is the normal path" assumption.

### SP-4 Telegram login widget in the Telegram in-app browser (phase 2 entry; gated)

- **Question:** does the Telegram Login Widget (redirect form or popup form) complete inside the Telegram in-app browser on iOS and Android; does the page survive the round trip with the guest board intact; does the session persist; does the invitation fragment survive?
- **Time-box:** 1 day plus waiting on the gates.
- **Needs (all gated):** a test bot (approved in decision 21 as a concept; creating it is an owner action), a domain reachable over HTTPS (BotFather `/setdomain` allows one domain per bot), PP-6 and OQ-11 for the real one. Until then it can be done with a throwaway page behind a temporary HTTPS URL only if the owner approves; otherwise postpone.
- **Exit criteria:** works, works only with the redirect form, or does not work; if it does not, the deep-link fallback in docs/04 5.1 is built instead. I cannot verify any of this today.
- **What it changes:** STORY-040 split, STORY-041, and PP-6.

### SP-5 Firestore data-URL size and Rules string limits (phase 4 entry; no gate)

- **Question:** do 128 x 128 inline images stay under 60,000 characters in the real output formats; does a Rules `size()` check on a string behave as the sketch assumes; what does a roster query with 30 inline images cost in bytes and reads?
- **Time-box:** 0.5 day, on the emulator in a scratch directory (no platform clone needed for a throwaway rule file).
- **Exit criteria:** a table of sizes (from SP-3), a passing and a failing write case, a measured roster payload.
- **What it changes:** whether stickers need a smaller limit or JPEG quality steps, and the estimate for STORY-071 and 074.

### SP-6 Custom-token session against the Auth and Firestore emulators (phase 2 entry; no cloud)

- **Question:** can a custom token with an opaque `u_` UID and a `futsal` claim sign in on the emulator and pass the sketched Rules (`tg()`, `gate()`, membership); does the 30 s ACL cache and 5 s listener revocation hold in a test?
- **Time-box:** 1 day.
- **Exit criteria:** the Rules sketch in docs/04 6.4 passes a first dozen of the N-tests on the emulator; the revocation timing is measured.
- **What it changes:** confidence in the platform approach before PP-1 is asked in earnest. It requires the `platform` code as input, which needs PP-4; if that is not available, build a scratch emulator project from the sketch.

### SP-7 Offline shell and update strategy (phase 1 late)

- **Question:** can a Service Worker give "opens offline after first load" on iOS Safari and the Telegram in-app browser, and how is a new build handled without trapping a stale one?
- **Time-box:** 1 day. Needs HTTPS (SP-8).
- **Exit criteria:** works offline in Safari; the update path is described; behaviour after the 7-day clearing is noted. If the in-app browser does not support it, STORY-088's acceptance must name the browsers.

### SP-8 Delivery path for builds to the devices (not a spike of code, a decision, in sprint 0)

- **Question:** how does an unpublished build get onto the owner's iPad, iPhone and the Telegram in-app browser while the repository, hosting and deploy are gated?
- **Options:** plain HTTP on the local network (works for most of phase 1, not for Service Worker, share, clipboard); a locally trusted HTTPS certificate on the devices (needs the owner to install a profile); a temporary tunnel URL (a network service, so owner approval); a Hosting preview channel on a throwaway project (a deploy, so PP-5 and devops). 
- **Time-box:** 0.5 day of discussion and setup after the owner decides.
- **Exit criteria:** the owner can open the page on both devices, and attach Safari's Web Inspector from his Mac. Without it, SP-0 to SP-2 stall.

## 5. The prototype: what to reuse and what not to copy, and a risk list

### 5.1 Reuse (port into typed modules; the prototype is a reference, not the code base)

| What | Where in the prototype | How to reuse |
|---|---|---|
| Court geometry and marking data (10 cm units, 400 x 200, half-court viewport 192 to 416 by -12 to 212) | `geo()`, `courtInner()` | port to a court model plus a pure scene function; add numeric tests |
| Theme tokens (Wood, White, Blue) | `THEMES`, `themeVarsStr()` | move to a token file; the designer owns values |
| Colour maths: contrast, CIEDE2000, `textOn` | `lum`, `contrast`, `lab`, `dE00`, `textOn` | pure module, unit-tested against published reference pairs; I did not verify the prototype's implementation is correct |
| Piece anatomy, GK ring and badge, number contrast | `pieceBody()` | the visual spec; rewrite without string concatenation |
| Default layouts and preset data (six presets, owner-approved) | `DEF`, `PRESETS` | move to data files with tests for bounds and spacing (STORY-110) |
| Interpolation and the timeline formula | `posAt()`, `totalTime()` | become the single `timeline()` and `positionsAt()` |
| Drag, threshold and clamp rules | `tooShort()`, `clampC()`, pointer handlers | as specification; rewrite with the cancel list added |
| Recording semantics: add to step, replace, net-zero, merge refusal, split, snapshot undo | `commitMove()`, `mergeStep()`, `splitStep()`, `pushOp()` | as specification and test oracle for the reducer |
| GIF building blocks: palette, quantise, LZW, GIF89a writer, frame dedupe | `buildPalette()`, `quantise()`, `lzwEncode()`, `gifBytes()` | baseline V-A for SP-1, then rewrite with typed arrays, streaming and changed regions |
| Touch and tablet details: `visualViewport` keyboard variable, tapping a disabled button shows its reason | init block at the end | keep the ideas |
| Strings and wording for toasts, dialogs and warnings | throughout | move to the message catalogue |

### 5.2 Do not copy

- **The single file and the global `S` object.** Everything reads and writes one mutable global; `V().pos` is overwritten by playback; closures capture state for Undo. The app needs modules, an explicit state with pure reducers, and a boundary between core and UI.
- **HTML built by string concatenation with `innerHTML`.** The prototype escapes with `esc()`, but the QA checklist forbids `innerHTML` with user data and requires a lint rule. Names, titles, labels, comments and roster text must go through `textContent` or a templating layer.
- **Prototype-only chrome**: the "Theme (prototype only)" header strip (C-20), the demo role switcher, fake teams, `window.__proto` and `window.__lastGif` hooks, the synthetic invite codes (`Math.random`).
- **Hard-coded durations and numbers** scattered through the file (0.5, 1.0, 1.5, 12, 0.015, 6, 4, 100, 60, 640, 58). All go to `config`.
- **GIF on the main thread with all frame arrays and a JavaScript number array for output bytes.** It will not scale to 39 steps on an older iPad.
- **`system-ui` fonts in the GIF**, and the SVG-to-`Image` path as the only option.
- **No test seams**: no `data-testid`, no injectable clock, no pure renderer.
- **Direct `localStorage` writes** without schema version, quota handling or migration.
- **Third-party artwork.** The prototype and the DS reference a photo and a blue board image that carry third-party branding; neither is reproduced.

### 5.3 Risk list (developer view)

| ID | Risk | Likelihood | Impact | Mitigation and owner |
|---|---|---|---|---|
| DR-1 | GIF size and time exceed budgets on the older iPad; 39-step GIF exceeds 8 MB | High | High (a P0 feature) | SP-1 first; delta frames, lower fps; fallback ladder; owner decision on quality; PM to align AC-S035-11 with the 8 MB cap |
| DR-2 | Renderer architecture (SVG, canvas twin or scene list) chosen too late; parity drift between board and GIF | Medium | High | decide in sprint 0 with SP-0 data; parity tests with a stated tolerance (QA) |
| DR-3 | No delivery path to the Tier-1 devices before the gates open | High | High (blocks the iPad checks) | SP-8 in sprint 0; owner and devops |
| DR-4 | Older iPad lacks a needed API (OffscreenCanvas 2D, WebP encode, `createImageBitmap` options) | Medium | Medium-High | SP-0 before design; keep a main-thread path; JPEG path |
| DR-5 | iOS suspends the page or kills the Worker when the tab is backgrounded during export | Medium | Medium | spike test; "keep this tab open" copy; resumable or restartable export |
| DR-6 | Touch behaviour on real Safari differs from emulation (rubber band, callout, edge swipe); the DS says its checks were emulation only | Medium | High | SP-2 early and again at each sprint demo |
| DR-7 | Offline requirement (M4) forces a Service Worker with update-trap risk | Medium | Medium | SP-7; narrow the acceptance to named browsers if needed |
| DR-8 | Scope: the "first sprint" is about three sprints; PM and owner expect a demo early | High | Medium | re-label as the first slice; demo at each sprint end |
| DR-9 | Recording model changes later (merge, split, undo, save) force rewrites | Medium | High | design 022-A for operations from day one; property tests |
| DR-10 | Four separate Undo implementations diverge | Medium | Medium | one board-level operation stack with toast actions |
| DR-11 | Fonts and anti-aliasing make golden images and GIF determinism flaky | Medium | Medium | bundled fonts, pinned environment, tolerances agreed with QA |
| DR-12 | Cross-repo work (platform) blocked by PP-1 and PP-4, or breaks the family tools | Medium | High | emulator-first; additive Rules; flag off by default; devops owns release |
| DR-13 | Rules and isolation tests under-budgeted | High | High | treat as a first-class phase 2 deliverable (section 3) |
| DR-14 | Hard-delete cascade and anonymising pass exceed request time or leave half-deleted data | Medium | High | `deleting` state, resumable batches, fault-injection tests |
| DR-15 | Telegram widget does not work in the in-app browser | Medium | High | SP-4; deep-link fallback already designed in docs/04 |
| DR-16 | Safari clears local data after seven days (guest board and recording lost) | Medium | Low-Medium | one-time notice (STORY-120); Add to Home Screen later (121) |
| DR-17 | No error monitoring in MVP, so field failures are invisible | High | Medium | local diagnostics panel; request logs from the owner's devices |
| DR-18 | The project's rule files (`AGENTS.md`, `sdlc/rules.md`, `deploy.md`, history) are missing, so process decisions are unwritten | Certain | Low-Medium | PM and devops write them; this document proposes DoR and DoD (section 6) |
| DR-19 | Capacity unknown; one developer, part-time? | Unknown | High for dates | owner states capacity; plan in hours, not dates |

## 6. Definition of Ready and Definition of Done (proposal for ratification)

### 6.1 Definition of Ready (a story may move to "In progress" only if all hold)

1. Acceptance criteria are Given/When/Then with concrete numbers read from `config` (no "sensible", "correct"), and the matching `AC-S<nnn>-n` exist in docs/03 and agree with the story text.
2. The story is small enough: at most about 16 to 20 hours (size L at most); XL stories are split first.
3. Every dependency is Done, or the story names the stub it will use.
4. Gates that affect it (PP-x, OQ-x) are closed, or the story is explicitly limited to the part that does not need them.
5. Design: the DS section and prototype screen are named, and the designer has confirmed any visual that has no spec yet (for example tokens, assets, layouts).
6. Test approach is written: which layers (unit, component, e2e, rules, device) and which AC IDs go where.
7. Devices and browsers to check by hand are named (Tier-1 iPhone, Tier-1 iPad, Telegram in-app browser where relevant), and the delivery path to them exists.
8. Data: no private data needed; fixtures are synthetic.
9. UI strings are listed or covered by the catalogue; accessibility notes (focus, labels, announcements, 44 px targets) are in the story.
10. Spike results the story depends on are recorded.
11. Open questions are empty or explicitly deferred with an owner.

### 6.2 Definition of Done

1. Implementation matches the AC; every AC has an automated test whose title carries the AC ID, or a written reason it is manual.
2. Type check, lint, unit tests and the e2e smoke pass with the one aggregate command; the full suite was run before the commit (the command is recorded in `sdlc/project.md`, section "Commands", which I will add with STORY-094).
3. No `console.error`, unhandled rejection or failed request in e2e runs; for guest-board stories the zero-request test (M4) passes.
4. No hard-coded user-facing strings; text limits count grapheme clusters; user text never reaches `innerHTML`.
5. Accessibility: keyboard operable, visible focus, accessible names on icon buttons, 44 px touch targets, reduced motion respected, announcements for state changes, axe smoke has no serious violations; contrast checked on all themes that exist.
6. **iPad check** for any story that touches the board, dragging, dialogs, text input or export: a manual pass on the Tier-1 10.5-inch iPad in portrait and landscape (Split View when layout changed), recorded in the story with date, iPadOS and Safari version. A waiver is allowed only with a reason and a follow-up task. The iPhone 17 Pro is checked for the same stories. The Telegram in-app browser is checked from phase 2.
7. Performance: initial JavaScript within the 200 KB compressed budget; drag and interaction budgets from QA section 9 where the story touches them; no long task over 100 ms from the new code.
8. Visual goldens updated only through a reviewed "visual" change approved by the designer.
9. Documentation: "Result of implementation and verification" filled in the backlog story; `sdlc/project.md` updated if commands or structure changed; one line in `sdlc/history.md` (date, ID, what was done, up to 100 characters, no personal data); spike stories record their result as agreed (section 7).
10. Security and privacy: no secrets or private data committed; `git status` and `.gitignore` checked; no analytics or network call from the guest board.
11. One coherent commit per task with a message `feat|fix|docs: ... (STORY-NNN)`; status moved to "On review" and handed to QA. No push unless asked, and never to `main` without the gates in `sdlc/project.md`.
12. For phase 2 and 3: Rules and API tests for the story's cases pass on the emulator, including the negative cases from docs/04 6.7 that apply.

## 7. Questions

### For the architect (no architect agent exists in this project; the owner or the main agent should name who answers, otherwise I will take my defaults and record them)

1. Stack: language, bundler, UI layer (framework or none), test tools. My default is in STORY-094.
2. Renderer architecture: SVG on the main thread with Worker encode, Canvas 2D twin, or a scene description with two backends (Summary item 2). Who decides the parity tolerance?
3. Coordinate unit and type: 10 cm units as floats (prototype, DS) or integers in 1/100 m (docs/04)? Rounding rules for saved tactics?
4. Step storage: actions plus start only, or also `after` keyframes (docs/04), and which is authoritative?
5. State management and the undo model: a single store with pure reducers and an operation log? One board-level operation stack separate from the recording stack?
6. Local persistence format, schema version and migration policy; multiple tabs.
7. Module boundaries and how the UI imports shared code from `platform` (pinned commit, copy with a sync note, or a package).
8. Offline strategy: Service Worker or not (Summary item 6); cache and update model.
9. i18n library and plural handling for RU and UK.
10. Worker delivery under a strict CSP (separate file, not a blob URL), and fonts in Workers.

### For devops

1. How do builds reach the owner's iPad, iPhone and the Telegram in-app browsers before PP-4, PP-5 and OQ-11 are decided (SP-8)?
2. Can I use a throwaway test bot and a temporary HTTPS URL for SP-4, or must SP-4 wait for the name and the domain?
3. CI: is Playwright with WebKit acceptable on the planned runner, and what is the Actions-minutes policy (PP-5) for a suite that includes e2e and GIF tests?
4. Which Node version and which Firebase emulator version should I pin to match `platform`?
5. Headers and CSP for Workers, fonts and the Firebase SDK loaded on demand; `worker-src` and `connect-src`.
6. Who writes `sdlc/deploy.md` and `AGENTS.md`, and should I add a pre-push hook?
7. Which write path (PP-3) do you recommend, so that the data layer of STORY-057 can be designed?
8. Please confirm the Firestore backup and PITR check (OQ-D3) is planned before phase 4 planning starts.

### For the product manager

1. When a drag is shorter than the move threshold and recording is off, does the piece return (as the story text can be read) or stay (as the prototype does)? My proposal: stay.
2. Ball z-order: "last dragged on top" (STORY-003) versus "ball always on top" (DS 4.4). My proposal: the ball is always on top.
3. Rename the "first sprint" to "first slice" over sprints 1 to 3, and add STORY-037 to it; fix dependencies: 035 then 037 then 036; 034 depends on the renderer and `timeline()`, not on 031; 109 does not need 027.
4. AC-S035-11 versus the 8 MB cap: if even 39 steps cannot stay under 8 MB, which wins, the 39-step rule or the cap, and may the frame rate or size be lowered?
5. Where does the GK-role toggle live (DS 4.3, AC-S002-2)? I suggest STORY-009.
6. Portrait rotation of the Full court: add to STORY-001's AC.
7. Share button: add "Share or save to Photos" to STORY-036's AC, since AC-S035-11 already names it.
8. Where to write spike results: the story's "Result" block and `sdlc/history.md` (the developer role rule), or a note in `docs/` (QA's AC-S034)?
9. Move the i18n catalogue mechanism and the zero-request guard into STORY-094? 
10. Status vocabulary: the backlog uses Ready, In progress, On review, Done; the role brief uses Russian names. Which is canonical?
11. Assign IDs to the proposed splits (022-A/B, 003-A/B, 035-A/B/C, 094-A/B/C).
12. Is the diagnostics panel (section 2.4) acceptable as a task without a story?
13. Developer capacity: how many hours per week can I plan on?

### For QA

1. Who builds the capability probe (SP-0)? I propose I build the page and QA runs it on both devices and files the table as `AC-CAP-1`.
2. Golden images: pinned Chromium on Linux cannot match Safari's SVG rendering; are goldens Chromium-only with a device review for WebKit?
3. Parity tolerance between board and GIF frames (SVG versus canvas anti-aliasing) and the GIF decoder library to use in tests (licence).
4. Touch tests: which Playwright engine and method will cover touch drag (WebKit versus CDP touch events on Chromium), given the DS says touch checks so far were emulation only?
5. The test-hook policy (`data-testid`, state export in test builds): confirm it before STORY-094 closes.
6. The 39-step and 40-step boundary test (AC-S035-11): confirm it runs on a size-optimised encoder only.
7. When can you take the devices from the owner (QA O-2) and in which sprint do you run SP-0?
8. Division of labour for the unit tests: I write tests for my code; you write the AC-ID-named acceptance tests and the property tests for undo? 

### For the owner

1. Lend the iPad and the iPhone for short sessions in sprint 0 (probe, drag) and sprint 2 (GIF), and allow Safari Web Inspector from your Mac.
2. Read from the iPad: exact model and iPadOS version (Settings, General, About); the Air 3 and the Pro 10.5 differ.
3. Approve a delivery path for builds to devices (SP-8): local network, a trusted local certificate, or a temporary tunnel.
4. Confirm how many hours per week the developer can work, so the plan can be turned into dates.
5. If the GIF cannot meet size and time on the older iPad, which compromise do you prefer: lower quality or frame rate, a lower step limit, or server rendering on the platform (which needs PP-1)?
6. Approve (or defer) a throwaway test bot and a temporary HTTPS URL for the Telegram in-app browser spike, or wait for the product name and domain.
7. Name the Android reference phone (QA O-1) or confirm the throttled Chromium proxy.
8. Keep hand-run team management as the agreed fallback if phase 2 must shrink?

## 8. Proposed sprint plan (first three sprints, plus a note on the next)

Assumptions: two-week sprints; one developer at about 45 productive hours per sprint (to be confirmed, DR-19); the owner's devices are available for short sessions; the stack decision is taken in sprint 0; the gates PP-1, PP-3, PP-4, PP-5, PP-6, OQ-11 and OQ-D3 stay open and do not block anything below. The goal of the order is to retire the biggest risks first (GIF, real-device touch) while still producing something the owner can drag.

### Sprint 0 (a few days, before sprint 1, mostly decisions)

- Architect and PM answers to the questions in section 7 that block 094 (stack, renderer approach in outline, coordinate unit).
- SP-8 delivery path agreed with the owner and devops.
- SP-0 capability probe written (about 4 hours) and run on both devices.
- Exit: the table of capabilities; a written stack decision; a way to open a dev build on both devices.

### Sprint 1: "A court and pieces on the real devices, and the first GIF numbers"

| Item | Rough h |
|---|---|
| STORY-094 scaffold (with config, clock, ids, i18n stub, request guard, Commands section) | 12 |
| STORY-001 full court (Wood, rotation, fit) | 12 |
| STORY-002 pieces and default layout | 10 |
| SP-2 touch and drag prototype page on the iPad (reusing 001 and 002) | 6 |
| SP-1 part A: fixtures, Node harness, V-A baseline and size study on desktop | 8 |
| Total | about 48 |

Demo: a court with eleven pieces on the iPad, dragging with finger and Pencil (basic), the first measured GIF size and time on desktop. Exit criteria: SP-0 and SP-2 verdicts written; the renderer approach confirmed (or changed) with data.

Risk to watch: the 45 hour assumption. If real capacity is lower, SP-1 part A moves to sprint 2 and STORY-002 stays.

### Sprint 2: "Drag, record, and the GIF verdict"

| Item | Rough h |
|---|---|
| STORY-003 drag, bounds, two thresholds (003-A and 003-B) | 18 |
| STORY-022 record steps (022-A model and reducer, 022-B recording UI and mode state) | 20 |
| SP-1 part B: variants V-B to V-E, device runs on iPad and iPhone, go or no-go note | 12 |
| Total | about 50 |

Demo: record a short sequence on the iPad. The GIF decision (go, conditional go, no-go) is presented to the owner and the PM. Exit criteria: AC-S003 and AC-S022 tests green; SP-1 table filed; STORY-035 can be estimated with real numbers.

Slip rule: if 003 and 022 do not both fit, drop SP-1 part B's iPhone runs to sprint 3, not the iPad runs.

### Sprint 3: "Play it and download a GIF"

| Item | Rough h |
|---|---|
| STORY-031 playback with `timeline()` | 12 |
| STORY-035-A and -B encoder core and frame pipeline (as chosen by SP-1) | 24 |
| STORY-037 progress, cancel, limits | 10 |
| Total | about 46 |

Not in the sprint: STORY-036 and 035-C (length guard and indicator), about 10 hours together, are the first items of sprint 4. If sprint 3 goes well they move in at the cost of 037's polish.

Demo: a guest records steps on the iPad, plays them, and gets a GIF. Exit criteria: AC-S031 and the core of AC-S035 green; ten consecutive exports on the iPad; Cancel works.

### Sprint 4 and onward (outline, to be refined after sprint 3)

- Sprint 4: 036, 035-C, 007 and 008 (per-view layouts, Reset), 006 (half court) started, device pass of the whole slice (STORY-119 with QA).
- Sprint 5: 006, 009, 010, 011, settings shell and themes (013 to 017).
- Sprint 6: presets (109 to 112), 023 to 030 (step list, merge, split, undo, titles, limits), iPad stories 115 to 118, 120, then QA's iPad pass (122).
- This puts the end of phase 1 about six sprints out at my assumed capacity (about twelve weeks) if nothing slips; the wide range comes from the unknown capacity and the GIF verdict. Phase 2 cannot start in earnest before PP-1, PP-3, PP-4 and PP-6 are answered; SP-6 and the Rules harness can start earlier on the emulator.

## 9. What I could not verify

- I ran nothing: not the prototype, not any browser, not any tool. All statements about the prototype's behaviour, size, speed and correctness come from reading its source. In particular the GIF size arithmetic in Summary item 1 uses a figure quoted in the DS and is not a measurement.
- Behaviour of the owner's 10.5-inch iPad and the iPhone 17 Pro: iPadOS version, WebP encode, OffscreenCanvas, `createImageBitmap` options, Web Share, Service Worker, storage limits, canvas size limits, touch and Pencil behaviour. Statements about iOS Safari quirks come from general knowledge and the DS and QA documents, not from a test.
- The Telegram Login Widget in the Telegram in-app browsers, and whether the platform's Cloud Run service account can sign custom tokens.
- The live Firebase and platform project (Rules, IAM, backups); I read `docs/04`, not the platform repository, which is private and which I did not open.
- The project's own rules and process files (`AGENTS.md`, `sdlc/rules.md`, `sdlc/sdlc.md`, `sdlc/design-rules.md`, `sdlc/deploy.md`, `sdlc/history.md`, `.kit/rules/*`) and the "Commands" section of `sdlc/project.md`: they do not exist in this directory, so the Definition of Ready and Done above are proposals, and I did not add a line to `sdlc/history.md`.
- DS and QA sections I skimmed only: DS sections 4 to 8 and 12 to 13, QA sections 4 to 6 (contradiction tables, team and role AC). The phase 2 and 3 estimates rest on `docs/04` and the backlog, not on the detailed AC.
- All hour estimates and the sprint capacity are rough and unmeasured. No velocity exists.
- The claim that the Wood plank pattern compresses worst in GIF, and that changed-region frames would cut the size by several times, are engineering expectations, not results.

## 10. Developer vs architect (response to `docs/05-architecture-proposal.md`)

The architect's file is a PROPOSAL, condensed, from memory on Safari and without the platform repo. I read it after finishing sections 1 to 9. Where it answers my section 7 questions for the architect, I take the answer as my working default and mark it "adopted (proposal)" until the owner or PM ratifies. Nothing here is decided.

### 10.1 Where I agree

| Topic | Architect | My view |
|---|---|---|
| Language, build, UI | TypeScript strict, Vite, React 18 (owner decision 2026-12-21, replacing the Preact recommendation), target Safari 15 | Adopted. Fits the 200 KB budget, and a pure core keeps the choice reversible (my STORY-094 default was open on the UI layer) |
| Core and render purity | `core` and `render` import no DOM, Firebase or UI; lint-enforced | Adopted; same as QA's pure `renderFrame` request |
| Coordinates | integer centimetres, canonical full-court frame | Adopted. Settles my open question 3. The prototype uses 10 cm floats, so a one-time x10 conversion and rounding at commit; docs/01 5.5, DS 3.2 and docs/04 7 must be corrected (PM, designer, devops) |
| Steps derived from an operation log | store ops, fold to steps; undo = drop last op and re-fold; separate one-deep undo for board-level operations (preset, Reset, first entry) | Adopted. Matches my section 2.4 point on four undos; reload mid-recording becomes trivial |
| Scene builder and two painters | screen-space display list, SVG painter and Canvas 2D painter | Adopted. Resolves Summary item 2. Cost I accept: every piece style (photos, stickers) is painted twice |
| GIF encoder | module Worker, global deterministic palette from theme tokens, diff against previous frame, transparent index, sub-rectangle LZW, streaming, `terminate()` for cancel, `omggif` in Node tests | Adopted; this is my V-D with a better palette rule than my sample-frames idea. SVG-to-`Image` stays an emergency fallback only |
| Fonts | bundled Latin and Cyrillic subset, `document.fonts.load` before frame 1; system fonts for other scripts, determinism asserted only for bundled glyphs | Adopted (architect concern 4). Needs PM wording change in AC-S035-8/9 |
| Day-1 device probe | probe page on the iPad and iPhone before design is fixed | Same as my SP-0. Added items I adopt: worker suspension on tab hide, `a[download]` with a blob URL, `canShare` needs a user gesture, canvas memory ceiling |
| Telegram webview downloads | show the GIF as an `<img>` for long-press save, with Share as a first-class tested path | Adopted; add to STORY-036 AC (also my question 7 to the PM) |
| Testing | property tests on ops, scene snapshots, `omggif` decode, Playwright Chromium and WebKit, a few pixel goldens, manual device passes; WebKit touch is tap-only, so WebKit drag tests are synthetic | Adopted. Same worry as my DR-6 and QA question 4 |
| i18n | `intl-messageformat`, typed keys, lazy RU and UK | Adopted (my question 9) |
| Offline | service worker via a Workbox plugin | Adopted in principle; SP-7 still decides whether the in-app browsers support it, and architect concern 3 (same-origin static fetches allowed in the M4 guard) is right and should be written into AC-PERF-4 |
| Contract package, shared fixtures | UI repo owns `packages/contract` | Adopted, with the timing note in 10.2 item 1 |
| Admin-blindness and rules details | `isMember` and `isTeamAdmin` must check team `status == 'active'`; Rules cannot validate lists | Agree; the first is a real gap in the docs/04 sketch |
| Concerns 1, 3 to 11 of the architect | coordinate and keyframe inconsistency, M4 wording, fonts, piece names, half-layout `null` model, JPEG as the likely iPad path, GIF cap versus step cap, Admin self-promotion tests, ball-colour exhaustion | Agree. Ball colour: I will port the prototype maths and test every side-colour pair on every theme early |

### 10.2 Where I disagree or want a change, with my recommendation

1. **Repository layout: five workspaces on day one.** Architect: pnpm workspaces with `core`, `render`, `gif`, `contract`, `apps/web`. Concern: for one developer in sprint 1 that is setup and release overhead before there is a contract to publish. Recommendation: one package with the same folders (`src/core`, `src/render`, `src/gif`, `src/features`), boundaries enforced by lint from day one, and extract `contract` into its own package when the schema is frozen. Workspaces can come then at low cost because the lint already forbids cross-imports. Architect's boundary rules kept.
2. **No stored keyframes (state model).** I agree with deriving `after` and also `from`. Conditions: (a) the PM and devops docs change (docs/01 5.1 and docs/04 7 store both); (b) the contract validator rejects documents that carry them, so nobody stores both later; (c) QA's property test AC-S027-1 includes titles and descriptions in the undo state. The architect suggests text edits stay off the undo stack. I agree, but QA must change AC-S027-1 and the PM must say so; today a user who edits a title and presses Undo would see nothing happen on the title, which needs a clear UI statement. (d) Rounding to integer cm happens at commit, so a fold is exact. Cost: a fold of up to 100 steps is trivial; thumbnails fold once.
3. **PP-3, API-only writes.** I agree with API-only writes and direct reads under Rules for everything with cross-document rules (membership, invitations, roster, squads, leave, delete). For tactics too, with eyes open: the reasons given (Rules cannot loop over steps, enforce quotas or rate limits) are correct and one validator is easier to prove. My additions: (a) it moves effort into the `platform` repo, which is gated by PP-1 and PP-4; STORY-057 grows by roughly 10 to 15 hours and the UI needs a mock API for tests; (b) the 1.5 s save budget (AC-PERF-14) is at risk from Cloud Run cold start, so measure it on staging in the first week of phase 2 and keep direct writes as a measured fallback, not a plan; (c) there is no offline write queue, so a failed save must keep the draft locally (STORY-041 and 057). The decision remains the owner's (PP-3).
4. **GIF pipeline details.** Agreement on the shape; four changes. (a) The architect's frame count of about 11n+1 (about 330 at 30 steps) is the same order as my estimate, so my size warning stands: delta frames are necessary, not an optimisation, and the 39-step boundary against the 8 MB cap is still unproven. SP-1 keeps its job; I will not build V-A beyond a measuring baseline. (b) Worker-side `OffscreenCanvas` plus `FontFace` needs iPadOS 16.4 or later (architect's memory, mine too, unverified). The main-thread slice fallback (paint in slices under 50 ms, encode in the Worker) must be built in the same task, not later, because the older iPad may need it; 035-B is estimated with both paths. (c) Fixed palette from tokens: photo stickers in phase 4 will not fit it; phase 4 needs an adaptive palette per GIF, and the determinism rule must hold for it too. (d) Tiered fallback order (480 px width, then 8 fps, then a shorter limit) needs owner approval before it is built because it changes what the owner sees (my owner question 5).
5. **Persistence: IndexedDB for the guest board.** IndexedDB is asynchronous, so restoring on load and saving on `beforeunload` or `visibilitychange` is less reliable than a synchronous write, and the architect's own rationale (eviction after seven days) applies to IndexedDB too; `persist()` support in Safari is something I cannot confirm. The board plus a 100-step log is tens of kilobytes. Recommendation: put the store behind a `BoardStore` port; first implementation is a versioned `localStorage` snapshot written on every committed operation and on `visibilitychange`; switch to IndexedDB only if SP-0 shows a quota problem or the Firebase session needs it anyway. Telegram-webview session persistence (IndexedDB for Auth) is a separate matter and I agree with it.
6. **Scene JSON snapshots as the contract test.** Full scene snapshots will change with every visual tweak and train people to approve diffs blindly. Recommendation: assert structure (counts, key coordinates, circle test on the stretched half court, stroke widths constant) plus a small set of full snapshots for stable cases, and keep pixel goldens as the architect says.
7. **First-slice order and the schema freeze.**
   - Architect: sprint 1 contains 094, 001, 002, 003, 022, 031 and 034 with the day-1 probe; "freeze tactic schema v1 and `packages/contract` at the end of sprint 2", with sprint 2 also holding persistence, the whole GIF set, merge, split, undo, per-view layouts, presets and settings and themes.
   - My estimate (section 2.1) for the first list alone is about 90 to 130 hours before the GIF is productised, and the architect's sprint 2 list is another 130 hours or more. At about 45 hours a sprint neither fits. I agree on risk order and the day-1 probe, but my plan (section 8) spreads it: sprint 0 probe and delivery path; sprint 1 court, pieces and the first GIF size study; sprint 2 drag, record and the GIF verdict; sprint 3 playback and GIF export.
   - Schema freeze: sprint 2 will not yet have add-to-step, merge, split or undo, which are exactly what can still change the operation model. Recommendation: mark the format `schemaVersion: 0` (experimental) until the reducer supports all operations (my sprint 4 or 5), then freeze v1 and extract `contract`. 022-A is designed for operations from the start, so the freeze is a label, not a rewrite.
   - Recommendation on capacity: keep the day-1 probe and the early spike, but treat the architect's order for sprints 2 and 3 as the content of sprints 4 to 6.

### 10.3 Architect's open questions that I can answer myself (developer view)

| # | Architect's question | My answer |
|---|---|---|
| 7 | Per-app auth persistence option in the shared client | Technically a small, backward-compatible change in `platform`'s client; I would write it behind a flag when phase 2 starts. Approval is owner and devops (PP-1) |
| 10 | CI minutes for PR Playwright runs (PP-5) | Make the local pre-push gate the main gate (typecheck, lint, unit, build, size). PR CI: unit, build, size and a WebKit and Chromium smoke only; full e2e, visual and GIF benchmarks nightly or manual. The decision on minutes stays with the owner |
| 11 | Paid device cloud for a real iPad | Not needed for phase 1: the owner's 10.5-inch iPad is the reference and a cloud iPad would be a different model. It could help later for a newer iPad and Telegram on iOS; owner decides cost |
| 14 | Free-text piece names stored in tactics? | I recommend no: a saved tactic keeps the shirt number only, names come live from the roster, unlinked pieces show the number (architect concern 5). Needs PM and owner because docs/01 C-29 and A5 say a tactic stores labels. Hand-typed names remain in the guest board, which is local |
| 3 | Spike widget, Mini App and deep link before committing | From the developer side yes, in the order widget redirect, then Mini App, then deep link, after the test bot exists. The Mini App route is unverified; I would not design for it until the spike succeeds |
| 4, 5, 6, 8, 12, 15 | Referrer-restricted browser key, Firestore region versus Cloud Run, minimum instance, vendored contract tarball, backups, CSP list | Devops and owner; I have no information. I would add to my list that the tarball route is fine technically, and that `connect-src` must be known before the CSP is written |
| 9 | Exact iPad model and iPadOS, Android phone | Owner (my owner questions 2 and 7). Until the iPad is read, Vite target `safari15` is a safe floor, but module Workers and `OffscreenCanvas` remain untested |

### 10.4 Effect on earlier sections

- Section 7 architect questions 1 to 6, 8, 9 and 10 are answered by adopted proposals above; question 7 (shared code from `platform`) is answered by the contract package approach, subject to devops and the owner.
- STORY-094 gains: scene builder runnable in Node, `size-limit`, a lint rule for module boundaries, and the diagnostics copy button; it loses the workspace split (10.2 item 1).
- STORY-035-B is estimated for both a Worker-side painter and the main-thread slice fallback (about 30 to 46 hours instead of 28 to 44).
- STORY-022-A is the real operation-based model; STORY-027 becomes mostly the Undo UI and its property tests, which lowers its size to about 8 to 12 hours.
- Questions added for the PM: (a) change docs/01 5.1 and docs/04 7 to derived steps and integer centimetres; (b) text edits off the undo stack and AC-S027-1 adjusted; (c) tactics store the shirt number only (C-29, A5); (d) AC-PERF-4 wording for same-origin static fetches; (e) AC-S035-8/9 wording for bundled glyphs.
