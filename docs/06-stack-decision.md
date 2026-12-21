# 06 - Stack decision (ADR-001): stack, renderer, coordinates, state, storage, tests, build, i18n

Date: 2026-12-21. Author: developer role, sprint 0. Status: **ACCEPTED by the owner, with the open items in section 12**.
Inputs: `docs/05-dev-grooming.md` (sections 4, 8, 10), `docs/05-architecture-proposal.md`, `docs/03-qa-review.md` (AC-CAP-1), `docs/02-design-draft.md` (DS 3.2, 10, 10.1), `sdlc/project.md`.
Nothing was installed, built, committed or deployed to write this. No repository exists yet.

Legend for who decided what:

- **[OWNER]** stated explicitly by the owner on 2026-12-21.
- **[REC]** my recommendation, covered by the owner's blanket approval ("all proposals and defaults are approved"). The owner did not look at each one separately, so it is cheap to reverse until STORY-094 lands.
- **[HYP]** a claim about a device or browser that comes from memory and is NOT verified. The device probe (`tools/device-probe/`) must confirm it.
- **[OPEN]** not decided; waits for an input.

## 1. Context

A guest-first magnetic tactics board for futsal: drag 11 pieces, record steps, play back, export a GIF. Later (phases 2 and 3) Telegram login, teams, a roster with photos, all on the existing `platform` backend. Constraints that shape the stack:

- One developer, about 45 productive hours per two-week sprint (to be confirmed).
- Tier-1 devices: iPhone 17 Pro and ONE older 10.5-inch iPad, Safari, finger and Apple Pencil. GIF export on that iPad is the biggest technical unknown (SP-1).
- Initial JS 200 KB gzip, guest board makes zero backend requests, offline after first load.
- A single "scene" must look the same on the board, in thumbnails and in the GIF.
- Gates PP-1, PP-3, PP-4, PP-5, PP-6, OQ-11, OQ-D3 are open. **[OWNER]** Plan around them; nothing in this ADR depends on their outcome.

## 2. Decision summary

| # | Topic | Decision | Source |
|---|---|---|---|
| 1 | Language, UI, build | TypeScript strict, React 18, Vite | [OWNER] 2026-12-21 (Preact was recommended; the owner chose React, as in asia-todo) |
| 2 | Repository shape | ONE package, folders `src/core`, `src/render`, `src/gif`, `src/features`, `src/adapters`; module boundaries enforced by lint. No workspaces on day one | [OWNER] (developer over architect) |
| 3 | Renderer | `buildScene()` -> display list -> SVG painter (interactive board) and Canvas2D painter (thumbnails, GIF); GIF runs in a module Worker with a main-thread sliced fallback | [REC] (outline approved) |
| 4 | Coordinates | Integer centimetres in the canonical full-court frame (section 5) | [REC], reconciles DS and docs/04 |
| 5 | State | Pure reducer + append-only operation log; steps are derived by folding | [REC] |
| 6 | Saved tactic | NO keyframes stored (`from`/`after` are derived); roster pieces store only shirt number + ids | [OWNER] |
| 7 | Schema freeze | `schemaVersion: 0` (experimental) until the reducer supports all operations; then freeze v1 and extract `contract` | [OWNER] |
| 8 | Guest storage | Versioned `localStorage` snapshot behind a `BoardStore` port; IndexedDB later only if the probe shows a need | [OWNER] |
| 9 | Scene tests | Coarse structural assertions plus a few full snapshots; pixel goldens as a small second layer | [OWNER] |
| 10 | Offline | Offline after first load = YES, service worker, delivered in SP-7 / STORY-088 | [OWNER] |
| 11 | GIF quality fallbacks | Any fallback that reduces quality (smaller frame, fewer fps, lower step limit) needs the owner's approval BEFORE it is built or enabled | [OWNER] |
| 12 | Writes to backend | PP-3 (API-only writes) stays OPEN. The UI talks to the backend only through ports (`TacticsRepo`, `AuthPort`, `TeamsApi`), so either answer fits | [OWNER] (open), [REC] (ports) |
| 13 | Package manager, test tools, i18n lib | npm, Vitest + fast-check, Playwright, `intl-messageformat` (sections 8 to 10) | [REC] |

## 3. Stack

