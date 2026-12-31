# Регрессионные тест-кейсы

Актуализировано: ДД.ММ.ГГГГ, qa-tester. Каждый кейс имеет ID; автотесты называются по тем же ID (`test_TC_…`).

## Как пользоваться

| Когда | Что запустить |
|---|---|
| Перед коммитом и на код-ревью | полный прогон из `project.md` |
| Перед выпуском и после деплоя | ручные кейсы затронутой области + смоук production |
| Автоматически | GitHub Actions перед каждым деплоем |

Все тесты — только на синтетических данных.

### Правила поддержки
1. Задача, меняющая поведение, в том же изменении обновляет кейсы здесь и тесты.
2. Удалять или ослаблять тест без поручения владельца нельзя.
3. Эталоны обновляются только при согласованном изменении поведения; разница показывается в задаче.
4. Новый дефект → сначала воспроизводящий тест, потом исправление.

Обозначения: **E2E** — браузерный тест, **U** — модульный, **M** — вручную.

## 1. Загрузка

## 2. Phase 1 board: QA pass of 22.12.2026 (STORY-001..011, 014..017, 021)

Test IDs are the `AC-Sxxx-n` of `docs/03-qa-review.md`. Some older tests carry a loose number (for example `theme.spec.ts` "AC-S017-2/3" are AC-S017-5 and AC-S017-6 in docs/03); the story result blocks in `backlog.md` list which test covers which criterion. Added by QA in this pass:

| ID | Case | Kind | File |
|---|---|---|---|
| AC-S003-10 | Move threshold boundary: T-1 px returns with "Move too short", T px records one step; Full and Half, five board sizes (12 px floor and 1.5% branch), mouse, finger, Pencil | E2E | `tests/e2e/thresholds.spec.ts` |
| AC-S003-8 | Dragged piece is on top, topmost is picked, the ball stays above both | E2E | `tests/e2e/thresholds.spec.ts` |
| AC-S002-4 | No message calls a group of pieces a team | U | `tests/unit/naming.test.ts` |
| AC-S006-3 | Spoken move announcement in Half names no metre distance (defect found and fixed); Full still does | E2E | `tests/e2e/half.spec.ts` |
| AC-S015-1 | First visit shows Wood, no picture or branding on the board | E2E | `tests/e2e/phase1Qa.spec.ts` |
| AC-S016-3 | Goalkeeper has a badge and an extra ring on all three themes | E2E | `tests/e2e/phase1Qa.spec.ts` |
| AC-S016-4 | A 30-step GIF on Wood, White and Blue is under the 3 MB target | E2E | `tests/e2e/phase1Qa.spec.ts` |
| AC-S017-5 | Theme change during playback keeps position, steps and stored board | E2E | `tests/e2e/phase1Qa.spec.ts` |
| AC-S017-6 | Positions thumbnails follow the viewer's theme | E2E | `tests/e2e/phase1Qa.spec.ts` |
| AC-S011-4 | Two tabs: last writer wins, no corruption, no exception | E2E | `tests/e2e/phase1Qa.spec.ts` |

Open (not automated, kept visible): AC-S001-5 and AC-S016-1 board pixel goldens (need a designer-approved baseline; only the GIF frame has goldens), real iPhone/iPad passes (STORY-122), designer sign-off of Wood, White and Blue.

## 3. Phase 1 recording, playback, GIF, offline: QA pass 2 of 22.12.2026 (STORY-013, 019, 022..037, 088)

Added by QA in this pass (all synthetic data; IDs are the `AC-Sxxx-n` of `docs/03-qa-review.md`):

