# Project profile: Futsal Tactics Board

Read by all kit agents (`.kit/ai/agents`) and processes (`.kit/ai/skills`). Only what differs from the common rules in `.kit/rules/common.md` is written here. Dated owner decisions go to `rules.md`. Language of project documents: English.

Status on 2026-12-21: planning is done and the app is scaffolded on the branch `feat/phase-1-board` (STORY-094); phase 1 stories are being implemented there (see `sdlc/backlog.md` and `sdlc/history.md`). What exists in the repository today: planning documents (`docs/`), the design prototype, the device probe, a hand-written static preview site (`public/`) with its build script, and `firebase.json`. Requirements: `docs/01-pm-requirements.md` (wins over the backlog when they disagree); design: `docs/02-design-draft.md` (DS) and `docs/design-prototype.html`; QA plan and acceptance criteria: `docs/03-qa-review.md`; platform: `docs/04-platform-integration.md`; architecture proposal: `docs/05-architecture-proposal.md`; developer grooming: `docs/05-dev-grooming.md`; stack ADR: `docs/06-stack-decision.md`; deploy plan: `docs/07-deploy-plan.md`; work items: `sdlc/backlog.md`.

Status on 2026-12-24: phase 2 is live; the completion work (account deletion, privacy notice, session expiry, tags, comment edit, quotas, idempotency key, Russian and Ukrainian) is on the branch `feat/phase-2-completion` and, ported, on the platform branch `feat/futsal-completion` (`docs/08` 18.6). Built and tested locally (fake build, Node, emulators); NOT deployed, merged or switched on: every deploy, revision switch and IAM change needs the owner's separate go.

Legend (as in `docs/06`): **[OWNER]** stated by the owner; **[REC]** recommendation covered by the owner's blanket approval (decision 22), cheap to reverse until STORY-094 lands; **[HYP]** unverified claim about a device or browser, to be confirmed by the device probe; **to confirm** = not sourced or not verified when this file was written.

## Project

- Name and purpose: "Futsal Tactics Board" (working title; the product name is OQ-11, still open). A web app, a magnetic tactics board for futsal: a guest opens the court, drags pieces with no login, records a sequence of moves (steps made of simultaneous actions), plays it back and downloads a GIF. Logged-in users (Telegram login, phase 2) belong to teams; a team shares tactics, comments, a roster, squads, photos and stickers that no other team (and not the platform Admin) can see.
- Phases (docs/01 6c; renumbered by the owner on 22.12.2026): 1 guest board: recording, themes, playback, GIF, local only, no backend (live); 2 login, teams, roles, tactic library, comments built locally against the fake backend and the emulator; 3 platform port, staging and go-live of login and teams (backend port into the platform repo, staging project, real Telegram login, teams go live); 4 roster, squads, photos, stickers (the former phase 3; gates OQ-9 and OQ-D3); v1 after launch; Later not planned. Older text that says "phase 3" for the roster work means phase 4.
- Users and access modes:

| Mode | Who | Can |
|---|---|---|
| Guest | anyone, no login | board, record, playback, GIF; local persistence only. Read-only with respect to the backend: no writes, no requests |
| Logged-in, no team | FORMER member only (left or removed, still has an access record) | same as guest plus the message "ask a team admin for an invitation". A Telegram user without an invitation gets no account (`invitation_required`, 403) and the same message |
| Player | member of one or more teams | save, share with team, comment, use roster and squads |
| Team admin | player plus management of an assigned team | invitations, remove players, roster, squads, stickers, delete comments in the team |
| Admin (platform) | granted by hand | create, rename, delete teams, appoint team admins, see member lists; NO tactics, drafts, comments, roster, photos. Exception by design (decision 21): an Admin who is also a Player of a team may promote himself to team admin of it and then reads that team (audited) |
| Multi-role | any combination | union of rights; Admin adds no data rights |