- **TypeScript** with `strict`, `noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`. The domain model and the future backend contract need types, and the same `core` code must run in Node (tests) and in a Worker.
- **React 18.** Owner decision 2026-12-21: Preact was recommended, but no strong justification beat React (same as asia-todo, larger ecosystem, no compat layer). A drag moves one piece at 60 fps by writing the dragged SVG element's transform through a ref during the gesture and committing to the store on release, so the tree is not re-rendered per pointer move. The domain core does not import React, so the UI library stays replaceable.
- **Vite** with a hand-written minimal config. Dev server for the LAN session on the iPad; production build for the later deploy.
- **Routing:** a tiny History-API router (`wouter`), picked at scaffold time. Phase 1 has one route; do not add it before STORY-040 needs it.
- **Styling:** plain CSS with CSS variables; design tokens live in TypeScript (`tokens.ts`) and are injected as CSS variables and read by the Canvas painter, so DOM and GIF colours have one source.
- **Backend access (phase 2):** Firebase SDK only behind ports and only through dynamic `import()`. The guest board must not even fetch that chunk.
- Library versions are pinned at scaffold time (current majors, exact versions in the lockfile). This ADR names none.

## 4. Repository layout and boundaries

```
/                      one npm package, no workspaces
  src/core/            pure TS: types, config (every limit), viewport/coordinates, reducer, ops, timeline, presets, clock/id ports
  src/render/          pure TS: tokens, buildScene, SVG painter, Canvas2D painter (painters touch the DOM/canvas, buildScene does not)
  src/gif/             palette, diff, LZW, GIF writer, worker entry
  src/adapters/        BoardStore (localStorage), later Firebase adapters, clock, id generator
  src/features/        board, recording, playback, export, settings (UI); later auth, teams, library, roster
  src/i18n/            messages, typed keys
  tests/               unit, property, e2e
  tools/device-probe/  static probe page (exists)
  docs/  sdlc/
```

Lint-enforced boundaries (ESLint `no-restricted-imports` per folder, no extra plugin needed):

- `core` imports nothing outside `core` and no DOM/`window`/Firebase/UI.
- `render/buildScene` and `gif` (except the worker entry and painters) import only `core`/`render` pure parts.
- `features` may import `core`, `render`, `gif` public entry, `adapters` through ports; `adapters` may not import `features`.
- A `config` module in `core` holds every number (limits, timings, thresholds). No magic numbers elsewhere; review enforces it (a lint rule for literals is not worth the effort).

Why one package: for one developer in sprint 1 five workspaces are setup and release overhead before there is a contract to publish. The lint rules already forbid cross-imports, so splitting `contract` (and maybe `core`) into packages later is a file move. **[OWNER]**

## 5. Coordinates (reconciliation)

The documents disagree:

| Document | Says |
|---|---|
| `docs/01` 5.5 | "normalised" coordinates |
| `docs/02` DS 3.2 / 3.3 | unit = 10 cm, viewBox `0 0 400 200`, margin 20 units, floats from drag |
| `docs/04` 7 | integers in "1/100 m" (which is 1 cm) |
| `docs/05-architecture-proposal` | integer centimetres, x 0..4000, y 0..2000 |

**Pick [REC]: integer centimetres in the canonical full-court frame are the ONLY stored and transported unit.**

- Frame: origin top-left of the full court, x to the right, y downward, Side 1 attacks to x = 4000. Court = x 0..4000, y 0..2000 (40 x 20 m). Piece bounds may exceed the court by the out-of-play margin (full view: x -200..4200, y -200..2200). The Half view is a rectangle in the same frame (x 1920..4160, y -120..2120, matches DS 192..416 units).
- This is the same thing as docs/04's "1/100 m". Only the wording changes: say "centimetres".
- DS "10 cm units" stay as a **drawing vocabulary of the SVG painter only**: the painter divides by 10 to use the DS viewBox (`0 0 440 240`, margin included). Nothing stored or sent uses it.
- Rounding happens ONCE, at commit of a move (`Math.round`), so folding the log is exact and two folds are bit-identical. During a drag positions are floats in screen space and are not part of state.
- Prototype port: its 10 cm floats are multiplied by 10 and rounded at commit.
- Portrait rotation and half-court stretch are render transforms only. One `viewport` module owns `toScreen` / `toCourt`, rotation, stretch and thresholds; round trip within 0.001 px is a unit test.
- Documents to correct (PM, designer, devops): docs/01 5.5, DS 3.2/3.3 data-model sentence, docs/04 section 7 wording "1/100 m" -> "centimetres". Until corrected, this ADR wins.

## 6. State model and operation log

**[REC]** except where tagged.