| ID | Case | Kind | File |
|---|---|---|---|
| AC-S030-1, S011-5 | A log of more than 2000 operations (hundreds of add-mode replacements) survives a reload in its shortest equal form (defect found and fixed); `compact` folds to the same steps for any sequence (property); a stored log of exactly 2000 opens, 2001 falls back to the default board | U, E2E | `tests/unit/qaPhase1b.test.ts`, `tests/e2e/qaSteps.spec.ts` |
| AC-S011-5 | 10 wrong-shaped stored boards, injected before the app starts, give the default board and no console error | E2E | `tests/e2e/qaSteps.spec.ts` |
| AC-S028-4 | A description keeps its line breaks (Enter, paste, reload, playback with `pre-wrap`); markup, RTL and emoji clusters are text (defect found and fixed) | U, E2E | `tests/unit/qaPhase1b.test.ts`, `tests/e2e/qaSteps.spec.ts` |
| AC-S029-1 | 80-step warning; the 101st drag is refused and the piece goes back to where it was recorded (defect found and fixed); merge makes room; 100 steps answer a click in under 200 ms (AC-S023-2) | E2E | `tests/e2e/qaSteps.spec.ts` |
| AC-S022-4, S023-1, S024-4, S025/S026/S027-3 | Clamp at the court edge; a row shows the state after its step; net-zero removal through a real drag; merge, refusal, split and Undo of both through the buttons | E2E | `tests/e2e/qaSteps.spec.ts` |
| AC-S027-1..5, S026-3, S026-4, S025-7 | Undo through every operation kind at session level; 60-intent burst; split and merge keep the end positions; split past the cap is refused | U | `tests/unit/qaPhase1b.test.ts` |
| AC-S031-4, S031-7 | Playback loops and Pause holds the time; Record, Reset and Undo unavailable; 60 rapid transport presses | E2E | `tests/e2e/qaSteps.spec.ts` |
| AC-S030-2 | A tab closed without `pagehide`: the recording and its titles are back | E2E | `tests/e2e/qaSteps.spec.ts` |
| AC-S013, S019-2 | Hostile stored settings read as known values; piece style is always Discs; the board snapshot holds no setting | U | `tests/unit/qaPhase1b.test.ts` |
| AC-S035-3/4/5, S032-1 | Decoded GIF: 8 pieces moving at once, every frame within 2 px of the timeline (measured 1.14 px) | E2E | `tests/e2e/qaGif.spec.ts` |
| AC-S035-11, S119-2 | Longest allowed GIF (39 steps): 430 frames, delays sum 59.0 s, 640 x 378, loop forever, 10 fps in every move; 40 steps: disabled with the real total, also in playback | E2E | `tests/e2e/qaGif.spec.ts` |
| AC-S035-11, S034-3 | Size of the worst case (39 steps, all 11 pieces moving) on Wood and Blue under the 8 MB cap (measured 6.4 to 6.6 MB); benchmark B2 under the 3 MB goal (1.95 MB) | E2E | `tests/e2e/qaGif.spec.ts` |
| AC-S037-1, -4, -6 | Cancel at 39 steps (dialog gone at once, Worker closed, no download), Escape, focus back, double press, Cancel during a stuck Worker | E2E | `tests/e2e/qaGif.spec.ts` |
| AC-S037-2 | Pipeline stops with `GifTooBig` past 8 MB; the dialog says so and Try again works; Cancel is checked between frames | U, E2E | `tests/unit/gifPipeline.test.ts`, `tests/e2e/qaGif.spec.ts` |
| AC-S035-1, S037-3 | A Worker that never says ready: after 4 s the same full-quality pipeline runs on the main thread (decoded: 640 x 378, 1 + 11n frames, exact delays) | E2E | `tests/e2e/qaGif.spec.ts` |
| AC-S025-2/3, S026, S028-2/3, S027 | Undo after merge, split and generated titles; 300-run property test over random move, merge, split, text, auto-title and Undo with hostile indexes (undone log replays, structure equals the earlier state, limits hold, compaction keeps every title mode); 100-step cap with merge, split and 100 Undo presses; 200-character, emoji-family and RTL titles | U | `tests/unit/qaStories4.test.ts` |
| AC-S025-2/3 | Merge message: 60-cluster quote with an ellipsis, emoji family never split, bidi isolates around quotes and piece names (an unterminated override cannot reorder the message), markup stays text, refusal naming three pieces fits 320 px | E2E | `tests/e2e/qaStories4.spec.ts` |
| AC-S025/S026 focus | Merge and Split by keyboard, and the Undo button of the merge message, leave the focus on a live step row, never on the page body or a disabled button | E2E | `tests/e2e/qaStories4.spec.ts` |
| AC-S037-2, S035-11, S037-6 | Large-GIF question: 30 no, 31 yes, 39 with real numbers, 40 disabled and silent, Undo from 40 asks again; alertdialog name and description, Cancel focused, inert page, Escape and Cancel return the focus, Create GIF hands it to the progress dialog | E2E | `tests/e2e/qaStories4.spec.ts`, `tests/e2e/qaGif.spec.ts` |
| AC-S028-3, S035-6, S032-4, S031 | After split and merge the GIF caption of every decoded frame equals the caption of the same text typed by hand; the step trail follows merge, split and Undo; playback caption shows generated titles | E2E | `tests/e2e/qaStories4.spec.ts` |
| AC-S011-5 | The corrupt-board e2e is not vacuous (mutation check: without the injected value it fails in both engines) | E2E | `tests/e2e/persistence.spec.ts` |
| AC-S088-1, update | Network blocked after the first load: reload, record, play, GIF; a new `sw.js` version is offered, not forced, keeps the unsaved recording and drops the old cache | E2E | `tests/e2e/qaUpdate.spec.ts` |