- Addresses: production `https://futsal-tactics.vynogradskyi.com` (DNS records are added by the owner himself; whether the domain is Connected and HTTPS works is **to confirm**, see `sdlc/deploy.md`); control address `https://<FIREBASE_PROJECT_ID>.web.app`, the project id is in the local `.env` (not in Git).
- Repository: `vynogradskyi/futsal-tactics` (`origin`, HTTPS remote, **PUBLIC**; the local folder name `futsal-tacticts` is a typo and is not renamed). Firebase Hosting: a separate Spark project, no billing account (project id in `.env`, `FIREBASE_PROJECT_ID`; whether the project already exists is **to confirm**). appId in platform: `futsal` (proposal in `docs/04`; it does NOT exist in `platform` yet, PP-1; to confirm).
- Interface languages: English (default, MVP); Russian and Ukrainian are built (STORY-142, 24.12.2026) and marked **to review by owner** (PM ruling: the marking is removed only on the owner's word). The viewer picks the language in Settings; no browser-language detection. All UI strings live in the message catalogue from day one, nothing hard-coded or concatenated.
- Product constraints that always apply: the guest board makes zero requests to Firebase, Storage or API (same-origin static fetches such as the service worker and `version.json` are allowed, wording change AC-PERF-4); the guest is local-only; no names or photos inside saved tactics; Admin has no data rights; no own Auth/ACL in this repository (see `.kit/rules/platform.md`).

## Stack and layout

Source: `docs/06-stack-decision.md` (ADR-001, status ACCEPTED by the owner, with open items). Library versions are recorded exactly in `package.json` and the lockfile (STORY-094); see "Commands".

- Language and UI: TypeScript strict (`noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`), React 18, Vite with a hand-written minimal config. [REC]
- Routing: tiny History-API router (`wouter`), chosen at scaffold time, added only when STORY-040 needs it. [REC]
- Styling: plain CSS with CSS variables; design tokens live in TypeScript (`tokens.ts`), are injected as CSS variables and read by the Canvas painter, so DOM and GIF colours have one source. [REC]
- Repository shape: ONE npm package, no workspaces; module boundaries enforced by ESLint `no-restricted-imports`. [OWNER] A `contract` package (zod schemas, JSON Schema, fixtures) is extracted only at schema freeze.
- Renderer: `buildScene()` (pure, runs in Node and in a Worker) produces a display list in screen space; an SVG painter draws the interactive board, a Canvas2D painter draws thumbnails and GIF frames. GIF runs in a module Worker with `OffscreenCanvas` and `FontFace`, with a main-thread sliced fallback built in the same task; the SVG-to-`Image` path is emergency only. [REC]
- Coordinates: integer centimetres in the canonical full-court frame (origin top-left, x to the right, y down, court x 0..4000, y 0..2000, Side 1 attacks to x = 4000). The only stored and transported unit; rounding once at commit of a move. DS "10 cm units" are a drawing vocabulary of the SVG painter only. [REC]
- State: pure reducer plus append-only operation log; steps are derived by folding. Saved tactic = `{schemaVersion, courtType, sideColors, pieces, initial, steps[{title, description, actions[{pieceId, to}]}]}`; NO `from`/`after` keyframes (the contract validator rejects them); roster pieces store only shirt number plus `rosterId`/`stickerId`; theme and piece style are never stored. [OWNER]
- Schema: `schemaVersion: 0` (experimental) until the reducer supports all operations plus undo and property tests (planned sprint 4 or 5); then v1 is frozen. A migration function exists from day one. [OWNER]
- Guest storage: versioned `localStorage` snapshot (`futsal.board`) behind a `BoardStore` port; IndexedDB only if the probe shows a need. [OWNER]
- Offline after first load: YES, service worker (Workbox via `vite-plugin-pwa` or a minimal hand-written worker, decided in SP-7 / STORY-088). [OWNER]
- Build target: `build.target: ['es2020', 'safari15']`, `worker.format: 'es'` (switch to `iife` if the probe shows module workers do not start). A safe floor until the iPad's real Safari is read from the device. [REC] [HYP]
- i18n: `intl-messageformat` (ICU plurals), typed message keys, English in the main chunk, Russian and Ukrainian as lazy chunks (built, STORY-142; to review by owner). [REC]
- Test tools: Vitest (node environment) plus fast-check, `omggif` (dev) for GIF decoding, React Testing Library (few component cases), Playwright (Chromium and WebKit) for e2e, a handful of pixel goldens on one pinned Linux Chromium. [REC] Scene tests are coarse structural assertions plus a few full snapshots. [OWNER]
- Backend (phase 2 and 3, not built): the existing `vynogradskyi-platform` (Firestore, Cloud Run `platform-api`, Telegram login through server-side verification and a custom token with an opaque `u_` UID; no Storage service in the MVP, photos and stickers are small inline 128x128 images). The Firebase SDK is loaded only through dynamic `import()` behind ports (`TacticsRepo`, `AuthPort`, `TeamsApi`); the guest board never fetches that chunk. The write path (PP-3) is approved as API-only (owner, 22.12.2026): clients read through Firestore Rules, every write goes through `platform-api`; the ports are kept. [OWNER] (PP-3), [REC] (ports)
- Quality fallbacks for GIF (smaller frame, fewer fps, lower step limit) reduce what the owner sees: NEVER built or enabled before the owner approves. [OWNER]
- Layout decisions never use the user agent (iPadOS reports a Mac UA): use viewport width and `(hover: none)` / `(pointer: coarse)`.
- Defaults for architecture questions: there is no `architect` role in this project; the developer's defaults apply and the owner decides. They are recorded in `docs/06`.

Where things are (layout from ADR section 4; items marked "exists" are in the repository today; the `@/` import alias means `src/`; the SVG painter is `src/render/svg/`, the only render folder allowed to use React):

```
/                      one npm package, no workspaces (package.json: exists)
  src/core/            pure TS: types, config (EVERY limit, timing, threshold), viewport/coordinates, reducer, ops, timeline, presets, clock/id ports  (exists)
  src/render/          pure TS: tokens, buildScene, SVG painter, Canvas2D painter  (exists)
  src/gif/             palette, diff, LZW, GIF writer, worker entry                                                                                  (planned)
  src/adapters/        BoardStore (localStorage), later Firebase adapters, clock, id generator  (exists)
  src/features/        board, recording, playback, export, settings; later auth, teams, library, roster  (exists)
  src/i18n/            messages, typed keys  (exists)
  tests/               unit, property, e2e  (exists)
  tools/device-probe/  static device probe page: index.html + probe.js (exists)
  tools/build-public.mjs  builds public/ from an explicit allow-list (exists)
  public/              Firebase Hosting root, GENERATED and git-ignored: dist/ (the app) + tools/public-static/ (404.html, robots.txt) + prototype/ and probe/
  tools/public-static/ hand-written 404.html and robots.txt (tracked)
  firebase.json        Hosting config: headers, CSP (exists); .firebaserc does NOT exist yet
  docs/  sdlc/         planning documents; docs/design-prototype.html is the design reference (exists)
  .github/workflows/                       does NOT exist (the unconfigured kit template was removed on 21.12.2026, see "Release")
  .kit/                                    private git submodule with the kit (agents, skills, rules)
```

Lint-enforced boundaries (ADR section 4): `core` imports nothing outside `core` and no DOM, `window`, Firebase or UI; `render/buildScene` and `gif` (except worker entry and painters) import only pure `core`/`render`; `features` may import `core`, `render`, the `gif` public entry and `adapters` through ports; `adapters` may not import `features`.

## Commands

Real since STORY-094 (branch `feat/phase-1-board`). Node 24 is pinned in `.nvmrc` (`engines.node >= 20`); `.npmrc` sets `save-exact`, so `package.json` and `package-lock.json` hold exact versions. Run everything from the repository root.

| What | Command |
|---|---|
| Install exactly the locked versions | `npm ci` |
| Dev server (add `-- --host` to open it from the iPad over LAN HTTP) | `npm run dev` |
| Type check | `npm run typecheck` (`tsc --noEmit`) |
| Lint, including the module-boundary rules | `npm run lint` |
| Unit, property, scene structure, boundary-rule tests (Vitest, Node environment) | `npm test` |
| E2E, Chromium and WebKit; builds the app and serves it with `vite preview`; every test runs under the zero-request guard | `npm run test:e2e` (first time on a machine: `npx playwright install chromium webkit`) |
| Production build (target `es2020` and `safari15`; prints bundle sizes) | `npm run build` |
| Pixel goldens of the GIF frame (Wood, White, Blue), Chromium only, no server, about 2 s | `npm run test:goldens` (needs `npx playwright install chromium` once) |
| Update goldens after a reviewed visual change | `npm run test:goldens -- --update-snapshots`, then look at the three PNGs in `tests/goldens/png/` and commit them in a change labelled "visual" |
| Bundle budget, initial JS at most 200 KB gzip | `npm run size` (needs a build first) |
| Phase 2 fake build (`VITE_PHASE2=fake`, output `dist-fake/`, git-ignored) / real build (`dist-real/`) | `npm run build:fake` / `npm run build:real`; plain `npm run build` stays `off` (no phase 2 code, checked by `tests/unit/offBuild.test.ts` inside `npm test`) |
| JSON Schema of the phase 2 contract (`docs/contract/contract.json`; a unit test fails when it is stale) | `npm run contract:export` |
| Firestore Rules and store tests on the local emulator (project `demo-futsal`, loopback, pinned firebase-tools 15.40.0, needs Java 21; prints SKIPPED without Java or the cached jar; not part of `check`) | `npm run test:emu` (details: `docs/08-platform-port-plan.md` section 4) |
| E2E of the account code (login, session, profile) against the fake build, Chromium and WebKit; builds `dist-fake`, port from `PW_PORT2` (default 4392) | `npm run test:e2e:p2` |
| Pre-commit gate: typecheck, lint, test, build, build:fake, size (two entries: guest 200 KB, phase 2 chunks 150 KB) | `npm run check` |
| Definition of Done gate: `npm run check` plus `npm run test:e2e` (plus `npm run test:e2e:p2` when phase 2 code changed; plus `npm run test:goldens` when `src/render`, `src/gif` or the tokens changed) | run them |
| Clean-checkout verification: `npm ci`, `check`, e2e, goldens, `public/` rebuild | `npm run verify` |
| Rebuild `public/` from `dist/` and the allow-list and check it (run `npm run build` first; no network; prints the file list and no error) | `npm run build && node tools/build-public.mjs` |
| Syntax check of the build script and the probe | `node --check tools/build-public.mjs && node --check tools/device-probe/probe.js` |
| Project id for Firebase commands | local `.env` (ignored) holds `FIREBASE_PROJECT_ID`; never echo it |
| Preview or live deploy | only on the owner's request, see "Release"; not part of any npm script |

Library versions are in `package.json` (exact) and the lockfile: React 18.3, Vite, TypeScript 6 (strict, `noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`), Vitest, fast-check, Playwright, ESLint 10 flat config, size-limit. The "e2e in `check`" question is answered: it is NOT inside `check` (it needs browsers and a build); it is part of the Definition of Done and `npm run verify`. `public/` is generated from `dist/` (the real app at the site root) plus the 404 page, robots.txt (noindex kept while OQ-11 is open) and the `/prototype/` and `/probe/` pages.

"Tests passed" in a report names the exact command that was run.

### Pixel goldens

- What: `tests/goldens/goldens.spec.ts` bundles `tests/goldens/entry.ts` in memory with Vite (fonts inlined as data URLs), paints ONE fixed synthetic GIF frame (Full court, default layout, one step titled with Latin and Cyrillic letters, labels off so the only text is the caption in the bundled Inter) through `renderFrame`, the same function the GIF Worker calls, and compares the PNG with `tests/goldens/png/{wood,white,blue}.png` (about 65 KB each) using Playwright's image comparison, threshold 0.01 and at most 0.02% differing pixels (about 50 px). That catches a colour drift of about 10 levels in a theme token, a moved line or piece, and a changed caption of a few letters; it ignores single anti-aliasing pixels.
- Pinned environment: Chromium of the pinned `@playwright/test` version (exact in `package.json`; the browser build is tied to it), on the developer's macOS machine. WebKit is excluded (its canvas anti-aliasing differs). The goldens were produced on macOS; a Linux run (a future CI) may differ in sub-pixel anti-aliasing and would need its own regenerated goldens, a known limitation. Three runs in a row gave zero difference; no hook exists in production code (the page is built by the test itself).
- Update: only after a reviewed visual change labelled "visual" and approved by the designer: `npm run test:goldens -- --update-snapshots`.
- What they do not cover: the SVG board painter, piece numbers and the GK badge (system fonts, not deterministic across machines), the Half view and recorded colours.

### Test-hook policy

- Production code contains NO test-only code paths: no `window.__test`, no query-string switches, no globals, no env-dependent behaviour. Time and ids are injected through the `Clock` and `IdGenerator` ports, so unit tests are exact without hooks. Exemption: the fake adapter (`src/adapters/fake`) is test infrastructure and may carry a test aid (`__futsalFake`, STORY-141); `tests/unit/realBuild.test.ts` guards that it never reaches the real build.
- The only test affordances in the DOM are inert attributes: `data-testid` on the board and controls, `data-piece="<id>"` on pieces, `data-view`, `data-theme`. They ship to production on purpose (a few bytes, no behaviour).
- E2E tests read state through the DOM and `localStorage` only, as a user's browser would. If a test needs something the DOM does not expose, the fix is a real accessible name or role, not a hook.
- Every e2e test runs inside the guard in `tests/e2e/fixtures.ts`: a request outside the app's own origin, a failed request, a `console.error` or a page error fails the test (metric M4, AC-PERF-4).

## Data

This repository is **PUBLIC**. Everything committed is world-readable.

- Never in Git: `.env` and `.env.*` (except `.env.example`), secrets of any kind (service-account JSON keys, tokens, passwords), Telegram bot tokens and bot secrets, real Telegram IDs, usernames and names, roster names, real photos of people (possibly minors) and any real team content, GIFs or exports made from real teams, probe reports that contain device identifiers, local `kt/*.progress.md`, Firebase CLI state (`.firebase/`), `node_modules/`. The current `.gitignore` covers `.env`, `.env.*` (not `.env.example`), `node_modules/`, `.firebase/`, `.DS_Store`, `/kt/*.progress.md`; STORY-094 adds the ignores for build output and any private folders (names **to confirm**).
- Allowed in Git: code, schemas, synthetic fixtures (invented teams, numbers and placeholder images), tests, configuration, documentation. The design reference photo `docs/first-design-reference` and `docs/reference-blue-board.png` are the owner's design references; they contain no personal data of players (to confirm if the photo ever shows identifiable people).
- Anything the owner places for the project and that is private goes to an ignored local folder; the path is **to confirm** (the kit convention is `Data/Sources/<YYYY-MM-DD>_<ID>/`, ignored; not yet in `.gitignore`).
- Public hosting has no authentication: only material the owner is content to publish may go to `public/` (the prototype and the probe are approved as public, noindex). The `public/` build uses an allow-list, so nothing else can leak in by accident.
- Tasks hold anonymised descriptions and the path to local material only. Real accounts, tokens and bot secrets are never written to files, tasks or command output.
- Backups: none exist for local material. Phase 2 and 3 data lives in `vynogradskyi-platform`; the backup status of live Firestore (point-in-time recovery) is OQ-D3, open. Backup procedure is **to confirm** later.
- Synthetic fixtures for tests: `tests/fixtures/` (exists, empty until a story needs one; fictional teams, shirt numbers and placeholder images only; image test files are generated, not photos of people).

### Data changes

No private data outside Git exists yet; this subsection is a placeholder until phase 2 (Admin bootstrap, roster photos). Planned rules: photos go through the 128x128 client-side pipeline with EXIF, GPS and ICC removed (AC-S071-3); deletion is immediate and hard (AC-DEL-*); the first Admin is created by an owner-only platform command, never by a file in this repository.

## Verification matrix

Source: `docs/03-qa-review.md` sections 7 to 11 and the device matrix in section 8.

- Tier-1 devices (decision 21): ONE phone, **iPhone 17 Pro, Safari** (about 402x874 CSS px, to confirm on the device), and ONE older iPad, **10.5-inch (iPad Pro 10.5 / Air 3 class), Safari**: portrait about 834x1112, landscape 1112x834, Split View and Slide Over down to 320 px; finger and Apple Pencil. The exact iPad model and iPadOS version are read from the device (open item; the build floor and GIF thresholds depend on it). Tier-1 desktop: Chrome, Safari (macOS), Firefox, latest two versions each. Tier-1 Telegram in-app browsers (iOS, Android): from phase 2, Android phone reference still unnamed. Tier 2: Edge, Samsung Internet, Firefox Android.
- Viewports: 320x568 (floor), 360x640 (project minimum), 375x667, 390x844, 412x915, landscape 667x375 and 844x390, tablet 768x1024, 820x1180, 834x1194, 1024x768, 1180x820, Split View widths 320, 375, 438, 507, 678, desktop 1280x720, 1440x900, 1920x1080. Half-court shapes at five aspect ratios including the 2.2:1 cap. Default for any UI AC without a stated device: phone 360x640 and desktop 1280x720, English.
- Languages: English, Russian and Ukrainian (the last two to review by owner); overflow is checked at 360 px in ru and uk (automatic), a pseudo-locale (+40% length) is not built.
- Themes and views: Wood, White with lines, Blue; court views Full and Half; piece styles Discs (phase 1), Photos and Stickers (phase 4). Theme and piece style are per-viewer preferences, never stored in a tactic.
- Modes: guest / logged-in without team / player / team admin / platform Admin / multi-role / revoked access (phases 2 and 3 only).
- Other dimensions: reduced motion, 200% text zoom, high contrast smoke, OS dark mode with light chrome; network Fast 4G, Slow 3G first load, offline after first load.

What to run for which kind of change (proposal, to be ratified with QA; command names are those from "Commands", ):

| Change | Run |
|---|---|
| Docs only (`docs/`, `sdlc/`) | read-through, `git status` against `.gitignore`; no tests |
| `tools/build-public.mjs`, `public/`, `firebase.json` | `node --check` of the changed script, `node tools/build-public.mjs`, then (after the owner's approval) the preview deploy and the smoke checklist in `docs/07` section 16 (headers, 200 and 404 paths, no CSP "Refused to" messages, no outbound request, both devices open the pages) |
| `tools/device-probe/` | `node --check tools/device-probe/probe.js`, then a real run on the iPhone 17 Pro and the iPad over HTTPS; compare results against the `[HYP]` items in `docs/06` |
| `src/core`, `src/render` (logic, coordinates, reducer, scene) | `npm test` (unit, property, scene structure) and `npm run check`; a defect gets a failing test first |
| `src/gif` | `npm test` including the GIF decode tests, plus the benchmark set B1 to B4 and 10 consecutive exports of B2 on the Tier-1 iPad and once on the iPhone (AC-S119-1, AC-PERF-17) |
| Anything touching the board, dragging, dialogs, text input or export (UI) | `npm run check`, `npm run test:e2e`, plus the manual iPad pass (portrait and landscape; Split View when layout changed) and the iPhone 17 Pro pass, recorded in the task with date, OS and Safari version. Waiver only with a written reason and a follow-up task |
| Touch drag | emulated touch in Playwright (real touch sequences via CDP on Chromium only; WebKit drag tests use synthetic PointerEvents and are NOT equivalent to a finger, so real-device passes are mandatory) |
| Visual change | pixel goldens updated only by a reviewed change labelled "visual", approved by the designer, produced in the pinned environment |
| Service worker, offline, share, clipboard, Add to Home Screen | needs HTTPS: real URL (preview channel or live) on the devices; not testable over LAN HTTP |
| Phase 2 and 3 (Rules, API, login) | emulator tests in `platform` (`demo-platform`, synthetic users) including negative cases (docs/04 6.7, AC-ISO-*, AC-DEL-*, AC-TG-*), then production under the owner's test account; results of code, emulator and production are recorded separately |

Real-device checks are done by the owner (the only available coach and tester of devices); QA prepares the checklist, records device, OS, browser version, language and the owner's notes in the task. Emulation and real-device results are never merged in a report.

## Release

- Current mode (owner decision): NO CI on push or pull request until 1 January 2027 (GitHub Actions minutes); deploy is manual from the owner's machine (or from `devops` on the owner's machine after approval). Branch flow: work branch, rebase on `main`, local checks, **fast-forward merge to `main`**, push. Which local checks gate the merge: today none are automated; `npm run check` and `npm run test:e2e` and, for UI work, `npm run verify` (all exist).
- GitHub Actions: there is currently NO workflow in the repository and none may run before 1 January 2027. The unconfigured kit template `.github/workflows/firebase-hosting.yml` (unresolved placeholders, so GitHub recorded a failed run on every push) was removed on 21.12.2026; the failed runs of commits 77cf488 and 67cbc9d remain in the Actions history. If needed later, `devops` adds a configured manual workflow (`workflow_dispatch` only). Nothing here may be called a CI/CD deploy.
- Repository: https://github.com/vynogradskyi/futsal-tactics is PUBLIC and exists; the initial commit and the workflow fixes (manual-only, then template removed) are on `main`. The kit is the private submodule `.kit`.
- Hosting: manual Firebase Hosting deploy to the Spark project whose id is in `.env` (`FIREBASE_PROJECT_ID`); publish folder `public/` (generated: `npm run build && node tools/build-public.mjs`); no SPA rewrite (a missing path returns the 404 page). `.firebaserc` is created by `firebase use` only after the owner approves and the project exists.
- Order: 1) `node tools/build-public.mjs`; 2) preview channel `firebase hosting:channel:deploy preview --project "$FIREBASE_PROJECT_ID"` (temporary URL, does not touch `live`); 3) smoke on that URL, on both Tier-1 devices (checklist in `docs/07` section 16); 4) live: `firebase deploy --only hosting --project "$FIREBASE_PROJECT_ID"`, smoke again on `https://<FIREBASE_PROJECT_ID>.web.app`; 5) custom domain `futsal-tactics.vynogradskyi.com` (Hosting wizard shows the DNS records, the owner adds them himself at the DNS provider, DNS provider and records **to confirm**; add only the records the wizard shows, touch no other record), smoke again, certificate may take up to about 24 h (`dig +short futsal-tactics.vynogradskyi.com CNAME`, `curl -sI https://futsal-tactics.vynogradskyi.com/`).
- Release gate before any deploy: (1) the owner said "go" for this step in this chat (every write outside the repository is approved separately: preview, live, domain, `.firebaserc`, any CI key); (2) `git status` clean and checked against `.gitignore`, no secret or private data in `public/` (the script's allow-list check passed); (3) once the app exists: `npm run check`, `npm run test:e2e` and the device pass for the changed areas are green and recorded (QA release checklist, `docs/03` section 11); (4) the guest board makes no request outside its own origin; (5) the release is on `main`, merged fast-forward. Status is reported separately for local, preview and live; a push is not a deploy and an added domain is not working HTTPS.
- Rollback: Hosting Release history, previous release, Rollback (console, instant, files only), or `firebase hosting:clone <project-id>:<channel-or-version> <project-id>:live`. Keep a tag or copy of the previous `public/` so a rebuild is possible. Taking the site offline (`firebase hosting:disable`) and removing the domain (plus its DNS records) need the owner's approval. Rollback does not undo DNS, certificates or anything in `vynogradskyi-platform`. Full procedure goes to `sdlc/deploy.md` (currently an empty template; to be filled by `devops`).
- Headers (`firebase.json`, exists): `X-Robots-Tag: noindex, nofollow, noarchive`, `nosniff`, `Referrer-Policy: no-referrer`, `X-Frame-Options: DENY`, restrictive `Permissions-Policy`, `Cache-Control: no-cache`, and a CSP with `default-src 'none'`, `connect-src 'none'`, `worker-src 'self' blob:`. This suits the static prototype and probe only. The real app will need a CSP review (service worker and `version.json` need same-origin `connect-src`; phase 2 needs the platform API origin); the site is currently noindex and "public but not listed". Both changes are **to confirm** with `devops` and the owner before the app is deployed there.
- After deploy check: status 200 and the headers above on `/`, `/prototype/`, `/probe/`, `/probe/probe.js`, `/robots.txt`; `/probe` redirects to `/probe/`; `/nope` returns 404 with the 404 page and `X-Robots-Tag`; DevTools: no CSP "Refused to ..." messages and no request leaving the origin; no analytics, no cookies; Safari on the iPad and the iPhone opens both pages and the prototype produces a GIF; on the custom domain, a valid certificate and `http://` redirects to `https://`. Report results; do not call it done until they pass on `web.app` and on the custom domain.
- Approved by the owner on 22.12.2026 (confirming the sessions of 21.12.2026; see `sdlc/rules.md`): **PP-1** changes to the shared platform repo; no separate staging project (revised 22.12.2026): first placement is an isolated own Cloud Run service in the existing platform project, see `sdlc/rules.md`; **PP-3** API-only writes; **PP-4** the GitHub account of the private `platform` repo is `vynogradskyi`; **PP-6** Telegram pop-up (callback) widget, redirect mode only with a `state` parameter.
- Not approved yet (open gates; do not start or decide them): **PP-5** deploy mode (manual is the working assumption; automatic on push is a separate owner decision because of cost); **OQ-D3** live Firestore backups and point-in-time recovery check (the owner asked devops to run it on 22.12.2026; pending the devops result; blocks STORY-082 and the phase 4 release); **OQ-9** legal check on minors' photos (blocks STORY-083 and the release of EPIC-009); also open: **OQ-11** product name (needed for the bot name, so it blocks the real bot, not staging with a test bot name; also the domain commitment), the delivery path to devices (STORY-132) and the GIF go/no-go with any quality-reducing fallback (STORY-125, 035), the final preset drawings (STORY-110) and naming the two iPad models (STORY-122).
- Rules, indexes and API for phases 2 and 3 are released separately from `vynogradskyi/platform`; a Hosting rollback does not roll them back.

### Process

- Sprints 0 to 3 and the Definition of Ready and Done are in `sdlc/backlog.md` (ratified by default, decision 22); full text in `docs/05-dev-grooming.md` section 6. Status words: Backlog, Ready, In progress, On review, Done ("Needs clarification" and "Postponed by owner" exist but are unused). Priority P0 to P3 is officially "Not defined" until the owner agrees; PM proposals are marked "(PM proposal)". "Ready" is not a command to start.
- One task, one coherent commit, message `feat|fix|docs: ... (STORY-NNN)`. No push unless the owner asks, and never a push to `main` before the gates in "Release". Remote is HTTPS (`https://github.com/vynogradskyi/futsal-tactics.git`); on this machine git credentials are already configured by directory.
- Done requires (summary of the DoD): AC implemented, each AC has an automated test with its `AC-S<nnn>-n` ID in the title or a written reason it is manual; the aggregate command from "Commands"; no console error or failed request in e2e; no hard-coded UI strings; accessibility basics (keyboard, visible focus, names on icon buttons, 44 px targets, reduced motion, axe smoke); iPad and iPhone manual pass for UI stories; performance budgets; "Result of implementation and verification" filled in the story; one line in `sdlc/history.md`; no secrets or private data committed.
- Sprint plan (developer proposal, capacity about 45 productive hours per two-week sprint, **to confirm**): sprint 0 decisions, SP-8 delivery path, SP-0 probe; sprint 1 STORY-094 scaffold, STORY-001, STORY-002, SP-2, SP-1 part A; sprint 2 STORY-003, STORY-022, SP-1 part B (GIF verdict); sprint 3 STORY-031, STORY-035-A/B, STORY-037. Phase 1 ends about six sprints out if nothing slips.
- Defaults pending a named architect: see "Stack and layout". Delivery of builds to Tier-1 devices before the real URL exists: pending the owner (STORY-132).

## What the reviewer checks

Project invariants that are easy to break:

- Guest board: zero requests to Firebase, Storage or API, no analytics, no third-party request; only same-origin static fetches (service worker, `version.json`). The Firebase SDK chunk is never fetched for a guest.
- `core` has no DOM, `window`, Firebase or UI imports; boundaries hold (lint). All numbers (limits, timings, thresholds) come from the single `config` module; no magic numbers elsewhere; tests import numbers from `config`.
- Positions are integer centimetres in the canonical full-court frame, rounded once at commit; the stored format is the fold-able operation log; saved tactics carry NO `from`/`after`, no names, no photos, no theme, no piece style.
- One reducer holds every recording rule (one action per piece per step, replace-end rule, net-zero removes the action, 100-step and 11-action caps, merge refused on a shared piece, split = one step per action). Playback and GIF call the same `timeline`, `positionsAt`, `frameSchedule`.
- One renderer description serves board, playback, thumbnails and GIF; both painters agree (scene contract tests plus a few goldens).
- Clock and ID generator are injected (ports); no direct `Date.now`, `Math.random` or `crypto.randomUUID` in domain code.
- Ball colour is derived and read-only and always distinct (CIEDE2000 at least 25 from side and goalkeeper colours); ball is always on top.
- Layout decisions never use the user agent. Only APIs available in Safari 15 or feature-detected.
- User text never reaches `innerHTML`; text limits count grapheme clusters; no concatenated or hard-coded UI strings.
- No quality-reducing GIF fallback is enabled without the owner's approval.
- Phase 2 and 3: rights only on the server, no own Auth/ACL, no "any logged-in user reads or writes"; Admin has no access to tactics, drafts, comments, roster, photos (self-promotion by an Admin who is a Player is audited); no Telegram ID, username or name in any document visible to other users, lists, errors or invitations (opaque `u_` UID); a draft is invisible to everyone except its author; deletion is immediate and hard; private data never enters public JSON, JS snapshots, offline packages or Git.
- Anything that changes costs, plans, access rights or deletes resources or production data has the owner's confirmation. Hosting stays on Spark, no billing account.
- No secrets, `.env`, real photos or private data in Git (the repository is public); `git status` checked against `.gitignore`.
- The tests are not weakened or deleted; a defect has a regression test.

## Deferred tasks

No task is formally "postponed by the owner" yet. Not started because of open gates (see "Release", "Not approved yet"): EPIC-005 (Telegram login), EPIC-006 to EPIC-010 server work, STORY-095 to STORY-097 (repository, deploy mode, platform) until PP-1, PP-3, PP-4, PP-5, PP-6, OQ-11 are decided; STORY-082 until OQ-D3; STORY-083 and the release of EPIC-009 until OQ-9. Not built in the MVP by decision: spare-pieces tray (STORY-012, Later), reporting/abuse feature (decision 21), analytics. Agents do not start these without the owner lifting the gate (dates are in `docs/` and the backlog change log, 2026-12-21).

## Roles: specifics

There are five roles in this project: product-manager, developer, devops, qa-tester, designer. There is NO architect role: the developer's defaults apply (recorded in `docs/06`) and the owner decides.

### product-manager
Maintains `sdlc/backlog.md`; does not change code or private data; no commits, pushes or deploys. Requirements in `docs/01` win over the backlog. Acceptance criteria are Given/When/Then with concrete numbers from `config`; the matching `AC-S<nnn>-n` must exist in `docs/03`. Priorities are proposals until the owner agrees. Unclear domain facts go to the owner; do not invent them. Pending wording changes from `docs/06` section 12: docs/01 5.1 and 5.5 (no keyframes; centimetres), docs/04 section 7 ("1/100 m" becomes centimetres), AC-S027-1 (text edits off the undo stack), C-29/A5 (numbers only), AC-PERF-4 (same-origin static fetches), AC-S035-8/9 (bundled glyphs).

### developer
- Source layout, boundaries and defaults: see "Stack and layout". Hard rules: `core` / `render` / `ui` (`features`) boundaries enforced by lint; no hard-coded numbers outside the `config` module; clock and ID generator injected through ports so tests are exact; positions in integer centimetres; no names or photos in saved tactics; every UI string through the catalogue; UI talks to the backend only through ports.
- Script names are proposals until STORY-094 lands; STORY-094 must update "Commands" in this file (and the Definition of Done depends on it). It also records the exact library versions, Node version and the size budget (initial JS 200 KB gzip).
- Take a task only in status "Ready" (or by the owner's direct instruction), move it to "In progress", fill "Result of implementation and verification", move it to "On review", hand over to `qa-tester`. A defect is first reproduced by a test.
- The prototype `docs/design-prototype.html` is a reference to port into typed modules, not the code base (docs/05-dev-grooming section 5: what to reuse and what not to copy). Port its 10 cm floats by multiplying by 10 and rounding at commit.
- Device probe: `tools/device-probe/` (one file, no dependencies, no network). After changes, `node --check` it and rebuild `public/`.
- Phase 2 and 3 writes go through the API only if PP-3 is decided that way; until then keep access behind ports.

### devops
Hosting is a separate Spark project (no billing account, no Analytics); `public/` is built by an explicit allow-list (`tools/build-public.mjs`) so nothing is published by accident. The domain is `futsal-tactics.vynogradskyi.com`; DNS provider and records are confirmed from the Hosting wizard (the owner enters them; do not guess values). Changes in `vynogradskyi-platform` (appId `futsal`, Rules, Authorized domains, bot secrets, Telegram login endpoint, API) are tasks in the `platform` repository and need the owner's approval. A CI service account (`roles/firebasehosting.admin`) and its secret are created only on the owner's explicit request and after 1 January 2027; the key goes straight into an encrypted repository secret. Add a configured manual workflow only if needed and after the owner approves (see "Release"), and fill `sdlc/deploy.md`. Do not run `firebase login`, project creation, DNS changes or anything using the platform project without the owner's go; nothing uses a token in command output. CSP and cache rules for the real app (service worker, `version.json`, platform API) are a devops task before the app ships.

### qa-tester
Acceptance criteria use IDs from `docs/03` section 5: `AC-S<nnn>-n` per story (the old `AC-A3-1` style is retired), plus `AC-CAP-1` (capability probe on both Tier-1 devices, first), `AC-PERF-*`, `AC-ISO-*`, `AC-DEL-*`, `AC-ID-*`, `AC-TG-*`, `TG-*` and `N1..N50` negative tests. The AC ID goes into the test title; every defect gets a failing test first; each test seeds and cleans its own data; flaky tests are quarantined within 24 hours with an owner, never retried until green; an unexpected `console.error`, unhandled rejection or failed request fails an e2e test. Test data is synthetic only. Usability session is done by the owner (one session, "met / not met by one session"). Real-device results (iPhone 17 Pro, 10.5-inch iPad) are recorded with device, OS, Safari version and date; emulation is labelled as emulation. Severity scale and release checklist: `docs/03` section 11. Open QA item: name the Android reference phone.

### designer
Owns `sdlc/design-rules.md` (currently an empty template; to be filled from `docs/02` and the owner's decisions). Visual system: three board themes Wood, White with lines, Blue (references `docs/first-design-reference` for Wood and `docs/reference-blue-board.png` for Blue); theme is chosen only in Settings; light interface chrome; design tokens live in TypeScript (`tokens.ts`), shared by DOM and canvas. `docs/design-prototype.html` is a REFERENCE ONLY: the code is not copied from it, and the prototype's theme quick switch is prototype chrome, not product UI. Constraints: 44 px touch targets, visible focus, reduced motion, contrast checked on all themes, ball always distinct and on top, half court stretched without distorting pieces, preset positions per `docs/02` 8.17 (final drawings need owner approval, STORY-110). Visual goldens change only through a reviewed "visual" change approved by the designer. Visual checks on the Tier-1 iPhone and iPad are real-device, not emulation only.

## Still to confirm (collected)

Library and Node versions; exact local Firebase CLI version; whether the Firebase project and the domain exist and work; DNS provider; PP-1, PP-3, PP-4, PP-5, PP-6, OQ-11, OQ-D3, OQ-9; the exact iPad model and iPadOS, the Android reference phone; capacity of 45 hours per sprint; whether `e2e` runs inside `npm run check`; scope of `npm run verify`; the local-server command for `public/`; the private-data folder name; a future manual workflow; CSP for the real app; whether the platform `futsal` appId and Rules exist.
