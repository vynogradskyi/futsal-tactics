# Futsal Tactics Board: QA Review and Test Plan (v4)

Role: QA lead (`qa-tester`). Language: English. No app code and no tests exist yet; this document is requirements-level QA material.
Status: v4, written 2026-12-21 after all alignment passes (PM decision 21 and cleanup, devops docs/04 alignment incl. N48-N50, designer revision 9 and 9b, R35/R36). Values marked "QA proposal" are mine and need ratification; values "per docs/01" are decided there. Design-side checks were done by reading docs/02 and the prototype source; nothing was executed (section 12.2 lists what was and was not checked).

## Change log

### v3 -> v4 (this revision, 2026-12-21)

Re-check against the FINAL documents: `docs/01` (15:19, decisions 1-21), `docs/04` (15:19, N48-N50), `sdlc/backlog.md` (15:20), `sdlc/project.md` (15:19), `docs/02` (15:28, revisions 9 and 9b, R35/R36) and the prototype source `docs/design-prototype.html` (15:23, read as source, not executed). v3 is backed up at `/tmp/03-qa-review.v3.bak`.

1. All five "pending designer follow-up" items are now **Closed** (C-15, C-17, C-19, C-27, C-32); C-20, C-26 and C-28 are also **Closed**. Result: **32 of 32 closed** (section 4.1).
2. N-01..N-15 re-verified one by one (4.2): **13 closed, 2 minor residuals open** (N-01 and N-03: one stale sentence each in docs/01). Each row cites what I read. New findings N-16..N-20 (4.2); none blocks development.
3. BD-01..BD-22 re-verified against the backlog (4.3a): 19 fixed, **3 not or only partly fixed** (BD-07, BD-18, BD-20); 3 new (BD-23..BD-25).
4. Owner decision 21 applied: Tier 1 = iPhone 17 Pro + one 10.5-inch iPad (capability probe first, `AC-CAP-1`; JPEG and WebP both accepted); usability = owner only; minimal consent record; Admin+Player MAY self-promote (AC-S055-9 flipped to allowed and audited); no abuse reports; GIF over 60 s = warning, Download and Share disabled, playback allowed (boundary tests at 39 and 40 steps); presets per court and the left Positions side menu (rail from 1024 px, drawer on iPad portrait and phone landscape, bottom sheet on phone portrait); a returning member does not get old tactics back; promotion endpoint Admin-only; separate bot per environment.
5. Section 6.3 maps N1-N50 (N48-N50 added); N8, N41 and N44 no longer conflict with `AC-S061-4`.
6. Section 13 is reduced to three information requests; platform gates are listed separately.

### v2 -> v3 (2026-12-21, kept for history)

QA run against the final PM, devops and backlog documents. Inputs and their state when I read them: `docs/01-pm-requirements.md` (15:03, final, section 7a, decisions up to 20), `docs/04-platform-integration.md` (15:02), `sdlc/backlog.md` (15:04), `sdlc/project.md` (15:02). `docs/02-design-draft.md` (15:11, revision 8, R25-R34) and `docs/design-prototype.html` (15:06) were read last, after the designer finished its main alignment pass; a short designer follow-up pass (ball, step cap, last team admin, Shift-on-drop, former-member deletion, no Telegram ID in lists) was starting, so those items are marked "pending designer follow-up". I verified the design side from the designer's change log and keyword spot checks, not by re-reading every section, and I read the prototype as source only without running it. Previous version backed up outside the repo (`/tmp/03-qa-review.v2.bak`).

What changed in v3:

1. Every `[pending C-..]` marker is resolved from docs/01 section 7a (sections 5.1-5.6, 5.8, 5.9). Section 0 no longer uses the marker.
2. Section 4 now opens with a status table for C-01..C-32 (Closed / Still open / Pending designer follow-up, with citations), then new contradictions N-01.. (4.2), then backlog defects with suggested fixes (4.3). The v2 table of proposals is kept as 4.4 for history.
3. Aligned to the owner decisions: comment deletion = comment author + team admin (AC-S065 rewritten, tactic author removed); team admin may delete (never edit) a former member's tactic (AC-S061-4 rewritten); opaque `u_` UID and no Telegram ID anywhere (AC-S051-1, QN5, new `AC-ID-*`); Admin appointed through someone else's link reads that team by design; creator of a team-admin invitation cannot accept it; last team admin cannot be removed by anyone; login without invitation = 403 `invitation_required` and no account (section 6.4 now fixed, no longer parametrised); presets only before the first step; two drag thresholds; Reset rules; GIF 640x320 + strip + credit line and the hold model; limits table; analytics not in MVP, M4 strict; iPad Tier 1.
4. Section 6.3 maps devops N1-N47 (N35-N47 added) with a "QA runs" column; N8, N41 and N44 are flagged because docs/04 does not yet contain the former-member exception.
5. New section 5.14: criteria for presets (AC-S109..S112), iPad and tablet quality (AC-S115..S122), the preset-before-first-step rule, former-member deletion, Admin self-appointment, ID-leak scan (AC-ID-*), `invitation_required`, two thresholds, Reset, timeline hold model.
6. First-slice stories re-reviewed after the PM edits (section 3.1), plus STORY-109..123 and the rest of the backlog; 22 backlog defects with suggested fixes (section 4.3).
7. (v3) Device matrix gained the iPad row; v4 narrows it to the decided devices (see the v4 list above).

### v1 -> v2 (2026-12-21, kept for history)

Rewritten in place against the final documents: `docs/01-pm-requirements.md` (Draft 03 including decisions 1-20, section 12 "QA must rewrite"), `docs/02-design-draft.md` (Draft 04, revision 6), `docs/04-platform-integration.md`, `sdlc/backlog.md`, `sdlc/project.md`, and `docs/design-prototype.html` (read as source only; I did not run it, see section 12.2).

What changed:

1. Removed or replaced everything built on assumptions that are gone: the allowlist, Owner/Member roles, the reusable invite link, public viewing and gallery, exact restore of all positions across court views, metre-based thresholds, one drag = one step as the only rule, "team 1/team 2" naming. Section 2 lists each old AC and what replaced it.
2. New criteria with IDs of the form `AC-S<story number>-<n>` (for example `AC-S024-3` belongs to STORY-024) so the backlog can reference them. Cross-cutting areas use `AC-ISO-n` (isolation), `AC-TG-n` (Telegram), `AC-DEL-n` (deletion), `AC-PERF-n`. Section 5.
3. A Telegram login test plan with negative tests, including devops' N1-N34 mapped to what QA runs and what QA only reviews. Section 6.
4. Test strategy, device matrix, performance budgets, security checklist and release checklist updated for teams, roles, photos, themes and merged actions. Sections 7-11.
5. Phase-by-phase test plan (phases 1-3 of the backlog) and what can be checked against the prototype today. Section 12.
6. A review of the first-slice stories (STORY-094, 001, 002, 003, 022, 031, 034) with concrete rewrites. Section 3.
7. A list of 32 contradictions across docs 01/02/04/backlog, each with a proposed resolution. Section 4.
8. Minimal open questions for the owner, each with a recommended default. Section 13.

Dropped from v1 (no longer valid): QA-4 login scenarios that mention the allowlist (T2, T9-T11 rewritten), the "viewer on a public link" journeys, the exact-restore criterion AC-A2-2, the metre-based thresholds, the 1.0 s "frame count equals formula" GIF check (replaced by a time-based check, section 5, S035).

### v1 (earlier today, kept for history)

Review of PM Draft 01: recording model proposal, QA answers 1-10, first acceptance criteria, strategy, matrix, budgets, checklists. Superseded by this file.

---

## 0. How to read this document

- **Source of truth order:** `docs/01` wins over the backlog and over the design; the backlog says the same about itself. Where two other documents disagree and `docs/01` is silent, I propose a resolution in section 4. In v3 no criterion depends on an unresolved proposal except where marked `pending designer` (design-side conformance) or `[owner]` (section 13).
- **ID scheme:** `AC-S024-3` = third criterion of STORY-024. Old IDs (`AC-A3-3` and so on) are retired; section 2 maps them. A test carries the AC ID in its title, so backlog, test and report use one name.
- **Environments:** `unit` (Node, no browser), `component/e2e` (Playwright, real browsers), `rules` (backend emulator suite, rules and API tests), `staging` (real Telegram, real devices, manual), `prod-smoke` (non-destructive after deploy).
- **Default device and language** for UI criteria follow the backlog: phone 360x640 and desktop 1280x720, English. Extra widths and languages are named where they matter.
- **Phase tags:** P1, P2, P3 are the backlog phases (1 board and GIF, 2 login/teams/library/comments, 3 roster/squads/photos/stickers).
- **Testability status** per story: `TODAY` means checkable against the prototype as a design reference, `P1-local` means no backend needed, `needs-backend` means needs the emulator or staging.
- **Terminology:** "Side 1 / Side 2" are groups of pieces. "Team" is only the user group. "Drawn court width" = the long side of the Full court, the sideline-to-sideline width of the Half court (DS 3.6).

## 1. Executive summary

State after all alignment passes: the requirements are testable and the documents agree on every point I raised, except two stale sentences in docs/01 and a few cosmetic leftovers in docs/02. All 32 contradictions of v2 are **closed** (4.1). Of my 15 v3 findings, 13 are closed and 2 minor ones remain (N-01, N-03); I found 5 new low-severity items (N-16..N-20, 4.2). Of 22 backlog defects, 19 are fixed, 3 are not (BD-07, BD-18, BD-20) and 3 are new (4.3a).

Settled and written into the criteria: login without invitation is 403 `invitation_required` with no account; no Telegram ID visible (opaque `u_` UID); comment deletion = comment author + team admin; a team admin may delete (never edit) a former member's tactic, and a returning member does not get old tactics back; the creator of a team-admin invitation cannot accept it; an Admin who is also a Player MAY promote himself (audited); promotion is Admin-only; the last team admin cannot be removed; presets only before the first step, each preset on one court; two drag thresholds; Reset rules; GIF 640x320 + strip + credit, hold model, and a 60 s limit (up to 39 steps); analytics not in MVP, M4 strict; Tier 1 = iPhone 17 Pro + one 10.5-inch iPad; usability by the owner alone; no abuse reports.

**Blockers for starting development: none for any phase.** Conditions per phase are in section 14. The one real risk I found is technical and not a document conflict: I believe Safari's canvas cannot encode WebP (it returns PNG), so the JPEG fallback is likely the normal path on both Tier-1 devices, not an edge case (N-19). It is covered by the capability probe `AC-CAP-1`, which must run first on the iPad and the iPhone.

What QA can start now: the P1 test harness, renderer unit tests, fixtures (synthetic only), the Telegram verifier unit tests, and the capability probe on the two Tier-1 devices.