Visual checks done by QA and not automated (looked at decoded GIF frames): Arabic, Hebrew, emoji, Japanese and Latin Extended captions (system font fallback, correct shaping); the Half-court frame (goal at the top).

Open (not automated, kept visible): AC-S035-7 Half-court GIF golden (needs a designer baseline), AC-S028-6/7 (phase 2 and the ru and uk catalogues), real iPhone and iPad passes (STORY-122, STORY-125), the real browser prompt on leaving, HTTPS, Firefox and Edge, Telegram in-app browsers.

## 4. Phase 1 presets, tablets, touch, keyboard, shell: QA pass 3 of 22.12.2026 (STORY-084, 085, 087, 089, 101, 102, 109..112, 115..120, 133, BUG-001)

Added by QA in this pass (synthetic data only; IDs are the `AC-Sxxx-n` of `docs/03-qa-review.md`):

| ID | Case | Kind | File |
|---|---|---|---|
| AC-S118-1 (BUG-001) | A step description ends above the keyboard however late it opens (at once, 700 ms, 1.5 s after the focus) on phone, tablet portrait and tablet landscape; closing the keyboard gives back the same court and leaves nothing scrolled (defect found and fixed) | E2E | `tests/e2e/touch.spec.ts` |
| AC-S109-8 | The court does not move or resize when the first step is recorded, at seven viewports (defect found and fixed: a second toolbar row); the first step locks an open rail without moving the court | E2E | `tests/e2e/qaPresets.spec.ts` |
| AC-S109-1, -2, -4 | 360x640 sheet: six cards reachable, 44 px, Esc; thumbnails follow the theme; the court I came from is byte-equal in storage after a cross-court preset and after Undo; twenty presets in a row then one Undo | E2E | `tests/e2e/qaPresets.spec.ts` |
| AC-S111-5, -6, AC-S112-1, AC-S110-3 | Numbers, names and the GK badge survive all six presets; a Half preset is not overwritten by the first-entry placement; the mirror choice resets after a reload; Attack 5 with GK keeps the badge, one GK per side | E2E | `tests/e2e/qaPresets.spec.ts` |
| AC-S110-5 | A pinned hash of the six approved layouts: any edit fails until the owner approves new drawings | U | `tests/unit/presets.test.ts` |
| AC-S133-1 | On a short phone (360x640, 375x667, 320x568) the open sheet leaves a court of at least 270 x 125 px (220 x 120 at 320) and a piece can be dragged (defect found and fixed: a 34 x 19 px court); exact 60% from 800 px height | E2E | `tests/e2e/layout.spec.ts` |
| AC-S117-1, AC-S085-1 | 44 px targets and no sideways scroll with the step editor open, the preset snackbar, Positions, Settings and the GIF dialog at five sizes; +40% text in the same states at 360 and 320 px | E2E | `tests/e2e/qaTouchStates.spec.ts` |
| AC-S115-2 | A Positions drawer open in portrait comes back as a dialog and leaves no inert page when the wide layout takes over; a phone drawer survives landscape | E2E | `tests/e2e/qaRotate.spec.ts` |
| AC-S116-2 | A system `pointercancel` in the middle of a finger drag puts the piece back and the next drag works | E2E | `tests/e2e/qaDevice.spec.ts` |
| AC-S120-1, AC-S102-1, AC-S011-5 | Every write failing gives one warning in the whole visit; storage that throws on read starts the default board; hostile but well-typed stored values and 100,000-character names never reach the error screen | E2E | `tests/e2e/qaDevice.spec.ts` |

