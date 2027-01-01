# Work history

One line per completed task: date, ID, what was done (up to 100 characters). New lines go on top. Details are in commits and `backlog.md`. No personal data here.

| Date | Task | What was done |
|---|---|---|
| 25.12.2026 | Product name | Renamed to "Futsal Tactics" in docs, title, i18n and GIF credit (chore/product-name) |
| 25.12.2026 | Gates | Owner answers recorded: OQ-9 not blocking (18+), OQ-11 name, OQ-D3 numbers, PP-5 open, phase 4 paused |
| 21.12.2026 | STORY-109, 112 | Positions menu: left rail, drawer and sheet, apply with Undo snackbar, Left/Right mirror |
| 21.12.2026 | STORY-111 | Presets only before the first step, first frame of a recording, identity kept |
| 21.12.2026 | STORY-110 | Six preset layouts as pure data (integer cm), bounds and spacing tests |
| 21.12.2026 | STORY-027 | Fixed WebKit flake in AC-S027-2: board fractions instead of pixels, frame-based settle |
| 21.12.2026 | STORY-027, 034 | Review 2 leftovers: linear log replay, GIF worker startup timeout, coarse announcements, config constants |
| 21.12.2026 | STORY-088 | Offline after first load: generated service worker, version.json, update bar (desktop emulation) |
| 21.12.2026 | STORY-034..037 | GIF: LZW, delta encoder, Canvas painter, Worker, dialog, 60 s guard (desktop numbers, on review) |
| 21.12.2026 | STORY-011, 022..033 | Guest persistence, recording model, steps, undo, caps, timeline and playback (branch, on review) |
| 21.12.2026 | STORY-001..003 | Full court, 11 pieces, drag with two thresholds, themes, Settings shell (branch, on review) |
| 21.12.2026 | STORY-094 | Scaffold: React 18, TS strict, Vite, lint boundaries, Vitest, Playwright, commands |
| 21.12.2026 | stack | Owner chose React 18 over Preact; manual deploy approved as a rule; docs and rules updated |
| 21.12.2026 | docs | AGENTS.md, project profile, decision log (rules.md) and deploy notes filled in |
| 21.12.2026 | ci | Kit workflow template removed (no Actions before 2027-01-01); two failed runs remain in history |
| 21.12.2026 | repo | Public repo futsal-tactics created, kit submodule connected, initial planning commit pushed |
| 21.12.2026 | deploy | Static preview (landing, prototype, device probe) on a Firebase preview channel, expires 28.12.2026 |
| 21.12.2026 | planning | PM, design, QA, platform and stack docs; backlog of 17 epics; prototype; sprint plan |
2026-12-21 STORY-027..034 review 2 fixes: coalesced text ops, undo drops stale text, split cap, focus return
2026-12-21 STORY-033, 022 reduced-motion step mode, step count in confirm dialogs, PM decisions recorded
2026-12-21 STORY-006 Half court switch, schematic marker, true-circle spots, Half GIF verified
2026-12-21 STORY-007 Per-view layouts, first entry into Half with Undo toast, generic undo offer
2026-12-21 STORY-008 Reset per view with confirm for steps, 8 s Undo, disabled while recording and playback
2026-12-21 STORY-009 Piece labels: number and name editor, Labels setting, goalkeeper role move, persisted look
2026-12-21 STORY-010 Derived ball colour (CIEDE2000, exhaustive 990-combination test), Settings ball line and Ball check
2026-12-21 STORY-014 Side and goalkeeper colour palette in Settings, blocking, colour-blind and contrast advice
2026-12-21 STORY-021 Colour lock while recording with hint and toast; GIF verified with chosen colours
2026-12-21 STORY-013, 019 Settings as right panel or bottom sheet, piece style Discs only, focus returns to the gear
2026-12-21 STORY-030, 033 Keep recording / Discard confirm, restore after leaving; playback caption with title and description
2026-12-21 STORY-004 Arrow-key moves 1.25%/5% of the court width, one action per press run, live announcement
2026-12-21 STORY-005 Tools in the header row, court fills the area, phone landscape rail, resize frozen while a pointer is down
2026-12-21 STORY-115, 133 Tablet layouts and rotation, Split View widths, phone step bottom sheet (emulation only)
2026-12-21 STORY-116 Finger and Pencil drag: same pointer path, Pencil threshold 6 px, lift offset hook, palm ignored
2026-12-21 STORY-117 44 px targets scan, hover-only styles guarded, safe-area variables on every fixed surface
2026-12-21 STORY-118 visualViewport keyboard inset, sheets above the keyboard, Enter and Esc in step fields
2026-12-21 STORY-120 Quota error told apart from blocked storage, one warning, device note in Settings
2026-12-21 STORY-084 Accessibility baseline: keyboard flow, names audit, step announcements, contrast tests, focus return fixed
2026-12-21 STORY-085 i18n lint test over src (TypeScript AST), ICU argument check, unused keys removed, +40% text check
2026-12-21 STORY-087 Perf budgets as tests: drag-ready desktop/phone profile, CLS fixed, TBT, per-move cost, 100-step ops
2026-12-21 STORY-101, 102 Shell with named nav and guest rules, loading/empty/error/offline states (phase 1 scope)
2026-12-21 STORY-017 e2e proof: two viewers see one board in two themes, playback and GIF follow the theme
2026-12-21 STORY-035 Bundled Inter Bold (OFL) Latin+Cyrillic 32 KB for GIF captions, FontFace in Worker, precached
2026-12-22 STORY-089 Pixel goldens for GIF frame in Wood, White, Blue on pinned Chromium, update flag documented
2026-12-22 STORY-119 GIF export on iPad Safari checked in emulation: 10 exports, 59 s GIF, share path, fallback; device open
2026-12-22 STORY-089 Browser and device matrix written with emulation evidence; real devices and Firefox open
2026-12-22 STORY-006 QA: Half keyboard announcement no longer speaks metres (AC-S006-3), regression test added
2026-12-22 STORY-002..021 QA pass over 16 stories: boundary, stacking, theme, two-tab and GIF-size tests; 10 Done, 6 stay On review
2026-12-22 STORY-030 QA: a recording over 2000 operations is stored compacted and survives a reload (was silently dropped)
2026-12-22 STORY-029 QA: a refused drop (101st step) puts the piece back where it was recorded
2026-12-22 STORY-028 QA: step descriptions keep their line breaks (Enter, paste), regression tests added
2026-12-22 STORY-013, 019, 022..037, 088 QA pass 2: GIF decode, worst-case size, cancel, stuck Worker, update path; 11 Done, 7 stay On review (025, 026, 028, 032, 035, 037, 088), 034 unchanged
2026-12-22 STORY-118, BUG-001 QA: the step field stays above the keyboard however late it opens; sheet shrinks with the keyboard, re-measure on visualViewport changes
2026-12-22 STORY-109 QA: the first recorded step no longer adds a toolbar row and shifts the court
2026-12-22 STORY-133 QA: an open step sheet on a short phone leaves a court a thumb can use (was 34 x 19 px at 360x640)
2026-12-22 STORY-084..133 QA pass 3: 10 Done (085, 101, 102, 109, 111, 112, 115, 117, 118, 120), 7 stay On review (084, 087, 089, 110, 116, 119, 133), BUG-001 Done
2026-12-22 STORY-028 built AC-S028-2/3: generated step titles (named, counted), follow the actions, edited ones kept, drawn in GIF
2026-12-22 STORY-026 built AC-S026-1: the parts of a split step other than the first get generated titles
2026-12-22 STORY-025 built AC-S025-2/3: merge Undo snackbar names dropped title and description; refusal names the piece
2026-12-22 STORY-032 built AC-S032-4: ghost, dashed path and arrow for every action of the active step (up to 11)
2026-12-22 STORY-011 test fix: the corrupt-stored-board e2e now injects the value before app start (it was vacuous) and checks recovery
2026-12-22 STORY-037 built AC-S037-2 soft warning: over 30 steps a Create GIF / Cancel question names the size estimate; quality unchanged
2026-12-22 STORY-025, 026, 028, 032 QA recheck: Done; fixed focus loss after Merge, Split and merge Undo, and bidi isolation of quoted titles and piece names
2026-12-22 STORY-037, 011 QA recheck: large-GIF warning checked at 30, 31, 39, 40 steps with focus and dialog names; AC-S011-5 test confirmed non-vacuous by mutation
2026-12-22 devops: real app (dist/) is the Hosting root; app CSP and cache headers; live deploy by hand, local e2e green
2026-12-22 fix: Corner preset taker now stands behind the ball on the corner diagonal in the margin; DS 8.17 table synced
2026-12-22 devops: live deploy of the Corner preset fix (version 68c4391d, was c2afe8cf); smoke and e2e green
2026-12-22 fix: Out taker to (2850,-60) and Start attack ball to (440,1000) so no disc overlaps the ball; DS 8.17 synced
2026-12-22 devops: live deploy of the Out/Start attack preset fix (version c4e18c67, was 68c4391d); smoke and e2e green
2026-12-22 devops: live deploy of STORY-134, ball sticks to a player (version 0a7bf195, was c4e18c67)
2026-12-22 fix: Corner taker to (4110,-110), Start defence pivots to 1700/2280 so no preset ball overlaps; DS 8.17 synced
2026-12-22 devops: live deploy of the Corner/Start defence preset fix (version f2dad899, was 0a7bf195)
2026-12-22 feat: phase 2 foundation: ports, contract, VITE_PHASE2 flag, emulator spike (STORY-094)
2026-12-22 feat: phase 2 slice 2: teams domain, Store, MemoryStore, Telegram verifier, invitations (STORY-091, 093, 123)
2026-12-22 feat: phase 2 slice 3: API handlers, HTTP router, delete cascade (STORY-045..065)
2026-12-22 feat: phase 2 slice 4: Firestore rules, FirestoreStore, emulator tests (STORY-090)
2026-12-22 fix: phase 2 review fixes, 10 defects in backend and core/teams (STORY-090, 093)
2026-12-22 feat: phase 2 slice 5: account gate, fake adapters, login, profile (STORY-040..043)
2026-12-22 feat: phase 2 slice 6: Admin console, team screen, join, team switcher, no-access modal (STORY-046..056)
2026-12-22 feat: phase 2 slice 7: Save from the board, tactic library, detail, edit, delete (STORY-057..063)
2026-12-22 feat: phase 2 slice 8: tactic comments and slice 5-6 review fixes (STORY-064, 065)
2026-12-22 fix: library review fixes: copy asks, Saved state, list preview (STORY-057..063)
2026-12-22 feat: phase 2 slice 9: real Firebase adapters (disabled), redirect parser, tests (STORY-040)
2026-12-22 fix: adapter review fixes: metadata snapshots, hidden-tab polling, initializeAuth, redirect strip (STORY-040)
2026-12-22 fix: phase 2 QA defects D1-D8 and design review findings (STORY-046..064)
2026-12-22 release: main (phase 2 code, flag OFF) live, version ad1f4fa4f984, Hosting only
2026-12-22 feat: platform port (branch feat/futsal-app), ACL at account creation, go-live runbook (STORY-097)
2026-12-24 ops: futsal-api rev 00002 (flag on, test bot); client deploy held, widget needs eval under CSP
2026-12-24 release: real client live (login via test bot), version 6cf241f19b1b, Hosting only
2026-12-24 feat: scale fixes, paging, counters, pruning, team delete batches and deadline (STORY-140)
2026-12-24 feat: idempotency key on Save and createTeam, requestId, 24 h record (STORY-141)
2026-12-24 fix: STORY-140 review findings (self-heal counters, resumable anonymise, deadline 25 s)
2026-12-24 fix: STORY-141 review findings (test-aid guard, key cleared on not_found, prune tests)
2026-12-24 feat: tags in Save and Edit dialogs, chips, tag filter, validation (STORY-062)
2026-12-24 feat: edit own comment, version and edited mark, comments.update route (STORY-066)
2026-12-24 fix: live client parses every new answer, frozen live schema guard (STORY-066)
2026-12-24 feat: delete my account dialog, ports and adapters, e2e (STORY-043, 080, 081)
2026-12-24 feat: privacy notice page, first-login notice, ack ports, e2e (STORY-079)
2026-12-24 feat: session expiry banner and neutral invitation page, adapters, e2e (STORY-042)
2026-12-24 fix: tags and comment edit review findings (IME, live regions, marks, legacy tags) (STORY-062, 066)
2026-12-24 fix: account deletion, privacy notice, expiry banner review findings (STORY-043, 079, 042)
2026-12-24 feat: Russian and Ukrainian catalogues and language switch, to review by owner (STORY-142)
2026-12-24 test: QA of phase 2 completion (STORY-062, 066, 043, 080, 081, 079, 042, 140, 141, 142): 119 new e2e, 4 Minor defects QA-P2C-1 to 4, no Blocker or Major
2026-12-24 fix: Russian and Ukrainian wording after independent review, privacy notice v3 (STORY-142)
2026-12-24 fix: QA findings of phase 2 completion (P2C-1 to 4, D8), 503 on team delete (STORY-062, 066)
2026-12-24 docs: completion port record and runbook, status lines (STORY-097)
2026-12-25 release: futsal-api 00004-rov at 100%, IAM role, client 4443437b0789 live (STORY-097)
2026-12-25 fix: account menu closes on an outside press and Escape, focus to avatar (BUG-002); not committed, on review
2026-12-25 feat: role view switcher, Enter the team, Back to Admin view, Admin view redirects (STORY-143); on review
2026-12-25 release: client b30a70769fad live, view switcher and menu close (STORY-143, BUG-002)
2026-12-25 docs: owner's live check passed; BUG-002 closed, STORY-143 stays on review for TC-12
2026-12-26 release: client 32f63950756a live, product name Futsal Tactics (OQ-11)
2026-12-29 feat: side menu shell, drawer, strip, avatar dropdown removed (STORY-150, on review)
2026-12-31 release: client 1310f03eac74 live, side menu shell (STORY-150, on review)
2026-12-31 feat: one shell-level Settings panel, groups per page, one settings store (STORY-151, on review)
2026-12-31 feat: context line, view control in the menu, Back to Admin view in the menu (STORY-152, on review)
2026-12-31 feat: Settings short sheet, peek, clear scrim (STORY-153, AC 1 met)
2027-01-01 feat: Positions panel in the one right slot with the step list (STORY-149, on review)
2027-01-01 release: client 7160a6c79b1e live, STORY-151, 152, 153, 149 (EPIC-018) done
2027-01-01 ops: manual access fix, the Admin made team admin of the first team (one atomic Firestore commit, owner go; audit accept + promote with source manual-operator); STORY-155 parked
2027-01-01 fix: invitation row names the invitation and its date, not a link ending (BUG-005, on review)
2027-01-01 fix: board clears when the tactic it was saved as is deleted (BUG-006, on review)
2027-01-01 feat: form dialogs get a fixed header with x, title and Save (STORY-156, on review)