- Board state: `view`, `layouts {full, half | null}`, side colours, piece identities, optional `recording`. A recording is `view` + `initial` layout + append-only `ops`; steps are DERIVED by folding the ops.
- Piece IDs are fixed (`s1-1..s1-4`, `s1-gk`, `s2-...`, `ball`). Identity is separate: side, GK flag, shirt number, optional `rosterId` / `stickerId`.
- **Saved tactic** (what leaves the device): `{schemaVersion, courtType, sideColors, pieces, initial, steps[{title, description, actions[{pieceId, to}]}]}`. **[OWNER]** NO `from` / `after` keyframes; the contract validator will REJECT documents carrying them so nobody stores both later. **[OWNER]** Roster pieces store only shirt number + `rosterId` / `stickerId`; names and photos come live from the roster, an unlinked piece shows its number. Theme and piece style are never stored.
- Operations (command pattern): `CommitMove {piece, to, mode: newStep | addToStep}`, `MergeWithPrevious {stepIdx}`, `SplitStep {stepIdx}`, `SetStepText`. One reducer holds every rule (one action per piece per step, replace-end rule, net-zero removes the action, 100-step and 11-action caps, merge refused on a shared piece, split = one step per action). The UI decides move-vs-cancel from the pixel threshold; the op only records the decision.
- Undo = drop the last op and re-fold. The log is serialisable, so reload mid-recording is trivial. Text edits are NOT on the undo stack (needs a PM nod and a change to AC-S027-1, see section 12). Board-level operations (preset, Reset, first-entry half derivation) use a separate one-deep snapshot undo.
- `half: null | Layout`, filled by a pure `deriveHalfLayout(full)`.
- Playback engine is the single source of truth: `timeline(n, cfg)`, `positionsAt(initial, steps, t)`, `frameSchedule(timeline, fps)`. The player and the GIF call the same functions.
- Clock and ID generator are injected (ports), so tests and determinism checks are exact.
- **Schema freeze [OWNER]:** the format is `schemaVersion: 0` and may change freely until the reducer supports ALL operations above plus undo and property tests for them (planned sprint 4 or 5). Then v1 is frozen and `contract` (zod schemas, JSON Schema, limits, valid/invalid fixtures) is extracted. STORY-022 is built as the real operation model from the start, so the freeze is a label, not a rewrite. Guest storage keeps a migration function from day one.

## 7. Renderer approach

Outline **[REC]**, approved in principle by the owner:

```
state + t|positions + view + theme + size + style
        |  buildScene()  (pure, runs in Node and in a Worker)
        v
   Scene = display list in SCREEN space: rect, line, arc/path, circle, text, image reference
        |-------------------------------|
   SVG painter                     Canvas2D painter
   (interactive board,             (thumbnails, GIF frames)
    keyed element updates)
```

- The half-court stretch is applied to points inside `buildScene` (ellipse arcs, constant pixel strokes, pieces remain circles), so both painters agree by construction.
- `surface: board | thumb | gif`; `gif` adds the caption strip and credit line.
- **GIF path:** `frameSchedule` -> `buildScene` -> Canvas2D on a 640x378 canvas -> palette indices -> diff against the previous frame -> LZW sub-rectangle (transparent index) in a **module Worker** with `OffscreenCanvas` and `FontFace`. Cancel = `worker.terminate()`.
- **Main-thread fallback (built in the same task, not later):** if the probe shows no `OffscreenCanvas` 2D context or no `FontFace` in a Worker on the iPad **[HYP: needs iPadOS 16.4 or newer]**, paint on the main thread in slices under 50 ms and send index buffers to the Worker for encoding. Same `buildScene`, same painter.
- **Emergency only:** SVG serialised into an `Image` for frames (main thread, async decode, web fonts do not load in SVG-as-image on Safari **[HYP]**).
- **Quality fallbacks [OWNER]:** a smaller frame (480 px), 8 fps, or a step limit below 39 reduce what the owner sees and may be turned on ONLY after the owner approves; the SP-1 report will present them as a table with the quality cost.
- Fonts: bundled Latin + Cyrillic subset (about 60 KB), `document.fonts.load` before frame 1; other scripts fall back to system fonts and determinism is asserted only for bundled glyphs (needs wording change in AC-S035-8/9).
- Cost accepted: every piece style (photo, sticker) is painted twice (SVG and canvas).

## 8. Storage