Open (not automated, kept visible): AC-S084-4 VoiceOver and TalkBack pass; AC-S110-2 and -5 golden frames of the six presets in three themes (need a designer-approved baseline) and the owner's look at the three nudged positions; BD-12 drop precision, real finger and Pencil, rubber band and pinch (AC-S116); the real iOS keyboard, notch and home indicator, real Split View (STORY-122); M1 p75, frame rate and memory on real phones (STORY-087); the whole manual pass of STORY-089 and the iPad and iPhone runs of STORY-119; Firefox (no project in the config); the 260 ms glide of the pieces and the tablet-portrait three-column grid (DS items, not acceptance).

## 5. Side menu shell: QA pass of 31.12.2026 (STORY-150)

Cases `TC-STORY-150-01` to `-14` are in `sdlc/backlog.md` under STORY-150 together with the result per case. Automated in `tests/e2e-p2/sideMenu.spec.ts` (Chromium and WebKit, 106 runs) and `tests/unit/phase2/sideMenu.test.ts`; the BUG-002 dismiss cases run on the modal drawer in `tests/e2e-p2/accountMenuDismiss.spec.ts`; the STORY-143 cases that used the account dropdown were moved to the menu helpers in `tests/e2e-p2/fixtures.ts` (`openMenu`, `menuGo`, `logout`) with the same assertions.

Cases `TC-STORY-151-01` to `-06` (Settings off the board) are in `sdlc/backlog.md` under STORY-151 with the result per case (QA, 2026-12-31). Automated in `tests/e2e-p2/settingsShell.spec.ts` (Chromium and WebKit) and `tests/unit/settingsShell.test.ts`; the board suites (`shell-settings`, `colors`, `labels`, `theme`, `a11y`, `layout`, `qaDevice`, `touch`) run unchanged against the shell-level panel. Open: TC-STORY-151-04 (real devices, designer look). Watch: `privacy.spec.ts` "a session that expires closes the notice" failed once under heavy load (not reproduced in 150+ reruns, also not on `main`).

Cases `TC-STORY-153-01` to `-10` (Settings sheet on a phone in portrait) are in `sdlc/backlog.md` under STORY-153 with the result per case (QA, 2026-12-31). Automated in `tests/e2e/settingsSheet.spec.ts` (guest), `tests/e2e-p2/settingsSheet.spec.ts` (signed in), `tests/e2e/settingsSheetHelpers.ts` and `tests/unit/settingsSheet.test.ts` (Chromium and WebKit). Open: TC-STORY-153-10 (real iPhone and iPad) and the 35% line of AC 1 for signed-in RU and UK at 320x568 (30.9%, not asserted by the specs; waits for the PM and designer decision).

Open (not automated): TC-STORY-150-12 (real iPhone, iPad, VoiceOver, designer sign-off); axe smoke (no axe dependency); the strip Tab walk over links in WebKit (Safari setting). Known flake, pre-existing on `main`: `tags.spec.ts` AC5.4 on WebKit under heavy parallel load.

## Только вручную