Top risks by test cost and severity: team isolation and Admin blindness including the by-design bypasses (Admin appointed through another's link, Admin self-promotion); immediate deletion with no residue; Telegram ID leak; GIF on weak phones and the older iPad; Telegram in-app browser; touch and Pencil drag; renderer parity across three themes and two views.

---

## 2. Retired and replaced criteria

| Old assumption or criterion (v1) | Why it is gone | Replacement |
|---|---|---|
| Allowlist: AC-D2-1..4, T2, T9-T11, N-allowlist matching, "removed from allowlist" | Decision 4 and 9: no allowlist; access = invitation + role | `AC-S040`, `AC-S049..S056`, `AC-TG-*` (section 6) |
| "Owner" and "Member" roles; roles in AC-E, AC-F | Decision 9/11: Admin, Team admin, Player | Role matrix section 5.6 and `AC-ISO-*` |
| Reusable invite link, regenerate, `joinCount` (04 6.6) | PM OQ-R3: single-use, 7 days, revocable | `AC-S049`, `AC-S050`, C-07 |
| Public viewing, share link for guests, gallery, link previews: AC-E4 "guests", AC-F1-1..7, AC-F2 | Decision 4/8: team-only; public links Later | `AC-S057..S060`, uniform "not available" page `AC-S060-4` |
| "Draft/Public" | Now Draft/Shared with team | `AC-S057` |
| AC-A2-2: full -> half -> full restores the visible-half positions exactly; AC-A2-3 hidden-half mapping on every switch | Decision 2: per-view layouts; slots only on first entry | `AC-S007-*` |
| AC-A2-1 orientation and AC-A2-5 "aspect ratio and markings match the reference" for both views | Decision 15: half court is schematic; only Full is checked against the Laws | `AC-S001-*` (Full), `AC-S006-*` (Half) |
| Metre-based move threshold (0.75 m, later 1.5% of 40 m), keyboard 0.5 m/2 m, 2 m margin on Half | Decision 15/OQ-H3 | threshold = max(12 px, 1.5% of drawn court width), keyboard 1.25% / 5%: `AC-S003-*`, `AC-S004-*` |
| AC-A3 "10 pieces plus ball, team colours", team 1/team 2 wording | Decision 1 and 9: Side 1/Side 2, one GK each | `AC-S002-*` |
| AC-A6 colour contrast check "warn or block" unspecified | DS 2.5 defines it | `AC-S014-*`, `AC-S010-*` |
| AC-B2 "one drag = one step" only | Decision 12: a step is a set of simultaneous actions | `AC-S022-*`, `AC-S024..S027` |
| AC-B3 one step text | Title 80 + description 500 | `AC-S028-*` |
| AC-B4 sequential playback | Parallel actions | `AC-S031-*`, `AC-S032-*` |
| AC-B10 "undo last step" | Operation-based undo | `AC-S027-*` |
| AC-C1-2 GIF "frame count equals formula", dimensions 640x320, no caption | Caption strip, credit line, themes, dedup of identical frames | `AC-S035-*` (time-based) |
| Theme control on the toolbar, in playback, on detail | Decision 12: Settings only | `AC-S013-*`, `AC-S017-*` |
| AC-D1-5 "login returns to the Save dialog" only | Also invite path, both views, recording, toggle state | `AC-S041-*` |
| AC-F3-1..11 comments with "allowlisted", public thread | Team-scoped tactic-level thread | `AC-S064..S066` |
| Security checklist items on allowlist, public cache, gallery | Gone | Section 10 rewritten |
| H5 "manual account deletion" only | Immediate deletion of roster/photo data | `AC-DEL-*`, `AC-S080-*` |

Kept as is (still valid): old QA-3 move-definition cases (adjusted to px), QA-6 recording edge cases (adjusted), QA-7 "no login, zero backend requests", data-input tests (label, unicode, injection), the unit/e2e/rules/visual/GIF/performance layering, severity definitions.

---

## 3. Review of the first-slice stories (backlog, status Ready)

Each item: what is good, what is missing for testing, and the improved acceptance criteria I propose. The new IDs in section 5 are the full list; this section shows the reasoning.

### 3.1 Re-review after the PM edits (v3)

- STORY-003 now has two thresholds in docs/01 5 item 2, but the story text and STORY-022/116 still say "tap below the threshold" (BD-03). New criteria: `AC-S003-10`.
- STORY-022: still the old "every drag becomes a step" wording (BD-01); new rules in `AC-S111-*` (presets) and `AC-S022-8`.
- STORY-031: now carries the hold model; criterion `AC-S031-7`. The loop rule conflicts with PM B8 (N-07).
- STORY-034: now says to run the spike on an iPad as well (STORY-119); benchmarks B1-B4 stay, run on the Tier-1 iPad (and once on the iPhone 17 Pro).
- STORY-001, 002: unchanged and still vague (BD-07); my numeric criteria in this section stand.
- STORY-094: no change; testable as written plus the hooks listed below.
- New and changed stories STORY-109..123 are reviewed in 4.3 (BD-09..BD-17) and have criteria in 5.14.

### STORY-094 Local project scaffold

Missing: testability is not mentioned. The scaffold is the cheapest moment to put the hooks in.
Improved AC:
- Given a clean checkout, `install`, `build`, `lint`, `test:unit`, `test:e2e` run with one command each, on a pinned Node version and a lockfile. `test:e2e` runs on the placeholder page.
- The renderer module is pure: `renderFrame(state, t, {view, theme, size, pieceStyle})` has no DOM or `window` dependency, runs in plain Node, and a unit test draws one frame to a string or buffer.
- A single `config` module holds every number the tests need (threshold floor 12 px, 1.5%, keyboard 1.25%/5%, step cap 100, actions cap 11, step duration 1.0 s, holds, GIF sizes, limits table in section 5.0). Tests import it; no number is duplicated in a test.
- Injectable clock and ID generator exist as modules, not globals.
- The placeholder page makes zero third-party requests (no fonts, no analytics, no widget script) and zero requests to any backend; a Playwright test asserts it (`AC-S094-3`).
- Console is clean; the e2e fixture fails on `console.error`, unhandled rejection, failed request.
- Test hook policy documented: `data-testid` naming, a read-only state export enabled only in test builds.
- No remote repository, secrets or deploy (unchanged).

### STORY-001 Full court, true to scale

Missing: "correct markings" is not testable; "matches DS" is a visual statement without a baseline; no mention of the portrait rotation of the Full court; no mention that Wood must not carry third-party branding in tests.
Improved AC: the aspect ratio is 2.0 +/-0.5% after the portrait rotation at 360x640, 390x844, 768x1024, 844x390, 1280x720, 1920x1080; x and y scale are equal on the Full court; marking positions are checked numerically against the court model (DS 3.2: halfway line at 50%, centre circle r = 3 m, penalty-area arcs r = 6 m, penalty mark 6 m, second mark 10 m, goal 3 m) with a tolerance of 1%; the designer cites the current Laws of the Game for each figure (open since v1; DS 3.2 states a 3 m connecting line while my recollection of the Laws is 3.16 m, unverified here: designer to check); golden images for Wood; resize and rotation do not change normalised positions by more than 0.001.

### STORY-002 Eleven pieces, default layout, goalkeepers

Missing: "sensible start positions" is not testable; the numbers are not stated (GK 1, field 2-5, 1-2-1 diamond per OQ-22); the ball default is open in the story ("yellow vs yellow conflict resolved by designer first") although DS 4.4 already resolved it (white).
Improved AC: exactly 11 pieces: per side 4 field (numbers 2-5) + 1 GK (number 1) + one ball; defaults Side 1 red, Side 2 yellow, GK blue with a side-coloured ring and a "GK" badge (hidden below 36 px, the ring and blue remain), ball white with a pattern; positions equal the DS 4.5 table within 0.5% of court; Side 1 attacks right (landscape) or up (portrait); the GK is identifiable in a greyscale screenshot (ring + badge), checked by the deterministic renderer parity test, not by eye; moving the GK role to another piece of the side keeps exactly one GK per side; UI strings use "Side 1 / Side 2" (string catalogue lint: no "Team 1", "team 2" in board contexts).

### STORY-003 Drag with bounds and move threshold

Missing: three different behaviours are lumped together as "tap": DS 10 defines a start threshold (4 px mouse, 6 px touch, below = select/tap) and the move threshold T = max(12 px, 1.5% of the drawn court width) (above the start threshold but below T the piece returns with a "Move too short" hint and no action). The backlog text says anything shorter than T "counts as a tap", which would open the label popover after a 10 px drag. Also missing: the bounds value (court + 2 m margin on Full; a normalised per-axis margin on Half, DS 3.6 says 1.2 m sides, 1.6 m ends), cancel behaviour, boundary tests, and a statement that metres are not used on Half.
Improved AC (details in `AC-S003-*`): zone tests at exactly T-1 px and T px on Full and Half and at three drawn widths (so both the 12 px floor and the 1.5% branch are hit: at a drawn width of 800 px the percentage branch is 12 px, at 1000 px it is 15 px); expected values are computed from the drawn width at test time; cancel (Esc, `pointercancel`, window blur) returns the piece with no action; second finger ignored; page scroll outside the board is not blocked; the dragged piece is on top; a piece cannot leave court + margin and slides along the edge.

### STORY-022 Record steps

Missing: it still describes the old model ("one step with one action is appended"), which is right as the default but incomplete: no mention of the first frame, of actions vs steps in the counter, of the Stop-with-zero-steps message, of the lock list while recording, of the 100-step cap (that is STORY-029, but the interaction with STORY-024 matters), of recording indicator cues (four cues, DS 7.1), and of what Record does when a recording already exists.
Improved AC (`AC-S022-*`): Record captures the current view layout as the initial frame; a drag >= T adds one step with one action holding piece, from, to; the step counter equals the number of steps, not actions; Stop with zero steps shows "Make at least one move" and recording continues; Stop with steps keeps them in a reviewable state; while recording, court view, labels, colours, GK role and piece identity are locked with a visible reason; recording state is indicated by dot + word + frame + button shape (not colour alone); Record while a finished unsaved recording exists asks before discarding.

### STORY-031 Playback

Missing: "a step lasts 1.0 s plus 0.5 s hold" is ambiguous (per step, or only at the start and end of the whole animation, as docs/01 section 5 item 4 says); linear interpolation is not stated; no tolerance; nothing about parallel actions (STORY-032 covers it later, but the data model is shared); no statement that pieces without an action stay still; no statement about the ball; no mention of controls disabled during playback and the view lock.
Improved AC (`AC-S031-*`): the timeline function is the single source: `timeline(tactic)` returns segments with start/end times; the test samples positions at 0%, 25%, 50%, 75%, 100% of each move and compares to linear interpolation within 1 px; the final positions equal the recorded final positions exactly; pause freezes and resume continues from the same time; pieces are not draggable during playback (cursor default); the view toggle and Reset are disabled during playback.

### STORY-034 GIF feasibility spike

Missing: the spike has the best AC of the six (device, browser, time, size), but it has no fixed benchmark input, so two runs are not comparable; it ignores the new loads (11 moving pieces, three themes, photos, caption strip, credit line, half-court frame); it does not require the device named.
Improved AC (`AC-S034-*`): a fixed benchmark set in the repository: B1 30 steps, single action each, Full, Wood; B2 30 steps with 4 simultaneous actions each (11 pieces moving), Full, Blue (worst palette); B3 as B2 on Half; B4 (phase 3 re-run) B2 with 10 photo pieces. For each: device model, OS, browser version (including the Telegram in-app browser), time to finish, file size, peak memory if measurable, main-thread longest task, whether Cancel worked. Pass thresholds per section 9. Output: a go/no-go table. The spike result is written to `docs/` as a short note by the developer; QA attaches the numbers to STORY-035/036.

---

## 4. Contradictions: status after alignment, new findings, backlog defects

Status words: **Closed** = the final PM/devops/backlog text, the final docs/02 (revisions 9 and 9b) and the prototype source agree, verified in the cited place. **Still open** = a disagreement remains in the final documents.

### 4.1 Status of C-01..C-32

| # | Status | Verified in | Note |
|---|---|---|---|
| C-01 photo 128x128 WebP, 10 MB | Closed | docs/01 6c, 7a; STORY-071; docs/04 7a.3; DS change log R27 | DS R12 (history line) still mentions the old 96 px JPEG prototype pipeline; see N-14 (older Safari cannot encode WebP) |
| C-02 stickers 20 per team, 128 px | Closed | docs/01 OQ-12; STORY-074; docs/04 changelog 6; DS R27 | 20 per team, 128 px |
| C-03 built-in stickers count | Closed | STORY-073 manifest; DS R27 (12 built-in heads, one manifest) | Tests read the manifest |
| C-04 tactic stores reference + number only | Closed | docs/01 J5; STORY-070; docs/04 N42; DS R26 | Reference plus number only |
| C-05 metric numbering | Closed | docs/01 section 1 (M4); STORY-011 cites M4 | |
| C-06 analytics | Closed | STORY-099 "MOVED TO v1", decision 19 | |
| C-07 invitation mechanism | Closed | docs/04 6.6; STORY-049; DS R28, O34, 8.10 | Username invitation and reusable link removed in DS; N-06 and N-08 remain for the Admin path |
| C-08 neutral "not available" | Closed | docs/04 6.6, N37; STORY-049 | |
| C-09 login without invitation | Closed | docs/01 D2, 7a; docs/04 5.1, N38; STORY-054 | Residue in PM 6a text and `sdlc/project.md`: N-02 |
| C-10 comment deletion | Closed | docs/01 6a, 7a; docs/04 6.4; STORY-065; DS R30 | Decided differently from my v2 proposal: author + team admin, tactic author has no extra right |
| C-11 merge refused if same piece twice | Closed | docs/01 5 item 15; STORY-025; DS R32, 7.3.2 |  |
| C-12 merge texts | Closed | same; DS R32, 7.3.2 | The 9 s Undo snackbar remains only for naming dropped merge texts; the Undo itself is not time-limited |
| C-13 split rule | Closed | same; DS R32 (one step per action) | Old "Split last action out" text appears only in the R8 history line |
| C-14 operation-based Undo, no time limit | Closed | docs/01 5 item 13; STORY-027; DS R32 (operation-based Undo, no time limit) |  |
| C-15 no Shift shortcut | Closed | docs/01 7a C-15; DS R35 ("Shift-on-drop removed, Group toggle only"), DS N-3 now "closed"; prototype source | `shiftKey` appears only in the arrow-key step (line 1029, Shift = 5%) and in focus traps; no drop handler uses it. DS R8 history line still mentions the old Shift (N-17) |
| C-16 Reset rules | Closed | docs/01 5 item 11, 7a; STORY-008; DS N-4 (disabled while recording, confirm only with steps, 8 s Undo) | PM rows A7 and section 11 are stale: N-01 |
| C-17 at the cap, refuse and return | Closed | docs/01 5 item 9; STORY-029; DS R35, O57 closed; prototype source lines 872-874 | Prototype `animateTo` returns the piece and shows "Step limit reached (100). The piece went back..."; warning at 80 |
| C-18 one 2:1 GIF/thumbnail frame | Closed | docs/01 OQ-H1, 7a; STORY-035; DS R33, R34; prototype `HALF_MINI sx:2` | One 2:1 court area for both views |
| C-19 ball colour | Closed | docs/01 A17, OQ-R11, 7a; STORY-010/013; DS R35, N-2, O56 closed; prototype `ensureBall()` lines 1069-1077, line 1110 | Prototype: derived, read-only, white first, text "automatic, cannot be changed". Stale DS sentences remain (N-17). The backlog handoff phrase "no selectable ball (N-09)" is a task for the designer, now done, not a conflict |
| C-20 theme strip in prototype | Closed | prototype source lines 382-383 ("Theme (prototype only)"); DS R7 | Labelled prototype chrome; `AC-S013-3` still forbids a theme control outside Settings in the product |
| C-21 label length | Closed | docs/01 A5, OQ-12 (number up to 3 characters); STORY-009/067 aligned | |
| C-22 name limits | Closed | docs/01 OQ-12; DS R27 (roster 40 + short name 12, squad 40, sticker 30) |  |
| C-23 squads 12 | Closed | docs/01 OQ-12; docs/04 7a.1; STORY-068; DS R27 (12 squads) |  |
| C-24 stale limits row | Closed | docs/01 OQ-12 row now 10 MB, 5 teams | N-03 shows two older text places that still say "proposal" |
| C-25 GIF caption strip and credit line | Closed | docs/01 C1; STORY-035/036; DS R33 (58 px caption strip with title and credit line) | Frame is 640x378 in the DS: tests read the size from `config`; the credit sits inside the strip, so a "strip plus credit line" height assertion must use the config value |
| C-26 hold model | Closed | docs/01 5 item 4, 5 item 4a, B8 line 261; STORY-031/035/038; DS R33, N-5; prototype `totalTime()` line 1342, `gifSecs()` line 1565 | Hold model identical everywhere: 0.5 s, then 1.0 s move + 0.5 s hold; total 0.5 + 1.5 n; loop is MVP, B8 is only the on/off control. DS R36 arithmetic slip: N-18 |
| C-27 last team admin | Closed | docs/01 I12, 7a; STORY-056; docs/04 N45 | |
| C-28 revocation numbers | Closed | docs/04 5.2 (line 152): membership removal reaches open screens within 5 s, account disable about 30 s; docs/01 7a; STORY-052 | Both numbers are now in docs/04 |
| C-29 tactic stores side colours | Closed | backlog header, STORY-057 | |
| C-30 DS 3.6 arithmetic | Closed | DS R34 (14.0 / 11.7 / 46.7 px at 934 px) | Tests compute from the drawn width anyway |
| C-31 old AC references in backlog | Closed | backlog "Notes for QA" says IDs are `AC-S<nnn>-n` | PM tables still cite old IDs: N-04 |
| C-32 team admin and others' tactics | Closed | STORY-061, STORY-081; docs/01 E2, OQ-D4; docs/04 rules sketch lines 274-275, N8, N41, N44, N50; DS R35 decision 20 (a); prototype line 1738 | Team admin deletes a "Former member" tactic only, no edit. DS R30 history sentence "no one deletes the tactic of another person" is superseded by R35 (N-17) |

Counts (v4): **Closed 32, Still open 0, Pending designer 0.** Design-side rows were verified by reading the designer change log (R25-R36), the cited DS sections and the prototype source; no run. Residual cosmetic items are tracked as N-17 and N-18.

### 4.2 Findings N-01..N-20: re-verification (v4)

Verdicts are mine, from the text I read; "Closed" means the final text says what I proposed or something equivalent.

| # | Finding (short) | v4 verdict | Evidence read |
|---|---|---|---|
| N-01 | Reset while recording: stale PM rows | **Open (minor)** | Fixed: docs/01 A7 row (line 223) and section 5 item 11 (line 187), C-16 (line 574). Still stale: the section 11 comparison table row "Reset during recording | Not specified | Choose | Confirm, then discard recording; current view only" (line 823). PM fix: align or mark historical |
| N-02 | Stale login text | **Closed** | docs/01 D2 (line 279), 6a (lines 456, 466), `sdlc/project.md` line 14 now say `invitation_required` and no-team only for former members |
| N-03 | Stale "proposal" wording | **Open (minor)** | Fixed: A17 (line 222), OQ-T4 (line 653, Decided = default). Still stale: docs/01 line 458 "The cap of 5 teams per user is a PM proposal, not a decision". PM fix: one sentence |
| N-04 | Old AC IDs, QA postponed, spelling | **Closed** | project.md line 31 spells `vynogradskyi-platform`; docs/01 item 25 says AC columns are historical and points to docs/03 section 5; the "QA review is postponed" sentence (item 10) is change-log history |
| N-05 | docs/04 not aligned with decision 20 | **Closed** | docs/04 changelog 1, rules sketch lines 274-275 (`authorUid == null` means Former member), N8 (366), N41 (395), N44 (398), N50 (404), 13.4 items 12-17 marked decided (lines 738-740) |
| N-06 | Admin promotion path unspecified | **Closed** | docs/04 6.6 lines 330-336: promote and demote are Admin-only; Admin who is a Player MAY promote himself; the "another Admin" wording is gone; audit record per promote and demote |
| N-07 | B8 Loop v1 vs endless loop | **Closed** | docs/01 B8 (line 261), STORY-038, STORY-031 |
| N-08 | Existing member and team-admin link | **Closed** | docs/04 line 330 (link is a no-op for existing members), STORY-047 (promote is a separate call), N48 |
| N-09 | Design leftovers | **Closed** | Shift removed (R35, prototype), ball derived (R35, prototype `ensureBall`), cap returns (R35, prototype lines 872-874); residual wording in N-17 |
| N-10 | Which court each preset exists on | **Closed** | docs/01 OQ-P2 (line 729): HALF = Corner, Out, Attack 5 with GK; FULL = Start attack, Start defence, Defence against 5; STORY-110/112; DS 8.17 table (line 1323). My v3 AC-S109-3 assumed "disabled on the other court"; the final rule is "switch court when idle", see 5.14 |
| N-11 | GIF over 60 s | **Closed** | docs/01 5 item 4a (line 180), STORY-035/036, DS R36, prototype `GIF_MAX`, `gifOver()`, toast at the 40th step (line 883). Exact numbers: 39 steps = 59.0 s, 40 steps = 60.5 s |
| N-12 | Rejoining member | **Closed** | docs/01 OQ-D4 and item 25; STORY-081; docs/04 changelog 1 (`authorUid` set to null in a resumable pass, nothing re-linked) |
| N-13 | Former-member delete missing in the DS | **Closed** | DS R35 decision 20 (a); prototype line 1738 (delete only, "You can delete it but not edit it") |
| N-14 | WebP encode on older Safari | **Closed in documents, new technical risk N-19** | STORY-071 and 089, docs/04 changelog 6 and line 492 (regex accepts webp and jpeg for photos), DS R35 (JPEG accepted) |
| N-15 | Telegram username in the DS profile | **Closed** | docs/01 item 25 ("own username only in own profile"); DS R35 (b): own handle on Profile only, lists never; prototype line 1868 shows `@ivan_example (read only)` on the own Profile. See my view below |
| N-16 | Audit visibility | **New, minor** | STORY-047 and 055 and docs/01 item 25 say the promotion audit is "visible to the team's team admins"; docs/04 line 336 says the audit collection is closed to members and Admin, and the team-visible trace is the team-admin list. Fix: say "the visible trace is the team-admin list; the audit record is operator-only" in the PM and backlog text, or open the record to team admins in docs/04. My AC follows docs/04 |
| N-17 | Stale DS sentences | **New, cosmetic** | DS still says the ball is "one of eight selectable ball colors" (line 405), "Selectable colors" (line 134), "struck-out ball swatches ... ball-shift message" (line 1195), Q-17 "picking a close player color shifts the ball and shows the message once; a blocked ball swatch cannot be chosen" (line 1622); R8 history mentions "Split last action out" and "Undo removes the last action"; R30 says no one deletes another person's tactic (superseded by R35); prototype comment line 1537 says "x 1.7" while `HALF_MINI` is `sx:2`. Designer cleanup; docs/01 wins |
| N-18 | DS arithmetic and wording of the GIF limit | **New, cosmetic** | DS R36 says "39 steps (58.5 s, shown as 59 s)"; the formula gives exactly 59.0 s. Also DS disables "Download GIF and Share", while PM and STORY-035 say only Download GIF is disabled and "sharing still works" (meaning saving and sharing the tactic to the team). QA reading: GIF Download and GIF Share are disabled; save and team share work |
| N-19 | Safari WebP | **New, technical risk (hypothesis, to verify first)** | PM and DS say only old Safari (before 14) cannot encode WebP. My recollection is that Safari canvas never encoded WebP and silently returns PNG, so the JPEG path may be the normal one on iPad and iPhone. The prototype is safe because it checks the prefix of the returned data URL (line 2263), so detection by actually encoding is the right design; the rules accept both (docs/04 line 492). Action: `AC-CAP-1` probe |
| N-20 | Prototype self-promotion simplification | **Info, not a defect** | `selfPromoteDlg` (line 2016) also removes the user from the team players and ticks the global Team admin demo role (line 2022). In the product the role is per team and a promoted player is a team admin of that team only. AC: after self-promotion in team A, team B stays denied (`AC-S055-3`, `AC-S055-9`) |

**Ball colour (confirmed):** the final texts agree: docs/01 A17 (line 222) and OQ-R11 (line 678) = derived, read-only; STORY-010/013 = derived; DS R35 and the prototype (`ensureBall()`, "automatic, cannot be changed") = derived. The phrase "selectable ball (N-09)" in the PM handoff list was a designer task, now done. The invariant is unchanged: CIEDE2000 >= 25 from Side 1, Side 2 and both goalkeeper blues on every theme (`AC-S010-*`). Residual stale DS sentences: N-17.

**Own @username on Profile (my view):** consistent with the rule. The rule and STORY-123 are about what OTHER people and the Admin can read (ID, username, tg-style UID in lists, tactics, comments, invitations, errors). A user seeing his own handle on his own Profile exposes nothing to others. Conditions: (1) the own-profile answer is readable only by that user; the ID-leak scan runs as other roles and must still find nothing (`AC-ID-2`); (2) the numeric Telegram ID is never shown, even to its owner (prototype shows only the handle); (3) the member picture shown to others must not be a raw Telegram `photo_url` if that URL embeds the username (`AC-ID-4`). docs/04 keeps the username server-side in `profiles/{uid}`, closed to clients (line 144), so the own-profile endpoint needs an explicit self-only read.

**Prototype simplification "Make myself team admin ticks the Team admin demo role":** acceptable for a prototype whose role switcher is demo-only and is not product UI; do not copy it. The product behaviour is covered by `AC-S055-9` and `AC-S047-4`.

### 4.3 Backlog defects (STORY text) with suggested fixes

First-slice stories re-reviewed after the PM edits (the reasoning is in section 3):

| # | Story | Backlog defect | Suggested fix |
|---|---|---|---|
| BD-01 | STORY-022 | "every drag becomes a step" with no threshold, no preset rule, no Stop-with-zero-steps message, no cap reference | Add: only drags >= T create a step; presets only before the first step; Stop with zero steps shows "Make at least one move"; link 029 |
| BD-02 | STORY-024 | Net-zero removal, removal of an empty step, and the add-to-step toggle reset to off on Stop are missing | Add the three rules from docs/01 5 items 13-14 |
| BD-03 | STORY-003, 022, 116 | "Tap below the threshold" lumps two thresholds; STORY-116 says "the same threshold" only | Wording: below the pointer-start threshold (4 px mouse, 6 px touch) = tap; between it and T = piece returns with a hint and no action; at or above T = action |
| BD-04 | STORY-011 | Does not say that both views' positions and the toggle states survive reload | Add "both views" and state which toggles persist (QA default: none except theme and piece style) |
| BD-05 | STORY-010, 013 | Ball: derived read-only (PM) vs selectable (DS) | Fixed in backlog and design (derived, read-only); the invariant "ball >= CIEDE2000 25 from sides and GKs on every theme" is the AC either way |
| BD-06 | STORY-036 | "Disabled with a hint" while docs/01 says hidden or disabled | Choose "disabled with a reason" (testable) |
| BD-07 | STORY-001, 002 | "Correct markings", "sensible start positions" | Use the numeric AC in section 3 |
| BD-08 | STORY-035 | No behaviour for a recording longer than 60 s (N-11) | Add the limit and message |
| BD-09 | STORY-109 | Silent about a preset applied inside a recording with zero steps: is the toast Undo available, and is the recording's first frame the preset? "QA?" left in the text | Add: first frame = layout at the first drag; Undo toast works until the first step exists; replace "QA?" by `AC-S109`, `AC-S111` |
| BD-10 | STORY-110 | "Overlapping by more than the piece size" is not a measurable rule | "Pairwise centre distance >= 1 piece diameter at 360 px and 1280 px, all pieces inside the court bounds" |
| BD-11 | STORY-115 | "Use the extra space", "no stretched phone layout" untestable | Name widths and measures (court >= 90% of the container width at 768 and 1024; breakpoints from the designer's tokens) |
| BD-12 | STORY-116 | "Piece lands within 1 px of the pointer" contradicts "piece not hidden under the finger" (lift offset) | "Within 1 px of pointer position plus the fixed lift offset for touch; within 1 px of the pointer for Pencil" |
| BD-13 | STORY-116 | Pencil start threshold not defined | Default: pen uses the touch value (6 px); designer confirms |
| BD-14 | STORY-119 | "Without the tab being killed" cannot be measured (iPad Safari gives no memory figure) | "10 consecutive exports of B2 on each Tier-1 iPad complete without a reload and within the STORY-034 time" |
| BD-15 | STORY-120 | "QA records the real limits" is information, not pass/fail; real Safari eviction cannot be forced | Pass = warning shown once under injected quota-exceeded and app works; real limits recorded as note |
| BD-16 | STORY-122 | Devices were not named | Resolved by decision 21: iPhone 17 Pro and one 10.5-inch iPad; only the Android reference phone is still open (O-1) |
| BD-17 | STORY-123 | "Cannot be derived from the Telegram ID" is not a test | Test: format `u_` + 20 random chars, no encoding of the ID in it (checked in `AC-ID-1`) |
| BD-18 | STORY-079, 084, 087, 089, 109, 111 | Several "QA?" and "to be named" placeholders | Replace by the AC IDs of this document and section 9 numbers |
| BD-19 | STORY-088 | Offline GIF not specified (fonts, worker bundled?) | Add "no request to any origin after the first load; GIF works with the network blocked" |
| BD-20 | STORY-092 | "Thresholds set by devops" cannot be tested until they exist | Put numbers in the story (QA proposal: comments 5/min and 30/h per user) |
| BD-21 | STORY-101 | "Hidden or lead to login" for guests is ambiguous | Choose one |
| BD-22 | STORY-047 | "Promote a member or create a link" and the self-promotion case (N-06, N-08) | Split into two ACs; add the refusal for self-promotion |

Stories checked and found testable as written (no defect): STORY-094, 031 (apart from N-07), 034 (needs the iPad run, BD-14), 056, 061, 065, 071-076, 080-083, 090, 091, 093, 097-100, 104-108, 113, 114, 117, 118.

### 4.3a Re-verification of BD-01..BD-22 against the final backlog (v4)

| Result | Items |
|---|---|
| **Fixed** (read in the story text) | BD-01 (STORY-022), BD-02 (024), BD-03 (003, 022, 116), BD-04 (011), BD-05 (010, 013), BD-06 (036), BD-08 (035, 4a), BD-09 (111), BD-10 (110), BD-11 (115), BD-12 (116), BD-13 (116), BD-14 (119), BD-15 (120), BD-16 (122, devices decided), BD-17 (123), BD-19 (088), BD-21 (101), BD-22 (047) |
| **Not fixed** | **BD-07**: STORY-001 and STORY-002 are unchanged ("correct markings", "sensible start positions"); my numeric criteria in section 3 stand, but the story text should cite them. **BD-18**: "QA?" placeholders remain in STORY-079 (`(QA?)`) and STORY-084 (`QA? checklist`); replace by `AC-S079-*`, `AC-S084-*`. |
| **Partly fixed** | **BD-20**: STORY-092 now has numbers for comments (5 per minute, 30 per hour) but login and invitation limits are left to devops ("devops sets ... and states them in docs/04"); docs/04 should state them before the story is testable. |

New backlog defects:

| # | Story | Defect | Suggested fix |
|---|---|---|---|
| BD-23 | STORY-109, 111 | The rule "applying a preset for the other court switches the court when idle and sets that court's layout" is silent on what "idle" means with a finished unsaved recording (presets are then disabled, DS R36) and on the Undo toast restoring both the court and its layout | Add: idle = not recording, not playing, no steps; Undo restores court view and positions in one operation (`AC-S109-3`) |
| BD-24 | STORY-035, 036 | Only "Download GIF" is disabled for over-60 s recordings; the design also disables Share and says "sharing still work" for the tactic | Write "Download GIF and Share GIF are disabled; saving and sharing the tactic still work" |
| BD-25 | EPIC-016 header (backlog line 774) | Still says the stories are "checked on a recent and an older iPad"; decision 21 has one 10.5-inch iPad (about 834x1112 portrait, 1112x834 landscape) plus the iPhone 17 Pro; also docs/01 line 64 (OQ-I1 text) | Use the single device and its sizes; add the Split View widths to STORY-115 |

### 4.4 (history) Original v2 table of C-01..C-32 with proposed resolutions

"Wins" follows the backlog's own rule (docs/01 wins). Who must fix is in the last column. None of these were changed by QA.

| # | Contradiction | Where | Proposed resolution | Fix by |
|---|---|---|---|---|
| C-01 | Photo format and limits: DS says 96x96 JPEG, 8 MB source; PM/backlog/04 say 128x128 WebP, 10 MB and about 24 MP | DS 4.7, O43, prototype pipeline vs docs/01 6c, STORY-071, 04 7a.3 | docs/01 wins: 128x128 WebP, 10 MB, 24 MP. The prototype pipeline is a design reference only | designer |
| C-02 | Uploaded stickers per team: DS 6, PM and STORY-074 20, 04 30 (and 04 allows up to 256 px, PM 128) | DS 4.7, docs/01 J9, 04 7a.1 | 20 per team, 128x128 WebP | designer, devops |
| C-03 | Built-in head stickers: DS 8, PM and STORY-073 "about 12" | DS 4.7, docs/01 J8 | One catalogue manifest decides the number (designer). Tests read the manifest | designer |
| C-04 | What a tactic stores for a picture piece: DS copies image data into the tactic (about 100 KB); PM reference + shirt-number snapshot only; 04 reference + name and number snapshot | DS 4.7/O43, docs/01 J5/X22, 04 7a.1/7a.4 | docs/01 J5: reference plus number only. No name, no image bytes in a tactic document (`AC-DEL-4`) | designer, devops |
| C-05 | Metric numbering: docs/01 M4 = zero backend requests + offline; M3 = unaided success. STORY-011 and STORY-099 call zero-requests "M3" | docs/01 section 1, backlog | Use docs/01 numbering; fix STORY-011 and 099 | PM |
| C-06 | Analytics: STORY-099 (phase 2, P3, with consent) vs docs/01 H4 (v1; no analytics cookies in MVP) vs M4 (zero requests from the guest board) | backlog, docs/01 | STORY-099 moves to v1. If the owner approves it earlier: no events from the guest board; only first-party, cookieless counters after login. Owner question O-4 | PM, owner |
| C-07 | Invitation mechanism: PM single-use, 7 days, revocable, no pre-adding by name; DS prototype adds a Telegram-username invitation and a reusable link (O34); 04 reusable link with regenerate, team admin assigned by numeric Telegram ID | docs/01 OQ-R3/I3/I12, DS 8.10/8.11, 04 6.6 | docs/01 wins. DS and 04 align. Note the Admin does not know IDs, so a team-admin invitation link (role teamAdmin) is needed; STORY-047 only mentions "appoint a member" (add the link path) | designer, devops, PM |
| C-08 | Invalid invite messages: STORY-049 says used, expired and revoked links show distinct messages; docs/01 I4 and DS Q-15 say the same "not available" page | backlog STORY-049 | One neutral page for used, expired, revoked, malformed, unknown, deleted team. Distinct messages leak state | PM |
| C-09 | Login without invitation: PM D2/STORY-054 any verified Telegram user may log in and sees a no-team state; 04 5.1 step 4 refuses with 403 and creates no Auth user or access record | docs/01 D2, project.md, 04 5.1 | Adopt 04 (no account for strangers: protects quota, R4) and show the PM message ("ask a team admin for an invitation") on the refusal screen. The no-team state then exists only for former members and those who left. Tests are parametrised (section 6.4). Owner question O-3 | PM, devops |
| C-10 | Who may delete a comment: PM OQ-R7 default (team admin deletes any in his team; tactic author deletes any on own tactic; author own) and decision 16 approved it; but docs/01 6a table, F3 row and the MVP summary still say "only if OQ-R7 is approved / out of MVP"; STORY-065 lists author and team admin but not the tactic author; DS O35 says not designed; 04 Q9 default is "no" | docs/01, backlog, DS, 04 | Treat OQ-R7 as approved: author, tactic author, team admin of that team. Admin never. All docs align | PM, designer, devops |
| C-11 | Merge when both steps move the same piece: PM and STORY-025 refuse; DS 7.3.2 keeps the final position with an Undo snackbar | docs/01 5.15, DS 7.3.2 | docs/01 wins: refuse with a message (nothing lost). `AC-S025-3` | designer |
| C-12 | Texts on merge: PM keeps the previous step's title and description, shows the dropped ones in the Undo toast; DS keeps the upper title, joins descriptions (cap 500) | same | docs/01 wins | designer |
| C-13 | Split: PM splits into one step per action (order of creation, title stays on the first); DS "Split last action out" moves only the newest action | docs/01 5.15, STORY-026, DS 7.3.2 | docs/01 wins. Finer split is v1 | designer |
| C-14 | Undo: PM and STORY-027 operation-based, reverses merge and split with no time limit within the recording; DS Undo removes the last action and undoing a merge is possible only while a 9 s snackbar shows (O38) | docs/01 5.13, DS 7.3.2 | docs/01 wins. Property test (section 5, S027) | designer |
| C-15 | Add-to-step input: PM toggle only, "no modifier key"; DS has the toggle plus Shift-on-drop on desktop | docs/01 OQ-S2, DS 7.3.2 | The toggle is the tested path. A desktop Shift shortcut is allowed as an extra only if the PM confirms; the prototype has it | PM |
| C-16 | Reset while recording: PM "confirm, then discard the recording"; DS "disabled with a tooltip"; STORY-008 "disabled or asks". Also DS has an 8 s Undo snackbar after Reset, PM none | docs/01 5.11, DS 6.7, backlog | Recommend DS: disabled while recording and playback; confirm only when finished steps exist (as the prototype does); Undo snackbar 8 s kept. `AC-S008-*` follows this | PM |
| C-17 | Step cap: PM at 100 steps a new drag is not recorded but "pieces still move"; prototype and STORY-029 refuse and return the piece | docs/01 5.9, prototype `steps.length>=100`, backlog | The piece must return, otherwise the board no longer equals the recorded state and the GIF last frame is wrong. Also warn at 80 (PM) is missing in STORY-029 | PM |
| C-18 | Half-court frame for thumbnails, detail and GIF: DS fixed 1.7:1 (prototype `HALF_MINI sx 1.7`); PM OQ-H1 640x320 (2:1) court area | DS 3.6, docs/01 OQ-H1, STORY-035 | One number. QA recommends 2:1 (one GIF size for both views, matches the cap logic). Designer confirms | designer |
| C-19 | Ball colour: PM/STORY-010/013 not user-selectable, derived read-only; DS 2.5 selectable from 8 colours, blocked below CIEDE2000 25, auto-shift on later changes, "Ball check" strip. STORY-010 also still lists the yellow-vs-yellow conflict as open; DS already set the default white | docs/01 OQ-R11, backlog, DS 2.5/4.4 | The testable invariant is the same either way: the effective ball colour is at least CIEDE2000 25 from Side 1, Side 2 and both goalkeeper blues on every theme (`AC-S010-*`). PM chooses selectable or derived | PM, designer |
| C-20 | Theme control: prototype header strip has a "Theme (prototype only)" quick switch; product is Settings-only (decision 12) | prototype, DS R7 | Not a contradiction if the strip is labelled prototype chrome. QA risk: it must not be built. `AC-S013-3` scans for any theme control outside Settings | developer |
| C-21 | Label/number limits: STORY-009 number 1-99; STORY-067 number 0-99; docs/01 A5 and prototype up to 3 characters | backlog, docs/01 | docs/01 wins: up to 3 characters (a text field; digits are not enforced). If the owner wants numeric-only, say so | PM |
| C-22 | Name limits: roster name 40 + board short name 12 (PM Q9, 04); prototype roster name 12, squad name 24, sticker name 16; STORY-067 name 30; 04 squad name 40, sticker label 30 | several | Use the limits table in section 5.0 (QA proposal, one number each) | PM |
| C-23 | Squads per team: PM 12, DS 10, 04 20 | docs/01 OQ-Q9, DS O44, 04 7a.1 | 12 | designer, devops |
| C-24 | Stale limits in docs/01 section 10.2 OQ-12 row: "picture 2 MB, teams per user 3 owned" vs the later 10 MB and no team ownership | docs/01 | PM edits the row | PM |
| C-25 | GIF content: docs/01 C1 requires a caption strip with the step title and a credit line; STORY-035/036 mention neither; prototype GIF has no credit line (DS O10), width 480 px | backlog, DS 9.3 | Add both to STORY-035 once the product name exists (OQ-11); until then the credit text is a config constant and tests assert the strip is present, not its wording | PM |
| C-26 | Hold times: docs/01 5.4 "0.5 s hold at start and 0.5 s at end"; STORY-031 "1.0 s plus 0.5 s hold" per step; prototype holds the last frame 1.5 s and merges identical frames | docs/01, backlog, prototype | Write one formula into docs/01 5.4. QA proposal: 0.5 s hold at the start, each step 1.0 s move then 0.5 s hold, loop forever. All tests use `timeline()` | PM, designer |
| C-27 | Last team admin: PM I12 "a team admin may not remove the last one, and the Admin is warned" (reads as: the Admin may); STORY-056 and 04 N13: refused for everyone | docs/01, backlog, 04 | Refuse for everyone including the Admin (an Admin who wants an empty team deletes it). Test follows STORY-056 | PM |
| C-28 | Revocation latency: PM "loses access at once" (STORY-052); 04 membership revocation is immediate through rules, but `access/{uid}.enabled=false` takes up to about 30 s (API ACL cache) | backlog, 04 5.2 | Two numbers: membership removal immediate (<= 5 s including open listeners); account disable <= 30 s. Both tested | devops |
| C-29 | STORY-057 says the tactic does not store "colours of the viewer"; docs/01 E3 and DS 2.5 say side colours belong to the tactic | backlog | Tactic stores side colours, labels, court type, layout, steps. It never stores theme or piece style | PM |
| C-30 | Arithmetic in DS 3.6: a 934 px half court gives 12.5 px threshold, 10.4 px and 41.7 px keyboard steps; 1.5%, 1.25% and 5% of 934 are 14.0, 11.7 and 46.7 (the quoted figures fit 832 px) | DS 3.6 | Tests compute from the actual drawn width; designer corrects the text | designer |
| C-31 | Old AC references in the backlog (`AC-A3-3`, `AC-D1-2` and so on) point to retired criteria | backlog | Replace with `AC-S<nnn>-n` from this document | PM |
| C-32 | Deleting another person's shared tactic: STORY-061 lets a team admin do it; docs/01 E2 and 6a say a team admin has no extra rights over others' tactics | backlog STORY-061, docs/01 | docs/01 wins: remove it from STORY-061 unless the owner decides otherwise (`AC-S061-4`) | PM |

---

## 5. Acceptance criteria

### 5.0 Limits table (QA proposal: one value each; ratify in docs/01 OQ-12/OQ-Q9)

| Item | Value | Source |
|---|---|---|
| Move threshold | max(12 px, 1.5% of drawn court width), screen px, both views | docs/01 5.2 |
| Pointer start threshold (tap vs drag) | 4 px mouse, 6 px touch (pen: touch value, default) | docs/01 5 item 2, DS 10 |
| Keyboard step | 1.25% (Shift 5%) of drawn width, both axes; same-piece presses within 600 ms merge | docs/01 5.12 |
| Steps per recording | 100 (warning at 80) | docs/01 5.9 |
| Actions per step | 11 (one per piece) | docs/01 5.9 |
| Step title / description | 80 / 500 characters | docs/01 B3 |
| Tactic name | 60 | OQ-12 |
| Piece number / short name | 3 / 12 characters | A5 |
| Comment | 500, plain text | OQ-12 |
| Team name | 3-40 | STORY-046 |
| Display name | 30 | prototype |
| Teams per user | 5 | OQ-12 (Decided = default; N-03) |
| Roster / squads / uploaded stickers per team | 30 / 12 / 20 | OQ-Q9 |
| Roster name / squad name / sticker name | 40 / 40 / 30 | 04 7a.1 (QA proposal for squad) |
| Invitation | single use, 7 days, revocable | OQ-R3 |
| Picture input | JPEG/PNG/WebP, <= 10 MB, <= about 24 MP | docs/01 6c |
| Sticker output | 128x128 WebP, 20 per team | OQ-12, STORY-074 |
| Picture output | 128x128 WebP, inline data URL < 60,000 characters (rules) | docs/01, 04 |
| Telegram `auth_date` | <= 5 minutes old, <= 60 s in the future (QA proposal for skew) | 04 5.1 |
| GIF | 10 fps, <= 60 s (at most 39 steps with the hold model, N-11), target 3 MB, hard cap 8 MB, court area 640x320 for both views + caption strip + credit line | OQ-6, docs/01 5 item 4, 7a C-18/C-25 |
| Timeline | 0.5 s hold, then per step 1.0 s move + 0.5 s hold; total 0.5 + 1.5 n s | docs/01 5 item 4, 7a C-26 |

### 5.1 EPIC-001 Board and pieces (P1; status P1-local, most are TODAY-checkable on the prototype for design conformance)

**S001 Full court**
- AC-S001-1 Given the Full view at 360x640, 390x844, 768x1024, 844x390, 1280x720 and 1920x1080, when the board is shown, then the drawn court aspect is 2.0 +/-0.5% (after the portrait rotation) and x and y scale are equal.
- AC-S001-2 Given the court model, when markings are measured, then they match DS 3.2 within 1% (halfway line, centre circle r 3 m, penalty arcs r 6 m, penalty mark 6 m, second mark 10 m, goal 3 m). The designer's Laws citation is attached to the test.
- AC-S001-3 Given a window resize or rotation, then no part of the court is clipped and every piece keeps its normalised position within 0.001.
- AC-S001-4 Given any theme, when the page loads, then no request goes to a third-party origin (fonts bundled).
- AC-S001-5 Given the Wood theme, then a golden image at the three standard sizes matches (pinned Chromium on Linux; tolerance set by QA, baseline approved by the designer).

**S002 Pieces and goalkeepers**
- AC-S002-1 Given a fresh board, then there are 11 pieces: per side 4 field + 1 GK, plus one ball; defaults per STORY-002 improved AC above.
- AC-S002-2 Given the GK role is moved to another piece of the same side, then the side still has exactly one GK and the former GK is a field player.
- AC-S002-3 Given a greyscale render, when GK and field pieces are compared, then the GK differs by ring and badge, and the two GKs differ from each other by their side ring.
- AC-S002-4 Given the UI strings, then none use "Team" for a group of pieces.

**S003 Drag**
- AC-S003-1 Given a piece, when I drag it with a mouse or one finger, then it follows the pointer and keeps the release position.
- AC-S003-2 Given a drag shorter than the start threshold, then it is a tap: the label popover may open; no action is created.
- AC-S003-3 Given a drag longer than the start threshold but shorter than T = max(12 px, 1.5% of drawn width), when released, then the piece returns with the "Move too short" hint and no action is created. The test runs at T-1 px and T px, on Full and Half, at drawn widths that hit the 12 px floor and the 1.5% branch (for example 600 px, 800 px, 1000 px).
- AC-S003-4 Given a drag released beyond the court plus margin, then the piece is clamped to the margin and slides along the edge; the recorded `to` is the clamped value; the Half margin is the normalised per-axis value from the design token, never "2 m".
- AC-S003-5 Given Esc, `pointercancel`, window blur or an incoming system gesture during a drag, then the piece returns to its start and no residual drag state remains.
- AC-S003-6 Given a second finger during a drag, then it is ignored and the first drag completes; two fingers never create a step; a pinch on the board does not change page zoom or scroll.
- AC-S003-7 Given a scroll gesture that starts outside the board, then the page scrolls normally and no piece moves.
- AC-S003-8 Given two overlapping pieces, then the dragged one is on top; the topmost is picked.
- AC-S003-10 Two thresholds, boundary test (docs/01 5 item 2): mouse start threshold 4 px, touch 6 px, move threshold T = max(12 px, 1.5% of drawn court width). Given d = start-1 px, then it is a tap (label popover may open, no hint, no action); given d = start px up to T-1 px, then the piece returns with "Move too short" and no action and no popover; given d = T px, then one action is created. Values are read from `config`; run on Full and Half and at three drawn widths; touch values also run with `pointerType: "touch"` and `"pen"` (pen uses the touch value, default, designer confirms; BD-13).
- AC-S003-9 Given pieces on the stretched Half court, then every piece is a circle (width equals height within 0.5 px) at 360, 390, 768, 1280 and 1920 board widths.

**S004 Keyboard** (P1, PM P2)
- AC-S004-1 Given a focused piece, when I press an arrow key, then it moves 1.25% of the drawn court width on screen on both axes (Shift: 5%), +/-1 px, in Full and Half; the value is computed from the drawn width at test time.
- AC-S004-2 Given repeated presses of the same piece within 600 ms, then they form one action; a press after 600 ms is a new action.
- AC-S004-3 Given Enter or F2, then the label editor opens; Esc cancels a pick-up and returns focus to the trigger.
- AC-S004-4 Given a move by keyboard, then a polite live region announces it and a visible double focus ring is shown on all three themes.

**S005 Responsive and wide desktop**
- AC-S005-1 Given 1280x720 and 1440x900, then the Full court is at least 85% of the viewport width and the board has no vertical scroll; at 1920x1080 it grows until the height limit.
- AC-S005-2 Given 360x640 (and the 320 floor), then there is no horizontal page scroll and every MVP control is reachable.
- AC-S005-3 Given phone landscape 844x390, then the board uses the full height and controls sit in the right rail.
- AC-S005-4 Given iOS URL-bar collapse during a drag, then the board does not resize while a pointer is down (resize debounced and frozen).
- Golden images at 1280x720, 1440x900, 1920x1080 for the court width share.

**S006 Half court**
- AC-S006-1 Given Half, then the goal is at the top in every orientation and viewport, the half shown is where Side 1 attacks, and the court fills the board width.
- AC-S006-2 Given any board shape, then the stretch ratio is within [1/2.2, 2.2]; beyond that the court is limited in width or height and centred.
- AC-S006-3 Given Half, then a visible "schematic, not to scale" marker is present, and no text, tooltip or caption states a metre distance for Half.
- AC-S006-4 Given Full, then nothing is stretched (AC-S001-1 holds).
- AC-S006-5 Given Half, then pieces, ball, rings, badges and line widths are not stretched (circle test AC-S003-9, constant stroke width).
- AC-S006-6 Given Half on phone, tablet and desktop, then the switch exists on the board only, and is disabled during recording and playback.
- AC-S006-7 Given a thumbnail, detail or GIF frame of a Half tactic, then it uses the single agreed 2:1 frame (docs/01 7a C-18: one 640x320 court area for both views); the DS (R33/R34) and the prototype (`HALF_MINI sx:2`) now agree.
- Golden images for Half at the five board shapes.

**S007 Per-view state**
- AC-S007-1 Given I moved pieces in Full, when I switch to Half and back, then all 11 Full positions equal the values before the switch, including pieces that were outside the Half view.
- AC-S007-2 Given the first entry into Half, then pieces inside the visible half keep their geometric position, pieces outside go to the Half default slots, and an Undo toast appears; no later switch moves anything.
- AC-S007-3 Given the first-entry Undo, when pressed, then the app returns to Full and Half is "not yet opened": the next entry repeats the same placement.
- AC-S007-4 Given I moved pieces in Half and switched to Full and again to Half, then Half shows the layout as I left it, not the default.
- AC-S007-5 Given moves in Half, then the Full layout is unchanged, and the reverse.
- AC-S007-6 Given a reload, then both layouts are restored (also across the login redirect, `AC-S041-1`).
- AC-S007-7 Given the first-entry toast Undo and the recording Undo, then the two controls have different labels and do not affect each other.

**S008 Reset per view** (follows C-16; pending)
- AC-S008-1 Given a view with no recorded steps, when I press Reset, then pieces return to that view's default slots, the other view is unchanged, and an 8 s Undo snackbar restores the positions.
- AC-S008-2 Given finished steps, when I press Reset, then a confirm names the number of steps; confirming restores positions and discards the steps; Cancel changes nothing.
- AC-S008-3 Given recording or playback, then Reset is disabled with a reason.
- AC-S008-6 Given recording or playback, then Reset is disabled (not hidden) with an accessible reason, and no keyboard shortcut or test hook can trigger it; given a finished recording exists and recording is off, then the confirmation names the step count; given no steps exist, then no confirmation and an 8 s Undo snackbar (docs/01 5 item 11; PM A7 and section 11 rows are stale: N-01).
- AC-S008-4 Reset never changes side colours, numbers, names, GK role, theme or team.
- AC-S008-5 Reset on Half uses the Half default (set-piece formation, OQ-18b).

**S009 Labels**
- AC-S009-1 Given Settings "labels", when I choose numbers, names or none, then all pieces update at once.
- AC-S009-2 Given the piece popover, when I enter a number of up to 3 characters and a name of up to 12, then they show on the piece; over-limit input is blocked with a counter.
- AC-S009-3 Given empty or whitespace-only, then the default number returns.
- AC-S009-4 Given emoji (ZWJ sequences), RTL, combining marks, zero-width characters, control characters, markup and `javascript:` strings, then they render as literal text and layout holds; length is counted by grapheme cluster.
- AC-S009-5 Given a label edit by tap, then drag still works and does not open the popover.
- AC-S009-6 Given recording, then label editing is locked with a reason.

**S010 Ball always distinct**
- AC-S010-1 Given every combination of Side 1 (10 presets), Side 2 (10 presets, not equal to Side 1), goalkeeper colour (default or 10 presets) and theme (3), then at least one valid ball colour exists and the effective ball colour has CIEDE2000 >= 25 to Side 1, Side 2 and both default goalkeeper blues (`#1166C4`, `#14206B`) or the chosen GK colour. The check uses an independent CIEDE2000 implementation (990 combinations x 3 themes, exhaustive unit test).
- AC-S010-2 Given a later side colour change that comes within 25 of the ball, then the ball auto-shifts (or is refused, per C-19), a message says so, and the ball never equals a side colour.
- AC-S010-3 Given the ball, then it has the pattern cue, 60% size, no number, no inner ring and is always on top (z-order after the last drag).
- AC-S010-4 Given the default board, then the ball is white and Side 2 yellow.
- AC-S010-5 Given Photos or Stickers piece style (P3), then the ball is still identifiable by shape and size, and no built-in sticker is ball-like (manual review checklist item, with a designer sign-off).

**S011 Guest local persistence**
- AC-S011-1 Given a reload, then both view layouts, labels, colours, settings, the in-progress or finished recording and the add-to-step toggle state return.
- AC-S011-2 Given blocked or full storage, then the board works and a short notice appears.
- AC-S011-3 Given a guest session, then zero requests go to any non-static origin (metric M4); with a hand-made fault (storage throws), the same.
- AC-S011-4 Given two tabs, then the last writer wins without corruption and no exception.
- AC-S011-5 Given a corrupt or old-schema stored value, then the app starts with the default board and does not crash (fixture).
- AC-S011-6 Given logout of a logged-in user, then the guest board is not mixed with that user's team data (see `AC-S042-3`).

### 5.2 EPIC-002 Settings and themes (P1)

**S013 Settings shell**
- AC-S013-1 Given the board, playback or tactic detail, when I tap the gear, then Settings opens (phone sheet, desktop panel) and closes with Esc and outside tap; focus moves into it and returns to the gear.
- AC-S013-2 Given Settings, then it lists side colours, GK colour, ball colour (per C-19), labels, theme, and piece style (Discs in P1).
- AC-S013-3 Given the board toolbar, playback bar and tactic detail, then no control for theme, side colours or ball colour exists outside Settings (DOM scan by role and test id; prototype chrome excluded).
- AC-S013-4 Given another person's tactic, then Settings shows only the viewer settings (theme, piece style); side colours belong to the tactic and are not editable.
- AC-S013-5 Given recording, then the colour section is disabled with the reason; theme stays available.
- AC-S013-6 Given 320, 360, 390 widths, landscape and desktop, then Settings opens, scrolls and fits.

**S014 Side and GK colours**
- AC-S014-1 Given the palette of 10, when I pick a colour for a side, then all pieces of that side change at once.
- AC-S014-2 Given Side 2 equals Side 1, then it is blocked with a reason.
- AC-S014-3 Given two colours with CIEDE2000 < 25 or low luminance contrast after a colour-blind simulation, then a non-blocking warning appears with a suggestion; close to the GK blue gives the same.
- AC-S014-4 Given a colour with less than 1.5:1 luminance contrast to the court or court-key colour of the viewed theme, then an advisory line appears, with other affected themes named.
- AC-S014-5 Given every preset on every theme, then the number text contrast is >= 4.5:1 (auto black/white, halo when neither reaches it).
- AC-S014-6 Given a colour change, then the board and thumbnails update without reload.

**S015/S016 Themes**
- AC-S016-1 Given each theme, then golden images match for Full (landscape and portrait), Half, one piece in each state, a thumbnail, and one GIF frame.
- AC-S016-2 Given each theme, then court lines meet 3:1 (the Blue key area exception is recorded in DS 2.6) and the piece ring stack meets 3:1 against court, key area, margin and frame.
- AC-S016-3 Given the Blue theme, then the GK is identifiable by ring and badge, not by colour alone.
- AC-S016-4 Given a GIF created on each theme, then it stays within the size budgets (section 9).
- AC-S015-1 Given a first visit, then Wood is selected. The Wood board carries no third-party branding.

**S017 Theme per viewer**
- AC-S017-1 Given two browser contexts viewing the same tactic with different themes, then each shows its own theme at the same moment; switching in one never changes the other (two-session test).
- AC-S017-2 Given a saved tactic document, then it contains no theme key and no piece-style key (deep key scan over the stored JSON) and the same holds after edit and re-save.
- AC-S017-3 Given I open another user's tactic, then my theme is kept and my stored theme is not overwritten.
- AC-S017-4 Given a reload, then the theme persists on this device (local, guests and logged-in).
- AC-S017-5 Given a theme change mid-playback, then the playback position, the step list and the data are unchanged and no frame is dropped beyond one.
- AC-S017-6 Given a GIF export, then it uses the viewer's current theme; thumbnails are drawn in the viewer's theme (OQ-B3).

**S019 Piece style: Discs (P1), S072/S073 (P3)**
- AC-S019-1 Given P1, then Discs is the only option and the others are absent from the DOM, not disabled.
- AC-S019-2 Given piece style, then it is a viewer setting: not saved in a tactic, not visible to others.

**S021 Colour lock while recording**
- AC-S021-1 Given Record is pressed, then colour controls are disabled with a hint; theme and piece style remain changeable; after Stop they unlock.

### 5.3 EPIC-003 Recording and steps (P1)

**S022 Record steps**
- AC-S022-1 Given Record, then the initial frame equals the current view layout and the indicator shows four cues (dot, word, frame, button shape).
- AC-S022-2 Given recording, when I drag a piece by at least T and release, then one step with one action (piece, from, to) is appended; the counter increases by 1.
- AC-S022-3 Given recording, when a drag is below T, cancelled, or released at the start point, then no step is created.
- AC-S022-4 Given recording and a release outside the bounds, then the clamped position is recorded.
- AC-S022-5 Given Stop with zero steps, then the message "Make at least one move" appears and recording continues.
- AC-S022-6 Given Stop with steps, then a playable, reviewable recording exists and the recording cues are off.
- AC-S022-7 Given not recording, when I drag, then nothing is recorded.
- AC-S022-8 Given recording, then court view, labels, colours, GK role and piece identity are locked.
- AC-S022-9 Given Record while a finished unsaved recording exists, then a confirm precedes discarding.
- AC-S022-10 Given a step stored after the move, then it holds the positions of all pieces after the step (keyframes) and a `schemaVersion`; a save and reload round trip yields an identical structure.

**S023 Step list**
- AC-S023-1 Given steps, then the list (phone strip or sheet, desktop panel) shows number, title, number of actions; selecting a row shows the board state after that step and does not create a step.
- AC-S023-2 Given 100 steps, then scrolling and adding remain responsive (interaction under 200 ms).

**S024 Add to current step**
- AC-S024-1 Given a new recording, then the toggle is off; it is off at the start of every recording; without a step it is disabled or the first drag creates the step normally.
- AC-S024-2 Given the toggle on, then it is clearly indicated (text and `aria-pressed`) and each completed drag or keyboard move is added to the last step as one more action.
- AC-S024-3 Given the toggle on and a piece that already has an action in the step, when it is dragged again, then the action's end position is replaced and `from` stays the position at the start of the step.
- AC-S024-4 Given the replaced end lands within T of `from`, then the action is removed; if the step becomes empty, the step is removed and the counter and numbering shrink.
- AC-S024-5 Given 11 pieces already in the step, then a further drag of an existing piece replaces its action; there is never a 12th action.
- AC-S024-6 Given the ball, then its action can be simultaneous with player actions.
- AC-S024-7 Given the toggle on and Stop, then the toggle state resets (and is persisted correctly across reload while recording).
- AC-S024-8 Given at the 100-step cap, then drags can still be added to the current step.

**S025 Merge with previous**
- AC-S025-1 Given two adjacent steps with different pieces, when I merge, then the later step's actions are added to the earlier one; the merged step starts where the earlier one started and ends at the later one's end positions; the step list is renumbered.
- AC-S025-2 Given merge, then the previous step's title and description are kept; the dropped ones appear in the Undo toast text.
- AC-S025-3 Given both steps move the same piece, then merge is refused with a message naming the piece and nothing changes (docs/01 5 item 15 / 7a C-11; the DS agrees, R32).
- AC-S025-4 Given the first step, then merge is not available.
- AC-S025-5 Given a merged step and a total of more than 11 actions, then merge is refused (each piece appears at most once, so this cannot happen if AC-S025-3 holds; the test asserts the invariant).
- AC-S025-6 Given a finished unsaved recording (review), then merge works; on a saved tactic it is absent (v1).
- AC-S025-7 Given merge, then end positions after the merged step equal the end positions after the later original step (no position is lost).

**S026 Split**
- AC-S026-1 Given a step with N >= 2 actions, then Split creates N single-action steps in the order the actions were created; the first keeps the title and description; the others get auto-suggested titles.
- AC-S026-2 Given a single-action step, then Split does nothing (disabled).
- AC-S026-3 Given a split followed by playback, then the sequence ends at the same positions as the unsplit step.
- AC-S026-4 Given the 100-step cap, then a split that would exceed 100 steps is refused with a message.

**S027 Undo**
- AC-S027-1 Given any sequence of operations (new step, add action, replace action, remove action by net zero, merge, split), when I press Undo k times, then the state equals the state after operation n-k (property-based test with random operation sequences; state includes steps, actions, titles, descriptions and piece positions).
- AC-S027-2 Given Undo of a new step, then the step is removed and the piece returns to its previous position.
- AC-S027-3 Given Undo of a merge, then the two steps are restored with their own titles and descriptions; of a split, the parts are joined again.
- AC-S027-4 Given nothing to undo, then Undo is disabled; there is no Redo.
- AC-S027-5 Given an Undo after Stop (review), then it still works for the operations done in the review; undo history is not kept after the recording is saved or discarded.
- AC-S027-6 Given the half-switch toast and the recording Undo, then labels differ (`AC-S007-7`).

**S028 Step title and description**
- AC-S028-1 Given a step, then I can edit the title (<= 80 characters, counter) and an optional description (<= 500, own counter, turns warning at 470); over-limit paste is truncated at the limit.
- AC-S028-2 Given a title that is still the auto-generated one and the actions change, then it regenerates; an edited title is never overwritten.
- AC-S028-3 Given several actions, then the auto title names up to two pieces, otherwise a count.
- AC-S028-4 Given markup, newlines, control characters and RTL text, then they render as text (`textContent`, `white-space: pre-wrap`) and `dir="auto"`.
- AC-S028-5 Given the GIF, then the caption strip shows the title only and never the description; a step with no title shows no caption (a description without a title is shown as caption detail in playback only).
- AC-S028-6 Given a saved tactic, then title and description are editable (E3) and visible to team members; they are stored as text, not as a template.
- AC-S028-7 Given Russian or Ukrainian text and 200% text zoom, then rows do not overflow. (Status 24.12.2026: the ru and uk catalogues are built, STORY-142, to review by owner; the 360 px check passes automatically; the 200% zoom run is still open.)

**S029 Limits**
- AC-S029-1 Given 80 steps, then a warning appears; given 100, a further drag that would create a step is refused, the piece returns to its start, and a message appears (docs/01 5 item 9 / 7a C-17: refuse and return; DS R35 and the prototype agree).
- AC-S029-2 Given the cap, then merging frees room and recording continues.
- AC-S029-3 Given the same limits for a guest and a logged-in user, then both behave identically.

**S030 Leaving with an unsaved recording**
- AC-S030-1 Given unsaved steps, when I reload, close the tab or navigate away, then the browser confirmation appears; the in-app discard dialog offers Keep recording / Discard.
- AC-S030-2 Given a hard kill of the tab, then on the next visit "Restore your last board" restores both views and the recording.
- AC-S030-3 Given a browser Back during recording, then state is preserved or confirmed.

### 5.4 EPIC-004 Playback and GIF (P1)

**S031 Playback**
- AC-S031-1 Given steps, when I press Play, then pieces follow `timeline()`: linear interpolation sampled at 0, 25, 50, 75, 100% of each move within 1 px; pieces without an action do not move.
- AC-S031-2 Given the end, then positions equal the recorded final positions exactly; pressing Play again restarts.
- AC-S031-3 Given Pause, then positions freeze; Play resumes from the same time (no restart).
- AC-S031-4 Given playback, then pieces are not draggable, the view toggle, Reset and Record are disabled, Settings stays reachable and theme change does not interrupt (`AC-S017-5`).
- AC-S031-5 Given the same tactic, then playback at step N equals the stored positions after step N (no cumulative drift) for N = 1..100.
- AC-S031-7 Hold model (docs/01 5 item 4, C-26): `timeline()` starts with a 0.5 s hold; step k moves during [0.5 + 1.5(k-1), 0.5 + 1.5(k-1) + 1.0] s and holds 0.5 s; there is no extra end hold; total = 0.5 + 1.5 n s (n = 1: 2.0 s; n = 2: 3.5 s; n = 30: 45.5 s; n = 39: 59.0 s; n = 40: 60.5 s; n = 100: 150.5 s); all actions of a step run in parallel; playback and the GIF loop forever (MVP; only the on/off control is v1, STORY-038).
- AC-S031-6 Given `prefers-reduced-motion`, then movement is shortened or instant per DS 2.3 and the end state is correct.

**S032 Simultaneous actions in playback**
- AC-S032-1 Given a step with several actions, then all pieces start and end together within the same 1.0 s regardless of distance (the duration does not grow with the number of actions).
- AC-S032-2 Given the mid-step frame, then each moving piece is at the linear midpoint of its own path.
- AC-S032-3 Given a ball action simultaneous with player actions, then both move in parallel.
- AC-S032-4 Given the step highlight on the court, then every action of the active step shows its ghost, dashed path and arrow (up to 11).

**S033 Playback controls**
- AC-S033-1 Given Previous, Next and the progress bar, then the board shows the state at the chosen step boundary; the caption shows the title and the description (4 lines max, own scroll).
- AC-S033-2 Given keyboard only, then all controls are operable and have 44 px targets.

**S034 GIF spike** - see section 3 (`AC-S034-1..4`: benchmark inputs B1-B4, recorded device matrix, thresholds from section 9, go/no-go).

**S035 GIF generation** (time-based verification)
- AC-S035-1 Given Download GIF, then a GIF is encoded in a Web Worker; the page stays responsive (no main-thread task over 100 ms) and the dialog shows determinate progress.
- AC-S035-2 Given the file, then it starts with `GIF89a`, has the loop extension, and dimensions equal the config constants (court area 640x320 plus strip height plus credit line; one value for Full and Half, decided in docs/01 7a C-18 and C-25; the credit text is a config constant until OQ-11 names the product).
- AC-S035-3 Given `timeline()`, then the decoded frame delays sum to the total duration within one frame, and sampling the decoded animation at time t equals the renderer output at time t (renderer parity) within a small pixel difference. Identical frames may be merged into one longer delay; the frame count is not asserted.
- AC-S035-4 Given the first and the last frame, then they equal the recorded initial and final positions; one mid-move frame per step has each moving piece within 2 px of the interpolated position (pixel sampling at piece centres with team colours, palette tolerance).
- AC-S035-5 Given all actions of a step, then the sampled mid frame shows all of them moving (11 moving pieces B2).
- AC-S035-6 Given a caption strip, then it is present with `i/n Title`; with no title the strip is empty for that step; the description never appears; a credit line is present (text from config).
- AC-S035-7 Given each theme and each view, then a golden frame matches.
- AC-S035-8 Given an unchanged tactic, then two exports are pixel-identical (determinism: fixed clock, bundled fonts, fixed palette).
- AC-S035-9 Given Unicode and RTL titles and labels, then they render correctly in the strip and pieces.
- AC-S035-11 GIF over 60 s (docs/01 5 item 4a, decision 21; boundary tests): total = 0.5 + 1.5 n s. Given 39 steps (59.0 s), then Download GIF and Share GIF are enabled and a GIF is produced; given 40 steps (60.5 s), then both are disabled with the reason, a warning shows the real total ("This recording lasts 60.5 s. A GIF can be at most 60 s (about 39 steps). Merge or delete steps to download it."), the warning appears when the total passes 60 s (once, at the 40th step while recording) and in the GIF dialog; activating the GIF action from any entry point opens the same warning and creates no file; given the user merges back to 39 steps, then the buttons are enabled again; given 100 steps, then playback, recording, saving and sharing the tactic still work and nothing is truncated or sped up; the length indicator ("Animation N s / 60 s") shows in recording, review, playback and tactic detail. Both limits are read from `config`, not hard-coded in the test.
- AC-S035-10 Given a half-court tactic, then the GIF shows the half where Side 1 attacks with the goal at the top.

**S036 Download GIF button**
- AC-S036-1 Given a finished recording, then the button is visible and enabled on the board (after Stop), during and after playback, and on the tactic detail; it is not inside a menu.
- AC-S036-2 Given no steps, then it is disabled with a hint (or hidden per the final design, one choice).
- AC-S036-3 Given a guest, then the export works without login and without a backend request; the file name is generic and contains no personal data.
- AC-S036-4 Given the Telegram in-app browser, then the download works or the documented fallback (open/share) is used (real device).

**S037 Progress, cancel, limits**
- AC-S037-1 Given Cancel, then encoding stops within 1 s, memory is released, no partial file is downloaded, and the app is intact.
- AC-S037-2 Given a result over 8 MB, then the user gets a message and a suggestion to shorten; given an estimated large job, a soft warning before starting.
- AC-S037-3 Given a worker error or out-of-memory, then an error with Retry appears and the board state is unchanged.
- AC-S037-4 Given Export pressed twice, navigation away during export, or the tab hidden (mobile app switch), then no crash and no duplicate download; the outcome is a clear state.
- AC-S037-5 Given 10 exports in one session, then heap growth is bounded (Chromium heap snapshot comparison).
- AC-S037-6 Given Escape, then the progress dialog cancels; focus is trapped and restored; `progressbar` role with `aria-valuenow`.

### 5.5 EPIC-005 Login and profile (P2; needs-backend, plan in section 6)

**S040 Telegram login**
- AC-S040-1 to -n: the `AC-TG-*` table in section 6.
- AC-S040-9 Given a wrong or expired signature, then login is refused with a generic message.
- AC-S040-10 Given the login screen, then no password is ever requested; the Telegram script loads only when the login screen opens (not on the guest board).

**S041 Login does not lose the board**
- AC-S041-1 Given a guest board with moved pieces in both views, a finished recording, the toggle state and a theme, when the user logs in through (a) widget popup, (b) redirect, (c) deep-link flow, (d) an invitation link, then after login the exported board state JSON is equal to the one before (deep equality, ignoring timestamps), on desktop, Android Chrome, iOS Safari and the Telegram in-app browser (Tier 1 real devices).
- AC-S041-2 Given the login is cancelled, times out or fails, then the guest board is untouched.
- AC-S041-3 Given an in-progress recording and Save, then after login the Save dialog is open with the recording intact.

**S042 Session and logout**
- AC-S042-1 Given logout, then the session is destroyed on the device, protected routes are unreachable by Back, and tokens are removed.
- AC-S042-2 Given reload or reopen within the session lifetime, then the user stays logged in; after expiry a banner asks to log in again and unsaved work is kept.
- AC-S042-3 Given logout, then no team data (names, roster, photos, tactic content) remains in IndexedDB, Cache Storage, service worker caches, localStorage, sessionStorage or memory-visible DOM; a scan for synthetic markers finds none; the guest board remains.
- AC-S042-4 Given logout in one tab, then another tab becomes logged out on its next protected action.

**S043 Profile**
- AC-S043-1 Given the profile, then the display name (<= 30), language, teams and roles are shown; the Telegram numeric ID is never shown.
- AC-S043-2 Given account deletion, then personal data is removed immediately per `AC-DEL-*`.

### 5.6 EPIC-006 Teams and roles (P2; needs-backend)

Role matrix used by all tests (G = guest, U0 = logged in, no team, P(x) = Player of team x, TA(x) = Team admin of x, A = Admin; combinations are tested explicitly):

| Capability | G | U0 | P(A) | TA(A) | A only | A+P(A) | A+TA(A) |
|---|---|---|---|---|---|---|---|
| Board, record, GIF | yes | yes | yes | yes | yes | yes | yes |
| See team A names and member list | no | no | A | A | all teams | all teams | all teams |
| Read team A tactics shared | no | no | yes | yes | **no** | yes (via role) | yes (via role) |
| Read team A drafts of others | no | no | no | no | no | no | no |
| Read team B anything | no | no | no | no | no | no | no |
| Save, comment in A | no | no | yes | yes | no | yes | yes |
| Invite, remove players in A | no | no | no | yes | no | no | yes |
| Appoint team admins, create/rename/delete teams | no | no | no | no | yes | yes | yes |
| See pending invitations or invite link | no | no | no | A only | **no** | no | A only |
| Roster, squads, photos, stickers of A (read) | no | no | yes | yes | **no** | yes | yes |
| Roster, squads, photos, stickers of A (write) | no | no | no | yes | no | no | yes |
| Delete any comment in A | no | no | no | yes | no | no | yes |

**S045 First Admin**
- AC-S045-1 Given the documented hand-run step against the emulator with a synthetic ID, then that identity becomes Admin and nothing else; repeating it is idempotent.
- AC-S045-2 Given a Telegram identity with `globalRole: admin` of the shared platform but no futsal Admin role, then it has no futsal Admin power and no data access (N4).
- AC-S045-3 Given the step is documented, then a second Admin can be added the same way (single point of failure, R22) and the last Admin cannot be removed through the app.

**S046 Admin: create and rename team**
- AC-S046-1 Given the Admin screen, then create and rename work with a unique name of 3-40 characters; duplicates, blank and over-length are refused.
- AC-S046-2 Given a non-Admin, then the screen is not offered and every API call returns the uniform "no access" result (UI and direct API).
- AC-S046-3 Given the Admin console as a separate context, then it never displays team content.

**S047 Appoint and remove team admin; S056 last team admin**
- AC-S047-1 Given a team with members, then the Admin can promote a member or create a team-admin invitation link (same single-use mechanism, role teamAdmin); several team admins per team are allowed.
- AC-S047-2 Given two team admins, then each can manage the team and both can coexist; roles are independent per team (a team admin in A is a player at most in B).
- AC-S056-1 Given one team admin, when demoting, removing or leaving is attempted, by anyone including the Admin, then it is refused with an explanation (decided, docs/01 7a C-27, STORY-056, docs/04 N45); two concurrent removals of two team admins leave at least one (transaction test).

**S048 Delete team** (cascade verification in `AC-DEL-*`)
- AC-S048-1 Given Delete, then the Admin must type the exact team name to enable the button; the dialog states irreversibility and that members' drafts are lost.
- AC-S048-2 Given confirmation, then the team enters `deleting` and every member read and write is denied at once; the Admin can still read metadata and the member list.
- AC-S048-3 Given the cascade, then nothing of the team remains (see `AC-DEL-1`).

**S049 Invitation links**
- AC-S049-1 Given create invitation, then a link for one person appears with an expiry of 7 days; it is shown only to the team admin of that team (the Admin does not see it; a team admin of another team does not see it).
- AC-S049-2 Given the link, then the token is in the URL fragment, absent from server logs, Hosting access logs, API answers other than creation, and audit entries (N20).
- AC-S049-3 Given revoke, then the link stops working at once.
- AC-S049-4 Given a used, expired (including exactly at the expiry instant), revoked, malformed, never-existing or deleted-team token, then the same "not available" page and the same response are shown (decided, docs/01 7a C-08, docs/04 6.6; STORY-049 shows no distinct states), with no team name and no timing difference beyond a tolerance.
- AC-S049-5 Given expiry, then a link is valid at 6 days 23 h 59 min and invalid at 7 days (injectable clock).
- AC-S049-6 Given a team admin of A, then they cannot create, list or revoke invitations of B (404 in the API).
- AC-S049-7 Given a rate limit, then repeated creation or acceptance attempts are refused with a rate-limit message (STORY-092).

**S050 Join via invitation**
- AC-S050-1 Given a valid link and a not-yet-logged-in user, then the page shows the team name only, login follows, then the user joins as Player and lands in the team.
- AC-S050-2 Given two users opening the same single-use link at the same moment, then exactly one joins (transaction test); the other sees "not available".
- AC-S050-3 Given the same user replays the accept, then no duplicate membership and no role change; a team admin accepting an invitation to his own team is not downgraded (N18).
- AC-S050-4 Given an existing member opens a link of his own team, then the team opens, the link is not consumed and no role changes (docs/04 6.6 and N18).
- AC-S050-5 Given a user already in 5 teams, then the sixth join is refused with a clear message and the link is not consumed.
- AC-S050-6 Given a removed member and a valid new link, then joining works only through a new invitation (the old membership is not restored; N9).
- AC-S050-7 Given the Telegram in-app browser (iOS and Android), then the whole path works and the guest board is preserved (`AC-S041-1d`).

**S051 Team screen and member list**
- AC-S051-1 Given a member, then team name and members (display name, picture, role) are shown; no Telegram numeric ID, no username and no tg-style UID appears in the UI or in any response (opaque `u_` UID, STORY-123; `AC-ID-*`). A display name taken from Telegram `first_name` is allowed because the user can change it.
- AC-S051-2 Given a team admin, then invitations and actions are shown additionally; given the Admin, then only names and member lists.

**S052 Leave and remove**
- AC-S052-1 Given a player leaves or is removed, then access ends at once for rules and open listeners (<= 5 s); the account-disable path takes <= 30 s (C-28).
- AC-S052-2 Given the leave dialog, then it lists the linked roster entries that will be deleted and says unlinked members must ask the team admin.
- AC-S052-3 Given the last team admin tries to leave, then refused (`AC-S056-1`).
- AC-S052-4 Given the person's shared tactics and comments, then they stay with the author shown as "Former member" (OQ-D1); the leaving player may tick "also delete my shared tactics and comments", which deletes them; a team admin removing someone has no such option.
- AC-S052-5 Given the removed user's open session, then cached team content is purged on the first permission error and the UI shows "not available".

**S053 Team switcher**
- AC-S053-1 Given two or more teams, then the switcher is shown; the choice persists; My tactics, the Team list and Save act on the active team.
- AC-S053-2 Given a link to a tactic of another own team, then it opens and switches context; given a link to a team the user is not in, then "not available".
- AC-S053-3 Given an Admin who is also in teams, then the switcher has one more entry, the Admin console, and the two contexts are visibly separate.

**S054 No-team state**
- AC-S054-1 Given a logged-in user without a team and without the Admin role, then the board works as for a guest, the message "ask a team admin for an invitation" is shown, no "create a team" button exists, and Save to team is unavailable.
- AC-S054-4 Given 403 `invitation_required`, then no Auth user, access record, membership, quota or counter is created or changed (backend diff before and after); 100 repeated attempts hit the rate limit and still create nothing (N38).
- AC-S054-2 Given the login refusal screen for an uninvited stranger (403 `invitation_required`), then the same message is shown and no account, no session and no data exist afterwards (backend assertion).

**S055 Admin blindness** (also `AC-ISO-*`)
- AC-S055-1 Given an Admin who is not a member of team T, then reading, listing, searching, counting, fetching thumbnails or GIFs of, and commenting on T's tactics, drafts, comments, roster, squads, photos and stickers is denied, by UI, API, direct document path, collection-group query and guessed link; the response equals that for a non-existent object.
- AC-S055-2 Given the Admin reads the team document and member list, then the response contains only the whitelisted fields (name, status, member list with display name, picture and role) and no counts or sizes derived from content; no Telegram numeric ID, no invitation data.
- AC-S055-3 Given an Admin who is also Player or Team admin of A, then A's content is readable only through that role and B's is denied (N3, N13c); in the Admin console view of team A no content request is issued (network assertion).
- AC-S055-4 Given the Admin opens a tactic link of a team he is not in, then the "no access for Admin" modal or the uniform "not available" page is shown, never the content.

### 5.7 EPIC-007 Tactic library (P2; needs-backend)

**S057 Save dialog**
- AC-S057-1 Given Save as a logged-in member, then a dialog takes name (1-60 characters, required), team (active team preselected) and visibility Draft (default) or Shared with team.
- AC-S057-2 Given a guest, then Save starts login and returns with the dialog open (`AC-S041-3`); given a user with no team or an Admin without a team role, then Save is unavailable with the invitation message and the board is intact.
- AC-S057-3 Given the stored document, then it holds court type, the recorded view's layout, side colours, labels, steps (actions, titles, descriptions), `schemaVersion`, author, team, visibility; it holds no theme, no piece style, and not the other view's layout.
- AC-S057-4 Given a failed network during save, then a clear error, the work stays local, and retry creates exactly one tactic; a double click creates one.
- AC-S057-5 Given a draft, then it is invisible to everyone but the author, including team admins and the Admin (all surfaces: list, search, thumbnails, GIF, link, comments).
- AC-S057-6 Given save and reopen, then the data equals the saved data (round trip); a half-court tactic reopens as Half with its layout and cannot change court type.

**S058 My tactics; S059 Team list**
- AC-S058-1 Given My tactics, then own drafts and shared tactics are listed newest first with a thumbnail drawn by the shared renderer in the viewer's theme; empty state has a hint.
- AC-S059-1 Given the active team, then all tactics shared with it are listed with author; drafts of others never appear in the list, a count or a query.
- AC-S059-2 Given a list query constructed without the visibility filter, then the backend returns no foreign drafts (rules, N7).

**S060 Tactic detail**
- AC-S060-1 Given a tactic, then playback, step list, Download GIF, Settings (theme only) and the comment thread are available.
- AC-S060-2 Given a non-member, a logged-out person, an Admin without a role in the team, a deleted tactic, a nonexistent ID, a malformed or very long ID, a draft of another user, and a tactic of a team in `deleting`, then the identical "not available" page appears (same status, same body, timing within tolerance), never revealing whether the team or tactic exists; a logged-out person is offered login only.
- AC-S060-3 Given a viewer, then they cannot edit, delete or change visibility of another's tactic via UI or API.

**S061 Edit, rename, visibility, delete**
- AC-S061-1 Given my tactic, then I can rename, switch Draft/Shared, edit step titles and descriptions, labels and side colours, but not court type, and not delete, reorder or merge steps (v1).
- AC-S061-2 Given the author changes Shared to Draft, then it disappears for members at once and its comments are hidden from everyone but the author; thumbnails and GIF caches do not serve it beyond the stated limit.
- AC-S061-3 Given delete, then confirm is required; after confirm, nothing remains and the link shows "not available".
- AC-S061-4 Given a team admin of the team, then he can delete (never edit) a shared tactic whose author is a FORMER member of that team (left or removed; OQ-D4, decision 20, STORY-061, STORY-081); given the author is an active member, then delete is refused for the team admin in UI and API; given any other tactic of any team, refused. After the delete, nothing remains and the link shows "not available". docs/04 now contains this exception (rules sketch lines 274-275, N8, N41, N44, N50; N-05 closed).
- AC-S061-5 Given two tabs editing one tactic, then the second save gets a conflict message or last-write-wins with a warning; no silent corruption.
- AC-S061-6 Given unsaved changes, then leaving warns.

### 5.8 EPIC-008 Comments (P2 minimal)

**S064 Comment on a tactic**
- AC-S064-1 Given a shared tactic, then members add a plain-text comment (<= 500 characters), shown flat, oldest first, with author and time.
- AC-S064-2 Given a draft, then commenting is refused (UI and API); an Admin without a role cannot read or post; a guest cannot post (API refuses, not only UI).
- AC-S064-3 Given empty, whitespace-only, over-length, control characters, markup, `javascript:` links, RTL override characters, zero-width runs and emoji, then they are rejected or rendered as inert text; links are not auto-linked, or use `rel="noopener noreferrer nofollow"` with http(s) only.
- AC-S064-4 Given rate limits (QA proposal: 5 per minute and 30 per hour per user), then the server refuses further comments with a message; duplicates are throttled.
- AC-S064-5 Given a comment on a tactic of another team, a deleted tactic, or a team in `deleting`, then it is refused.
- AC-S064-6 Given 500 comments on one tactic, then the list is paginated or virtualised and responsive.

**S065 Delete comments** (decided: comment author + team admin of that team; docs/01 6a, 7a C-10, decisions 17 and 19; STORY-065, docs/04 6.4)
- AC-S065-1 Given a comment, then its author and a team admin of that team can delete it; the author of the TACTIC has no extra right (a player who wrote the tactic cannot delete another player's comment on it, UI and API); another player cannot; the Admin without a role in the team cannot; a team admin of another team cannot; a guest cannot (full matrix test over G, U0, P-author-of-comment, P-author-of-tactic, other P, TA own team, TA other team, A only, A+TA). The Admin acting through a team-admin role may delete (role, not Admin power).
- AC-S065-2 Given deletion, then it is immediate and the comment is removed from every view.
- AC-S065-3 Given a removed or left member, then their comments follow OQ-D1 (shown as "Former member").
- AC-S065-4 Given unsharing a tactic, then its comments are hidden from everyone but the author.

**S066 (v1)** edit own comment: write criteria when scheduled; the model must keep room for `edited`, `deletedBy`. There is NO reporting or flagging feature (decision 21, F4 removed): `AC-S066-1` asserts that no report or flag control exists anywhere in the UI and the API has no report endpoint; moderation is deletion by the comment author or a team admin only.

### 5.9 EPIC-009 Roster, squads, photos, stickers (P3; gates OQ-9, OQ-D3)

**S067 Roster**
- AC-S067-1 Given a team admin, then add, edit and remove a roster player (name <= 40, short name <= 12, number <= 3 characters, field or GK); 31st player is refused; invalid input is refused with a message.
- AC-S067-2 Given a player of the team, then the roster is read-only; given anyone else (other team, non-member, Admin, guest), then nothing is visible (`AC-ISO-4`).
- AC-S067-3 Given a roster player, then no login account, access record or session is ever created for it (N33).
- AC-S067-4 Given text rules from section 5.0, then injection and Unicode strings are inert.

**S068 Squads**
- AC-S068-1 Given a squad, then it has exactly 4 field players (a goalkeeper is chosen separately); create, rename, edit, delete; a player may be in several squads; the 13th squad is refused.
- AC-S068-2 Given a squad with fewer than 4 players, then it cannot be saved; duplicates, ids from another team, missing ids are refused (N26).
- AC-S068-3 Given a squad that loses a player (removal), then it is flagged incomplete and cannot be applied until fixed.

**S069 Apply squad**
- AC-S069-1 Given "Place squad" for Side 1 or Side 2, then names and numbers are assigned to the side's four field pieces in squad order, positions unchanged, GK separately chosen; Undo reverses it.
- AC-S069-2 Given recording, then applying is locked with a reason; hand-editing a label afterwards detaches that piece from the roster player.
- AC-S069-3 Given "arrange in formation", then it is a separate action and does not run on apply.
- AC-S069-4 Given one identity per piece: assigning a player already on the board moves the identity; no duplicates.

**S070 Tactics keep a reference only**
- AC-S070-1 Given a saved tactic, then each picture piece stores the roster reference and the shirt-number snapshot; the document contains no name, no image bytes, no data URL (marker scan; decided: docs/01 J5, 7a C-04, docs/04 N42; the DS now agrees, R26).
- AC-S070-2 Given the roster player is removed, then every view (board, list thumbnail, detail, playback, new GIF) shows the numbered disc; no exception is thrown for the missing reference.
- AC-S070-3 Given a tactic that references another team's player or a missing id, then save is refused (N31).

**S071 Photo upload and crop**
- AC-S071-1 Given a team admin, then upload is available; a player has no upload control (UI) and the API/rules refuse (N22).
- AC-S071-2 Given JPEG, PNG and WebP up to 10 MB and 24 MP, then the file is accepted; given SVG, GIF, HEIC, a text file renamed `.jpg`, an animated image, a file over 10 MB (test at 10 MB and 10 MB + 1 byte), over 24 MP, truncated or zero-byte, then it is refused before processing with a clear message and no crash.
- AC-S071-3 Given a fixture JPEG with EXIF orientation 6 and GPS tags, then the output is correctly oriented (quadrant colour test), exactly 128x128, MIME `image/webp` where the browser can encode WebP and `image/jpeg` otherwise (both accepted by rules and by every test, decision 21 / N-14; which one the Tier-1 devices produce is recorded by `AC-CAP-1`), and contains no EXIF, XMP, ICC or GPS bytes (chunk scan for the format produced).
- AC-S071-4 Given the stored value, then it is an inline data URL of the allowed prefix with length < 60,000; the key allow-list and length are enforced by the backend (N25); no Storage object is created.
- AC-S071-5 Given the consent checkbox is unchecked, then upload (photo or sticker) is disabled; the statement text equals the wording in docs/01 6c; given upload, then exactly the minimal consent record is stored with the image: team admin opaque UID, timestamp, roster entry or sticker id, consent text version; it is deleted with the image; the Admin and players cannot read it; it contains no name and no Telegram ID; the checkbox is required at EVERY upload (docs/01 6c, decision 21).
- AC-S071-6 Given a crop dialog, then keyboard and touch operation exist and the canvas has a text alternative.
- AC-S071-7 Given a very large input on a low-memory phone, then decoding uses downscale and does not crash (real device).
- Fixtures are synthetic images with a unique colour marker; no real faces.

**S072 Piece style: Photos**
- AC-S072-1 Given Photos, then pieces with a photo show it inside a round frame with the side ring (4.5 px), number badge and optional name; pieces without photos are discs; the GK keeps blue ring plus the side ring and the "GK" badge.
- AC-S072-2 Given every theme, then the ring meets 3:1 against the photo edge and the court.
- AC-S072-3 Given a piece below 36 px, then the number replaces the photo or the badge is hidden per design; accessible name stays "Side 1, number 7, ..., with picture".
- AC-S072-4 Given a missing or failed image, then the numbered disc is shown and no broken image icon appears.
- AC-S072-5 Given a guest, a non-member and the Admin, then no photo is ever loaded.
- AC-S072-6 Given the board is opened, then it is drag-ready within the M1 budget with 30 roster photos (photos fade in lazily).

**S073 / S074 Stickers**
- AC-S073-1 Given Stickers style, then the built-in set (count from the catalogue manifest) is available, including for guests; the sticker replaces only the enemy disc content; the side ring and number badge remain; none is ball-like (designer sign-off).
- AC-S073-2 Given built-in stickers, then they render identically on board, thumbnail and GIF (renderer parity) and are always included in the GIF.
- AC-S074-1 Given team-admin upload, then the same pipeline and limits apply; 128x128 with transparency kept; 21st sticker refused; name <= 30; only the team admin uploads and deletes; players only choose.
- AC-S074-2 Given a deleted uploaded sticker, then it falls back to the disc everywhere at once.
- AC-S074-3 Given the upload dialog, then the permission statement for stickers is present and required.

**S075 GIF with or without photos**
- AC-S075-1 Given photos on the board, then the export asks "with / without photos", default without; the question appears only when photos are present.
- AC-S075-2 Given "without", then the GIF contains no face pixels (pixel check at piece centres against the disc colour).
- AC-S075-3 Given "with", then faces appear, within the size and time budgets of section 9; given the budget fails, then the app falls back to flat discs automatically and says so.
- AC-S075-4 Given a face that fails to load or a deleted photo, then the export completes with the fallback disc (N34); export after sign-out or team removal never uses stale faces.
- AC-S075-5 Given uploaded stickers, then they follow the photo rule; built-in stickers always appear.

**S076 Link roster player to account**
- AC-S076-1 Given the team admin links a roster entry to a member, then it can be unlinked; the link is team content (not visible to the Admin); the leave dialog lists linked entries; linked entries are deleted immediately on leave (`AC-DEL-2`).

**S077, S078** Later: no criteria.

### 5.10 EPIC-010 Privacy and deletion

**S079 Privacy notice**
- AC-S079-1 Given first login, then a short notice is shown and acceptance is recorded (timestamp, version, uid only); the notice mentions member lists shared inside a team and with the platform Admin, roster names and photos, the team admin's consent responsibility, immediate removal, backup retention placeholder, and that exported GIFs cannot be recalled.
- AC-S079-2 Given the wording, then it equals docs/01 6c until the owner replaces it; the legal check (OQ-9) is a release gate item, not a test.
- AC-S079-3 Given the board for a guest, then no consent banner blocks it; no tracking cookies are set (cookie scan).

**S080 Immediate deletion** - see `AC-DEL-*` below.

**S081 Content of a leaving player** - see `AC-S052-4`.

**S082/S100 Backups and PITR (ops):** `AC-S082-1` devops states retention in writing; `AC-S100-1` a restore drill is run on staging and shows that a deleted team or player is not resurrected by the documented procedure; the privacy notice placeholder is replaced with the stated period.

**Deletion criteria (cross-cutting, all `rules`/`e2e` with synthetic markers)**
- AC-DEL-1 Team deletion cascade: seed a team with 600 tactics, 3000 comments, 30 roster players with marked photos, 12 squads, 20 stickers, invites, members. After Delete: the team path is empty by recursive listing; collection-group queries by team id return nothing; `inviteIndex` entries and `users/{uid}.teamIds` are cleaned; audit contains counts only and no names or content; links return "not available"; open sessions of members are denied and purged (`AC-S052-5`). Fault injection: kill the process after batch k, then the team stays `deleting`, is closed to members, and a repeated DELETE finishes (N10, N29); a write attempt during `deleting` is refused.
- AC-DEL-2 Player leaves: the roster entry linked to him, its photo, drafts, pending invitations and profile data held by the team are hard-deleted in the same operation (no soft delete). Marker scan over the whole data store, cache, local storage and IndexedDB (of the leaving user's own device and of a second member's device after refresh) finds neither the name nor the photo marker. Shared tactics and comments remain as "Former member" unless the leaver ticked the delete box.
- AC-DEL-3 Team admin removes a roster player, removes a player from the team, and deletes an account-less roster player on his behalf: each path leaves no name, photo, link or squad reference (squads flagged incomplete), in the roster, squads, any tactic view, member list, a refreshed second session, and any thumbnail; a repeated removal is a no-op (N28).
- AC-DEL-4 Tactic documents never contain a roster name or image bytes (marker scan over every tactic document and every export-able view).
- AC-DEL-5 Local persistence: after logout, removal or team deletion, no roster photo or name remains in browser storage (Firestore offline persistence disabled or cleared; Cache Storage; service worker). The guest board is not touched.
- AC-DEL-6 Account deletion removes personal data immediately; GIF files already downloaded and backups are out of scope and the notice says so.
- AC-DEL-7 Documentation: the ops-visible statement of backup/PITR retention exists before phase 3 releases (OQ-D3 gate).

### 5.11 EPIC-011 Quality

**S084 Accessibility baseline** (axe smoke in CI; manual pass on the board)
- AC-S084-1 Keyboard-only completion of "move a piece, record, stop, play, save" on desktop; focus order per DS 11; focus restored after dialogs; Esc closes popovers.
- AC-S084-2 Touch targets >= 44 px (piece hit area 48 px, ball 44 px minimum); text contrast >= 4.5:1, graphics 3:1 on all three themes.
- AC-S084-3 Not colour alone: side (ring solid/dashed), GK (ring + badge), recording, draft/shared, errors.
- AC-S084-4 Screen reader pass (VoiceOver iOS, TalkBack): piece names ("Side 1, number 7, goalkeeper, ..."), live announcements not chatty during a drag, merge, split and add-to-step announcements.
- AC-S084-5 `prefers-reduced-motion`, 200% text zoom, `lang` and `dir="auto"`.

**S085 i18n**
- AC-S085-1 No hard-coded UI string (lint on source); every message key exists in English; the pseudo-locale (+40% length) shows no clipping at 360 px; plural forms for RU/UK in P2.
- AC-S085-2 Default step titles are stored as text, not templates.

**S086 RU/UK** (P2): every key translated, no raw keys; plural forms; reviewed by a speaker; layout checks on phone and desktop at 200% zoom.

**S087 Performance** - section 9. **S088 Offline** - `AC-S088-1`: after one load, offline reload opens the app; guest board, recording, playback and GIF work; login and save fail with a clear offline message without losing the board; photos (P3) fall back to discs offline.

**S089 Matrix** - section 8.

### 5.12 EPIC-012 Platform, security, limits (P2)

**S090 Isolation suite (`AC-ISO-*`)**
- AC-ISO-1 For every role combination in the table of 5.6, plus: revoked member, disabled account, Google-signed user, unauthenticated, member of a `deleting` team, a user in two teams: read, list, query, count, search, thumbnail, GIF, comment, roster, squad, sticker, invitation, member list. Every denied path returns the same response as a non-existent object (404 in the API, no existence oracle).
- AC-ISO-2 Cross-team: a member of A cannot read, list, comment on, guess ids of, or collection-group-query B; changing `teamId` in the path or the body is ignored or refused (N5, N6, N23).
- AC-ISO-3 Draft privacy: team admin, other player and Admin cannot read a draft by get, by query without the filter, by guessed id or through a thumbnail (N7).
- AC-ISO-4 Roster, squads, stickers, photos: members read, only team admins write, Admin and outsiders deny (N21-N24).
- AC-ISO-5 Immutable fields: `authorUid`, `createdAt`, `teamId`, roles cannot be changed by a client; a player cannot create a tactic for another author or change another's visibility (N8, N12).
- AC-ISO-6 Cross-app: Google and password identities are denied on futsal paths; `tg:` identities are denied on `familyTree` and `todo` (N14-N16); the generic `allowed()` helper and `globalRole: admin` are never used by futsal data rules (N4).
- AC-ISO-7 Mutation check once per release: weaken one rule and confirm the suite fails.
- Runs on every pull request in `platform` (emulator), plus a black-box subset against staging before each release.

**S091 Quotas:** each limit in section 5.0 is enforced server-side; exceeding gives a clear message and no data change; 5 teams per user; 30/12/20 roster/squads/stickers; 100 steps; document size cap.

**S092 Rate limits:** login, invitation create/accept, comments, uploads; thresholds from devops; the response is a rate-limit message; limits are per account and per IP.

**S093 Input validation:** `AC-S093-1` all text fields per section 7.8 corpus; `AC-S093-2` images accepted only as small WebP or JPEG of the expected size (stickers also PNG, docs/04 line 492); `AC-S093-3` unknown keys dropped or refused; `AC-S093-4` coordinates outside the valid range, NaN and Infinity refused server-side; `AC-S093-5` step count above 100 refused server-side.

### 5.13 EPIC-013 and 014

- **S094:** section 3. **S095-097:** `AC-S096-1` CI runs the same suite that gates a release and blocks merge on failure; `AC-S097-1` staging and production use separate bots, tokens, domains, allowlists of test accounts and projects; a post-deploy non-destructive smoke runs on each.
- **S098 Error monitoring (v1):** `AC-S098-1` no tokens and no private tactic or roster content in error reports; `AC-S098-2` it does not run on the guest board unless the owner approves (M4).
- **S099 Analytics:** moved to v1 `[C-06]`.
- **S101 Shell:** `AC-S101-1` Board, My tactics, Team, Profile, gear as in DS 5; items needing login are hidden or lead to login for guests; no item reveals the existence of a team to a non-member.
- **S102 States:** `AC-S102-1` loading, empty, error, offline states exist for every list and screen with text and a next action; the "tactic isn't available" page is identical for all unavailable reasons.
- **S104-S108** (v1, Later): write criteria when scheduled. S104 will need the property test of `AC-S027-1` extended to saved tactics.

---

### 5.14 Criteria added in v3 (decisions 18-20)

**S109 Preset picker and apply**
- AC-S109-1 Given the board (phone 360x640 and desktop 1280x720, EN), when I open the Positions menu, then it lists exactly Corner, Out, Start attack, Start defence, Attack 5 with GK, Defence against 5, each card with a thumbnail in the current theme and a "Half court" or "Full court" pill (Half: Corner, Out, Attack 5 with GK; Full: Start attack, Start defence, Defence against 5; docs/01 OQ-P2); it is operable by keyboard, closes with Esc, and every target is at least 44 px on touch.
- AC-S109-2 Given I apply a preset of the current court, then both sides and the ball equal the stored layout within 0.5% of the court; the other court's positions are byte-equal to before (snapshot).
- AC-S109-3 Given I am idle (not recording, not playing, no steps) and I apply a preset that belongs to the other court, then the court switches and THAT court's layout is set; one Undo restores the previous court and its previous positions; the previous court's positions are untouched. Given recording is on, then presets of the other court are shown but disabled ("Stop recording to use") and applying does nothing.
- AC-S109-4 Given a preset was applied, then a toast "Preset applied. Undo" appears and Undo restores the previous positions exactly in one operation; no confirmation dialog appears.
- AC-S109-5 Given Reset after a preset, then the default formation of the view returns, not the preset (docs/01 A8).
- AC-S109-6 Given a preset is applied, then it creates no step and no action.
- AC-S109-7 Positions side menu (decision 21, DS R36): given a viewport of 1024 px or wider (desktop, iPad landscape), then Positions is a persistent collapsible LEFT rail of 300 px, open by default from 1280 px and collapsed at 1024-1279 px; given iPad portrait (600-1023 px) and phone landscape, then a left side drawer (360 px or 62% of the width) with a scrim; given phone portrait, then a bottom sheet. Settings stays a right drawer and the step list stays on the right, with no overlap at 1440, 1280, 1100, 1180x820, 820x1180, 844x390 and 390x844; the court refits. With the rail open at about 1100 px the court is only about 480 px wide, so all thresholds in the test are computed from the drawn width (`AC-S003-10`).
- AC-S109-8 Given recording starts, then the rail collapses; ending the recording restores it; before the first step it can be reopened; once a step exists an open rail stays but is disabled with "Presets are only available before the first step" and the court does not move (layout shift 0); review and playback hide it.

**S110 Six layouts**
- AC-S110-1 Given the layouts, then they are data (a schema-validated file), each with 10 piece positions plus the ball in normalised coordinates, none in code, and each exists on exactly one court as listed in `AC-S109-1`.
- AC-S110-2 Given every layout, then all pieces are inside the court bounds and the pairwise centre distance is at least one piece diameter at 360 px and 1280 px widths, in all three themes (golden frames).
- AC-S110-3 Given Attack 5 with GK, then the goalkeeper piece stands in an attacker slot, keeps its GK badge, and exactly one GK per side remains.
- AC-S110-4 Given "Attack 5 with GK" and "Defence against 5", then they are two separate presets and no swap toggle exists (decision 19).
- AC-S110-5 Given the owner approved the drawings (decision 21), then the approved set is the golden baseline; any change of a layout needs a new approval.

**S111 Presets and recording: only before the first step**
- AC-S111-1 Given recording is off, or on with zero steps, when I apply a preset, then it applies; if recording, the layout becomes the first frame of the recording (frame 0 of playback and of the GIF equals the preset).
- AC-S111-2 Given at least one step exists, then the picker control is disabled with the reason "Presets can only be used before the first step"; mouse, keyboard and any test hook cannot apply a preset; positions are unchanged.
- AC-S111-3 Given the first step is removed by Undo so that zero steps remain, then presets become available again.
- AC-S111-4 Given a finished recording, or playback, then presets are disabled.
- AC-S111-5 Given custom labels, numbers, names, GK badge and side colours (and, in phase 3, an applied squad), then after a preset every piece keeps them; only positions change.
- AC-S111-6 Given a preset applied on Half, then after switching to Full the Full positions are unchanged and the first-entry placement rule is not triggered again.

**S112 Mirror**
- AC-S112-1 Given Corner or Out (both Half court), then a Left/Right option flips the layout (canonical y mirrored, within 0.5%); given the other four presets, then no option exists; Side 1 attacks the top goal; the choice is kept for the session, not after a reload.
- AC-S112-2 Given a mirrored preset is applied and Undo is pressed, then the previous positions return exactly.

**S115-S122 iPad and tablet quality (Tier 1; real devices: the iPhone 17 Pro and ONE 10.5-inch iPad, Safari; decision 21)**
- AC-CAP-1 Capability probe, run FIRST on the iPad and on the iPhone 17 Pro before any other iPad criterion (STORY-122 entry check; synthetic probe page, results written into the task, no separate report): iOS/iPadOS and Safari version; `canvas.toDataURL('image/webp')` returns a `data:image/webp` prefix (or falls back to PNG: hypothesis N-19); `OffscreenCanvas` and `Worker` available; Pointer Events with `pointerType` touch and pen; `touch-action: none` honoured on the court; `visualViewport`; `navigator.share` with files and `<a download>` saving a GIF; `navigator.storage.estimate()`; safe-area `env()`; device memory behaviour on a 30-step GIF. Result decides the image path (WebP or JPEG), the GIF worker design and the pass thresholds below.
- AC-S115-1 Given the 10.5-inch iPad (about 834x1112 portrait, 1112x834 landscape) and emulation at 768x1024, 820x1180, 834x1194, 1024x768, 1180x820, then the court fills at least 90% of its container width, and board, step list, Settings and My tactics use the tablet layout (breakpoints from the designer's tokens; no stretched phone column).
- AC-S115-2 Given a rotation during a recording, with a dialog open and text typed in it, then court, positions, selection, recording state, playback time and the typed text are kept.
- AC-S115-3 Given Split View and Slide Over widths down to 320 px, then there is no horizontal scroll (`scrollWidth <= clientWidth`), no control is clipped and every touch target is at least 44 px; emulation at 320, 375, 438, 507, 678 px and on the iPad.
- AC-S116-1 Given finger and Apple Pencil (`pointerType` touch and pen), then the same code path, thresholds and results as the mouse test `AC-S003-*`; no pressure, tilt or hover is required.
- AC-S116-2 Given a drag on the court, then the page does not scroll, rubber-band, pinch-zoom or double-tap-zoom, and a drag that ends near the screen edge is not cancelled; given a scroll that starts outside the court, then the page scrolls (manual on real iPads, emulation for `touch-action`).
- AC-S116-3 Given a finger drag, then the piece centre is the pointer plus the fixed lift offset (within 1 px), not hidden under the finger; given a Pencil drag, then the offset is zero (BD-12).
- AC-S117-1 Given any control, then there is no hover-only function (scan: every `title` or hover handler has a touch or visible alternative) and the touch target is at least 44 px.
- AC-S117-2 Given safe-area insets (home indicator, rounded corners; real iPad, or a test build that overrides the inset variables), then no control is covered or clipped in either orientation.
- AC-S118-1 Given the on-screen keyboard (visual viewport shrink) while editing a label, step title or description, then the field stays visible, the court is usable, closing the keyboard causes no layout jump; with a hardware keyboard Enter confirms and Esc cancels.
- AC-S119-1 Given 30 steps (B2) on the Tier-1 iPad (and once on the iPhone 17 Pro), then 10 consecutive exports complete without a page reload and within the STORY-034 limits; the file can be saved to Files or Photos from Download GIF; a forced failure shows a clear message.
- AC-S120-1 Given an injected storage-quota failure, then the app works, shows once that unsaved work may be cleared, and loses nothing logged-in; the real Safari limits on the iPad are recorded as information, not pass/fail (BD-15).
- AC-S122-1 Given the iPhone 17 Pro and the 10.5-inch iPad, then after `AC-CAP-1` QA runs board, recording, playback, settings, Positions menu, GIF and (phase 2) login, save and My tactics in portrait, landscape and Split View; no blocker remains; the result is recorded in the task. STORY-121 (Add to Home Screen) is v1 and not tested in the MVP.

**Roles, former members, Admin self-appointment**
- AC-S055-5 Given an Admin A1 who created a team-admin invitation, when A1 opens it, then acceptance is refused with the neutral "not available" page (the creator cannot accept; `usedBy != createdBy`), nothing is consumed and no membership is created, in UI and API (docs/04 6.6).
- AC-S055-6 Given a different Admin or user A2 accepts that invitation, then A2 becomes team admin of that team only and from then reads that team's shared tactics and roster BY DESIGN (an Admin appointed through someone else's link; STORY-055, docs/01 I14, OQ-D5), other members' drafts stay private, other teams stay denied (`AC-S055-3`); the Team admin list shown to every member names him.
- AC-S055-7 Given first login, then the privacy notice states this possibility and that no Telegram ID is shown to anyone (STORY-079).
- AC-S055-8 Given a team-admin invitation created by a non-Admin (a team admin, a player), then 403 and nothing is created (N39).
- AC-S055-9 (FLIPPED by decision 21) Given an Admin who is also a Player of team T, when he promotes himself to team admin of T, then it is ALLOWED: the call succeeds, he reads T's shared tactics by design, T's team-admin list shows him immediately, exactly one audit record exists with `selfPromotion: true` and no names or content, and the confirmation notice was shown first (design); given an Admin who is NOT a member of T, then self-promotion is refused (docs/04 N48); other teams stay denied.
- AC-S055-10 Given an existing member opens a team-admin link of his own team, then no-op, link not consumed, no promotion (N18, N-08).
- AC-S047-3 Given promote and demote (`POST /v1/futsal/teams/{teamId}/members/{uid}/promote|demote`), then only the Admin may call them; a team admin and a player get 403 (a team admin cannot appoint another team admin, UI hidden and API refused); a target who is not an active member (former, removed, never joined, other team) is refused; an already-team-admin target is a no-op; demoting the last team admin is refused (N45); each call writes one audit record (N48).
- AC-S047-4 Given self-promotion by an Admin who is a Player, then after it the Admin's role in team B (where he has none) is unchanged and B stays denied (per-team roles; the prototype ticks a global demo role, which is not the product rule).
- AC-S055-11 Given the privacy notice, then it states both by-design bypasses (appointed through another's link; self-promotion as a Player) and that no Telegram ID is shown.
- AC-S081-1 Given a team admin and a shared tactic of a FORMER member (left or removed), then the author is shown as "Former member", delete works, and edit, rename and visibility change are refused (UI hidden, API 403); given the same tactic of an active member, then delete is refused for the team admin (OQ-D4, STORY-061/081).
- AC-S081-2 (decided: docs/01 OQ-D4/N-12, STORY-081, docs/04 changelog 1) Given a former member who rejoins by a new invitation, then the old tactics and comments stay "Former member" (`authorUid` null), are not re-linked to him, and remain deletable by a team admin (not by him as author).
- AC-S081-3 Given the former member's comments, then the team admin can delete them (comment rule) and nobody can edit them.

**Opaque UID and ID-leak scan (STORY-123, devops N43, QN5)**
- AC-ID-1 Given 1000 synthetic users with known numeric Telegram IDs and usernames, then every UID matches `^u_[A-Za-z0-9]{20}$`, is unique, and is not the ID, nor its hex, base64, SHA-256 or truncation, nor contains any substring of the ID of 6 digits or more.
- AC-ID-2 Given a scenario with team admins, players, comments, invitations, roster entries and deletions, then every document and API answer readable by a member, a team admin and the Admin (members, tactics, comments, roster, invitations, audit entries exposed to clients, error bodies) is serialised and searched (plain, URL-, base64- and hex-encoded) for the numeric IDs, the usernames, `t.me`, `@` handles and tg-style UIDs: zero matches.
- AC-ID-3 Given the member list and the Admin console, then each entry has exactly display name, picture and role (field whitelist).
- AC-ID-4 Given the picture shown for a member, then it is not a raw Telegram `photo_url` if that URL embeds the username (hypothesis: the widget URL form is `t.me/i/userpic/.../<username>.jpg`; verify with a synthetic payload; devops decides to store a resized copy or none).
- AC-ID-5 Given server logs and audit entries, then they carry only the opaque UID (log scan, run in staging).
- AC-ID-6 Given Telegram `first_name` is used as a default display name, then the user can change it and the changed name is what others see.
- AC-ID-7 Given the own Profile (the user's own @username, N-15), then it is readable only by that user: the same request from a member, a team admin and the Admin returns nothing of it; the numeric Telegram ID is never displayed, not even to its owner.

**Limits (one value each, section 5.0; STORY-091)**
- AC-S091-1 Given each limit (photo input 10 MB or about 24 MP, output 128x128 WebP; stickers 20 per team; squads 12; roster 30; teams per user 5), when the next item is added, then it is refused with a clear message and no data changes; the 5-team cap never consumes the invitation (N40).

---

## 6. Telegram login test plan

### 6.1 Layers

| Layer | What | Where |
|---|---|---|
| Unit | Payload verifier: key derivation `SHA-256(bot_token)`, `data_check_string` (fields except `hash`, sorted, `key=value` joined by newline), HMAC-SHA-256, constant-time compare, `auth_date` window with an injectable clock | Node, synthetic bot token |
| Independent oracle | At least one payload not made by our own signer: a documented example or a payload captured from a real login on staging (and then frozen as a fixture with the staging token that is later rotated). A self-consistent signer can hide a shared bug | unit |
| Integration (emulator) | `POST /v1/futsal/auth/telegram` -> custom token -> `signInWithCustomToken` -> rules; gate by access record or valid invitation; invitation accept | `platform` emulator suite |
| E2E (staging, non-production only) | Full app flow using a test-only login route that is absent from production builds | Playwright |
| Manual smoke (staging, real Telegram) | Real widget (and deep-link fallback if built) on desktop, Android Chrome, iOS Safari, Telegram in-app browsers | real devices, real throwaway accounts |

CI never talks to Telegram. The test bot token is synthetic; the staging bot and the production bot are separate and neither token is in the repository, logs or test output.

### 6.2 Verification cases (`AC-TG-*`, all automatable)

| ID | Scenario | Expected |
|---|---|---|
| TG-1 | Valid payload, user with an access record or a valid invitation | Session; identity `tg:<id>` |
| TG-2 | Valid payload, no access record, no invitation | HTTP 403 with code `invitation_required`, no Auth user, no access record, no document of any kind created (decided: docs/01 D2, 7a C-09, docs/04 5.1, N38); the client shows "ask a team admin for an invitation"; response time within tolerance of TG-1 |
| TG-3 | Tampered `id`, `first_name`, `last_name`, `username`, `photo_url`, `auth_date` | Rejected |
| TG-4 | Missing or empty `hash`; duplicated field; unknown extra field; wrong casing; non-numeric, 0, negative, huge ID | Rejected with one generic error |
| TG-5 | `auth_date` older than 5 minutes (at 4:59 accepted, at 5:01 rejected) | Rejected as expired |
| TG-6 | `auth_date` more than 60 s in the future | Rejected |
| TG-7 | Replay inside the window | Rejected if single-use is built (04 gives it as optional: owner/devops decide), else idempotent, never creates a second identity |
| TG-8 | Signed with another bot's token | Rejected |
| TG-9 | User without `username` | Accepted; UI never shows "@undefined" |
| TG-10 | Username changed or reassigned | Identity is the numeric ID; a new holder of an old username gets nothing |
| TG-11 | Unicode, emoji, very long `first_name` | Stored and rendered inert (section 7.8) |
| TG-12 | Profile fields come from the verified payload only, never from a client-supplied field after login | Negative test: a client write to the profile identity fields is denied |
| TG-13 | Custom token claims | Only `{telegram: true}`; roles are never in claims; adding or removing a role needs no new token |
| TG-14 | Disabled access record | Denied everywhere within 30 s (C-28), including for a Team admin |
| TG-15 | Removed from a team | Immediate denial of that team's data, other teams intact |
| TG-16 | Logout then relogin | New session; no stale user or team data |
| TG-17 | Session expiry | Protected action fails cleanly; board kept; re-login banner |
| TG-18 | Two tabs, logout in one | The other logs out on its next protected action |
| TG-19 | Rate limit on the login endpoint | Refused with a rate-limit response |
| TG-20 | The bot token | Not in any response, log, error report, bundle or repository (secret scan, grep of the built client) |
| TG-21 | Invite token accepted during first login | Account and membership created in one step; failure of either leaves nothing half-created |
| TG-22 | Login with an invite token for a team in `deleting`, revoked, used, expired | Uniform refusal; no account created |
| TG-23 | Telegram widget script | Loaded only on the login screen; the guest board stays at zero third-party requests |
| TG-24 | Guest board survives login | `AC-S041-1` on each Tier 1 browser and both Telegram in-app browsers, for popup, redirect, deep-link and invitation paths |
| TG-25 | Login cancelled, popup blocked, popup closed, widget fails to load, network drops | Clear state and a retry; the board untouched |
| TG-26 | Session persistence in the Telegram webview | The platform default is per-tab; the app decides per-app persistence (04 5.4, P13); test that the choice survives closing and reopening the web view or documents that it does not |
| TG-27 | Separate bot per environment (decision 21, N49) | A payload signed with the staging bot token is rejected by the production verifier and the reverse; staging site never calls the production API; CORS refuses the staging origin on production; four throwaway test accounts, IDs only in the repository, no tokens |

### 6.3 Devops' negative tests N1-N50 (docs/04 6.7 and 7a.9)

QA's role: these live in the `platform` repository and run there. QA reviews that each exists, that the Admin role cases use the real role mapping, and runs a black-box subset against staging before a release ("QA runs" column). Mapping:

| N | Subject | QA runs? | QA action |
|---|---|---|---|
| N1-N4 | Admin and `globalRole: admin` isolation | yes | `AC-ISO-1`, `AC-S055-*`; field whitelist for the Admin's view of team metadata (`AC-S055-2`) |
| N5-N7 | cross-team, draft privacy | yes | `AC-ISO-2/3` |
| N8 | tactic authorship, who deletes | yes | `AC-ISO-5`, `AC-S061-4`; docs/04 N8 (line 366) now has the former-member exception: re-verified |
| N9-N11 | revoked member, `deleting` team, disabled account | yes | `AC-S052-1`, `AC-DEL-1`, `TG-14`; docs/04 5.2 now states 5 s and about 30 s (C-28 closed) |
| N12-N13c | role grants, last team admin, several teams, Admin+Team admin | yes | `AC-S047`, `AC-S056`, `AC-S053`; N13 now agrees with STORY-056 (C-27 closed) |
| N14-N16 | cross-app, unknown appId, unauthenticated | review + smoke | `platform` CI; QA runs a smoke |
| N17-N20 | invitation edge cases, replay, no ID leak, token never logged (rewritten for single use) | yes | `AC-S049`, `AC-S050`, `AC-S055-5` |
| N21-N23 | Admin and players cannot read or write roster, squads, stickers; team admin cannot cross teams | yes | `AC-ISO-4` |
| N24, N30 | Storage form (object read, tokens) | no, n/a | only for the unused Storage alternative; images are inline |
| N25 | limits (size, type, inline `dataUrl` length, prefix, extra keys) | yes | inline half |
| N26-N27 | squad composition and counts, sticker count | yes | 12 squads, 20 stickers |
| N28-N29 | roster removal, team delete | yes | `AC-DEL-1/3` |
| N31 | cross-team references on save | yes | `AC-S070-3` |
| N32 | client resize: EXIF/GPS stripped | yes | `AC-S071-3` |
| N33 | roster has no login | yes | `AC-S067-3` |
| N34 | GIF with a failing face | yes | `AC-S075-4` |
| N35 | single-use invitation race | yes | `AC-S050-2`, QN2 |
| N36 | expiry boundary (6 d 23 h 59 min valid, 7 d invalid) and revoke race | yes | `AC-S049-5`, QN2 |
| N37 | neutral "not available" byte equality | yes | `AC-S049-4`, QN10 |
| N38 | login without invitation = 403 `invitation_required`, nothing created | yes | `TG-2`, `AC-S054-4` |
| N39 | who may create which invitation (team-admin invitation only by the Admin) | yes | `AC-S055-8`, `AC-S049-6`; the creator cannot accept: `AC-S055-5` |
| N40 | cap of 5 teams without consuming the invitation | yes | `AC-S050-5`, `AC-S091-1` |
| N41 | comment delete matrix | yes | `AC-S065-1`; docs/04 N41 (line 395) matches: author and team admin; tactic author no; Admin no |
| N42 | tactic scan: reference and number only | yes | `AC-S070-1`, `AC-DEL-4`, QN4 |
| N43 | ID-leak scan | yes | `AC-ID-1..6`, QN5 |
| N44 | former member | yes | `AC-S081-1/2`, `AC-S061-4`; docs/04 N44 (line 398) now includes the team-admin delete |
| N45 | last team admin refused for everyone | yes | `AC-S056-1` |
| N46 | guests make zero requests and no analytics | yes | `AC-PERF-4` (M4) |
| N47 | presets and GIF client-side (no backend request) | yes | `AC-S109-*`, `AC-S035-*`, `AC-PERF-4` |
| N48 | promotion: Admin-only promote and demote; team admin and player refused; non-member target refused; Admin who is a Player may promote himself (`selfPromotion: true`); Admin who is not a member may not; one audit record per call; an invitation of an existing member never promotes | yes | `AC-S047-3/4`, `AC-S055-9/10` |
| N49 | bot environments: a payload signed by the staging bot is rejected by a production-configured verifier and the reverse; CORS from the staging origin to the production API refused; the bot token never in logs or answers | yes | `TG-27`, `TG-20` |
| N50 | former-member tactic delete edge cases: allowed by a team admin of the same team; afterwards the neutral "not available" for everyone; roster, squads, other tactics untouched; an Admin who is also team admin deletes only through the team-admin role | yes | `AC-S061-4`, `AC-S081-1` |

New negative tests QA adds (QN):
- QN1 Admin console while Admin + Team admin of A: the console issues no content request for A.
- QN2 Single-use invite race (two users, one link); expiry at 7 days; revoke races accept.
- QN3 Invite used by an existing member does not downgrade or duplicate.
- QN4 Tactic documents scanned for names, image bytes, theme and piece-style keys.
- QN5 Member-list, team-admin and Admin responses scanned for Telegram numeric IDs, usernames and tg-style UIDs; with the opaque `u_` UID this is `AC-ID-2` (devops N43).
- QN6 Deletion fault injection (kill after batch k, repeat).
- QN7 Browser storage scan after logout, removal, team deletion.
- QN8 Open listener of a removed member: permission error purges the UI within 5 s.
- QN9 Comment permission matrix (`AC-S065-1`) with all five roles.
- QN10 Timing and body equality of "not available" responses.

### 6.4 Login policy (decided, no longer parametrised)

Login without an invitation is refused with HTTP 403 `invitation_required` and creates no account (docs/01 D2, docs/04 5.1, N38, STORY-054). The no-team state (`AC-S054-1`) exists only for former members and people who left or were removed. The login itself does NOT consume an invitation (docs/04 6.6): acceptance is a separate call, so a valid login followed by an invalid token also creates nothing. The parametrised "account for strangers" branch of v2 is deleted. Tests: TG-2, `AC-S054-*`, `AC-S050-*`, N38, N40.

---

## 7. Test strategy

### 7.1 Layers and tools (stack-agnostic; platform assumption A1 rewritten: the backend is the shared platform project)

| Layer | Scope | Tools | When |
|---|---|---|---|
| Unit | renderer, coordinates, threshold, clamping, interpolation, `timeline()`, step model (add, replace, net-zero, merge, split, undo), schema validation and migration, text rules, CIEDE2000 and contrast, image pipeline helpers, Telegram verifier, GIF frame planning | Vitest or Jest, fast-check for property tests | every commit |
| Component | board, piece, step list, Settings, popover, dialogs, states | Testing Library, Playwright component tests | every commit |
| Rules and API | isolation matrix, roles, invitations, deletion, limits, input validation | backend emulator suite and API tests in `platform` | every pull request |
| E2E | journeys in 7.2 | Playwright (Chromium, WebKit, Firefox), touch emulation | smoke on pull request, full nightly |
| Visual | court, pieces, themes, rings, GIF frames, three widths | Playwright screenshots, one pinned environment (Chromium on Linux, bundled fonts) | pull request touching UI |
| GIF | decode, time-sample, parity, size | Playwright download + Node decoder (`omggif` or similar) | pull request, perf variant nightly |
| Performance | section 9 | Lighthouse CI, Playwright traces, CPU throttling, drag-latency probe | nightly and release |
| Security | section 10 | dependency audit, secret scan, header check, ZAP baseline on staging | PR (audit, secrets), weekly |
| Accessibility | axe smoke; manual keyboard and screen reader passes | axe + Playwright | PR (smoke), release (manual) |
| Manual / exploratory / device | Tier 1 real devices, Telegram widget, usability session by the owner (no coach panel) | charters | each release |

Principles: every defect first gets a failing test; the AC ID is in the test title; each test seeds and cleans its own data; flaky tests are quarantined within 24 hours with an owner, never retried until green; unexpected `console.error`, unhandled rejection or failed request fails an e2e test; tests import numbers from the single `config` module; goldens are produced only in the pinned environment and changed only by a reviewed change labelled "visual", approved by the designer; synthetic data only.

### 7.2 Key e2e journeys

J1 guest first use (drag, reset, switch view, settings); J2 record with merged actions, review, play; J3 GIF download and verification; J4 guest builds a board, logs in (test login), saves, board intact; J5 invitation: team admin invites, new user joins in a second context; J6 draft privacy with four contexts (author, other player, team admin, Admin); J7 two-session theme isolation; J8 comments: post, delete by author, by tactic author, by team admin; J9 leave team with a linked roster entry (P3); J10 team deletion with two live members; J11 offline after first load; J12 reload mid-recording.

### 7.3 Touch drag on mobile

Emulated (CI): contexts with `hasTouch`/`isMobile`, real touch sequences (CDP touch events or pointer dispatch, not only `tap`). Assertions: piece centre equals the finger within tolerance; `scrollX`, `scrollY`, `visualViewport.scale` unchanged; no text selection or context menu. Scenarios: single drag, out of bounds, two simultaneous touches, pinch, `pointercancel`, drag starting at the board edge, long press on a piece, rapid repeated drags, rotation mid-drag, keyboard open after a label edit, Settings open during a drag attempt. Implementation expectations: pointer events with capture, `touch-action: none` on the board, `overscroll-behavior: none`, no page scroll on the board screen.
Real devices before each release: iOS Safari (rubber band, URL bar collapse during a drag, edge back-swipe within 16 px of the frame, double-tap zoom), Android Chrome (pull to refresh, gesture navigation), Telegram in-app browsers (a vertical swipe near the top can minimise the web view; drag near the top edge; Back button; popup behaviour), finger occlusion at 36 px pieces on 360 px (DS O12 lift offset decision).

### 7.4 GIF and renderer parity

One pure renderer draws board, thumbnail, playback and GIF. Tests: unit snapshot of `renderFrame` for fixed inputs (themes x views x piece styles); parity between the on-screen frame and the GIF frame at the same time; `timeline()` conformance; palette banding check per theme (yellow on wood); size and time budgets; determinism. Spike benchmark set B1-B4 (section 3) is reused as the performance fixtures.

### 7.5 Isolation, roles and deletion

Role matrix (5.6) is data-driven: one table drives rules tests, API tests and a UI smoke, so a new capability is added in one place. Deletion tests use unique synthetic markers embedded in names and photo bytes and a scanner over the emulator database export, browser storage and rendered DOM. Fault injection tests the resumable cascade.

### 7.6 Images and stickers

Generated synthetic fixtures (no real faces): JPEG with EXIF orientation and GPS, PNG with alpha, WebP, HEIC (rejected), SVG with script (rejected), animated GIF, polyglot, truncated, zero-byte, 10 MB, 10 MB + 1, 24 MP, 24 MP + 1, wrong extension. Output checks by decoding and by byte scan. Ring contrast and legibility by pixel sampling and manual review on three themes. Built-in sticker catalogue reviewed for ball-likeness by the designer.

### 7.7 Comments and abuse

Rules tests for the comment matrix; unit tests for text normalisation and link handling; rate-limit tests with an injectable clock; abuse corpus (long words, RTL override U+202E, zero-width, Zalgo, emoji, homoglyph URLs); pagination under 500 comments; deleting a tactic with many comments; moderation by team admin and tactic author; no notification content leaks private data (notifications are Later).

### 7.8 Data and input corpus (applies to labels, step title and description, tactic name, comment, display name, roster name and short name, squad name, sticker name, team name, Telegram `first_name`)

Length at 0, 1, limit, limit + 1, 10,000; scripts: ASCII, Cyrillic, Latin with diacritics, CJK, Arabic and Hebrew, mixed direction, emoji with skin tone and ZWJ, flags, combining marks, zero-width space and joiner, RTL override, null byte, tab, newline, leading/trailing spaces, NFC vs NFD; injection: tags, attribute breakouts, `javascript:` and `data:` URLs, SVG payloads, template markers, formula prefixes, JSON fragments. Contexts: DOM text, SVG text in the board, GIF text, attributes (`title`, `aria-label`), document title, exported file name (sanitised, no path separators, no personal data), error messages. Counting is by grapheme cluster. Saved text is not silently altered unless specified.

### 7.9 Usability session (M2, M3; decision 21)

Only one coach is available: the owner is the participant, on the Tier-1 iPhone 17 Pro and the 10.5-inch iPad (and the Telegram in-app browser once login exists). Task list: move, record, add simultaneous actions, stop, play, download GIF; from phase 2 also join by invitation, save, share, comment. Metric: the owner completes "move, record, stop, play, download GIF" unaided, times himself from Stop to the downloaded GIF (target at most 60 s, excluding first-ever login), and writes his feedback. QA records device, browser, language and the owner's notes in the task. This is a single-user check, not a statistical result: M2 and M3 are reported as "met / not met by one session", and the 4-of-5 criterion of v2 is dropped. Any further coach is a bonus. No recordings of real minors' data.

---

## 8. Device and browser matrix

| Tier | Environment | Input | Method |
|---|---|---|---|
| 1 | Chrome latest, Windows or macOS | mouse, keyboard | automated + manual smoke |
| 1 | Safari latest, macOS | mouse, trackpad | automated (WebKit) + manual smoke |
| 1 | Firefox latest, desktop | mouse | automated |
| 1 | Chrome Android, mid-range reference phone | touch | real device + emulation |
| 1 | **iPhone 17 Pro, Safari** (decision 21; about 402x874 CSS px, to be confirmed on the device), plus a 375x667 viewport in emulation for the small-phone floor | touch | real device (capability probe `AC-CAP-1` first) |
| 1 | **Telegram in-app browser, iOS and Android** (join by invitation, login, board, GIF download) | touch | real device |
| 1 | **iPad, ONE 10.5-inch (iPad Pro 10.5 / Air 3 class, older), Safari** (decision 21): portrait about 834x1112, landscape 1112x834, Split View and Slide Over to 320 px; finger and Apple Pencil. Capability probe `AC-CAP-1` first (WebP encode, Pointer Events, Worker, OffscreenCanvas, share/download, storage, memory); I believe this device class tops out at an older iPadOS, to be read from the device | touch, pen | real device (STORY-115..122, `AC-S115..S122`) |
| 2 | Edge, Samsung Internet, Firefox Android | mouse/touch | automated where cheap / manual smoke |
| Policy | latest two major versions of Tier 1 browsers; feature detection with a clear unsupported-browser message (Pointer Events, Web Workers, `OffscreenCanvas`, WebP encode) | | |

Viewports: 320x568 (floor), 360x640 (project minimum), 375x667, 390x844, 412x915, landscape 667x375, 844x390, 915x412, tablet and iPad 768x1024, 820x1180, 834x1194, 1024x768, 1180x820, Split View widths 320, 375, 438, 507, 678, desktop 1280x720, 1440x900, 1920x1080. Half-court shapes tested at five aspect ratios including those that hit the 2.2:1 cap.
Other dimensions: languages (English default; RU and UK in P2; pseudo-locale +40%); themes (Wood, White with lines, Blue) x views (Full, Half) x piece styles (Discs P1; Photos, Stickers P3); roles (section 5.6); network (Fast 4G, Slow 3G first load, offline after first load); accessibility modes (reduced motion, 200% text zoom, high-contrast smoke, OS dark mode with light chrome).
The Android reference mid-range phone is not named yet (O-1); the iPhone 17 Pro and the 10.5-inch iPad are decided. Until the Android phone is named: Chromium at 4x CPU throttling plus Fast 4G is the CI proxy; real-device numbers are mandatory before release. Because the iPad is the older device, its numbers are the worst case for the GIF budgets.

---

## 9. Performance budgets (QA proposals unless marked)

| ID | Metric | Budget |
|---|---|---|
| AC-PERF-1 (M1, docs/01) | Drag-ready, first pointer-down moves a piece | desktop <= 1.5 s; reference phone, Fast 4G <= 2.5 s (p75); no blocking dialog |
| AC-PERF-2 | LCP / TBT / CLS | <= 2.5 s / <= 200 ms / <= 0.1; the court does not shift after load |
| AC-PERF-3 | Initial JavaScript, compressed | <= 200 KB, excluding the GIF encoder, image pipeline and Telegram widget, which load lazily |
| AC-PERF-4 (M4) | Guest board: requests to any non-static origin (auth, database, storage, analytics, fonts, widget) | **0**; offline after first load: drag, reset, switch, record, merge, play and GIF all work. Measured with request interception and `setOffline(true)` |
| AC-PERF-5 | Drag input-to-paint, 11 pieces | desktop median <= 16 ms, p95 <= 32 ms; phone median <= 33 ms, p95 <= 50 ms |
| AC-PERF-6 | Frame rate while dragging | >= 55 fps desktop, >= 45 fps phone |
| AC-PERF-7 | Interaction to next paint on Record, Stop, Play, Reset, Settings open, theme switch, merge, split, Undo | <= 200 ms (Settings open and theme switch <= 100 ms) |
| AC-PERF-8 | 100 steps, 11-action steps | list scroll, add, merge, split, undo stay under 200 ms |
| AC-PERF-9 | Playback | >= 30 fps on the reference phone with 11 pieces moving; drift at most one frame over the whole tactic |
| AC-PERF-10 | Memory | no growth above 50 MB after 5 min of dragging and 10 record-play-reset cycles; GIF peak <= 300 MB on the phone |
| AC-PERF-11 | GIF (benchmark B1, 30 steps, single actions, Wood) | desktop <= 5 s; reference phone <= 20 s, hard timeout 60 s; file <= 3 MB target, 8 MB hard cap; no main-thread task over 100 ms |
| AC-PERF-12 | GIF (B2, 30 steps, 11 moving pieces, Blue; B3 Half) | same limits as B1; if not met, the spike reports the fallback (smaller size, fewer fps, shorter limit, server render) |
| AC-PERF-13 (P3) | GIF with 10 photos (B4) | within B1 limits or automatic flat-disc fallback; 30 roster photos do not delay drag-ready (photos fade in) |
| AC-PERF-14 (P2) | Backend latency | save of a 30-step tactic <= 1.5 s; open <= 1.5 s; login completion <= 2 s p95; library first page <= 1 s |
| AC-PERF-15 | Backend reads per session start (roster, squads, stickers, team, member docs) | <= 100 documents (04 estimates about 45); cost alarm configured |
| AC-PERF-17 (iPad) | GIF B2 on the Tier-1 iPad (and once on the iPhone 17 Pro) | 10 of 10 exports complete without a reload; time within the AC-PERF-11 limit, or the spike reports the fallback (STORY-119) |
| AC-PERF-18 | Presets and Reset | apply or Reset to paint <= 100 ms; zero backend requests (N47) |
| AC-PERF-16 | Tactic document size | <= 100 KB for 100 steps, enforced server-side |

Enforcement: Lighthouse CI thresholds and a Playwright performance test nightly; a regression of more than 20% against the stored baseline fails the build for the budget metrics; reference phone values go into the release checklist.
Note on analytics vs M4 (C-05, C-06): any analytics call from the guest board makes AC-PERF-4 fail. QA's position: AC-PERF-4 stays strict; analytics, if approved, are logged-in-only and first-party.

---

## 10. Security and privacy checklist (updated)

**Identity and sessions**
- [ ] Telegram payload verified on the server per the documented algorithm; freshness window and skew; replay policy decided and tested (`TG-5..7`).
- [ ] Bot token only in Secret Manager; separate staging and production bots with separate domains; no token in repository, bundle, logs, error reports or test output; secret scan on every pull request; rotation without code change.
- [ ] UID is `tg:<numeric id>`; username is display only; roles never in claims.
- [ ] Per-app session persistence decided (webview); logout clears local team data (`AC-S042-3`); Firestore offline persistence disabled or cleared.
- [ ] No open redirect after login; return URL validated; no login CSRF if a redirect flow is used; the invitation token survives login without being logged.
- [ ] Rate limits on login, invitation create/accept, comments, uploads.

**Authorisation and isolation**
- [ ] Deny by default; every collection and path has explicit rules and tests (`AC-ISO-*`); the UI is never the boundary.
- [ ] Admin carries no data rights; futsal rules never call the generic `allowed()` or read `globalRole`; Admin + role combinations tested (`AC-S055-*`).
- [ ] Drafts unreachable through list, query, search, count, thumbnail, GIF, link, cache.
- [ ] Immutable fields enforced; ownership and roles not client-writable.
- [ ] Uniform "not available" responses; random unguessable IDs; no collection-group rules.
- [ ] The Admin self-assignment loophole (04 P3) is recorded, audited and visible on the team (owner decision O-6).
- [ ] Hard delete is complete, resumable and tested (`AC-DEL-*`); backup retention stated (OQ-D3).

**Content and input**
- [ ] All user text is escaped on output; no `innerHTML` with user data; lint rule; CSP set (no unsafe-inline scripts if possible; Telegram widget origin explicit); `nosniff`, `Referrer-Policy`, frame protection, HSTS.
- [ ] Images: type by content, not by extension; size, dimension and key allow-list enforced by the backend; client re-encode strips EXIF/GPS; no SVG; never rendered through `innerHTML` or SVG (only `createImageBitmap`/canvas or image element from a data URL of the allowed prefix).
- [ ] Hostile client case documented (04 S2): a raw file within limits can be written by a malicious team admin; accepted for MVP, the real defence is "decode through the browser, never execute".
- [ ] External links from user content use `rel="noopener noreferrer"`.

**Privacy and legal**
- [ ] Data inventory: Telegram ID, name, username, picture URL, roster names and photos (possibly minors), tactics, comments, IP in logs.
- [ ] Privacy notice (member lists seen by the Admin, roster and photos, team admin consent, immediate removal, backups, exported GIFs) and terms; legal check (OQ-9) done or accepted in writing before phase 3 ships; consent checkbox and wording equal docs/01 6c.
- [ ] Photos are not cached beyond the session; no public URL; not shown to guests, other teams or the Admin.
- [ ] Logs and error reports hold no tokens and no roster or tactic content.
- [ ] No tracking cookies; no consent banner blocks the board.

**Cost, supply chain, operations**
- [ ] Budget and quota alerts; per-team limits enforced server-side; roster reads cached for the session.
- [ ] Dependency audit, lockfile, licence check for the GIF encoder and crop library.
- [ ] Backup/restore drill proves deleted data is not resurrected by the documented procedure.
- [ ] Rollback rehearsed for hosting, rules and API (shared platform: additive rules, flag off by default, backup ruleset).
- [ ] Cross-app negative tests keep the family tools closed to `tg:` identities.

---

## 11. Release-readiness checklist

**Scope and decisions**
- [ ] Contradictions C-01 to C-32 resolved in docs/01, docs/02, docs/04 and the backlog.
- [ ] Section 13 owner questions answered or defaults accepted in writing.
- [ ] Reference phone named; staging bot and four throwaway accounts exist.

**Automated**
- [ ] Unit, component, rules, e2e, visual, GIF suites green on the release commit; no quarantined Tier 1 journey.
- [ ] Every shipped story has `AC-S<nnn>-n` tests; every fixed defect has a regression test.
- [ ] Isolation suite (`AC-ISO-*`) and deletion suite (`AC-DEL-*`) green, including fault injection and the mutation check.
- [ ] Telegram verifier suite (`TG-*`) green; invitation suite green.
- [ ] Renderer parity and GIF time-based tests green for three themes and two views.
- [ ] No unexpected console errors.

**Manual and devices**
- [ ] Tier 1 real-device pass recorded (device, OS, browser version, result).
- [ ] Telegram in-app browsers (iOS, Android): join by invitation, login, board, drag near top edge, GIF download.
- [ ] Touch checks: no scroll or zoom during drag, rotation, edge gestures, URL bar collapse.
- [ ] Telegram widget smoke on staging with real accounts: invited, not invited, no username, removed.
- [ ] Language review by speakers (P2 languages); pseudo-locale pass.
- [ ] Accessibility pass (keyboard, VoiceOver, TalkBack) on the board and the main team screens.
- [ ] Usability session (M2, M3) done by the owner (decision 21; one session).
- [ ] Exploratory session with findings triaged.

**Performance**
- [ ] Section 9 budgets met on the reference phone and desktop; numbers recorded; the GIF spike decision recorded.

**Security and privacy**
- [ ] Section 10 complete; exceptions approved in writing.
- [ ] Privacy notice and terms published; legal check (OQ-9) recorded before phase 3; backup retention stated (OQ-D3).

**Operations**
- [ ] Production separated from staging (project, bot, domain, test accounts).
- [ ] The first Admin procedure documented, with the last-Admin guard before production (R22).
- [ ] Budget and quota alerts on; error monitoring on without personal data.
- [ ] CI gate runs the same suite as this checklist; rollback rehearsed; non-destructive post-deploy smoke defined and run on staging.

**Sign-off**
- [ ] No open blocker or critical defect; known limitations listed in the release notes.
- [ ] QA, PM acceptance, designer (visuals, goldens), devops (deployment, rules), owner.

Severity: **Blocker** = data loss, a privacy leak (any cross-team, draft or Admin exposure, any residual personal data after deletion), login impossible for invited users, board unusable. **Critical** = a core flow broken on a Tier 1 environment (record, play, GIF, save, join). **Major** = wrong feature with a workaround, or Tier 2 failure. **Minor** = cosmetic.

---

## 12. Phase-by-phase test plan and the prototype

### 12.1 Plan

| | Phase 1 (board, recording, themes, GIF) | Phase 2 (login, teams, roles, library, comments) | Phase 3 (roster, squads, photos, stickers) |
|---|---|---|---|
| Stories | 094, 001-011, 013-017, 019, 021-038, 084 (board baseline), 085, 087-089, 109-112, 115-120, 122 | 040-043, 045-056, 057-061, 064-065, 079-082, 086, 090-093, 096-097, 100, 101-102, 123 | 067-076, 080-083 |
| Gates | none (PP-4, OQ-11 only for remote repo and credit text) | PP-1, PP-3, PP-6, OQ-11, PP-4/5, OQ-D3 | OQ-9, OQ-D3 |
| Entry (QA) | `config` module, pure renderer, test hooks, fixtures (STORY-094) | Emulator suite, staging bot, synthetic bot token, test accounts, role matrix as data | Phase 2 isolation suite green; image fixtures; privacy notice text; devops backup statement |
| Test focus | two thresholds and bounds, presets before the first step, iPad and Pencil, Safari storage, per-view state, merged actions and undo (property test), parity, GIF spike and time-based verification, themes goldens, touch on real devices, M1/M4, offline | Telegram verifier and flows, invitations, Admin blindness, drafts, deletion cascade, comments matrix, board survives login, Telegram webview | image pipeline, immediate deletion with marker scans, storage scan, ring contrast, GIF with photos, consent, minors' data handling |
| Exit | AC of the listed stories green, section 9 budgets met or fallback decided, Tier 1 smoke, usability session by the owner | `AC-ISO-*`, `TG-*`, `AC-DEL-1` green; no blocker; manual webview pass | `AC-DEL-2..5` green; legal gate recorded; backups statement; GIF budgets with photos |
| Releasable to the owner's test team | yes | yes | yes, behind the gates |
| Phase v1 (not tested in MVP) | STORY-099 analytics, 098, 104-106, 113, 114, 121 | | |
| Never cut (docs/01) | multi-action model, per-view layouts | isolation, Admin blindness, team deletion cascade | immediate removal of a person's data |

Cut-order effect on QA: cutting J9 (uploaded stickers) removes `AC-S074-*`; cutting J7 removes `AC-S075-*` and the GIF-with-photos budgets; cutting F3 comments removes `AC-S064/065` and the comment matrix; hand-run team CRUD removes `AC-S046/047/048` UI tests but keeps the rules and API tests.

### 12.2 What is testable against the prototype today (and what I did and did not execute)

**Executed: nothing.** I did not run the prototype, any script, or a browser. Every design-side check in this document (section 4.1, 4.2) is a static reading of docs/02 (15:28) and of the prototype source (`docs/design-prototype.html`, 15:23, 216 KB, single file, no backend, no `data-testid`). The designer mentions its own `/tmp` scripts t23-t27; I did not run or read them and do not rely on them.

**Checked in the prototype source (static):** the 100-step cap returns the piece with a message (lines 872-874) and the warnings at 80 and 40 steps (882-883); no Shift-on-drop (`shiftKey` only in the arrow-key step, line 1029); ball colour derived, text "automatic, cannot be changed" (`ensureBall`, lines 1069-1077, 1110); the move threshold `max(12, 0.015 x drawn width)` (line 829); GIF `GIF_W=640`, strip 58 px, credit constant (line 1573), `GIF_MAX=60`, `gifOver()`, disabled GIF button and warning (lines 1307, 1563-1571, 1641); `totalTime()` = 0.5 + 1.5 n (line 1342); the last-team-admin guards (lines 1953, 2050-2064); former-member delete for a team admin only, no edit (line 1738); self-promotion dialog (lines 2003-2023) with the prototype-only demo role tick (N-20); own-profile `@ivan_example (read only)` (line 1868); Positions button disabled with "Presets can only be used before the first step" (line 911); WebP encode with JPEG fallback by checking the data URL prefix (line 2263); `HALF_MINI sx:2` (line 1522); the "Theme (prototype only)" strip (lines 382-383). **Not verified (needs a run):** the side-menu breakpoints (rail 1024+, drawer, bottom sheet), the court size at 1100 px with the rail open, preset court switching and its Undo, the actual GIF output and size, and every visual or interaction claim.

Useful once a run is possible, as design-conformance smoke (Playwright, role/label/text selectors; results go to the designer, not to the developer as defects):
- two thresholds and "Move too short" (`AC-S003-3/10`); the 100-step cap return (`AC-S029-1`); Reset rules (`AC-S008-*`);
- Positions side menu at the viewports of `AC-S109-7`, preset apply, Undo, mirror, the disabled state after the first step (`AC-S109/S111/S112`);
- GIF length indicator and the 39/40-step boundary (`AC-S035-11`), the GIF dimensions 640x378;
- role gating of comment delete and former-member delete, last team admin, self-promotion notice (as design references only);
- ball Ball-check strip across themes (`AC-S010-*`, a second opinion; QA writes its own CIEDE2000 oracle).

Not testable from the prototype: real roles and permissions (a demo role switcher without enforcement), Telegram, invitations, isolation, deletion, opaque UID, persistence beyond the theme, real GIF performance, offline, iPad hardware behaviour (Pencil, safe areas, Split View).

Recommended: a one-day prototype conformance smoke on the final prototype, run once Playwright exists, and the first golden-image candidate set (not approved baselines).

---

## 13. Open questions for the owner (minimal)

Decision 21 answered the earlier list (devices, test bot and accounts, usability by the owner, consent record, Admin self-promotion, abuse reports, GIF over 60 s, rejoining member, preset drawings). What is left is information, not a decision:

| # | Request | Recommended default |
|---|---|---|
| O-1 | Name the Android reference mid-range phone (or approve using Chromium throttling as the proxy until one exists) | An Android with about 4 GB RAM and a mid-tier CPU of the last 3-4 years; until then CI throttling |
| O-2 | Hand QA the iPhone 17 Pro and the 10.5-inch iPad for phase 1, and the four throwaway Telegram accounts (invited player, second player, not invited, no username) for phase 2 | Yes |
| O-3 | Time slot for the owner's own usability session (M2, M3) before the phase 1 release | Yes |

Items for other roles, not for the owner: PM: N-01 and N-03 (two stale sentences), N-16 (audit visibility wording), BD-07, BD-18, BD-20, BD-24, BD-25. Designer: N-17, N-18 cleanup. Devops: login and invitation rate numbers for STORY-092 (BD-20); how the member picture is produced from Telegram `photo_url` (`AC-ID-4`); the own-profile self-only read. QA: the capability probe `AC-CAP-1` (N-19).

**Platform gates: not QA's to decide** (docs/01 and the backlog gate table; QA only needs the outcome to plan): PP-1 (use of the platform project), product name OQ-11 (credit-line text, repository, domain), PP-4 (repository account), PP-5 (deploy), PP-3 (platform Firebase changes), PP-6, OQ-D3 (backup and point-in-time-recovery check against "immediate deletion"; release of EPIC-009 is blocked until done), OQ-9 (legal check before photos of players). PP-2 stays formally open in docs/01.

---

## 14. Final verdict (v4)

No other file was edited by QA. **Contradictions C-01..C-32: 32 closed, 0 open, 0 pending.** Findings N-01..N-15: 13 closed, 2 minor open (N-01, N-03). New: N-16..N-20 (audit visibility wording, stale DS sentences, DS arithmetic and Share wording, Safari WebP risk, prototype demo-role simplification). Backlog defects: 19 of 22 fixed; BD-07, BD-18 and BD-20 not (fully) fixed; BD-23..BD-25 new.

**Remaining blockers for starting development: none.**

| Phase | Can start? | Conditions (not blockers) |
|---|---|---|
| Phase 1 (board, recording, themes, GIF, presets, iPad) | Yes, now: STORY-094, 001-003 | Run `AC-CAP-1` on the iPad and iPhone before the first iPad-specific work and before the GIF worker design is fixed (N-19); name the Android reference phone (O-1); BD-07/BD-18 wording fixes are cosmetic |
| Phase 2 (login, teams, roles, library, comments) | After the platform gates PP-1 and PP-3 (not QA's to decide) | docs/04 states the login and invitation rate limits (BD-20); own-profile self-only read and member picture source decided (`AC-ID-4`); N-16 wording; STORY-123 before any member list is built |
| Phase 3 (roster, squads, photos, stickers) | After OQ-9 (legal) and OQ-D3 (backup check) | The image path (WebP or JPEG) is known from `AC-CAP-1`; consent record per `AC-S071-5`; Phase 2 isolation suite green |
| v1 | n/a | STORY-099 analytics (first-party, logged-in only), 038, 104-106, 113, 114, 121 are not tested in the MVP |

Final owner list: O-1, O-2, O-3 (section 13). Open platform gates, listed separately: PP-1, OQ-11, PP-4, PP-5, PP-3, PP-6, OQ-D3, OQ-9.

---

## Phase 2 QA pass (22.12.2026)

Scope: STORY-040..065 (login, teams, roles, invitations, library, comments, Admin blindness, delete cascade, self-promotion audit) on branch `feat/phase-2-foundation`, against the fake backend (the real handlers over `MemoryStore`, `VITE_PHASE2=fake` build) and the Firestore emulator for rules (`demo-futsal`). No platform repository, no live Firebase, no deploy. Environment: macOS, Playwright Chromium and WebKit (emulation, not real devices), phone 360 px and iPad 820 px widths, reduced motion, offline toggle. Real Telegram, real devices, the Telegram in-app browsers and the real platform were NOT tested.

**What was run (final, on the committed tests).** `npm run check` green (59 test files, 752 tests, 2 expected failures that are the open API defects). `PW_PORT=4451 npm run test:e2e` (phase 1, includes the guest zero-request guard) 640 passed, 3 skipped, 0 failed (run alone: the first run overlapped other suites and timed out 28 tests, so overlapping runs were discarded); `PW_PORT2=4452 npm run test:e2e:p2` 190 passed, 12 skipped (the six open-defect tests on two browsers), 0 failed (156 passed before this pass); `npm run test:emu` 144 tests in 7 files green. (The previews were served from separate build folders under `/tmp` because another process held the Vite preview lock for this project.)

**Mapping.** Every AC and N-test of phase 2 maps to at least one test, either under its own id or through the API suites of `docs/08` section 12 (`tests/backend/api/*.suite.ts` over `MemoryStore` and, in the emulator run, `FirestoreStore`; `tests/rules/*` for the client side; `tests/e2e-p2/*` for the screens). The AC ids with no id in any test title before this pass were checked one by one: N1-N20, N35-N50 and AC-ISO-1..6 are covered under their N-number in those suites; AC-ID-1/2/4/6 by `tests/backend/identity.test.ts`; AC-S049-5 and AC-S050-2/3/6 by `invites.test.ts` and `invitations.suite.ts` (N35, N36, N18, N9). Gaps closed by this pass (titles carry the AC ids):

| AC | New test |
|---|---|
| AC-S060-2 | `qa-gaps.spec.ts`: one identical "not found" page for a nonexistent, deleted, over-long and malformed id, another person's draft, another team's tactic and the Admin; a logged-out person gets the login only |
| AC-S053-2 | `qa-gaps.spec.ts`: the other own team's tactic opens; a team the person is not in is "not found" (the context switch is defect QA-D1) |
| AC-S064-6 | `qa-gaps.spec.ts`: a 200-comment thread (the cap; docs/03 says 500, the cap is 200, see below) shows 50, folds the rest, the 201st is refused |
| AC-S042-2 | `qa-gaps.spec.ts`: a token the server no longer accepts ends in the login screen with the board kept |
| AC-S052-4, AC-S081-2 | `qa-gaps.spec.ts`: a leaver's draft is gone, the shared tactic is "Former member" and is not given back after a new invitation |
| AC-DEL-1 | `qaPhase2.test.ts`: 600 tactics and 1200 comments removed in default batches, nothing left, index and mirrors clean |
| AC-S049-7, AC-S054-4 | `qaPhase2.test.ts`: link creation rate limit; 100 logins without an invitation leave the store byte-identical |
| AC-S055-2, AC-ID-3, AC-ID-7 | `qaPhase2.test.ts`: the Admin's view of a team is the field whitelist, no content counts; no username or Telegram id to anyone |
| AC-S055-6, AC-S047-2, AC-ISO-1 | `qaPhase2.test.ts` and `qa-exploratory.spec.ts`: a second Admin appointed through a link; two roles in one account (team admin of A, player of B) |
| Exploratory | `qa-exploratory.spec.ts`: 40-character, 60-character, 500-character, right-to-left, emoji and markup text at 360 px and 820 px (no overflow, no target under 44 px, comments are bidi islands); control, bidi-override and zero-width text refused; rapid double presses; Back/Forward and Back after logout; reload mid-flow; reduced motion; offline; keyboard only |

**Mutation check (AC-ISO-7).** 13 guards were broken one at a time and each was restored with `git checkout` (production code is unchanged): draft filter of the tactic list, last-team-admin guard, comment delete by the tactic author, Admin reads shared tactics, draft comments, team-admin link by any team admin, cap of 5 teams consuming the link, delete cascade leaving the invitation index, "Remove" shown to players, Admin shown tactic pages, and two `firestore.rules` weakenings (draft read, Admin tactic read). All 13 were caught (API suites, `permissions.test.ts`, e2e-p2, and the emulator matrix, N1, N3, N7, N10 tests). No vacuous test was found among those; the unit suites assert both the allow and the deny side.

**Not testable here, or not built (known, stated in the backlog; not new defects).** AC-S042-4 and TG-18 (logout in another tab, platform token), the expiry banner of AC-S042-2, AC-S043-2 (account deletion, STORY-080), AC-S045 (first Admin is a hand step), AC-S048-2 live view, AC-S052-2 roster list in the leave dialog and "also delete my shared tactics", AC-S055-7 and -11 (privacy notice, STORY-079), AC-S061-6 (QA-D4), AC-S050-7 and AC-S041-1 on real Telegram in-app browsers, TG-24..27. A second person acting at the same moment is not possible in the fake (the world lives in one tab's `sessionStorage`), so "removed while on a page" and "two tabs editing" (AC-S061-5, UI) are covered only through the emulator (`live.emu.test.ts`, N9) and the API (`version` conflict), not as a browser test. Differences from the QA proposals, not defects: comments are limited to 20 a minute (docs/03 proposes 5 a minute and 30 an hour) and 200 per tactic (docs/03 AC-S064-6 says 500); the comment field also refuses U+200F (right-to-left mark), which the sanitiser treats as a bidi control.

**Defects found** (severity per section 11; each has a failing test kept as `test.fixme` in `tests/e2e-p2/qa-open-defects.spec.ts` or `it.fails` in `tests/backend/qaOpenDefects.test.ts`; nothing is quarantined, nothing was fixed in production code):

| Id | Severity | AC | What | Reproduction |
|---|---|---|---|---|
| QA-D1 | Major | AC-S053-2 | Opening a tactic of another own team by its link does not switch the active team: the chip still names the old team, so "Team tactics" and Save act on the wrong one (workaround: switch by hand) | Gus (Owls and Falcons), active Owls, open a Falcons tactic address: chip stays Owls |
| QA-D7 | Major | AC-DEL-2, decision 14 | A team admin who leaves keeps his pending invitations: the link is still listed and a newcomer can still log in and join with it | Promote a second coach, he creates a link and leaves, a new person uses the link: joins |
| QA-D5 | Major | AC-S052-4 | The Leave dialog does not say that the leaver's drafts are deleted at once and irreversibly (server does it) | Save a draft as a player, open Leave: text names only lost access |
| QA-D2 | Minor | spirit of AC-S115-3 | A 40-character team name without spaces overflows horizontally at 360 px on the join page (274 px, Chromium and WebKit) and on the Teams page and Profile (298 px, WebKit) | Admin creates a team named 40 W, a stranger opens its link |
| QA-D3 | Minor | AC-S046-1 | Pressing Create team twice quickly makes one team but shows "A team with this name already exists." after the success | double click on Create team |
| QA-D8 | Minor | AC-S057-4 spirit | Pressing Create link twice quickly can make two pending links (about 1 run in 4 in WebKit under load) | double click on Create link |
| QA-D4 | Minor | AC-S061-6 | Escape in the edit dialog drops changed text with no warning (known: backlog STORY-061) | change the name, press Escape |
| QA-D6 | Minor | AC-S064-4 | The same comment sent twice in a row is stored twice; docs/03 says duplicates are throttled | two identical comments |

No Blocker or Critical defect: no cross-team, draft or Admin exposure, no Telegram id or opaque id leak, and no cascade residue was found; the guest board makes no backend request (phase 1 suite, AC-PERF-4). Counts of this pass: 17 new passing UI tests (34 runs on two browsers), 7 new passing API tests, 6 open-defect UI tests (12 skipped runs) and 2 open-defect API tests (expected failures).

**Status after the fixes (developer, 22.12.2026).** All eight defects were handled the same day; the failing tests were turned into regression tests (`tests/e2e-p2/qa-open-defects.spec.ts`, `tests/backend/qaOpenDefects.test.ts`).

| Id | Status | How |
|---|---|---|
| QA-D1 | Fixed | The tactic page makes the team of the tactic found the active one (chip, Team tactics and Save follow); a team the person is not in is still "not found" |
| QA-D7 | Fixed (backend) | Leaving or being removed revokes the person's pending invitations in the same transaction (`revokeMembership`): the link is unavailable, its index entry is gone, it is not listed |
| QA-D5 | Fixed | The Leave dialog says the drafts are deleted immediately and permanently and shared tactics stay as "Former member" (a team admin also reads that the links he made stop working); the Remove dialog says the same about the removed person |
| QA-D2 | Fixed | `overflow-wrap: anywhere` and `min-width: 0` on pages, cards, list items and dialogs; no horizontal scroll at 360 px on Join, Teams, Profile (Chromium and WebKit) |
| QA-D3 | Fixed | The Create team form ignores a second submit while the first is in flight (a ref, not only state) |
| QA-D8 | Fixed | Create link and Revoke ignore a second press while one is in flight |
| QA-D4 | Fixed | Escape, a press outside and Cancel in the edit dialog ask "Discard your changes?" (Keep editing / Discard changes) when anything changed; nothing changed closes at once |
| QA-D6 | Decided, not fixed on the server | The comment form already ignores a second press (in flight) and clears the field on success, so a double press stores one comment (new e2e test). The server does not dedupe: two identical sentences sent as two requests are both stored; the API test `QA-D6` pins that and the reason. To confirm with the owner (rules.md, 22.12.2026 decisions) |

Design review of the same day (screenshots, designer): all 8 findings and the minors were done, see `sdlc/rules.md`, "Developer decisions, phase 2 QA and design fixes". New tests: `tests/e2e-p2/qa-design.spec.ts` (header at 360 px, bottom sheet, invitation page for a guest, test marks, no-access page, order of members), the off-build test now also forbids the "Test build" tag.