- **Guest board [OWNER]:** `BoardStore` port (`load`, `save`, `clear`). First implementation: a versioned `localStorage` snapshot (`futsal.board` with `schemaVersion`), written on every committed operation and on `visibilitychange` / `pagehide`, because a synchronous write is the reliable one at unload. A board plus a 100-step log is tens of kilobytes.
- Switch to IndexedDB only if the probe (or a real session) shows a quota or eviction problem, or if something else needs it. The switch is a new adapter behind the same port.
- Safari deletes script-writable storage after 7 days without a visit and caps it at roughly 5 MB **[HYP]**; the probe measures the quota, the 7-day rule cannot be tested in a session. Consequences: a quiet hint for guests ("log in to keep your tactics"), `navigator.storage.persist()` requested after the first save, Add to Home Screen is a v1 item.
- Phase 2: Firebase Auth session persistence in IndexedDB for webviews is a separate decision (PP-6); it does not change the guest store.

## 9. Testing tools

**[REC]**, scene-test policy **[OWNER]**.

| Layer | Tool | What |
|---|---|---|
| Unit + property | Vitest (node environment), fast-check | op sequences keep invariants, `undo(apply(op))` is identity, `fold(log)` = persisted state, playback matches fold at every boundary, coordinate round trips, ball-colour exhaustion |
| Scene | Vitest | COARSE structural assertions: element counts, key coordinates, circle test on the stretched half court, constant stroke widths, bounds. A SMALL set of full snapshots for stable cases only. Not one snapshot per theme x view x state (they train people to approve diffs blindly) |
| GIF | Vitest + `omggif` (dev dependency) | decode output in Node: frame count, delays, size, determinism |
| Component | few Vitest + React Testing Library cases | no pointer geometry in jsdom |
| E2E | Playwright, Chromium + WebKit | journeys, guest zero-request test, offline. Real touch drags via CDP on Chromium only; WebKit touch in Playwright is tap-only, so WebKit drag tests use synthetic PointerEvents and are NOT equivalent to a finger (stated in the release checklist) |
| Pixel goldens | Playwright screenshots, one pinned Linux Chromium | a handful only |
| Real devices | manual, QA checklist, the probe | iPad, iPhone, later Telegram |

Gates: local pre-push check is the main gate (typecheck, lint, unit, build, size). PR CI when the repository exists (gate PP-5): unit, build, size, smoke. Nightly or manual: full cross-browser, visual, GIF benchmark.

## 10. Build target and i18n

- **Build target [REC]:** Vite `build.target: ['es2020', 'safari15']`. A safe floor until the iPad's real Safari is read from the device (**[HYP]** a 10.5-inch iPad can run a fairly recent iPadOS; the probe shows the truth). Syntax is lowered by esbuild but APIs are not polyfilled: avoid APIs newer than Safari 15 or feature-detect them (`structuredClone`, `Array.prototype.at`, `OffscreenCanvas`). Workers: `worker.format: 'es'` (module workers, Safari 15+ **[HYP]**); if the probe shows module workers do not start, switch the worker bundle to `iife`.
- **Layout decisions never use the UA** (iPadOS reports a Mac UA): use viewport width and `(hover: none)` / `(pointer: coarse)`.
- **i18n [REC]:** `intl-messageformat` (ICU plurals; Russian and Ukrainian need them), typed message keys, English bundled in the main chunk, Russian and Ukrainian as lazy chunks later. MVP ships English only, but no UI string is concatenated or hard-coded from day one. Lint for missing keys and a pseudo-locale arrive with STORY-085. Language preference in `localStorage`.
- **Offline [OWNER]:** service worker with precaching (Workbox via `vite-plugin-pwa` or a hand-written minimal worker, decided in SP-7). Same-origin static fetches (service worker, `version.json`) are allowed under the "zero requests" rule; wording change for AC-PERF-4. Needs HTTPS (SP-8). Build carries a version shown in the update prompt.

## 11. Rejected alternatives

| Alternative | Why rejected |
|---|---|
| pnpm workspaces with 5 packages on day one (architect) | Overhead before a contract exists; lint boundaries give the same protection. Revisit at schema freeze [OWNER] |
| IndexedDB as the first guest store (architect) | Async, less reliable at unload, shares Safari eviction anyway; port keeps the door open [OWNER] |
| Full scene JSON snapshots for every theme x view x state (architect) | Constant churn, blind approval of diffs [OWNER] |
| Freeze schema at the end of sprint 2 (architect) | Add-to-step, merge, split and undo do not exist yet and may change the op model [OWNER] |
| Store `from` / `after` keyframes per action (docs/01 5.1, docs/04 7) | Duplicate data that can contradict the fold [OWNER] |
| React 19 | Works, about 40 KB heavier, needs memo discipline for 60 fps drag |
| Svelte 5 / Solid | Good, but thinner ecosystem for one developer with no extra gain |
| Vanilla DOM without a UI library | Dialogs, sheets, lists and i18n would be hand-rolled many times |
| Canvas for the interactive board | Hit testing, accessibility, and a second code path for selection |
| SVG-to-`Image` rasterisation as the GIF path | Main thread only, async decode, fonts fail on Safari [HYP]; emergency fallback only |
| Server-side GIF render | Needs the platform (PP-1) and costs; last resort and an owner decision |
| Redux / Zustand | The domain reducer is the store; a library adds nothing |
| Webpack | Slower, more config than Vite for this size |
| UA sniffing for tablet layout | iPadOS sends a Mac UA |
| Hand-written quality fallbacks enabled automatically | Not allowed without the owner's approval [OWNER] |

## 12. Consequences

Good:

- The core (state, ops, timeline, scene) runs in Node, so most of the product is testable without a browser, and the same code runs in the GIF Worker.
- One renderer description serves board, playback, thumbnails and GIF.
- The guest board format equals the saved format, so STORY-011 persistence and later saving share one validator.
- No platform decision blocks phase 1.

Costs and risks:

- Two painters to keep in parity (mitigated by the scene contract tests and a few pixel goldens).
- `schemaVersion: 0` data in guests' `localStorage` must be migrated or discarded when v1 freezes; keep a migration function from day one and tell testers that old boards may be reset.
- No automatic WebKit touch coverage; real-device passes are mandatory and cost owner time.
- The size of GIFs for 39 steps against the 8 MB hard cap is unproven (SP-1).
- Pinned library versions are not named here; the first scaffold must record them.

**Open items [OPEN]**, with what they wait for:

1. Exact iPad model and iPadOS version, Android reference phone (owner). Decides the build floor and GIF thresholds.
2. SP-0 probe results from both devices (owner + device sessions). Can overturn: module worker (iife fallback), Worker `OffscreenCanvas`/`FontFace` (main-thread slicing becomes the default path), WebP vs JPEG/PNG image path, `localStorage` quota.
3. SP-8 delivery path (owner). Without HTTPS there is no service worker, share or clipboard testing.
4. PM and QA wording changes: docs/01 5.1 and 5.5, docs/04 7 (keyframes and cm), AC-S027-1 (text edits off undo), C-29 / A5 (numbers only), AC-PERF-4 (same-origin static fetches), AC-S035-8/9 (bundled glyphs).
5. Gates PP-1, PP-3, PP-4, PP-5, PP-6, OQ-11, OQ-D3 (open by owner decision).

## 13. What STORY-094 will contain

Scaffold (no features): one npm package, TypeScript strict, Vite with the target in section 10, React "hello" screen; ESLint with the boundary rules from section 4; Vitest + fast-check wired with one real property test; `config` module with every limit and timing from the requirements; clock and ID ports; `viewport` module with round-trip tests; `buildScene` runnable in plain Node with one structural test; size-limit with the 200 KB budget; Playwright smoke (Chromium + WebKit) including the guest zero-request check; a "copy diagnostics" button stub; `.gitignore` for private data; lockfile; Node version pin in `engines` and `.nvmrc`; short README pointer to this ADR. The repository itself, hosting and deploy wait for gates PP-1 / PP-5 and the owner; STORY-094 itself is local.

Proposed "Commands" section for `sdlc/project.md` (script names are proposals; they become real when STORY-094 lands):

```
npm ci                    install exactly the locked versions
npm run dev               dev server (add "-- --host" to open it from the iPad on the LAN, plain HTTP)
npm run typecheck         tsc --noEmit
npm run lint              ESLint, includes module-boundary rules
npm test                  Vitest: unit, property, scene structure, GIF decode
npm run test:e2e          Playwright, Chromium + WebKit smoke
npm run build             production build (target safari15), prints bundle sizes
npm run size              size-limit (initial JS <= 200 KB gzip)
npm run check             typecheck + lint + test + build + size (the pre-push gate; run before every commit)
```

Other things the "Roles: developer" part of `sdlc/project.md` will need once STORY-094 lands: source layout (section 4), the unit rule (centimetres, section 5), the data rule (no names or photos in saved tactics, section 6), and the device-probe location and how to run it.
