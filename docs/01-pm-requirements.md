# Futsal Tactics: Product Requirements (Draft 03)

Update 25.12.2026 (owner): OQ-9 does not block phase 4 while all roster members are 18+ (it returns if minors are added); OQ-11 product name is "Futsal Tactics" (bot handle check pending); OQ-D3 answered (point-in-time recovery 7 days, weekly backups kept 56 days; re-check on 2026-12-27); PP-5 stays open; phase 4 is paused. Where the text below lists these as open, this update wins; see `sdlc/rules.md` "Owner decisions, 25.12.2026".

Update 22.12.2026 (owner, "approve all defaults"): PP-1 (staging first, nothing to production without a separate go), PP-3 (API-only writes), PP-4 (account `vynogradskyi`) and PP-6 (pop-up callback widget; redirect only with `state`) are APPROVED; OQ-D3 is pending the devops check; PP-5, OQ-9 and OQ-11 stay open. Where the text below lists PP-1, PP-3, PP-4 or PP-6 as open, this update wins; see `sdlc/rules.md` and `sdlc/backlog.md` "Open gates".

Status update (decision 19, change log item 23): every PM question is now Decided = default, including presets (OQ-P1..P12), iPad quality (OQ-I1..I5), comment deletion (OQ-R7b) and the QA contradictions C-01..C-32 (section 7a). STILL OPEN: PP-1, product name OQ-11, GitHub account PP-4, deploy mode PP-5, write path PP-3, PP-6, OQ-D3 (backup check) and the OQ-9 legal check before phase 4 (renumbered 22.12.2026: see "Phases" after "Re-costed MVP" in section 6; the former phase 3, roster, squads, photos and stickers, is now phase 4). Older paragraphs below that say "open" or "proposal" are historical unless they name one of these items.
Status: Draft 03. Seven explicit owner decisions (decisions 1-7, change log section 0) plus the owner's blanket answer "approve all defaults" to the PM question list (decision 8) are recorded and marked "Decided". Those PM defaults are "Decided = default" and now bind the requirements. Still open: the product name (OQ-11) and the platform questions in section 10.5, which had no PM default. The MVP / v1 cut in this draft is taken as approved together with the defaults (section 6, "MVP scope summary"); the owner can still correct it. Remaining "proposal" wording refers to designer or QA material not yet ratified.
Newest owner input (change log items 15, 16 and 18): theme in Settings only, simultaneous actions in a step with merge and split, a wider desktop board, and squads, roster, photos and stickers, now all in MVP with the cheap inline-image approach and immediate removal of a person's data. Open details: OQ-S1..S3, OQ-Q3, Q4, Q5, Q7, Q9, OQ-D1..D3 (not yet approved).
Previous owner requirements (decisions 9, 10 and 11, change log items 12, 13 and 14) replace the owner/member role model, add five feedback stories and answer five role-model questions. Where they conflict with earlier approved defaults, they win; superseded defaults are marked in section 10. Remaining implementation details are open questions OQ-R3, R7, R8, R9, R10, R11 with recommended defaults (section 10.1c), not yet approved.
Naming (aligned with the designer, DS O25): the two groups of pieces on the court are "Side 1" and "Side 2". "Team" means only the user group (members, invite, tactics). The old wording "team 1 / team 2", "team colours" for pieces is replaced throughout.
Scope: web app, feature-first. No code at this stage.
Inputs: owner requirements and decisions; `docs/02-design-draft.md` (designer, "DS"); `docs/03-qa-review.md` (QA, "QA"); `docs/first-design-reference` (owner's board photo, wood theme); `docs/reference-blue-board.png` (blue theme reference); `docs/04-platform-integration.md` (devops, in progress, not duplicated here). Acceptance criteria (AC-*) live only in QA section 6 and are referenced here by ID, not copied. Several AC (A2, D2, E4, F1, F3) are now outdated, see handoffs in section 12.

## 0. Change log

### Draft 02 -> Draft 03 (owner decisions)

1. Goalkeepers (Decided): one per side; each side has 4 field players and 1 goalkeeper, 10 pieces plus the ball. Goalkeepers are blue with a side-coloured ring and a "GK" badge (designer's proposal DS 4.3 accepted). Closes OQ-3. Updates A2, A3.
2. Half court (Decided): switching between full and half court moves pieces that are out of view into default slots, with Undo. Each court view keeps its own piece positions. Full -> half -> full restores the full layout exactly as before the switch; going to half again restores the half layout as it was, not the default. A Reset button returns the current view to its default positions. Closes OQ-18 (the half-court own default formation stays a low-priority default, OQ-18b). Rewrites A13, section 5 (items 11 and 14), section 11 and the QA interplay: QA's "exact restore" criterion changes (section 6, EPIC-A notes, and section 12).
3. Draft (Decided): a draft is private to its author. Closes the "draft" part of OQ-5; the rest of OQ-5 is narrowed (OQ-5b).
4. Access model (Decided): the single allowlist is replaced by a Team model. Users belong to teams; each team has its own invite (link or code); tactics are scoped to a team; one team cannot see another team's tactics. Supersedes OQ-1, OQ-7, D2 (as written), D6, X5, R4. Adds EPIC-I (Teams), new glossary terms, new risks and new owner questions OQ-T1..OQ-T6 (now Decided = default, decision 8). Details of roles, visibility, comments, multi-team and privacy follow those defaults.
5. Design reference (Decided): `docs/first-design-reference` (a JPEG without a file extension, the owner's board photo) is the design reference. Closes OQ-19. See section 3a.
6. Hosting (Decided): not a new backend. The backend extends the owner's existing platform project (vynogradskyi-platform); the UI is a new separate repository. Assumption A1 rewritten; R2, R8 changed; new R15. Platform details belong to devops in `docs/04-platform-integration.md`.
7. Board themes (Decided, added to Draft 03): three board themes, Wood, White with lines, and Blue (blue reference `docs/reference-blue-board.png`). The theme is a per-viewer preference and is not part of the tactic: a viewer can switch theme while watching any animation, own or someone else's, and the change affects only that viewer. New section 6b with stories A15, B11, F8, D7, C4; new glossary term; new risks R18-R19; new owner questions OQ-B1..OQ-B5; section 3a, X14 and non-goals updated; PM recommendation for MVP vs v1 in section 6b.
8. Defaults approved (Decided = default): the owner answered "approve all defaults". Marked Decided = default: OQ-T1..T6, OQ-2, OQ-4, OQ-6, OQ-8, OQ-9, OQ-B1..B5, and all priority 2 and 3 items (OQ-5b, OQ-10, OQ-12..OQ-17, OQ-18b, OQ-20..OQ-25). Consequence for the doc: public viewing, public links and the gallery are out of MVP and v1 (OQ-T1); teams are self-service with quotas (OQ-T2); roles are Owner and Member in MVP (OQ-T3); a user may be in up to 5 teams (OQ-T4); invite is a reusable link without expiry and joins instantly (OQ-T5); leaving rules per OQ-T6; Wood is the default theme (OQ-B1). (Parts of this item about roles, who creates teams and invites are superseded by items 12 and 14.) NOT decided and kept open: the product name (OQ-11) and the platform questions in section 10.5 (no PM default existed). The MVP scope summary is updated accordingly (section 6).
9. Naming aligned with the designer (DS O25): "Side 1" and "Side 2" for the two groups of pieces; "Team" only for the user group. Edited in assumptions, stories, glossary, risks, questions and handoffs.
10. QA review is postponed by the owner. Nothing was sent to QA; the list of what QA must rewrite when resumed is consolidated in section 12.
11. Alignment notes from the other documents (no owner action): `docs/04-platform-integration.md` proposes roles owner/coach/player, invite expiry 7 days with limited uses and an implicit personal team; the decided defaults are Owner and Member (Coach in v1) and a reusable invite with no expiry, so devops should align (section 12). `docs/02-design-draft.md` O21 proposes saving both court layouts with the tactic; the decided default is saving only the recorded view (section 5 item 14), so the designer should align. (Update: item 12 below replaces Owner/Member/Coach with Admin / Team admin / Player.)
12. Role model (Decided by owner, decision 9; replaces Owner/Member). Three levels:
    - Admin (platform level): creates, reads (as a list), renames and deletes teams and adds team admins. Has NO access to any team's data (tactics, comments, drafts).
    - Team admin: adds players to ONLY his assigned team, sends invitations, and can do everything a player can.
    - Player: creates and records tactics, shares and comments within a team (each tactic and comment belongs to exactly one team).
    - A user can hold several roles (for example Admin and Team admin).
    Supersedes: OQ-T2 (only the Admin creates teams, no self-service), OQ-T3 (roles), OQ-T5 (invitation rules, see OQ-R3) and part of OQ-T6 (removal now by team admin; data rules kept). OQ-T4 (several teams) stays in force, see item 14. The Coach role, team Owner, ownership transfer, join approval and the self-service team quotas are dropped. The Admin console returns to MVP (as team CRUD, not as an allowlist). Rewrites personas, glossary, EPIC-I, section 6a, R4, R16, R17, MVP scope and size, adds risks R20-R22. New questions OQ-R1..R11 (section 10.1c); five are answered by item 14.
14. Role-model answers (Decided by owner, decision 11; these CLOSE OQ-R1, OQ-R2, OQ-R4, OQ-R5, OQ-R6 and correct item 12 and the stories above where they differ):
    - OQ-R1: the first Admin is added by hand during development. No bootstrap or Admin-management screen in MVP. Recorded as a dev/ops step; to be revisited before production (a documented, repeatable procedure and a last-Admin guard).
    - OQ-R2: a team can have several team admins.
    - OQ-R4: the Admin CAN see team names and member lists (the player roster, with team admins). The Admin still has NO access to tactics, drafts or comments, and no data-derived counts of them.
    - OQ-R6: a player can belong to several teams, so the team switcher stays in MVP. "Within one team" means that a tactic and its comments live in exactly one team and are scoped to it. The earlier "up to 5 memberships" cap (OQ-T4) was not set by the owner; it was a PM proposal and is now Decided = default (cap 5, OQ-12).
    - OQ-R5: deleting a team deletes its data for good: tactics, comments, drafts and memberships are hard-deleted, with Storage and GIF cleanup. Irreversible. No grace period (the 30-day grace proposal is dropped). A typed-team-name confirmation is a PM proposal, no further question asked.
13. Five feedback stories (Decided by owner, decision 10; details are defaults awaiting approval where marked in 10.1c): (1) A16 Settings menu (gear) holds all colour settings, not the board toolbar; (2) A17 the ball colour is always distinct from all players and goalkeepers; (3) B3 each step has a short title (counter, 80 chars) plus an optional longer description; (4) F3/F9 a comment on the whole tactic (tactic-level thread); (5) C5 a visible Download GIF button on the board after recording or playback and on the tactic detail. QA additions in section 12.

15. Owner feedback (Decided by owner, decision 12):
    - Theme is selected only in the Settings menu (A16). No theme switch on the board toolbar, in playback or on the tactic detail. Stories A15, B11, F8 reduced to "Settings only"; the rule is unchanged: per-viewer, not stored in the tactic, changes nothing for anyone else. Closes the theme half of OQ-R11 (the ball-colour half stays open).
    - Merge actions: a recorded step may hold several simultaneous actions (several pieces moving at once). The user can merge a step with the previous one, add subsequent drags to the current step, and split a step again. Playback and GIF animate all actions of a step in parallel; one title and one description per step. The recording model (section 5) is reworked; B6 moves from v1 to MVP; new stories B12 and B13; B2, B10, B4, B5 and C1 adjusted; MVP size grows (section 6 summary); QA list extended (section 12). Details beyond the owner's wording are PM proposals, listed as OQ-S1..S3 (section 10.1d).
    - Wider board: on desktop the court should use more of the width. Design requirement H6 (not a feature); numbers are proposals for the designer to confirm.

16. Squads, photos and stickers (owner requirements, decision 13). Decided by the owner: (a) the team admin can create 4-player squads ("fours"); (b) team pieces can show players' photos instead of coloured discs, with the side kept identifiable by a side-coloured ring; (c) for the enemy side (the opponent, not from the team's roster) the user can use custom stickers. Everything else is a PM Proposal with a recommended default in OQ-Q1..Q10 (section 10.1e): that a squad is 4 field players without the goalkeeper; that a roster of players exists and may include people without login accounts; who uploads photos and stickers; limits; privacy handling; the MVP / v1 split. New EPIC-J, section 6c (consequences), risks R23-R26, glossary terms; non-goal "no rosters" narrowed; X19-X20.
17. Open details of the merge and split feature (decision 12, item 15) are OQ-S1..S3 (section 10.1d).
18. Photos, squads and stickers decided (owner, decision 14; these CLOSE OQ-Q1, Q2, Q6 (consent responsibility), Q8, Q10 and narrow Q5, Q9; they supersede the recommended Option A of item 16):
    - Photos and squads are in MVP (Option B), built the cheap way proposed by devops (`docs/04-platform-integration.md` 7a): small inline images in Firestore, cropped 128x128 WebP, no Storage service.
    - Squad = 4 field players; the goalkeeper is separate (OQ-Q2 Decided).
    - Small inline images only; no full-size photos are ever stored. Uploads are resized on the device; oversized input is rejected before processing (limit is a proposal, 6c).
    - A player's photo and all their other data are removed immediately when the player removes himself, and when removed from the roster or the team. No soft-delete retention (inline in Firestore). Backup and point-in-time-recovery caveat is unchecked (devops flagged it). Roster players without accounts: the team admin triggers deletion on their behalf. This replaces the 30-day draft deletion default in OQ-T6 (section 6c, OQ-D1).
    - Stickers: very basic. MVP has a built-in set of simple head icons for the enemy side; team-admin-only upload of simple head-style stickers is in scope through the same small inline pipeline, kept minimal (J8, J9).
    - Consent for photographing minors is the team admin's responsibility (accepted by the owner); proposed wording for the privacy notice and terms is in 6c.
    - MVP is re-costed (section 6) with a recommended order of what to cut first and a phased delivery proposal. Remaining open items: OQ-Q3, Q4, Q5, Q7, Q9 and new OQ-D1..D3 (10.1e, 10.1f); all but OQ-D3 were closed by item 20.
19. Half court layout (Decided by owner, decision 15; design requirement under H6, new story A18): the half court view has the goal at the TOP and is stretched to the whole available board width, with a non-uniform scale. The owner knowingly accepts that it does not reflect real proportions, for convenience; pieces remain circles. Consequences recorded: positions stay normalised coordinates (unchanged); the 0.75 m move threshold, the 0.5 m and 2 m keyboard steps and the 2 m bounds margin become ambiguous and are redefined in screen and normalised terms (section 5 items 2, 5 and 12; section 11); wording "half court is 20x20 m" is replaced by "schematic, not to scale"; QA's metre-based and aspect-ratio criteria must be adjusted (section 12). Full court keeps real 2:1 proportions. Open details OQ-H1..H3 were closed by item 20.
20. All remaining PM questions approved as defaults (Decided = default, owner, decision 16: "approve all defaults, keep full court true to scale, start writing epics and stories for the whole site"):
    - Decided = default: OQ-H1 (half-court stretch capped at about 2.2:1, half-court GIF in the fixed 640x320 court area), OQ-H2, OQ-H3 (threshold = larger of 12 px and 1.5% of the drawn court width; keyboard steps 1.25% and 5%; margin normalised), OQ-D1, OQ-D2 (optional roster-to-member link), OQ-R3, OQ-R7, R8, R9, R10, R11, OQ-S1, S2, S3, OQ-Q3, Q4, Q5, Q7, Q9 (and the closed Q-items). OQ-9 stays a RELEASE GATE for phase 4 (the roster and photos phase, called phase 3 before 22.12.2026): the team admin's consent responsibility is accepted; a legal check is still needed before phase 4 ships.
    - The full court stays TRUE TO SCALE (no stretch); the designer's O47 (stretch the full court too) is closed. The spare-pieces tray (DS 3.7, O48) is NOT built in MVP (Later).
    - NOT decided, kept open as release or development gates: PP-1 (changes to the shared platform's rules, API and Secret Manager), the product name and spelling (OQ-11), the GitHub account (PP-4), the deploy mode (PP-5), the write path (PP-3), PP-6 (Telegram front end) and OQ-D3 (check of live Firestore backups and point-in-time recovery). PP-2 (guest read path) is not needed while visibility is team-only and stays formally open. See section 10.5.
    - The whole-site backlog is written to `sdlc/backlog.md` (stories reference this file; this file remains the source of requirements). Minimal `sdlc/project.md` holds the stack assumptions, marked pending devops and owner.
21. Comment deletion (owner, decision 17, QA contradiction C-10): the comment's author deletes his own comment and a team admin deletes any comment in his team (comments only; never others' tactics). The platform Admin never sees comments. The tactic author gets no extra right. The confirm question OQ-R7b was closed by item 23 (comment author plus team admin).
22. Preset positions and iPad quality (owner, decision 18). Decided by the owner: (a) the board gets a built-in set of six one-tap starting layouts ("default positions"): Corner, Out (kick-in, out of play), Start attack, Start defence, Attack 5 with GK (flying goalkeeper, five attackers against defenders), Defence against 5 (defending against a flying goalkeeper); (b) the product must work with good quality on iPad (Safari, portrait and landscape, touch and Apple Pencil). New stories A8 (rewritten, was "Preset formations, v1"), A20 (custom team presets, v1), H7 (tablet quality, Tier 1), H8 (iPad browser storage and keyboard behaviour). The details OQ-P1..P12 and OQ-I1..I5 (section 10.1h) were closed by item 23.
23. "Approve all defaults, run the alignment round" (owner, decision 19). 
    - Decided = default: all of OQ-P1..P12 (presets: both sides and ball, current view only, Reset is not a preset, one undoable operation, allowed only before the first step exists and disabled after, mirror for Corner and Out, tags later, custom team presets in v1, phase 1); OQ-P11 as the PM reading of the six names, with "Attack 5 with GK" and "Defence against 5" as TWO separate presets (the designer drew both; no swap toggle); OQ-I1..I5 (two Tier-1 iPads, one recent and one older, models named later by the owner; Pencil as plain pointer; PWA v1; Split View to 320 px; Safari storage warning); OQ-R7b (comment author plus team admin).
    - Contradictions C-01..C-32 of `docs/03-qa-review.md` section 4 are resolved by adopting QA's proposed resolution unless an owner decision or gate says otherwise. Resolutions are listed in section 7a (new). Key ones: C-04 a tactic stores a roster reference and shirt number only (no name, no image bytes); C-09 a Telegram user with no invitation gets no account and a 403 with the friendly message "ask a team admin for an invitation"; C-05/C-06 analytics are NOT in MVP (v1 at the earliest) and the guest zero-backend-requests metric (M4) stays; photo limits 128x128 WebP and 10 MB input, uploaded stickers 128x128 and 20 per team, squads 12 per team; invitations are single-use, 7-day, revocable, with ONE neutral "not available" page for used, expired, revoked, malformed, unknown and deleted-team links; the GIF has one frame ratio (2:1 court area 640x320 for Full and Half, plus caption strip and credit line) and one hold model; at the 100-step cap a drag that would create a step is refused and the piece returns.
    - Devops points (docs/04 change log and section 13) are decided in item 24; QA answers and cleanup in item 25. Disagreement kept visible: QA's C-10 resolution (tactic author also deletes comments) is NOT adopted, because the owner decided author plus team admin (items 21 and 23).
    - Still OPEN, not decided here: PP-1, product name OQ-11, GitHub account PP-4, deploy mode PP-5, write path PP-3, PP-6, OQ-D3 (backup check), OQ-9 legal check before phase 4.
    - Change log order fixed: items now run 1..23 in file order (items 19 to 22 had been out of order).
24. Devops open points approved (owner, decision 20, "approve all defaults"; source `docs/04-platform-integration.md` change log and section 13), Decided = default:
    - Opaque user UID (u_ plus random) with a server-only Telegram-ID index (OQ-D6, new rule I15): members, team admins and the platform Admin never see a Telegram ID. The PM privacy rule is kept.
    - Orphaned tactics (OQ-D4): a team admin MAY delete tactics authored by a FORMER member (label "Former member"; delete only, no edit); never tactics of active members. Explicit in the roles table (6a), E2, OQ-D1 and STORY-061.
    - Admin self-appointment (OQ-D5): the creator of a team-admin invitation cannot accept it; an Admin appointed through someone else's link reads that team's tactics by design, stated in I14 and in the privacy notice (H5).
    - Devops wording fixes applied: D2 = login without an invitation is the refusal `invitation_required` (no account), the no-team state exists only for former members; I12 = removing the last team admin is refused for everyone including the Admin.
    - QA handoff: add devops' tests N35 to N47 (single-use race, expiry boundary, neutral page equality, `invitation_required`, invitation creation rights, cap of 5 teams, comment delete matrix, tactic scan, ID-leak scan, former member, last-team-admin guard, guests and analytics, presets and GIF client-side) and the opaque-UID note for QN5 to the QA mapping (docs/03 6.3).

25. Owner answers to QA's questions (docs/03 section 13) and PM cleanup (owner, decision 21; the PM proposals of this pass are all approved as Decided = default by the owner's "approve all defaults"):
    - Tier-1 devices: ONE phone, iPhone 17 Pro, and ONE iPad, 10.5-inch (iPad Pro 10.5 / Air 3 class, older). QA verifies Safari capabilities on it first (WebP encode and others); the JPEG fallback for photos stays (N-14: JPEG 128x128 accepted, same limits, rules accept both). OQ-I1 updated; the Android reference phone is still to be named.
    - Test bot and test Telegram accounts approved: a separate bot per environment; secrets stay with devops (OQ-13).
    - Usability: only one coach is available; the owner gives the usability feedback himself (M2, M3, OQ-14 adjusted; no 3-5 coach panel).
    - Photo and sticker consent: the team admin confirms by the upload checkbox; recorded minimally: team admin UID, timestamp, roster entry (or sticker) id, consent text version; stored with the photo and deleted with it (6c).
    - Admin who is also a Player of a team MAY promote himself to team admin; Admin blindness can be bypassed by design; stated in the roles table, I14, OQ-D5 and the privacy notice; audit of each promotion (who, team, when; visible to the team's team admins) is Decided = default. QA's default (refuse) is not adopted.
    - Abuse reports: none; F4 removed; moderation is deletion by the team admin only.
    - GIF longer than 60 s: warning plus Download GIF disabled; exact rule in section 5 item 4a (total 0.5 + 1.5 n seconds, allowed up to 39 steps). Resolves N-11 and O-7.
    - Presets drawings approved; the Positions menu becomes a SIDE menu, not a top menu (designer handles; DS 8.17 control placement changes). Presets per court confirmed with DS 8.17 (OQ-P2).
    - Cleanup of QA N-01 (Reset text), N-02 (login text), N-03 (stale proposal wording), N-04 (QA review is done; project.md spelling; AC columns in docs/01 are historical, use docs/03 section 5), N-07 (endless loop is MVP, B8 is only the on/off control), N-08 (promotion of an existing member only through the promote call), N-10 (preset courts), N-11, N-12 (returning member: old tactics stay "Former member", not re-linked), N-14, N-15 (own username only in own profile). N-05, N-09, N-13 are devops and designer items. Backlog defects BD-01..BD-21 are fixed in `sdlc/backlog.md`.

26. Sprint 0 start (owner, decision 22, "approve all defaults, start sprint 0"; sources `docs/05-dev-grooming.md`, `docs/05-architecture-proposal.md`), Decided = default:
    - Saved tactics store the INITIAL layout plus the steps' actions only; keyframes and `from` are derived, never stored (section 5 items 1 and 8; docs/04 7 is aligned by devops later).
    - Roster pieces store only shirt number and roster or sticker ids; NO free-text names in saved tactics; names come live from the roster; unlinked pieces show the number (A5, C-29, J5, privacy notice H5).
    - Offline after first load is MVP, with a service worker (M4, OQ-I3 reworded); STORY-088 names the supported browsers.
    - One coordinate unit: integer centimetres in the canonical full-court frame (section 5 item 5).
    - Ball always on top; a drag that does not count as a move returns the piece to its start in every mode (section 5 item 3a, STORY-003).
    - M4 wording: same-origin static fetches (service worker, `version.json`) are allowed.
    - GIF text: bundled Latin and Cyrillic fonts, determinism asserted only for bundled glyphs, other scripts fall back to system fonts; quality-reducing GIF fallbacks (480 px, 8 fps, lower step cap) need the owner's approval before being built (section 5 item 4b).
    - Sprint 0 content: decisions, SP-0 device probe, delivery path SP-8 (see the backlog).
    - STILL OPEN: PP-3 (devops, developer and architect recommend API-only writes; awaiting the owner), PP-1, OQ-11, PP-4, PP-5, PP-6, OQ-D3, OQ-9. The developer's Definition of Ready and Done are adopted as a proposal approved by default.

### Draft 01 -> Draft 02 (kept for history)

1. Designer requests adopted as proposals: guest board local persistence moved to MVP (D5, E6 local part); new MVP stories B10 (Undo last step), A12 (keyboard piece movement), A13 (court type saved with the tactic, locked while recording); GIF layout added to C1 acceptance.
2. QA contradictions resolved as proposals (section 7).
3. Recording model adopted (section 5). Every MVP story points to QA AC-* IDs.
4. Open questions merged into one prioritised list (section 10).
5. Section 11 lists numeric parameters where designer and QA differ.
6. Risks extended.
7. D6 (admin UI) proposed to move to v1 with a hand-managed allowlist. Now superseded by decision 4.

27. Ball possession (owner request, 22.12.2026), reverses "no possession in MVP": a ball dragged to within a few pixels of a player sticks to that player, dragging the ball away unsticks it, and dragging the player takes the ball along. Design (docs/02 4.4.1) approved by the owner the same day; story STORY-134.

## 1. Vision and success metrics

A web-based magnetic tactics board for futsal. A coach opens the app, sees the court immediately, drags pieces with no signup, records a sequence of moves as a step-by-step animation, then saves it to their team, shares it with the team and exports it as a GIF. An Admin creates teams; a team admin invites the players; a player may belong to several teams; each tactic and its discussion live in exactly one team and are invisible to other teams and to the Admin.

Draft 01 metrics were not testable. Replacements (proposals, QA section 9 and X6):

| ID | Metric | Measurable form | Check |
|---|---|---|---|
| M1 | "First dragged piece in under 5 seconds" | Drag-ready (first pointer-down moves a piece) within 2.5 s at p75 on the reference mid-range phone, Fast 4G; within 1.5 s on desktop. No blocking dialog | AC-A1-1, AC-A1-2 (Lighthouse CI plus Playwright) |
| M2 | "Share in under 1 minute" | Two parts. Technical: save of a 30-step tactic within 1.5 s; GIF of 30 steps within 20 s on the reference phone and at most 3 MB (hard cap 8 MB). Usability (decision 21: only one coach is available, so no coach panel): the owner times himself and gives feedback; his time from Stop to a downloaded GIF or a copied team link is at most 60 s, excluding first-ever login and accepting an invitation; other coaches are an optional bonus, not a release condition | AC-C1-3, AC-E1-1; usability session in the release checklist |
| M3 | Unaided success | The owner (one coach, decision 21) completes "move, record, stop, play, download GIF" without help on the Tier-1 phone and iPad, and writes down his feedback; any extra coach is a bonus | Usability session with the owner |
| M4 | Board works with no backend | Zero requests to auth, database or storage (any non-static origin) before any login or save action; SAME-ORIGIN STATIC fetches (the service worker, its cache fill and `version.json`) are allowed (decision 22); board works offline after first load in the supported browsers (MVP, with a service worker) | AC-A1-3, AC-A1-4 |

Note for M2: a team link opens only for team members (decision 4). To reach people outside the team, the GIF is the sharing format until the owner answers OQ-T1.

The reference phone is not yet named (OQ-13). Until then QA uses 4x CPU throttling as a proxy.

## 2. Personas

| Persona | Needs | Access |
|---|---|---|
| Guest | Play with the board, record, play back, export GIF; no commitment | No login. Cannot save. Guest export is a proposal (OQ-6) |
| Player (core) | Builds and records tactics, keeps own drafts, shares with and comments within his team; usually arrives through an invitation link inside the Telegram in-app browser | Telegram login plus membership of one or more teams |
| Team admin (Decided) | Everything a player does, plus invites and removes players of his assigned team(s) only; a team may have several | Telegram login; assigned by the Admin |
| Admin (Decided, platform level) | Creates, renames and deletes teams and appoints team admins. Sees team names and member lists (Decided); sees NO tactics, comments or drafts | Telegram login plus the Admin role added by hand during development (Decided) |
| Multi-role user | May be Admin and Team admin or Player at once; each role grants only its own rights, and Admin never adds data access | |
| Outside viewer (only if OQ-T1 ever approves public links) | Watches one tactic from a link | Not planned |

## 3. Glossary (proposals unless marked Decided)

| Term | Definition |
|---|---|
| Tactic | A saved scene: court type, side colours, labels, initial positions and an ordered list of steps. Belongs to exactly one team |
| Step | One completed drag of one piece (section 5), with a short title (up to 80 characters, with counter) and an optional longer description (OQ-R10) |
| Court type | Full or half. Saved with the tactic; cannot change during recording or playback |
| View layout | The positions of all 11 pieces in one court view. The board keeps two: full and half (Decided, decision 2) |
| Draft | Decided: visible only to its author, even within the team. Not reachable by any link |
| Side (Side 1, Side 2) | One of the two groups of pieces on the court: 4 field players, 1 goalkeeper. Has a colour. Not a user group |
| Team | Only the user group: a closed group of users with its own members, invite and tactics. Not a club or roster tool and never the name of a group of pieces |
| Admin (Decided) | Platform-level role: team CRUD and appointing team admins. Sees team names and member lists. No access to any team's tactics, comments or drafts. Not a team role |
| Team admin (Decided) | Team-level role for an assigned team: adds players, sends invitations, plus everything a player can. A team may have several team admins (Decided) |
| Player (Decided) | Team member who creates, records, shares and comments; every tactic and comment belongs to exactly one team. May be a member of several teams |
| Invitation | A link created by a team admin for one prospective player of his team (OQ-R3). The way a player is "added" |
| Role | A user may hold several; effective rights are the union, except that Admin contributes no data rights |
| Roster player (Proposal) | A person on a team's roster who can be put on the board: name, board short name, shirt number, optional photo. NOT the same as a login account; many roster players, especially minors, have no account (OQ-Q1) |
| Squad / "four" (Decided concept; composition Proposal) | A named group of exactly 4 field players picked from the roster, usually rotated as a unit. Created and edited by a team admin; used by all team players. The goalkeeper is not part of it (OQ-Q2) |
| Piece identity (Proposal) | What a piece shows: the default number disc, a roster player (name, number, later photo), or an opponent sticker. Fixed while recording |
| Photo piece (Decided concept) | A piece showing a roster player's photo inside a circle with a side-coloured ring, so the side stays identifiable |
| Sticker (Decided concept; sources Proposal) | An image used for a piece of the enemy side instead of a numbered disc: from a built-in library, later from team-uploaded images (OQ-Q8) |
| Shared with team (replaces "Public") | Visible to all members of the tactic's team, and to no one else. Listed in the team library |
| Public link | Not decided: a per-tactic read-only link for anyone. Only if the owner approves OQ-T1 |
| Unlisted (link-only draft) | Not in MVP or v1. Later (F5) |
| Guest board | The unsaved board and recording of a not-logged-in user, kept in the browser only |
| Board theme (Decided) | The look of the court and board: Wood, White with lines, or Blue. A per-viewer preference, never stored in a tactic and never changed by watching. Not the same as a UI dark mode |

## 3a. Design reference (Decided)

`docs/first-design-reference` is the owner's photo of a physical magnetic futsal board, 38 x 23 cm, showing a full court and a half court side by side. It is the visual reference for wood tone, court markings, disc pieces and the two-view concept. The designer treats it as the source for tokens (OQ-19 closed); tokens freeze after the owner approves the design draft.

PM observations for the designer, not decisions:
- The photo shows numbered discs 1-11 per side; our scope is 5 per side (decision 1), so numbers beyond 11 are not needed, but the label field still allows up to 3 characters.
- The physical board uses a green disc for one goalkeeper and blue for the other; decision 1 sets both goalkeepers blue with a side-coloured ring and a "GK" badge, so the photo is not the source for goalkeeper colour.
- The physical half court is drawn rotated (goal at the right edge) on a portrait board. The app differs on purpose (Decided, decision 15): the half court view has the goal at the top and is stretched to the whole available board width, schematic and not to scale. Which half is shown and how the full court maps onto it remains a designer detail (DS 3.3, OQ-H2).
- Themes (Decided, section 6b): this photo is the reference for the Wood theme. `docs/reference-blue-board.png` is the reference for the Blue theme: dark blue frame, mid-blue court, lighter blue penalty areas, white markings. There is no reference for "White with lines"; the designer proposes it (a white court with lines, also the likely print and GIF-friendly look). The blue image carries third-party branding (a logo and a coach's name); neither is reproduced.
- The photo looks like a retail product image. Use it as a reference only; do not ship it or trace its artwork without checking rights.

## 4. Assumptions (to confirm)

- A1 (REWRITTEN, Decided by decision 6). No new Firebase backend. The backend extends the existing platform project (vynogradskyi-platform). The UI is a new, separate repository that talks to the platform through a documented contract. Requirements stay stack-agnostic; whatever the platform provides (auth, data, storage, hosting) is used. Earlier mentions of Firebase in this document family, in `docs/02-design-draft.md` and `docs/03-qa-review.md` are superseded and should be read as "the platform". What the platform already has (Telegram login, user identity, any tenant or group concept, quotas, security-rule model) is for devops to report in `docs/04-platform-integration.md`.
- A1a. Dependencies on that assessment (listed only, not answered here): Telegram verification exists or must be added; where teams, memberships and invites are stored; whether the Telegram ID is shared with other platform apps (privacy effect, section 9, R12); whether the platform can enforce per-team isolation in the data rules; quotas and cost limits shared with other products; versioning of the API contract between the two repositories.
- A2 (Decided, decision 1). Each side: 4 field players plus 1 goalkeeper, 5 pieces; two sides plus the ball, 11 pieces in total. Exactly one goalkeeper per side.
- A3 (Decided, decision 1). Defaults: Side 1 red, Side 2 yellow; goalkeepers blue with a side-coloured ring and a "GK" badge (DS 4.3).
- A4. Device and browser matrix as proposed in QA section 8 (Tier 1 includes Telegram in-app browsers); owner confirms in OQ-13.
- A5. Client-side GIF encoding in a Web Worker, pending an early spike (R1).
- A6. One renderer function draws the board, thumbnails, playback and GIF frames (DS principle 5, QA section 0). This is an architecture requirement.
- A7 (new, proposal). All team data isolation is enforced by the backend, never by the UI alone. Deny by default.

## 5. Recording model (adopted proposal; owner confirms in OQ-4; reworked in Draft 03 for simultaneous actions, decision 12)

1. Unit (REWORKED): a step is a set of one or more simultaneous actions. An action is one completed drag of one piece. By default every completed drag creates a new step with exactly one action. The user can instead add drags to the current step (item 15) or merge a step with the previous one, and can split a multi-action step again. The drag path is not stored. An action stores the piece and its `to` position; a saved tactic stores the INITIAL layout plus the steps with their actions only (Decided = default, decision 22). Keyframes (positions after each step) and `from` are DERIVED by folding the actions over the initial layout and are never stored, so nothing can become inconsistent; docs/04 7 and the old AC wording follow this (devops fixes docs/04). One title and one description per step, never per action.
2. Move threshold (applies per action; REDEFINED by decision 15): a drag shorter than the larger of 12 px and 1.5% of the drawn court width, measured on screen, is not a move (no action; piece returns). The same rule applies in both views. Metres are no longer used, because the half court is stretched non-uniformly and a metre has no single on-screen length there (on the full court 1.5% of 40 m is 0.6 m, close to the earlier 0.75 m). A tap selects or edits a label. TWO thresholds exist (QA 5.0, C-21 area): (a) the pointer-start threshold, 4 px for mouse and 6 px for touch, separates a tap from the start of a drag (below it the gesture is a tap); (b) the move threshold above decides whether a completed drag becomes an action. A drag past (a) but shorter than (b) is a cancelled move: the piece returns and nothing is recorded.
3. Not an action: cancelled drag (Esc, pointer cancel, window blur), second finger, drop at the start point. A drop outside the bounds records the clamped position.
4. Interpolation: linear. All actions of a step run in parallel, starting and ending together, over the same fixed 1.0 s. One hold model for playback and GIF (C-26, Decided): a 0.5 s hold at the very start, then for each step a 1.0 s move followed by a 0.5 s hold; playback and GIF loop forever. All durations come from one `timeline()` function so that board, playback, GIF and tests agree. The duration does not grow with the number of actions. Pieces without an action stay still. Paths may cross; there is no collision handling. Duration becomes editable in v1.
3a. (Decided = default, decision 22.) Ball z-order: the ball is ALWAYS on top, not "last dragged on top". Sub-threshold drag: whenever a drag does not count as a move (shorter than the move threshold, cancelled, or otherwise not an action), the piece RETURNS to where it started, in every mode (idle, recording, review), not only while recording; to nudge a piece the user drags it past the threshold. Written into STORY-003.
4b. (Decided = default, decision 22.) GIF text and fallbacks: Latin and Cyrillic fonts are bundled and loaded before the first frame; pixel-identical (deterministic) output is asserted only for titles whose glyphs are in the bundled fonts; other scripts (CJK, RTL, emoji) fall back to system fonts and are not asserted pixel-identical. Quality-reducing GIF fallbacks (a 480 px frame, 8 fps, a lower step cap than 39) must NOT be built without the owner's explicit approval first; the GIF spike reports them as a conditional go and asks.
4a. GIF longer than 60 s (N-11, Decided = default, decision 21). Total duration = 0.5 s + 1.5 s x n steps. A GIF is allowed only if the total is at most 60 s, that is up to 39 steps (59.0 s); from 40 steps (60.5 s) up to the 100-step cap the recording is too long for a GIF. Then the creator sees a WARNING (shown when the total passes 60 s and in the GIF dialog) and the Download GIF button is DISABLED with the reason; playback, saving and sharing still work; nothing is truncated or sped up silently. Message proposal: "This recording lasts {total} s. A GIF can be at most 60 s (about 39 steps). Merge or delete steps to download it." Acceptance: 39 steps enable the button; 40 steps disable it and show the message with the real total; merging back to 39 re-enables it; playback of 100 steps still works.
5. Coordinates (Decided = default, decision 22): the unit is INTEGER CENTIMETRES in the canonical full-court frame (x 0..4000, y 0..2000; values may lie outside the court in the out-of-play margin). This resolves the earlier statements "normalised", "units of 10 cm" (DS, prototype) and "1/100 m" (docs/04): the one stated unit is the centimetre; designer and devops align. All earlier wording "normalised" in this file means "in the canonical frame, in cm". Phone portrait rotation is a render transform only. Recommendation for designer and architect: keep half-court layouts in the same full-court frame (a half layout simply occupies one half), so a single renderer and a single coordinate system serve both views (A6). Decision 15: the half view is drawn with a non-uniform scale (goal at the top, stretched to the board width), which changes only how normalised coordinates are drawn, never what is stored; distances in the half view are therefore not metric and no rule may depend on metres there.
6. Initial frame: positions of the active view layout at the moment Record is pressed.
7. Ball: an independent piece that a player can hold (change log 27). A held ball moves with its holder; it is released by dragging it away. Design: docs/02 4.4.1; STORY-134.
8. Schema: a step holds a list of actions (already planned in Draft 02, now used in MVP: B6 moved from v1 to MVP). Every tactic carries a `schemaVersion`. A tactic saved with only single-action steps and one with multi-action steps use the same format.
9. Limits: 100 steps (warning at 80); the cap counts steps, not actions. A step holds at most one action per piece, so at most 11 actions. At the cap (C-17, Decided) a drag that would create a new step is refused: the piece returns to where it started and a visible message appears, so the board always equals the recorded state and the last GIF frame stays correct. Drags may still be added to the current step in add mode, and merging steps frees room.
10. Stop with zero steps: no animation; message "Make at least one move"; recording continues.
11. While recording: court type locked (so the active view cannot change); label, colour, goalkeeper and piece identity (roster, squad, sticker) edits locked (DS 6.6; OQ-4). Reset (C-16, Decided, QA/DS reading): disabled while a recording is active and during playback; when a finished (stopped) recording with steps exists it asks for confirmation naming the step count and then discards the recording; an 8 s Undo snackbar follows. Reset applies to the current view only (item 14).
12. Keyboard: arrow keys move the focused piece by 1.25% of the drawn court width (Shift: 5%), on both axes, which equals 0.5 m (Shift 2 m) on the full court and keeps the same on-screen distance on the stretched half court; presses on the same piece within 600 ms merge into one action (one step by default, or part of the current step in add mode, item 15).
13. Undo (REWORKED, operation-based): Undo reverses the latest recording operation, one at a time, within the current recording. A new single-action step: the step is removed and the piece returns to its previous position. An action added to the current step: that action is removed (or the replaced action returns to its previous end position) and the piece returns. A merge: the two steps are restored. A split: the parts are joined again. Undo has no Redo in MVP (A11 is v1). This is a different undo from the half-court switch Undo (item 14); the designer should label them differently.
14. Per-view layouts (Decided, decision 2). The board holds two view layouts, full and half, each with its own piece positions.
    - First entry into half: pieces inside the visible half keep their geometric position; pieces outside it go to default slots; an Undo toast is shown. This is the only moment pieces are moved automatically.
    - Switching back and forth afterwards never changes either layout. Full -> half -> full shows the full layout exactly as it was before the switch (all 11 pieces, including those that were out of view). Half again shows the half layout as the user left it, not the default.
    - Reset returns only the current view to its default positions (full: starting formation; half: its own set-piece default, OQ-18b). The other view is untouched.
    - Interpretation of the Undo toast, to confirm with the designer: Undo reverts the automatic placement by returning to the full view and discarding the just-created half layout, so the next entry into half derives it again. Without this reading Undo would duplicate "switch back".
    - Both layouts persist in the guest board (D5, E6a), so a reload keeps both.
15. Simultaneous actions (NEW, decision 12; rules are PM proposals, OQ-S1..S3):
    - Add to current step: a visible toggle in the recording controls. While on, each completed drag (and each keyboard move) is added to the last step as one more action instead of starting a new step. Off by default at the start of every recording, and clearly indicated while on (recording indicator rules, DS 7.1). With no step yet, the first drag creates the step as usual.
    - One action per piece per step. If a piece that already has an action in the current step is dragged again in add mode, the new drop replaces the end position (`from` stays the piece's position at the start of the step). If the new drop ends within the move threshold of `from`, that action is removed; if that leaves the step empty, the step is removed.
    - Merge with previous: available on every step except the first. The actions of the step are added to the previous step; the combined step starts where the previous step started. Refused with a clear message if the same piece has an action in both steps (merging would lose the middle position; the user can split or move on). Text: the previous step's title and description are kept; the merged step's title and description are dropped and shown in the Undo toast so the user can undo the merge.
    - Split: turns a multi-action step into one step per action, in the order the actions were created; the first part keeps the title and description, the others get auto-suggested titles. Splitting a single-action step does nothing. Finer splitting (move one action out) is v1.
    - Step title auto-suggestion for several actions: names the pieces when there are up to two, otherwise a count ("3 players move"); wording is a designer decision.
    - Where it applies in MVP: during recording and in the review of the finished but unsaved recording (after Stop, before saving). Structural editing of a saved tactic (merge, split, delete, reorder) is v1 together with B5 and B9, consistent with X1.
    - Order inside a step has no meaning; playback is parallel. Ball is a piece like any other (a ball action can be simultaneous with a player action).
    - GIF and playback: every frame of a step shows all its actions moving together; the number of frames per step is unchanged, so the GIF size budget does not depend on merging, although more moving pieces can increase file size slightly (QA checks the 3 MB / 8 MB budgets with 11 moving pieces).
    - Saved tactic: stores the court type and the layout of that view only (initial positions plus steps). The other view's layout is a board-session matter and is not saved with the tactic. A saved tactic's court type is fixed in MVP (E3 cannot change it); a different court type means a new tactic. Decided = default; the designer's open item DS O21 (save both layouts) is overridden by this and the designer aligns.

## 6. Epics and stories

Priority: MVP / v1 / Later. The cut follows the approved defaults (change log item 8); stories dependent on still-open platform questions (section 10.5) are flagged there. "AC" lists QA acceptance criteria in `docs/03-qa-review.md` section 6. "AC needed" means QA has not yet written criteria. "AC outdated" means the existing criteria must be rewritten after Draft 03.

### EPIC-A. Board

| Story | Pri | AC | Note |
|---|---|---|---|
| A1. Court shown immediately, no login, no blocking dialog | MVP | AC-A1-1..5 | Metric M1, M4. A dismissible 4 s hint chip is allowed (DS 6.1) |
| A2. Full and half court views, each with its own layout (UPDATED) | MVP | AC-A2-1, 4, 5; AC-A2-2, 3 outdated | Decision 2, section 5 item 14. See "QA interplay" below |
| A3. 5 + 5 pieces and ball, draggable (mouse, touch); one goalkeeper per side, blue with side ring and "GK" badge (UPDATED) | MVP | AC-A3-1..4 | Decided, decision 1. QA to add an AC for GK appearance and exactly one GK per side |
| A4. Bounds and drag feedback | MVP | AC-A4-1..4 | Piece centres clamp to the court plus a margin (DS 3.4: 2 m). The margin is defined per axis in normalised units of the view, designer sets the values; on the full court it equals 2 m (5% of the length, 10% of the width), on the stretched half court it is the same normalised margin, so it is not 2 m (decision 15, OQ-H3) |
| A5. Editable label: number (up to 3 chars), optional name (up to 12) | MVP | AC-A5-1..5 | Limits OQ-12. Decision 22: the free-text board name is a LOCAL board label only; a SAVED tactic stores the shirt number plus roster or sticker ids and NO free-text names. Names are read live from the roster; a piece with no roster link shows its number only after save and reload |
| A6. Side colours: preset palette of 10 per side, similarity warning (UPDATED) | MVP | AC-A6-1..5 | Free picker v1 (DS 2.5). Identical colours blocked. The controls live in the Settings menu (A16), not in the board toolbar. A colour too close to the ball is also refused (A17) |
| A16. Settings menu (gear): all colour settings live here (NEW, Decided) | MVP | AC needed | Side 1 and Side 2 colours, and the board theme. The theme is selected ONLY here (Decided, decision 12): no theme control on the board toolbar, in playback or on the tactic detail; Settings must therefore be reachable on every screen where a tactic is shown, including during playback and on a shared tactic. The board toolbar has no colour controls. While recording, the side-colour section is shown disabled with the reason (section 5 item 11). A viewer of someone else's tactic sees only the theme, since side colours belong to the tactic. Reachable by keyboard and touch, with a name label |
| A17. Ball colour is always distinct from every player and goalkeeper (NEW, Decided) | MVP | AC needed | Rule, not a setting: on every theme and for every allowed side colour and the goalkeeper blue, the ball stays visibly distinct (colour difference and luminance contrast thresholds set by the designer) and by shape cue (DS: pattern, size, always on top). Decided OQ-R11 and C-19: the ball colour is not user-selectable but derived from a safe set per theme and current side colours. The old yellow-ball versus yellow-Side-2 conflict is closed by the derived rule (default ball white where the safe set allows; N-03) |
| A7. Reset current view to default positions (UPDATED) | MVP | AC-A7-1..3, outdated | A visible Reset button; applies to the current view only; disabled while recording is active and during playback; with a finished recording it asks for confirmation (step count) and then discards it, with an 8 s Undo snackbar (section 5 items 11, 14; C-16, N-01) |
| A12. Keyboard movement of pieces (designer request) | MVP | AC needed | Section 5 item 12; DS section 11 |
| A13. Court type saved with the tactic; locked while recording and playback; per-view layouts (REWRITTEN) | MVP | AC-A2-4; more AC needed | Saved tactic stores court type plus the recorded view's layout only (section 5 item 14). Opening a saved tactic shows exactly the recorded layout |
| A19. Spare-pieces tray along the board edge (DS 3.7, O48) | Later (default: NOT built in MVP, decision 16) | | Would change the first-entry rule of the half view and Reset; revisit on owner request |
| A18. Half court view: goal at the top, stretched to the whole available board width, schematic and not to scale; pieces stay circles (NEW, Decided, decision 15) | MVP | AC-A2-1, 5 outdated; more AC needed | Non-uniform scale accepted by the owner for convenience. Normalised coordinates unchanged, so recording, per-view layouts and saved tactics are unaffected. Markings (area arcs, circles) are drawn stretched and may look elliptical; the full court keeps true 2:1 proportions. Piece size is a screen size, never stretched. The GIF court area for the half court is drawn the same way (OQ-H1). Wording in docs and UI: "half court" is a schematic, never "20x20 m" |
| A14. Switch-to-half Undo toast (NEW, from decision 2) | MVP | AC needed | Interpretation in section 5 item 14; confirm with designer |
| A15. Board themes Wood, White with lines, Blue, chosen in Settings only (UPDATED, Decided) | MVP | AC needed | Section 6b. No toolbar switch. Per-viewer, not saved in the tactic |
| A8. Preset positions: built-in one-tap starting layouts Corner, Out, Start attack, Start defence, Attack 5 with GK, Defence against 5 (REWRITTEN by decision 18; the set of six is Decided by the owner, behaviour Decided = default, OQ-P1..P12) | Phase 1 (Decided = default; small, high value, no platform dependency) | AC needed | A picker on the board applies a layout of BOTH sides and the ball to the CURRENT court view only, as one undoable operation (Undo toast); Reset is not a preset (Reset = default formation); allowed only before the first recorded step exists, disabled after; pieces keep identity (labels, numbers, GK badge); mirror left/right for Corner and Out; layouts drawn by the designer (six separate presets, no swap toggle). Not in the cut-first list: reduce to four presets before dropping (OQ-P12) |
| A20. Custom team presets: team admin "save current layout as preset" (NEW, Decided = default) | v1 | | Per team, positions only (normalised, one view), no names or photos, cap 20 per team, hard-deleted with the team; players can use them (OQ-P10) |
| A11. Full undo/redo | v1 | | Undo last step is B10 |
| A9. Add/remove pieces | Later | | |
| A10. Arrows, lines, zones | Later | | |

QA interplay for A2 and A13 (what changes):
- AC-A2-2 (old): "full -> half -> full restores visible-half positions exactly". New: full -> half -> full restores all 11 positions exactly, including pieces that were out of view in half.
- AC-A2-3 (old): "hidden-half pieces are placed by the mapping rule". Now applies to the first entry into half only. New AC: half -> full -> half restores the half layout as left, not default.
- New AC: moving pieces in half does not change the full layout, and the reverse.
- New AC: Reset affects only the current view; the other view is unchanged; Reset on half uses the half default.
- New AC: both layouts survive reload (E6a) and the login redirect (D5).
- New AC: save and reopen a half-court tactic shows court type half and the recorded layout; switching view is not offered while the tactic is being recorded or played; a saved tactic does not carry the other view's layout.
- Recorded steps: locked court type means steps always belong to one view. Playback and GIF render the saved view only, so per-view state does not affect steps or GIF frames.
- Defect risk: the old exact-restore test would now fail for hidden-half pieces by design; QA updates the criterion rather than the product.

### EPIC-B. Recording and playback

| Story | Pri | AC | Note |
|---|---|---|---|
| B1. Record from current positions | MVP | AC-B1-1, AC-B1-2 | Recording indicator uses four cues (DS 7.1) |
| B2. One completed drag = one action; by default a new step with one action (UPDATED) | MVP | AC-B2-1..7 outdated | Section 5 items 1-3. Threshold and cancel rules apply per action |
| B3. Each step has a short title and an optional longer description (UPDATED, Decided) | MVP | AC-B3-1..4 outdated | Title: auto-suggested, editable, up to 80 characters with a visible counter (this is the former "step text"). Description: optional plain text, up to 500 characters with counter (default, OQ-R10), no formatting, links inert. Stored as text, not template (QA H2). Title shows in the step list, playback caption and GIF caption strip; description shows in the step list and playback detail, never in the GIF caption strip. Both editable on a saved tactic (E3). Both are on the tactic, so team members see them |
| B4. Stop, animation, play/pause/step navigation (UPDATED) | MVP | AC-B4-1..8 | All actions of a step animate in parallel (section 5 item 4); step navigation is per step |
| B10. Undo: reverses the latest recording operation (UPDATED) | MVP | AC needed | Section 5 item 13: new step, added action, merge, split |
| B12. Merge a step with the previous one, and split a step (NEW, Decided) | MVP | AC needed | Section 5 item 15. During recording and in the review of the unsaved recording; refused when the same piece moves in both steps; saved tactics later (v1) |
| B13. Add subsequent drags to the current step (NEW, Decided) | MVP | AC needed | Toggle, off by default, one action per piece, replace rule (section 5 item 15) |
| B11. Theme change during playback, through Settings, on own and others' tactics (UPDATED, Decided) | MVP | AC needed | Section 6b. Settings stays reachable during playback; changing the theme changes only the viewer's rendering; playback position and data unaffected (whether playback pauses while Settings is open is a designer choice) |
| B5. Step delete, reorder, duration on a saved tactic; merge and split on a saved tactic; finer split | v1 | | Not in E3 (section 7). "Simultaneous with previous" is now B12 in MVP |
| B6. Simultaneous actions in one step: a step is a set of actions; playback and GIF animate them in parallel (MOVED to MVP, Decided) | MVP | AC needed | Section 5 items 1, 4, 8; QA adjust list in section 12 |
| B7. Playback speed | v1 | | |
| B8. Loop on/off control (N-07, decision 21): endless looping of playback and GIF is MVP (section 5 item 4, C-26); only the user-visible loop on/off control and loop count are v1 | v1 | | |
| B9. Continue/re-record a saved tactic | v1 | | In MVP, Record always starts from scratch (QA B1) |

### EPIC-C. Export

| Story | Pri | AC | Note |
|---|---|---|---|
| C1. Download GIF | MVP | AC-C1-1..9 | Acceptance additionally requires the GIF layout: court, caption strip below the court showing the step title, and a small credit line (DS 8.1, E-4). Output size and frame formula must be recomputed with the strip; QA to update AC-C1-2. Works for guests (OQ-6) |
| C5. Download GIF button always visible where a recording exists (NEW, Decided) | MVP (part of C1) | AC-C1-1..9 plus AC needed | Visible and enabled on the board after Stop and during or after playback (guests included); on the tactic detail always visible for anyone who can open the tactic. Before any recording exists it is hidden or disabled with the reason. It exports in the viewer's current theme (C4 default, OQ-B2). Not buried in a menu. C1 acceptance applies unchanged (caption strip shows the step title only) |
| C4. GIF theme: MVP the GIF uses the theme the viewer currently has selected; v1 an explicit theme choice in the export dialog (NEW) | MVP (current theme) / v1 (choice) | AC needed | Section 6b, OQ-B2. GIF colours must be re-checked per theme against the fixed palette (R1, R18) |
| C2. Choose GIF size/quality | v1 | | Smaller-size fallback offered on failure (DS 9.3) |
| C3. Video or still image | Later | | |

### EPIC-D. Auth and profile

| Story | Pri | AC | Note |
|---|---|---|---|
| D1. Login via Telegram | MVP | AC-D1-1..7 | Server-side verification; T1-T16 in QA-4. Also entered from an invitation (I4) |
| D2. Access by role and team (REWRITTEN twice; replaces "allowlisted people") | MVP | AC-D2-1..4 outdated | C-09 (Decided; devops wording): login without an invitation is the refusal `invitation_required`: the server answers 403, creates NO account, index entry or profile, and the screen shows the friendly message "ask a team admin for an invitation" (the user keeps the guest board). The no-team state exists only for former members (people who left or were removed and still have an access record). An invitation link plus login creates the account and the membership in one step. All saved content requires membership of its team. Admin grants no content access. Denied operations are refused by the backend. QA rewrites D2 (section 12) |
| D3. Logout, session persistence | MVP | AC-D3-1..4 | |
| D5. Guest board survives login, team creation and invite joining | MVP | AC-D1-5, AC-D1-6, AC-E1-2 | Covers board (both view layouts) plus in-progress or finished recording; now also across the invite join path |
| D7. Theme preference persistence: local for guests and logged-in users in MVP; synced to the profile when logged in (v1, or MVP if the platform already has a user-settings store) (NEW) | MVP local / v1 sync | AC needed | Section 6b, OQ-B5 |
| D4. Profile name and picture | v1 | | Picture default from Telegram; upload limits OQ-12 |
| D6. Allowlist admin screen | REMOVED (replaced by the Admin console, I1-I3 and I12) | | There is still no allowlist of users. The Admin role (decision 9) manages teams and team admins, not people in general. Granting the Admin role is a hand-managed dev/ops step in MVP (Decided, OQ-R1) |

### EPIC-E. Library (team-scoped)

| Story | Pri | AC | Note |
|---|---|---|---|
| E1. Save as named tactic into a team (login and membership needed) | MVP | AC-E1-1..6 | Depends on D5 and the invitation flow (I3, I4). The Save dialog names the target team (current team, remembered; I7). A logged-in user with no team cannot save: the board stays intact and a message says to ask a team admin for an invitation. An Admin without a team role cannot save either |
| E2. List, open, rename, delete (team library) | MVP | AC-E2-1..6 | Cards with thumbnail. Shows team tactics plus the user's own drafts. Only the author renames or deletes a tactic; team admin has no extra rights over ACTIVE members' tactics (decision 9 reading); exception (Decided = default, decision 20, OQ-D4): a team admin MAY delete a tactic authored by a FORMER member, shown with the label "Former member" (delete only, no edit); team admin may delete comments (OQ-R7, decision 17) |
| E3. Edit saved tactic: rename, labels, colours, step titles and descriptions | MVP | AC-E3-1..4 | Court type not editable. Step delete, reorder, duration are B5 (v1) |
| E4. Visibility: Draft (author only) or Shared with team; default Draft (REWRITTEN) | MVP | AC-E4-1..5 outdated | Draft Decided. "Public" becomes "Shared with team". AC wording "guests and other users" becomes "everyone who is not a member of the team" |
| E6a. Local persistence of the current board and recording | MVP | AC needed | Same mechanism as D5; both view layouts; reload mid-recording (QA-6) |
| E5. Duplicate | v1 | | |
| E6b. Multi-draft autosave | v1 | | |
| E7. Copy or move a tactic to another team of the same user | Later | | Meaningful now that a user can be in several teams (Decided). Explicit action only, never automatic; a tactic always lives in exactly one team |

### EPIC-F. Sharing and discussion

| Story | Pri | AC | Note |
|---|---|---|---|
| F1. Share link to a team tactic; opens for team members (REWRITTEN) | MVP | AC-F1-1..7 outdated | A non-member, a logged-out person, a deleted or nonexistent tactic and a draft all see the same "not available" page (DS 8.5); a logged-out person is offered login only. An Admin without a role in that team gets the same "not available" page. Never reveals whether the team exists |
| F3. Tactic-level comments: a flat thread on the whole tactic (REWRITTEN; recommended MVP minimal, OQ-R8) | MVP minimal (recommended) / v1 | AC-F3-1..11 outdated | One thread per tactic, not per step (step-anchored comments Later). Players and team admins of the tactic's team can post; comment author deletes own; team admin deletes any comment in his team (Decided, decision 17, OQ-R7; comments only, never others' tactics); the tactic author gets NO extra right over others' comments (Decided, OQ-R7b). Admin cannot read or post. Visible only to team members; rate limits per QA; no edit, no notifications. MVP minimal means post, list, delete (own comment by its author; any comment in the team by a team admin); the rest v1. AC-F3-9 ("allowlist") becomes "removed from the team", comments stay (OQ-T6) |
| F8. Theme on the tactic detail and shared-link view, through Settings (UPDATED, Decided) | MVP | AC needed | Settings reachable there, theme section only for a viewer of someone else's tactic (B11). Also applies to outside viewers if public links are ever approved (OQ-T1, F7); no write to the tactic in either case |
| F6. Copy a team tactic into own drafts (same team) | v1 | | Creates a draft |
| F7. Public read-only link per tactic | Later (pending OQ-T1) | | Off by default; only if the owner approves; no gallery |
| F2. Public gallery, guests may browse | DROPPED pending OQ-T1 | | Conflicts with team isolation (decision 4). Recommend not building until the owner asks for it |
| F4. Report/moderation | REMOVED (owner, decision 21): no reporting feature; moderation is deletion by the team admin only (F3) | | |
| F5. Unlisted link for drafts | Later | | |

### EPIC-G. Tags and search (all v1)

G1 assign tags from a starter list; G2 custom tags; G3 filter the team library; G4 text search; G5 sort. AC needed for all (QA: tag normalisation rule). Tags belong to the team (shared within the team); OQ-24.

### EPIC-H. Platform and quality

| Story | Pri | AC | Note |
|---|---|---|---|
| H1. Responsive: phone portrait and landscape, tablet, desktop | MVP | AC-H1-1..5 | 320 px floor, 360x640 minimum. Tablet is now a quality target, see H7 |
| H7. iPad / tablet quality, Tier 1 (NEW, decision 18; details Decided = default, decision 19) | MVP | AC needed | Safari on iPad, portrait and landscape, rotation without losing state; touch and Apple Pencil handled as the same pointer input (no hover-only controls, no pressure or tilt features); touch targets at least 44 px; drag precision with a finger (piece not hidden: lift-offset, OQ-14) and with the Pencil; no accidental page scroll, rubber-band, pinch-zoom or double-tap zoom while dragging on the court, yet normal scroll elsewhere; safe-area insets (notch-free iPads: rounded corners, home indicator) respected; Split View and Slide Over widths down to 320 px lay out without clipping; on-screen and hardware keyboard when editing labels and step text (the field is not covered, the court stays usable, Esc and Enter behave); GIF creation and download work in iPad Safari (memory, Web Worker, file save to Files or Photos); device matrix row: the one Tier-1 iPad, a 10.5-inch older model, plus the Tier-1 iPhone 17 Pro (OQ-I1, decision 21; QA first verifies Safari capabilities on the iPad), Safari, Tier 1 for QA |
| H8. iPad browser storage and install (NEW, Decided = default) | MVP: storage notice; install v1 | AC needed | Safari local storage is small (about 5 MB per site) and can be cleared for sites not visited for a while: guest recording persistence (E6a) must degrade gracefully and say that unsaved work may be lost; logged-in work is on the server. Add-to-Home-Screen or PWA is a question (OQ-I3), default: the site works as a normal web page in MVP, a minimal web-app manifest and icon in v1 |
| H2. Languages | MVP for the chosen set | AC-H2-1..4 | OQ-8 |
| H3. Accessibility | v1 for chrome; board-level baseline (keyboard, focus ring, contrast, not-colour-alone) in MVP | AC needed | axe smoke test in MVP (QA 7.1) |
| H4. Analytics and error monitoring | v1 | | No analytics cookies in MVP |
| H6. Wider board on desktop (NEW, Decided; design requirement) | MVP | AC needed | The court uses more of the screen width on desktop. Today the design centres the board with a 320 px side panel and limits it by viewport height (DS 6.4, line about the centred board). At 1280x720 and 1440x900 the full court is width-limited by the panel, so the panel should become narrower, collapsible or overlaid. Proposal for the designer to confirm: the full court is at least 85% of the viewport width at 1280x720 and 1440x900 with no vertical scroll of the board; no fixed narrow maximum width; on ultra-wide screens it grows until the height limit. The full court stays 40x20 m (2:1). The half court is different by decision 15: goal at the top, stretched to the whole available board width (A18), so the 85% width proposal applies to the full court and the half court simply fills the board area. Applies on top of H1; golden images at 1280x720, 1440x900, 1920x1080 |
| H5. Privacy notice and account deletion | MVP notice; deletion process manual | AC needed | QA X12, OQ-9. The notice also states that no Telegram ID is shown to anyone (I15) and that a platform Admin who is appointed team admin through someone else's link can read that team's tactics (OQ-D5). Now covers the member list and team data (section 6a) and, since photos are MVP (decision 14), roster names and photos, the team admin's consent responsibility, immediate removal, the backup period placeholder (OQ-D3) and GIF copies that cannot be recalled; wording proposal in 6c. OQ-9 is a release gate |

### EPIC-I. Teams, roles and invitations (REWRITTEN, decisions 4 and 9)

Admin console (platform level, Admin role only):

| Story | Pri | AC | Note |
|---|---|---|---|
| I1. Admin creates a team (name) | MVP | AC needed | Only an Admin can create a team (supersedes OQ-T2). No self-service creation, so no per-user team quota |
| I2a. Admin sees the list of teams and each team's member list (team admins and players, with name and role) | MVP | AC needed | Decided (OQ-R4). Shows nothing about tactics, drafts or comments, not even counts or storage use. Never shows any Telegram ID, username or numeric ID (I15). Admin does not see pending invitation links |
| I2b. Admin renames a team | MVP | AC needed | |
| I2c. Admin deletes a team (irreversible) | MVP | AC needed | Decided (OQ-R5): hard delete of its tactics, comments, drafts and memberships, and cleanup of stored files (GIFs, thumbnails, any Storage objects) for that team. No grace period, no restore. Proposal: a typed-team-name confirmation and a plain warning that this cannot be undone and that players cannot recover their drafts. Deletion must complete or retry until nothing of the team remains; QA checks that no stored object stays reachable. Platform backups may keep copies for a while (devops to state the period for the privacy notice) |
| I12. Admin appoints and removes team admins of a team | MVP | AC needed | Only the Admin does this. Several team admins per team are allowed (Decided); at least one must remain (C-27, Decided: removing, demoting or leaving as the last team admin is refused for everyone, including the Admin; an Admin who wants an empty team deletes it). Because the Admin does not know people's Telegram IDs, the Admin creates a team-admin invitation link (same single-use mechanism as I3, role team admin); an existing player of that team can also be promoted by the Admin from the team's admin dialog (OQ-R3) |
| I13. Admin role is added by hand (dev/ops step) | MVP (procedure, no screen) | AC needed | Decided (OQ-R1): the first Admin is added manually during development; no bootstrap or Admin-management UI in MVP. Revisit before production: a documented, repeatable procedure and a guard so the last Admin cannot be removed. An existing platform administrator of the other tools gets no futsal rights automatically |
| I15. No Telegram ID is ever visible (NFR with tests; NEW, Decided = default, decision 20, OQ-D6) | MVP | AC needed | Users have an opaque UID (u_ plus random); the Telegram ID lives only in a server-only index. Members, team admins and the Admin never see a Telegram ID, username or numeric ID in members, tactics, comments, roster, invitations or error answers. Acceptance: an ID-leak scan over every document and API answer readable by a member or the Admin finds no Telegram ID or tg-style UID (devops N43); UIDs do not reveal the Telegram ID (format u_ plus 20 random characters, nothing encoded). N-15 (Decided = default): a user's OWN profile may show his own Telegram username read-only to himself; no list, member view, Admin console, tactic or comment ever shows it |
| I14. Admin has no access to team data (requirement with tests) | MVP | AC needed | Admin cannot read, list, count, search, fetch thumbnails or GIFs of, or comment on any team's tactics, comments or drafts, via UI or API or guessed links. The same holds for the roster, squads, photos and stickers of a team (EPIC-J): the Admin sees member accounts, not roster players. If the same user is also a team admin or player of a team, access to that team comes only from that role. Admin self-appointment (Decided = default, decision 20, OQ-D5): the creator of a team-admin invitation cannot accept it; an Admin who is appointed team admin through ANOTHER person's link, or who is a Player of the team and promotes HIMSELF (decision 21; promotion audited: who, team, when, visible to the team's team admins), reads that team's tactics by design as a team admin. Admin blindness can therefore be bypassed on purpose; the member list shows the Admin and the privacy notice states it. Part of the isolation suite (R7) |

Team level (team admin and player):

| Story | Pri | AC | Note |
|---|---|---|---|
| I3. Team admin invites a player: creates an invitation link for one person, copies it, sees pending invitations and can revoke one | MVP | AC needed | "Adds players" means this. Single-use, 7-day expiry, revocable (OQ-R3). Only the team admin of that team; a team admin cannot invite into another team |
| I4. Player accepts an invitation: open link, see the team name only, log in with Telegram if needed, join as Player | MVP | AC needed | Works in the Telegram in-app browser (R11); guest board preserved (D5). A user who is already in other teams may join another (Decided); proposed cap of 5 teams per user (not a decision), refused with a clear message beyond it. Joining a team the user is already in just opens it. Used, expired, revoked, malformed, unknown and deleted-team links all show ONE neutral "not available" page (C-08, Decided; distinct messages would leak state) |
| I5. Players list (name, picture, role) for team members; team admin also sees pending invitations | MVP | AC needed | Visible to team members and to the Admin (Decided, OQ-R4); Telegram numeric ID never shown |
| I6. Team admin removes a player; a player may leave | MVP | AC needed | Content rules: the person's roster entry, photo and drafts are deleted immediately (decision 14, J12); shared tactics and comments follow OQ-D1 (default: they stay, detached from his name, unless he chooses to delete them). A team keeps at least one team admin |
| I7. Team switcher and current-team context (RESTORED, Decided via OQ-R6) | MVP | AC needed | Shown when the user has two or more teams; the library and the Save dialog act on the current team, which is remembered; a link to another own team's tactic switches context. A user who is Admin as well gets one more entry, the Admin console, in the same switcher |
| I8. Rename team picture, team settings by team admin | Later | | Not requested |
| I9. Transfer ownership, I10. Join approval, Coach role | DROPPED | | Replaced by the three-level model and single-use invitations |
| I11. Notifications of new tactics or comments through Telegram | Later | | OQ-23 |

### EPIC-J. Roster, squads, photos and stickers (NEW, decision 13)

Decided by the owner (decisions 13 and 14): team admin creates 4-player squads (4 field players, goalkeeper separate); pieces can use players' photos instead of coloured discs; the enemy side can use basic head stickers (built-in set, plus team-admin-only upload); small inline images only; immediate removal of a person's photo and data; consent for photographing minors is the team admin's responsibility. All of it is MVP. Details not stated by the owner stay Proposals (OQ-Q3, Q4, Q5, Q7, Q9, OQ-D1..D3).

| Story | Pri | AC | Note |
|---|---|---|---|
| J1. Team admin manages the team roster: add, edit and remove roster players (name, board short name up to 12, shirt number up to 3) | MVP (Decided: photos and squads in MVP; details Decided = default) | AC needed | Roster players need no login account (OQ-Q1). Team content: visible to the team, never to the Admin (I14). Limit 30 per team (OQ-Q9) |
| J2. Team admin creates, renames, edits and deletes squads: a named group of exactly 4 field players from the roster | MVP (Decided, decision 14: 4 field players, goalkeeper separate) | AC needed | The goalkeeper is not part of a squad (OQ-Q2). A player may be in several squads. Up to 12 squads (OQ-Q9) |
| J3. All team players see the roster and squads and can use them; only team admins change them | MVP (Decided = default, OQ-Q3) | AC needed | A player of the team cannot edit; a user outside the team sees nothing |
| J4. Apply a squad to Side 1 or Side 2 (quick pick), and pick a goalkeeper from the roster | MVP (Decided = default) | AC needed | Assigns identities (name, number) to the side's four field pieces in the squad's order, keeping their positions; "arrange in formation" is a separate action (OQ-Q4). Editing a piece label by hand afterwards detaches that piece from the roster player. Not available while recording (identity is locked like labels, section 5 item 11) |
| J5. Tactics store piece identities by reference | MVP (Decided, C-04) | AC needed | A saved tactic keeps, per piece, the roster player reference and a snapshot of the shirt number only; name and photo are read live from the roster. If the roster player is removed, the piece falls back to a numbered disc, so deletion really removes the person's name and photo everywhere (OQ-Q9). Steps and recording are unaffected |
| J6. Roster photos: the team admin uploads a photo per roster player; resized and cropped on the device to 128x128 WebP and stored inline in the roster record (no Storage); it shows inside the piece with a side-coloured ring | MVP (Decided, decision 14) | AC needed | Consent statement, crop, limits, privacy notice (6c, OQ-Q5, OQ-Q6). Number stays visible as a small badge; name stays available as the caption and accessible name |
| J7. GIF with photos: at export, a clear choice to include or exclude photos | MVP (with J6; first to simplify, see cut order) | AC needed | Default "without photos" (OQ-Q7). The export confirmation appears only when photos are on the board |
| J8. Opponent stickers: a very basic built-in set of simple head icons (bundled, no upload) for pieces of the enemy side | MVP (Decided, decision 14: "very basic, nothing fancy") | AC needed | Pieces of the enemy side only; no Unicode emoji, for rendering parity in board and GIF (OQ-Q8). The library must not contain a ball-like image (A17). Guests may use it (no storage needed) |
| J9. Opponent stickers uploaded by the team admin only into a per-team library, simple head-style images | MVP, minimal (Decided in scope, decision 14; first thing to cut) | AC needed | Same small inline pipeline as photos (square crop, 128x128 WebP proposal), up to 20 per team (Decided = default, C-02). Risk kept basic: third-party images of identifiable opponents (possibly minors), copyright, and no platform review (the Admin cannot see content); the upload dialog carries the same permission statement as photos and says to prefer drawings or icons (6c). Players only choose |
| J10a. Optional link between a roster player and a team member, set by the team admin | MVP (Decided = default, OQ-D2) | AC needed | Needed so that when a player removes himself, his roster entry and photo go at once. Unlinked entries need the team admin to act (J12) |
| J10b. A player uploads his own photo; Telegram picture as an opt-in | Later | | Never automatic (OQ-Q5) |
| J12. Immediate removal of a person's roster entry, photo and other data: by the player himself when leaving, by a team admin when removing the player from the roster or the team, and by a team admin on behalf of a roster player without an account | MVP (Decided, decision 14) | AC needed | Hard delete in the same operation; no soft delete; details and wording in 6c. Also part of team deletion (I2c) |
| J11. Lineups (squad plus goalkeeper presets) and substitutions as recorded steps | Later | | Futsal has rolling substitutions; not part of this decision |

### MVP scope summary (approved with the defaults; updated in Draft 03)

Board: Side 1 and Side 2 with one goalkeeper each, ball always distinct from all pieces (A17), full and half court with per-view layouts, Reset per view, three board themes chosen per viewer in Settings only, simultaneous actions in a step with merge, add-to-step and split (B6, B12, B13), a wide desktop board (H6), keyboard movement, bounds, labels, a Settings menu (gear) holding all colour settings (A16).
Recording: record, steps made of one or more simultaneous actions (default one drag per step; add-to-step toggle; merge with previous; split), step list with a title (80 characters) and an optional description, stop, parallel playback, operation-based Undo. Merge and split on the unsaved recording only; on saved tactics v1.
Export: GIF download in the viewer's current theme; guests may export; the Download GIF button is visible after recording or playback and on the tactic detail (C5).
Access (roles): Telegram login only. Admin (platform level) creates, renames and deletes teams, sees team names and member lists, appoints team admins, and sees no tactics, drafts or comments. Team admin invites and removes players of his team and can do everything a player can; a team can have several. Player creates, records, shares and comments within a team and can be in several teams (proposed cap 5) with a team switcher. Invitation by single-use link. The first Admin is added by hand during development. Drafts private, tactics shared with the team; team link for members; no public viewing, public link or gallery.
Library: save into the current team, list, open, rename, delete, edit titles, descriptions, labels and colours; local persistence of the guest board and of the theme.
Roster, squads, photos and stickers (Decided, decision 14; all MVP, cheap inline approach): team admin manages the roster and 4-player squads with the goalkeeper separate (J1-J3); players apply a squad and pick a goalkeeper for Side 1 or Side 2 (J4); tactics store identities by reference (J5); photos cropped to 128x128 WebP stored inline in Firestore, no Storage (J6); GIF photo choice (J7); a very basic built-in head sticker set for the enemy side (J8); team-admin-only sticker upload, minimal (J9); optional link roster-to-member (J10a); immediate removal of a person's photo and data (J12). Cut order and phased delivery: section 6c.
Discussion: a flat comment thread on the whole tactic, minimal (recommended MVP, OQ-R8; otherwise v1).
Platform: privacy notice and manual account deletion (the Admin sees member lists, so the notice covers it); responsive; languages per OQ-8; board-level accessibility baseline.
Out of MVP: comment editing (deletion itself is in MVP minimal, decision 17), tags and search, copy to drafts, profile sync of theme, GIF theme choice, Admin-management UI, public links (Later), global gallery (not planned).
Release gate: the platform questions in section 10.5 (at minimum PP-1) must be answered before backend work starts; the product name (OQ-11) before bot and domain creation; before production the Admin bootstrap procedure is documented (OQ-R1).

Detailed list of stories:

A1-A7, A12-A17; B1-B4, B6, B10-B13; H6; J1-J10a, J12 (phase 4, section 6c); C1, C4 (current theme), C5; D1, D2, D3, D5, D7 (local); E1-E4, E6a; F1, F3 (minimal, pending OQ-R8), F8; H1, H2, H5 (notice); I1, I2a-I2c, I3-I7, I12, I13 (procedure), I14; board-level accessibility baseline.

Moves to v1: copy (F6), tags and search (G), D4, comment moderation extras, profile sync of theme, GIF theme choice, merge and split on saved tactics. Later: players' own photos and Telegram picture opt-in (J10b), lineups and substitutions (J11).
Removed or dropped: allowlist admin screen (D6), public gallery (F2), Coach role, team Owner, ownership transfer, join approval, self-service team creation, 30-day team-deletion grace period.

Effect on size (re-estimate against the previous Draft 03 MVP): team stories now are the Admin console (I1, I2a-c, I12), invitations (I3, I4), lists and removal (I5, I6), switcher (I7) and the Admin-blindness requirement with tests (I14): about nine stories against six before, but no self-service creation, quotas or approval flows. Added elsewhere: A16, A17, C5, B3 split, minimal comments (F3). Net: MVP grows by roughly seven stories and by one more security test area (Admin blindness). Simultaneous actions add B6, B12, B13 (three stories plus changes to B2, B4, B10 and C1), the most delicate being the recording data model and Undo; the wide board (H6) is a design requirement with little build cost. Roster, squads, photos and stickers (decision 14) add about ten stories (J1-J10a, J12), still isolated from the recording core; delivery in three phases and an ordered list of what to cut first are in section 6c. Cheaper alternatives to the earlier options are folded into that cut list. If MVP must shrink further, B12 split and merge refinements only, not B6: the multi-action data model and parallel playback must exist from the first release because retrofitting the schema is costly (the schema was already prepared in Draft 02). Cheaper options if the owner wants a smaller MVP: (1) make team CRUD a hand-run dev/ops procedure with no Admin screens (removes I1, I2a-c, I12 as UI, in line with how the first Admin is already added by hand); (2) keep comments in v1 (OQ-R8). Both are recommendations only.

## 6b. Board themes (Decided; details are proposals)

Decided: three themes (Wood, White with lines, Blue). The theme is a per-viewer preference, not part of the tactic. Watching someone else's animation, including a shared link, lets the viewer switch theme; it affects only that viewer.

Consequences:
- The saved tactic holds no theme field. Two viewers of the same tactic may see different themes at the same moment; the author's current theme at save time is irrelevant.
- The single renderer (A6) takes the theme as a parameter, so board, playback, thumbnail and GIF all share it. Because the theme is a pure rendering input, switching is safe at any moment, including mid-recording (it changes no recorded data) and mid-playback (position kept).
- Piece readability: goalkeepers are blue (decision 1) and the Blue theme court is blue, so the goalkeeper must stay identifiable by the side ring and "GK" badge (A3, not colour alone) and by contrast against each theme. Side colour similarity warnings (A6) must also consider the theme background. Designer defines this per theme.
- The dark-theme non-goal is about the interface chrome (section 8); board themes are separate. Blue is a darker board but does not imply a dark UI.

Recommendation, MVP vs v1:
- MVP: A15, B11, F8 (theme chosen only in Settings, which must be reachable on the board, in playback and on the tactic detail; no other switch, decision 12), D7 local persistence for everyone, C4 GIF in the viewer's current theme. Reason: the renderer is shared, so a theme is a token set plus a parameter, cheapest to build now and costly to retrofit into golden images, GIF palette and thumbnails later.
- v1: D7 profile sync (unless the platform already offers a user-settings store, devops to say), C4 explicit GIF theme choice in the export dialog.
- Fallback if MVP must shrink: ship Wood only with the theme as a parameter in the renderer, and add the other two in v1. Not recommended, since the owner has now stated it as a requirement.

Acceptance notes (all AC needed; QA to cover):
- Switching theme mid-playback does not alter tactic data, step list or playback position, and does not change what any other viewer sees (test with two sessions on the same tactic).
- The theme preference persists across reload and, for a logged-in user, across devices once sync exists (v1).
- Guest preference persists locally and carries over on login according to OQ-B5.
- The exported GIF matches the theme chosen at export; every theme meets the GIF size budgets (AC-C1-2 and M2).
- Saving a tactic and reopening it never changes or stores a theme; opening another user's tactic never overwrites the viewer's theme.
- Golden-image and renderer-parity tests (QA-2, QA-9) run for all three themes on board, thumbnail and GIF.
- Contrast, goalkeeper identifiability and not-colour-alone (H3 baseline) are checked on each theme.
- The theme selector in Settings works by keyboard and touch and is labelled with names, not colour alone; no theme control exists anywhere else (toolbar, playback bar, tactic detail), and Settings is reachable on each of those screens.

## 6a. Team model: consequences and proposals

All items here follow decisions 4, 9 and 11 (the three-level role model and the owner's answers) and the approved defaults that were not superseded. The Owner/Coach/Member model of the earlier draft no longer exists.

Roles and permissions (Decided where marked; the rest follows from them):

| Capability | Admin | Team admin (of his team) | Player (of his team) |
|---|---|---|---|
| Use the board, record, export GIF | Yes | Yes | Yes |
| Create, rename, delete teams (hard delete, irreversible) | Yes | No | No |
| See team names and member lists | Yes (Decided) | Own teams | Own teams |
| Appoint and remove team admins | Yes | No | No |
| Invite players, see pending invitations, remove players | No | Yes, own team only | No |
| Save tactics, keep own drafts, share with the team | No (not by this role) | Yes | Yes |
| View tactics shared with the team | No | Yes | Yes |
| Read any tactic, draft or comment of any team | No (Decided) | Only own team's shared items, never others' drafts | Same |
| Comment on a tactic (MVP minimal or v1, OQ-R8) | No | Yes | Yes |
| Delete own comments (the comment's author) | No | Yes | Yes |
| Delete any comment in his team (moderation; Decided, decision 17) | No | Yes | No |
| Delete others' comments on own tactic as tactic author (not granted; OQ-R7b decided: no) | No | No | No |
| Edit or delete another ACTIVE member's tactic | No | No | No |
| Promote himself to team admin of a team where he is already a Player (decision 21; audited, proposal) | Yes: the Admin, if also a Player there, MAY; this bypasses Admin blindness by design | n/a | No |
| Delete a tactic authored by a FORMER member, shown as "Former member" (Decided = default, decision 20, OQ-D4) | No | Yes (delete only, no edit) | No |
| See a Telegram ID of any user | No | No | No |
| Leave a team | n/a | Yes, unless last team admin | Yes |

A user may hold several roles (for example Admin plus Team admin of one team, or Player in two teams). Rights are the union of roles, but the Admin role contributes no data rights: the same person sees a team's tactics only through a Team admin or Player role in that team. The interface should keep the two contexts visibly separate (Admin console versus a team) so the Admin never believes he sees team data through the console.

Visibility, replacing the old public concept: Draft (author only) and Shared with team (members only). Nothing is visible across teams. Whether anything is visible to the whole internet is the new owner question OQ-T1.

Comments: attached to a tactic, so they belong to the tactic's team and are visible only to its members. Unsharing a tactic hides its comments from everyone except the author (follows AC-F3-11).

Telegram login and invitation (replaces the reusable invite link; OQ-R3 is open for details): a team admin creates an invitation link for one person. Opening it shows the team name only (not members, not tactics), then Telegram login if needed, then join as Player. The same login flow serves the normal entry. Someone with no account and no valid invitation is refused (`invitation_required`, 403, no account created, D2) and sees the message to ask a team admin for an invitation; only a FORMER member (left or removed, still with an access record) can log in without a team and lands on the no-team screen; the board is always one click away and never blocked (N-02). There is no "create a team" button for ordinary users. This restores the control the old allowlist gave: nobody gets into a team without a team admin's invitation, and teams only exist if an Admin created them.

User in several teams (Decided): a player may belong to several teams, so the team switcher stays in MVP. Each tactic and its comments live in exactly one team, scoped to it. The cap of 5 teams per user is a PM proposal, not a decision (the owner set no limit).

Admin and team data (Decided): the Admin sees team names and member lists only. He cannot read, count or search tactics, drafts or comments, and cannot be given that access by the Admin role. Deleting a team is a hard, irreversible delete of everything in it (I2c).

Team switching: the library and Save dialog act on the current team. The last used team is remembered. A link to a tactic of another team the user belongs to opens that tactic and switches context; a link to a team the user is not in shows "not available".

Privacy: team names, members and tactics are not discoverable by anyone outside. Invitations are the only entry. Members see each other's Telegram display name and picture but not the Telegram ID or username unless Telegram shows it. The Admin also sees member lists (Decided), so the privacy notice (H5) must say that membership lists are shared inside a team and with the platform Admin, and OQ-9 (minors and EU) matters more because youth-team members appear in lists. Drafts are private even from team admins and the Admin. Because hard delete is irreversible and the Admin cannot see what is inside, the delete dialog wording is important (I2c).

Effect on the earlier allowlist and Owner proposals: the allowlist, the Owner role, the Coach role, self-service team creation and the reusable open invite link are all dropped. Access control is now: nobody gets an account without a valid invitation (D2, `invitation_required`), and only an invitation from a team admin puts him in a team, and only an Admin creates teams. Cost and abuse control come from that gate plus per-team limits (tactics per team, players per team, comment and request rate limits), not from user quotas on team creation. The remaining weak point is a leaked or forwarded invitation link; single-use links with expiry limit it (OQ-R3).

## 6c. Squads, photos and stickers: consequences (decisions 13 and 14; details marked Proposal)

Interpretation of "squad": in futsal a "four" (also called a line) is the four field players on court, rotated as a unit while the goalkeeper usually stays. A side has 4 field players plus 1 goalkeeper (decision 1), so a squad maps exactly onto the four field pieces of a side. Recommended: a squad is exactly 4 field players, goalkeeper excluded; the goalkeeper is picked separately. A "lineup" (squad plus goalkeeper) is Later (J11). Decided by the owner (decision 14, OQ-Q2 closed): a squad is the 4 field players, the goalkeeper is separate.

Roster versus accounts: a squad is made of roster players. A roster player is not a login user. Youth teams especially have players without Telegram accounts, and players who do log in are members (section 6a). Linking the two is optional and Later (J10). Consequences: the team admin does the data entry; a person can be on the roster without ever consenting to a platform account, which raises the privacy points below.

Who does what (Proposal, OQ-Q3): the team admin manages the roster and squads (owner-stated for squads). All players of the team can see and use them. Nobody outside the team, and not the Admin, can see them: the roster, squads, photos and stickers are team content, covered by the Admin blindness rule (I14). The Admin still sees member (account) lists only.

Using squads on the board (OQ-Q4): pieces always exist (five per side, decision 1), so "placing a squad" means assigning identities, not creating pieces. Quick pick: choose a squad for Side 1 or Side 2, optionally a goalkeeper; name and number land on the side's four field pieces in squad order. Positions are kept; "arrange in formation" is an explicit separate action (Reset already returns the view to default positions). Either side may be our team or the opponent, so the same board supports both. Identity is locked while recording, like labels and colours (section 5 item 11), so steps never depend on identity changes. Switching identity mid-tactic as substitutions is Later (J11).

Photos (J6):
- Display: the photo fills the piece circle; the side-coloured ring stays so the side remains identifiable; the shirt number moves to a small badge; the name caption stays. The goalkeeper keeps the "GK" badge and a blue ring segment, because a photo replaces the blue disc (decision 1 must not break; designer to design).
- Who uploads: the team admin only (Proposal, OQ-Q5; in MVP). Players uploading their own photo needs the roster-to-account link, so it is Later. The Telegram profile picture is never imported automatically (it was shared with us to log in, not to be shown to a team), only as an explicit opt-in Later (OQ-Q5).
- Consent record (Decided, decision 21; N-14 and O-4 of QA): the TEAM ADMIN confirms consent through a checkbox in the upload dialog every time he uploads a photo or a sticker (one flow for both). What is recorded, minimal: who (team admin's opaque UID), when (timestamp), for which roster entry (or sticker id), and the version of the consent text; nothing else. The record is stored with the photo or sticker and is deleted with it (immediate deletion, J12). The Admin cannot read it.
- Photo output format (N-14 of QA, Decided = default): 128x128 WebP; where the browser cannot encode WebP (older Safari on the older Tier-1 iPad) the JPEG fallback stays: JPEG at 128x128 with the same limits, and the rules accept both. Feature detection is required; QA verifies on the older iPad.
- Privacy and minors (Decided, decision 14): photos of identifiable people, often children in youth futsal, are personal data. The owner accepted that consent for photographing minors is the team admin's responsibility. Photos are optional and a roster entry can stay without one; they are visible only to the team (no Admin access, no public URL); the privacy notice (H5) covers roster names and photos, who sees them and how to ask for removal. Because photos are now MVP, OQ-9 (EU users, minors) is a release gate for them, not a later item. Proposed wording follows this section ("Wording proposal").
- Immediate removal (Decided, decision 14; J12): a person's photo is removed immediately, together with all their other data, when (a) the player removes himself (leaves the team), (b) a team admin removes him from the roster, or (c) a team admin removes him from the team. Because the photo is stored inline in the roster record in Firestore there is no Storage object, no bucket soft-delete retention and no separate cleanup step: one delete removes it. "All their other data" is read as: the roster entry with name, number and photo, the link to his account, his drafts, his pending invitations and his profile data held by the team; his team-shared tactics and comments are team content and follow OQ-D1 (default: they stay, detached from his name, unless he chooses to delete them when leaving). Tactics keep only a shirt-number snapshot (J5), so no name or face remains in any tactic (devops' 7a.4 says tactics keep a name snapshot; PM asks devops to align: number only). Deleting a team removes everything (I2c).
- Roster players without accounts: they cannot act for themselves in the app, so the team admin deletes the entry on their behalf, immediately, when the person (or a guardian) asks. The privacy notice names the team admin as the contact for such requests; the platform owner is the fallback if a team admin does not act (the platform owner can remove the entry or the team, though he cannot browse content). A member who has an account but no link (J10a) to a roster entry must ask the team admin, because the system cannot know which entry is his: the leave dialog says so, and lists linked entries that will be deleted.
- Backups: the platform's Firestore may keep deleted documents through point-in-time recovery or scheduled backups (devops flagged this and it is unchecked). The promise to users is therefore "removed from the app immediately; copies in platform backups, if any, expire within [period to be confirmed by devops]"; no stronger promise until devops verifies. Copies already downloaded as a GIF or screenshot cannot be recalled (OQ-D3).
- Storage and limits (Decided in approach, numbers are Proposals; OQ-Q9): small inline images only, never a full-size photo. The input is JPEG, PNG or WebP; any input larger than 10 MB (about 24 megapixels, devops 7a.3) is rejected before processing with a clear message, and anything smaller is resized on the device. The user picks a square crop, which is re-encoded to 128x128 WebP (about 4 to 8 KB) with EXIF, location and other metadata removed; the original is never uploaded or kept. Phones that send HEIC arrive as JPEG; direct HEIC is rejected with a message. 30 roster entries per team keeps a team under about 0.3 MB. Cost is negligible; the risk is privacy, not storage.
- Moderation: the Admin cannot see team content (decision 9), so the platform cannot review uploads. Mitigations: only team admins (accountable, known) may upload, content is private to the team, the platform owner can delete a whole team, and there is NO reporting feature (owner, decision 21): moderation is deletion by the team admin only. Deliberate gap, accepted.
- Performance and offline: the board must stay draggable within the M1 budget (2.5 s) even with photos; pieces first appear as numbered discs and photos fade in when loaded. Photos need the network and a login; the board still works offline after first load with numbered discs (M4, OQ-16). Photos are not cached beyond the normal browser session cache, to avoid leaving children's photos on shared devices. A failed or deleted image always falls back to the numbered disc; the board never shows a broken image.
- Sharing: team members see photos through authenticated loading only. Any future public link or outside viewer (F7, not planned) must render without names and photos. Guests have no roster and see none.
- Accessibility: the piece keeps a text label: accessible name "Side 1, number 7, Ivan, goalkeeper" is unchanged by the photo, photos are decorative; the side ring keeps at least 3:1 contrast against the photo edge and the court on every theme (WCAG non-text contrast, designer sets the ring stack as in DS); number and side stay readable without relying on the face; on small phones the piece is about 30 px, so recognising faces is unrealistic; designer decides whether the renderer falls back to the number below a size.

GIF export with images (J7): the GIF encoder uses a limited palette, and photos dither badly and enlarge files at small sizes, which presses on the 3 MB target and 8 MB cap (R1, M2). Recommendations: draw photos from the already loaded images, use an adaptive palette per GIF (the fixed-palette assumption in R1 must be revisited by the spike), cap piece image size, and fall back to flat discs automatically if the budget fails. Privacy: a GIF leaves the platform, so at export show a clear choice "with photos / without photos", default without photos (OQ-Q7). QA re-runs the size, time and parity budgets with ten photos and eleven moving pieces.

Stickers for the enemy side (J8, J9; OQ-Q8):
- Decided (decision 14): "let's see, but very basic head stickers, nothing fancy". The opponent is not on our roster, so a sticker is chosen per piece, or for all five pieces of the enemy side at once, from: (1) a very basic built-in set of simple head icons (bundled; zero storage, no moderation, identical rendering in board and GIF, usable by guests): proposal of about 12 neutral heads, no faces of real people, no ball-like image; (2) team-admin-only upload of simple head-style stickers through the same small inline pipeline (J9). Unicode emoji are not used (glyphs differ by device and break renderer parity, R13).
- Proposed limits for uploaded stickers (kept minimal): same formats, 10 MB input rejection and metadata-stripping re-encoding as photos, output square 128x128 WebP with transparency kept (devops 7a allows up to 256 px; PM proposes 128 to stay basic and small), up to 20 per team, names up to 30 characters, only the team admin uploads and deletes, players choose. A sticker deleted by the team admin falls back to the plain disc everywhere.
- Risk kept small, flagged: team-admin uploads can contain photos of identifiable opponents (possibly minors who never consented) or copyrighted images, and the platform cannot review content. Mitigations that keep it basic: the upload dialog asks for simple head-style drawings or icons and carries the same permission statement as photos, the responsibility sits with the team admin (as for minors), content is private to the team, deletion is immediate, and there is no reporting feature (decision 21). If the owner prefers zero risk, cut J9 first (cut order below).
- Stickers also appear in GIFs; the with/without choice (J7) applies to photos only. Built-in stickers contain no personal data, so they are always included; uploaded stickers follow the photo rule.

Interaction with the ball rule (A17) and themes (6b): the ball stays identifiable by shape cues (size, pattern, white outline, always on top) and by a colour distinct from the side rings and the goalkeeper ring on every theme; the ball's colour rule is evaluated against the rings and discs the product controls. It cannot be evaluated against arbitrary photo or sticker content, so the ball is never identified by colour against an image alone, and the built-in library must not contain ball-like icons. Themes change only the court and ring contrast; photos and stickers are not recoloured by a theme, and the ring is designed to remain visible on Wood, White and Blue.

Decided scope (decision 14, OQ-Q10 closed): Option B, but built the cheap way. MVP includes roster, squads, photos, built-in head stickers and minimal team-admin sticker upload (J1-J10a, J12). With inline images in Firestore there is no Storage service, no new product on the platform bill, no bucket retention, no signed or token URLs and the images are same-origin for the GIF encoder. What remains is real work:
- Client-side image pipeline (decode, orientation, crop UI, 128x128 WebP, size check, input rejection), a new UI component with a crop dialog.
- Rules for inline fields (key allow-list, data URL prefix and length limit), tests for them, and the team-deletion cascade including roster, squads and stickers.
- Immediate-deletion flows (J12) and the leave dialog.
- The privacy notice, consent statement and the OQ-9 decision before launch.
- GIF with photos: palette and size work in the export spike, with/without choice, flat-disc fallback (R25).
- A larger QA surface (isolation, deletion, image limits, ring contrast on three themes).

Re-costed MVP (Proposal): the MVP is now very large. Roster and photo features add about ten stories (J1-J10a, J12) on top of the roles, simultaneous actions, themes and wide board already counted. Recommended delivery in phases inside the MVP, each releasable to the owner's test team: (1) board, recording with simultaneous actions, themes in Settings, wide board, GIF; (2) login, teams, roles, invitations, library, comments (minimal); (3) roster, squads, photos, stickers, immediate deletion. Phase 3 depends on phase 2 and on OQ-9; phases 1 and 2 do not depend on photos.

Phases (renumbered by the owner, 22.12.2026; this definition wins over the numbering in the paragraph above and in the older text of this file, where "phase 3" meant roster and photos and now reads phase 4): phase 1 guest board (live); phase 2 login, teams, library and comments built locally against the fake backend and the emulator; phase 3 platform port, staging and go-live of login and teams (the backend port into the platform repo, a staging project, real Telegram login, teams go live); phase 4 roster, squads, photos, stickers (depends on phase 3 and on OQ-9 and OQ-D3).

What to cut first if MVP must shrink (in this order; each step keeps the stated decisions as far as possible):
1. J9 team-uploaded stickers (keep the built-in head set).
2. J8 stickers altogether (enemy pieces use numbered discs and labels).
3. J7 export choice: simply never put photos in the GIF (the cheapest privacy-safe behaviour), photos stay on the board.
4. F3 comments to v1 (OQ-R8) and Admin screens replaced by the hand-run procedure (OQ-R9).
5. B12 split and merge refinements (keep the multi-action data model B6).
6. J6 photos themselves, falling back to roster names and numbers only (the earlier Option A).
Never cut: Admin blindness and isolation tests (I14, R7), team deletion cascade (I2c), immediate removal of a person's data (J12), per-view layouts, and the multi-action step model.

Wording proposal for the privacy notice and terms (to be reviewed by the owner and, if the owner wishes, a lawyer; not legal advice):
- Photos and names: "Team admins can add players' names, shirt numbers and photos to a team roster. Photos are small and are shown only to members of that team. By uploading a photo, the team admin confirms that the person shown, or for a person under 18 a parent or guardian, has agreed to its use in this app. The team admin is responsible for obtaining and keeping that permission."
- Upload dialog statement (checkbox): "I have the permission of this person (or their parent or guardian) to use this photo in this app. For stickers: I will not upload photos of identifiable people without their permission."
- Removal: "A photo and the player's roster entry are removed immediately when the player leaves the team, when a team admin removes the player from the roster or the team, or when the team is deleted. A player without an account can ask their team admin, who removes it on their behalf. Copies already downloaded, for example a GIF or a screenshot, cannot be recalled. Copies held in platform backups, if any, are deleted within [period to be confirmed]."

## 7. Contradictions resolved

| # | Contradiction | Resolution |
|---|---|---|
| X1 | E3 (edit saved tactic, MVP) vs B5 (edit steps, v1) | E3 allows rename, labels, colours and step text. Step delete, reorder and duration stay in B5 (v1). Owner confirms (OQ-10) |
| X2 | E1 (save needs login) vs D5 and E6 | D5 and the local part of E6 move to MVP. The login flow returns to the Save dialog with the board intact |
| X3 | "Draft" private or unlisted | Decided: draft is private to the author. Unlisted is Later (F5) |
| X5 | F1 public viewing vs D2 allowlist | Superseded: the allowlist is gone; F1 now opens for team members only |
| X6 | Unmeasurable metrics | Replaced by M1-M4 (section 1) |
| X9 | Guest export undefined | Guests may export a GIF (OQ-6); client-side encoding so no backend cost |
| X10 | Accessibility v1 but contrast check MVP | Keep contrast check (A6); add board-level accessibility baseline to MVP |
| X15 (new) | Role model (decision 9) vs earlier defaults (OQ-T2 self-service teams, OQ-T3 Owner/Member, OQ-T5 reusable invite) | The role model wins. Defaults replaced as listed in change log items 12 and 14; the other approved defaults stay |
| X16 (new) | "Team admin can do everything a player can" vs moderation | Read strictly, a team admin cannot delete others' tactics or comments. Comment deletion by team admin was raised as OQ-R7 and is now Decided (decision 17): a team admin deletes any comment in his team, never others' tactics |
| X17 (new) | Admin "no access to team data" vs Admin sees member lists (Decided) | Reconciled: member lists (accounts, names, roles) are visible to the Admin; the team roster of players (EPIC-J) is team content and is not, content (tactics, drafts, comments, their counts, thumbnails, GIFs) is not |
| X18 (new) | Ball colour rule (A17) vs default yellow ball and yellow Side 2 (DS) | One of the two must change, or the ball colour is derived (OQ-R11); designer resolves |
| X19 (new) | Non-goal "no rosters" vs roster and squads (decision 13) | Non-goal narrowed to "no club management"; the roster is only a labelling and squad list (section 8) |
| X23 (new) | QA AC-A2-5 and R9: view aspect ratio and markings match the reference and the Laws of the Game vs half court stretched (decision 15) | The full court keeps true proportions and is the only one checked against the Laws of the Game; the half court is declared schematic and not to scale, with its own stretch rule (A18) |
| X24 (new) | Metre-based rules (threshold, keyboard step, margin) vs non-uniform half court | Redefined in px and normalised terms (section 5; section 11) |
| X20 (new) | Admin blindness vs photos and stickers the platform cannot review | Accepted gap: only team admins upload, content is team-private, whole-team deletion exists, no reporting feature (decision 21) |
| X21 (new) | Immediate removal of "all their other data" (decision 14) vs OQ-T6 (30-day draft deletion, shared tactics and comments stay) | Personal data and drafts go immediately; shared team content follows OQ-D1 (default: stays, anonymised, opt-in delete) |
| X22 (new) | Devops 7a.4: tactics keep a name snapshot vs deletion of a person from everywhere | PM requires a shirt-number snapshot only; name and photo are read live from the roster (J5) |
| X11 (new) | Exact restore on court switch (QA AC-A2-2) vs moving out-of-view pieces to slots (designer) | Decided: per-view layouts. Full layout always restores exactly; slots apply only to the first creation of the half layout |
| X12 (new) | Persona "viewer on a public link", gallery and "share link works for guests" vs team isolation | Public viewing is removed from MVP and v1; reopened as OQ-T1 |
| X14 (new) | Non-goal "no dark theme in MVP" and "light only" (DS 2.4) vs a Blue board theme | The non-goal covers interface chrome only. Board themes are a separate, Decided feature (section 6b); the designer confirms the chrome stays light on every board theme |
| X13 (new) | Non-goal "no team management" vs Team model | Non-goal narrowed: a team is an access and sharing group, not a club tool (section 8) |

## 7a. Resolutions of QA contradictions C-01..C-32 (decision 19; source `docs/03-qa-review.md` section 4)

Rule: QA's proposed resolution is adopted unless an owner decision or gate says otherwise. "Handoff" names who must align their document; no other document was edited here.

| ID | Resolution (Decided = default) | Handoff |
|---|---|---|
| C-01 | Photo: 128x128 WebP, input at most 10 MB and about 24 MP; the prototype pipeline (96 px JPEG, 8 MB) is a design reference only | designer |
| C-02 | Uploaded stickers: 20 per team, 128x128 WebP (not 30, not 256 px) | designer, devops |
| C-03 | Built-in head stickers: one catalogue manifest decides the number (about 12); tests read the manifest | designer |
| C-04 | A tactic stores a roster reference plus shirt number only: no name, no image bytes, no data URL; name and photo are read live (J5). Immediate deletion then leaves no residue. This overrides DS 4.7/O43 (copies pictures) and docs/04 7a.1/7a.4 (name snapshot) | designer, devops |
| C-05 | Metric numbering is docs/01's: M3 unaided success, M4 zero backend requests and offline; backlog fixed | PM (done) |
| C-06 | Analytics NOT in MVP (v1 at the earliest); the guest zero-backend-requests metric M4 stays strict; if approved later: first-party, cookieless, logged-in only. STORY-099 moved to v1 | PM (done) |
| C-07 | Invitations: single-use, 7 days, revocable, no pre-adding by name; no reusable link, no username invitation; Admin issues a team-admin invitation link (I12) | designer, devops |
| C-08 | One neutral "not available" page for used, expired, revoked, malformed, unknown, deleted-team links | PM (done), designer |
| C-09 | No invitation: no account, 403, friendly message (D2) | devops |
| C-10 | NOT adopted from QA (QA: author, tactic author, team admin). Owner decided (decisions 17 and 19): comment author plus team admin; tactic author gets no extra right; Admin never | designer, devops, QA |
| C-11 | Merge of two steps moving the same piece is refused with a message, nothing lost | designer |
| C-12 | Merge keeps the previous step's title and description; dropped texts appear in the Undo toast | designer |
| C-13 | Split makes one step per action; finer "split last action" is v1 | designer |
| C-14 | Undo is operation-based, reverses merge and split with no time limit inside the recording | designer |
| C-15 | Add-to-step: the toggle only; no Shift-on-drop shortcut in MVP (a desktop shortcut may come in v1) | designer |
| C-16 | Reset disabled during active recording and playback; confirmation with step count when a finished recording exists; 8 s Undo snackbar | PM (done) |
| C-17 | At 100 steps a new-step drag is refused and the piece returns, message shown; warning at 80 | PM (done) |
| C-18 | One frame ratio: court area 2:1 (640x320) for thumbnails, detail and GIF in both views (not 1.7:1) | designer |
| C-19 | Ball colour is derived and read-only (OQ-R11); invariant: at least CIEDE2000 25 from Side 1, Side 2 and both goalkeeper blues on every theme; default ball white where the designer's safe set allows (yellow Side 2 conflict closed) | designer |
| C-20 | Theme control only in Settings; the prototype's header theme switch is prototype chrome and must not be built | developer |
| C-21 | Piece number: up to 3 characters, a text field (not digits 1-99); roster shirt number follows the same rule | PM (done) |
| C-22 | One value per limit, see OQ-12 | PM (done) |
| C-23 | Squads per team: 12 | designer, devops |
| C-24 | OQ-12 row corrected (picture 10 MB, no team "ownership") | PM (done) |
| C-25 | GIF has a caption strip with the step title and a credit line; credit text is a config constant until the product name exists (OQ-11); tests assert the strip, not the wording | designer |
| C-26 | One hold model: 0.5 s hold at the start, then per step 1.0 s move plus 0.5 s hold, loop forever; one `timeline()` | designer |
| C-27 | Last team admin: refused for everyone including the Admin | devops |
| C-28 | Two latencies: membership removal immediate (at most 5 s including open listeners); account disable at most 30 s | devops |
| C-29 | A tactic stores side colours, shirt numbers (not free-text names, decision 22), roster or sticker ids, court type, the initial layout and the steps' actions (no keyframes); never theme or piece style | PM (done) |
| C-30 | DS 3.6 arithmetic corrected by the designer (quoted figures fit 832 px, not 934 px); tests compute from the drawn width | designer |
| C-31 | Old AC references retired; backlog points to `AC-S<nnn>-n` of docs/03 section 5 | PM (done) |
| C-32 | A team admin has NO right to delete others' tactics; removed from STORY-061 | PM (done) |

## 8. Non-goals (proposed)

- No native mobile apps.
- No real-time collaborative editing.
- No video analysis, match statistics or player performance data.
- No club management: no schedules, attendance, chat or payments. A Team is an access and sharing group. A roster exists only as a list of names, numbers and (later) photos used to label pieces and build squads (EPIC-J); no player statistics, contracts, positions history or attendance.
- No payments or subscriptions.
- Futsal only at first.
- No login to use the board itself.
- No dark interface theme in MVP (light chrome only; DS section 2.4). Board themes are in scope (section 6b).
- No drawing tools or path recording in MVP. (Ball possession is no longer a non-goal, change log 27.)
- No global public gallery (pending OQ-T1).

## 9. Key risks

| # | Risk | Mitigation or decision |
|---|---|---|
| R1 | GIF export: client encoding is heavy on weak phones; server-side adds cost. Caption strip adds pixels | Early spike on the reference phone before UI is built. Fixed palette, Worker, progress and cancel. Fallbacks: smaller size, lower fps, shorter limit, server render (QA 9.3) |
| R2 | Telegram login: needs server-side verification, a bot and a domain; users without Telegram cannot enter | Reuse what the platform already offers (A1a); devops reports in `docs/04-platform-integration.md`. Verify payload server-side with freshness and replay checks (QA T1-T16). Match by numeric ID |
| R3 | Recording model ambiguity | Adopted in section 5; owner confirms OQ-4 |
| R4 (REWRITTEN twice) | Anyone with Telegram can log in; an invitation link leaks or is forwarded to a non-intended person | Only an Admin creates teams and only a team admin's invitation admits people; single-use, expiring, revocable links (OQ-R3); per-team limits and rate limits; the team admin sees pending invitations and the member list, and can remove a person |
| R5 | Abuse in team content (comments, pictures) | Smaller blast radius because content is team-only; comment author and team admin delete (decision 17); no reporting feature (decision 21) |
| R6 | Touch drag on phones: scroll, zoom, edge gestures, finger covers piece | DS section 10; QA 7.3 on real devices; lift-offset fallback (OQ-14) |
| R7 (RAISED) | Team isolation, draft and membership enforced only by backend rules; one leak exposes another team's tactics | Deny by default (A7). Cross-team isolation tests on every pull request: member of team A cannot read, list, search, comment on, fetch thumbnails or GIFs of, or guess links into team B (QA 7.5). Highest-severity test area |
| R8 | Platform assumption or quotas wrong | Devops confirms in docs/04; budget alerts |
| R9 | Court geometry credibility | Designer reference approved by owner; geometry checked against current Laws of the Game (QA flagged unverified) |
| R10 | Login loses the guest board (Telegram flow may redirect or open a popup), including on the invite path | D5 and E6a in MVP; AC-D1-5 extended to I3 |
| R11 | Telegram in-app browser quirks (popups, back button, swipe closes web view); members arrive there from invites | Tier 1 target; real-device checks (QA 7.3), including joining by invite |
| R12 | Privacy and legal: stores Telegram ID, name, photo; member lists inside teams and visible to the Admin; possible minors or EU users; platform may share identity with other apps | Privacy notice and deletion process in MVP; OQ-9; devops answers the identity-sharing question |
| R13 | Renderer parity: board, playback, thumbnail and GIF drift apart | Single pure renderer (A6); parity test (QA-2) |
| R14 | Unverified geometry or tokens drift between design and implementation | Golden images owned by designer and QA (QA-9) |
| R15 (new) | Coupling to the shared platform project: changes or quotas of other products affect this one; two repositories can drift | Documented, versioned API contract between UI repo and platform; devops assesses blast radius and quotas (docs/04) |
| R16 (new) | Teams with no team admin, orphaned drafts and content when people leave | A team keeps at least one team admin (I6, I12); OQ-T6 for content |
| R17 (new) | Scope growth: roles, Admin console, invitations and feedback stories enlarge MVP | Section 6 summary lists two cheaper options (hand-run team CRUD, comments in v1) |
| R20 (new) | Admin blindness fails: an endpoint, search, count, thumbnail, GIF or storage path exposes team content to the Admin role, or a multi-role user mixes contexts | Admin role carries no data rights in the backend rules (I14); tests for Admin with no team role and for Admin who is also a player; separate UI contexts |
| R21 (new) | Irreversible team deletion by an Admin who cannot see the content (mistaken delete, no restore, orphaned files) | Typed-name confirmation and clear warning (I2c, proposal); deletion that is retried until complete; QA checks no object stays reachable; backups period stated for the privacy notice |
| R22 (new) | Hand-added first Admin is an informal procedure and a single point of failure | Acceptable for development (Decided); document and add a last-Admin guard before production (OQ-R1) |
| R23 (RAISED) | Privacy of photos and names of roster players, many of them minors without accounts; consent; deletion of a person from everywhere; leakage through exported GIFs; deleted data surviving in platform backups | Photos are MVP now: consent statement and the team admin's responsibility (accepted by the owner); inline small images only; immediate hard delete (J12); references not copies; team-private; GIF with/without photos, default without; privacy notice wording (6c); OQ-9 and OQ-D3 as release gates for phase 4 |
| R24 (RAISED) | Uploaded stickers and photos cannot be reviewed by the platform (Admin sees no content); third-party or copyrighted images | Team-admin-only upload; very basic head-style stickers; permission statement; built-in set preferred; team deletion; no reporting feature (decision 21); J9 is first in the cut order |
| R25 (new) | Images hurt performance, GIF size and renderer parity (palette, loading, fallbacks) | Lazy loading with numbered-disc fallback; adaptive palette in the GIF spike; automatic flat-disc fallback; QA budgets with ten photos |
| R26 (new) | A squad or roster concept grows into club management (positions, stats, attendance) | Non-goals narrowed but kept (section 8); each extension is a new owner decision |
| R28 (new) | Stretched half court: markings look distorted, the look varies by screen shape, users may read distances literally, and the GIF frame must be fixed | Owner accepted it (decision 15). Label as schematic, cap the aspect (OQ-H1), pieces stay circles, no metre-based features or captions on the half court, designer checks readability |
| R27 (new) | MVP is now very large (roles, Admin console, simultaneous actions, themes, wide board, roster, photos, stickers); delivery and quality risk | Three phases inside the MVP and an ordered cut list (6c); never cut isolation, deletion and the multi-action model |
| R18 (new) | Three themes triple visual testing; blue goalkeepers and blue-ish courts reduce contrast; side colours may clash with a theme; GIF palette and size per theme | Theme as a renderer parameter; golden images per theme; GK ring and badge cues; designer checks contrast per theme; GIF budget checked per theme (section 6b) |
| R19 (new) | Theme leaking into data (stored in tactic, thumbnails fixed to the author's theme, or one viewer's switch visible to others) | No theme field in the tactic schema; thumbnails drawn client-side in the viewer's theme or fixed to Wood (OQ-B3); QA two-session test |

## 10. Owner questions

Source tags: PM = Draft 01 question, DS = designer O-number, QA = QA O-number.

Status after decision 16 ("approve all defaults"): every question in sections 10.1 to 10.3 and in 10.1c to 10.1g is Decided = default, with these exceptions that stay OPEN (release and development gates): PP-1, PP-3, PP-4, PP-5, PP-6 and OQ-11 in 10.5, and OQ-D3. OQ-9 stays a release gate for phase 4 (consent responsibility accepted; legal check still needed). Wherever a table below says "Recommended default" it now reads "Decision".

The owner answered "approve all defaults". Every question in 10.1, 10.1b, 10.2 and 10.3 is therefore **Decided = default**: the text in the "Decision" column is binding. Two groups stay open and are NOT covered: the product name (10.5, OQ-11) and the platform questions (10.5), because no PM default existed for them. Designer questions with no PM counterpart (for example DS O15, O16, O22, O24) are the designer's to settle and are not owner decisions yet.

### 10.1 Priority 1 (Decided = default)

| ID | Question | Decision (default approved) | Blocks |
|---|---|---|---|
| OQ-T1 (NEW) | Is anything visible outside a team? Options: (a) nothing, team only; (b) per-tactic public read-only link, no gallery; (c) a global public gallery | (a) for MVP; (b) as opt-in, off by default, in a later release (F7); no global gallery until teams ask for one. GIF export covers sharing outside | F1, F2, F7, link-preview decision, security rules |
| OQ-T2 (SUPERSEDED by decision 9) | Who may create a team? | Now decided by the owner: only the Admin creates teams (I1). Quotas on tactics per team stay; the "3 owned teams per user" quota is void | I1, R4 |
| OQ-T3 (SUPERSEDED by decision 9) | Roles and permissions | Now decided by the owner: Admin, Team admin, Player (section 6a). Owner, Member and Coach no longer exist | EPIC-I, F3, rules |
| OQ-T4 (kept, confirmed by decision 11) | May a user be in several teams? Limit? Can a tactic be copied between teams? | Several teams: Decided. Cap of 5: Decided = default (OQ-12; owner set no limit, N-03). No cross-team copy until asked (E7, Later) | I7, data model |
| OQ-T5 (SUPERSEDED by decision 9) | Invite rules | Replaced by team-admin invitations, details in OQ-R3 | I3, I4 |
| OQ-T6 (kept, adapted) | When someone leaves or is removed: do their team-shared tactics and comments stay? Drafts? A team with no owner? | Shared tactics stay attributed to the former member's name; comments stay; drafts are deleted after 30 days with a warning (CHANGED by decision 14: personal data, roster entry, photo and drafts now go immediately; shared tactics and comments see OQ-D1); a team always keeps at least one team admin | I6, H5, R16 |
| OQ-2 | Is Telegram the only login method? What does a non-Telegram user see? | Telegram only for now; such users still use the board as guests and see a clear message | D1 |
| OQ-4 | Confirm the recording model in section 5 | Adopt as written. Step text auto-focus: never on phone, on desktop only after Enter | B2, B4, data model, GIF |
| OQ-6 | GIF: size and duration limits, credit line, may guests export, fallback | 10 fps, at most 60 s, at most 8 MB (target 3 MB), small credit line, guests may export, fallback: smaller size, then server render. GIF longer than 60 s (N-11, decision 21): see section 5 item 4a: warning, Download GIF disabled, playback unaffected | C1, architecture |
| OQ-8 | UI languages, default language, reviewers, RTL | English default, i18n-ready from day one; Russian and Ukrainian when the owner confirms; no RTL UI | H2 |
| OQ-9 | Privacy and law: EU users or minors? Who owns the privacy notice and delete-my-account? Cookie notice? Member lists visible inside a team acceptable? | Short notice and manual deletion in MVP; no tracking cookies; member lists visible to members only | H5, release |

OQ-11 (product name and spelling) is not in this table: it stays open, see 10.5.

### 10.1c Role model and feedback stories (new questions from decisions 9 and 10; all Decided = default by decision 16)

Answered by the owner (decision 11), now Decided and closed: OQ-R1 (first Admin added by hand during development; no bootstrap UI in MVP; revisit before production), OQ-R2 (several team admins per team), OQ-R4 (Admin sees team names and member lists, not tactics, drafts or comments), OQ-R5 (team deletion hard-deletes all its data, irreversible; typed-name confirmation is a proposal), OQ-R6 (a player may be in several teams; team switcher stays; cap 5 is a proposal).

All Decided = default by decision 16 (history kept):

| ID | Question | Decision (default approved) | Blocks |
|---|---|---|---|
| OQ-R3 | What does "add players" mean in practice? Who sends the invitation, what kind of link, how long does it live, how does a team admin get appointed (the Admin does not know people's Telegram IDs)? | A team admin creates an invitation link for one person: single-use, expires in 7 days, revocable; the player opens it, logs in with Telegram and joins as Player; no pre-adding by name or username; no open reusable link. The Admin invites a team admin the same way (role team admin), or promotes an existing player of that team. Matches the devops proposal (7 days, single use) | I3, I4, I12 |
| OQ-R7 | DECIDED by the owner (decision 17, QA contradiction C-10, "owner and team-admin can delete comments"): the comment's AUTHOR deletes his own comment; a TEAM ADMIN deletes any comment in his team (comments only, never edits or deletes others' tactics); the platform Admin never sees comments | As decided. Applies once comments exist |
| OQ-R7b (confirm) | Ambiguity: "owner" is read as the comment author. If the owner meant the tactic's author (who could then delete others' comments on his tactic), that is a different rule | DECIDED (decision 19): comment author plus team admin; the tactic author gets no extra right | F3, R5 |
| OQ-R8 | Tactic-level comments: MVP or v1? The Player role definition includes commenting, but earlier defaults put comments in v1 | MVP minimal: one flat thread per tactic, post, list, delete own (author), delete any in the team (team admin; decision 17), rate limited, no editing, no notifications; moderation and the rest in v1 | F3, MVP size |
| OQ-R9 | Admin console in MVP as screens, or as a hand-run dev/ops procedure like the first Admin? | Small Admin screens (list, create, rename, delete team, appoint team admin) because Admin is a product role and the owner asked for CRUD; fall back to the hand-run procedure if MVP must shrink | I1, I2a-I2c, I12 |
| OQ-R10 | Step description length (title is fixed by the owner at 80 characters with a counter) | Description optional, plain text, up to 500 characters with a counter; the GIF caption shows only the title | B3, OQ-12, C1 |
| OQ-R11 | Ball colour mechanism (the theme half is closed by decision 12: Settings only). How is the ball always distinct? | Ball colour is not user-selectable: it is chosen per theme from a safe set to be distinct from both side colours, the goalkeeper blue and the court; side colours too close to the ball are refused. Designer resolves the yellow Side 2 versus yellow ball conflict | A16, A17, A6 |

### 10.1d Simultaneous actions in a step (new questions from decision 12; Decided = default by decision 16)

| ID | Question | Decision (default approved) | Blocks |
|---|---|---|---|
| OQ-S1 | Same piece in two steps that are merged, or dragged twice in one step: refuse, replace, or combine? | Dragged twice in one step: the later drop replaces the end position (start stays); merge of two steps that both move the same piece: refused with a message (nothing is lost) | B12, B13, section 5 item 15 |
| OQ-S2 | How does the user add drags to the current step: a toggle, a modifier key, or a button per drag? | A visible toggle "Add to current step", off at the start of each recording; no modifier key (not usable on touch) | B13, designer |
| OQ-S3 | Where can merge and split be used: during recording only, also after Stop, also on saved tactics? What happens to the texts on merge? | During recording and in the review of the unsaved recording; saved tactics in v1 (with B5). On merge the previous step's title and description win, the other is shown in the Undo toast. Split gives the first part the text, new auto titles for the rest | B12, E3, B5 |

### 10.1e Roster, squads, photos and stickers (questions from decisions 13 and 14; all Decided = default by decision 16, OQ-Q6 notice wording and OQ-9 remain a release gate for phase 4)

CLOSED by the owner (decision 14): OQ-Q1 (roster players may have no account, shown by the instruction that the team admin deletes on their behalf), OQ-Q2 (squad is 4 field players, goalkeeper separate), OQ-Q6 consent part (consent for minors is the team admin's responsibility; the notice wording is a Proposal in 6c), OQ-Q8 (very basic built-in head stickers in MVP; team-admin-only upload, minimal), OQ-Q10 (photos and squads in MVP, cheap inline approach). Photos are small inline images only (decision 14). All Decided = default by decision 16 (history kept):

| ID | Question | Decision (default approved) | Blocks |
|---|---|---|---|
| OQ-Q1 (closed) | Roster separate from accounts | Closed: yes. Optional link to a member is J10a (OQ-D2) | J1 |
| OQ-Q2 (closed) | Squad composition | Closed: exactly 4 field players; goalkeeper separate; a player may be in several squads | J2, J4 |
| OQ-Q3 | Who manages the roster and squads, who uses them? | Team admin manages (owner-stated for squads); all team players use; nobody else sees them | J1-J3 |
| OQ-Q4 | What does applying a squad do to the board? | Assigns names and numbers to the side's four field pieces in squad order, keeps positions; "arrange in formation" is a separate action; locked while recording; hand-editing a label detaches the piece | J4 |
| OQ-Q5 | Who uploads photos? Relation to the Telegram picture? | Team admin only (the roster is team-admin-managed, matching devops' write rules). A player's own upload: Later with J10b. Telegram picture never used automatically; opt-in Later | J6, J10b |
| OQ-Q6 (consent part closed) | Remaining: exact notice wording and who reviews it; the OQ-9 answer (EU users, minors) before photos launch | Use the wording proposal in 6c; the owner reviews it (a lawyer if desired); OQ-9 is a release gate for phase 4 | H5, release |
| OQ-Q7 | GIF export with photos? | Choice at export, default without photos; built-in stickers always included; automatic flat-disc fallback if the size budget fails (cut order: always without photos) | J7, C1 |
| OQ-Q8 (closed) | Sticker sources and who uploads | Closed: built-in head set in MVP, team-admin-only upload, minimal, same inline pipeline (J8, J9). Open detail only: 128x128 output, 20 per team, about 12 built-in heads (Proposals) | J8, J9 |
| OQ-Q9 | Limits and deletion rules | Roster 30 per team, squads 12 per team, name 40 chars and board short name 12; input rejected above 10 MB or about 24 megapixels before processing (devops 7a.3); output 128x128 WebP, metadata removed; stickers 128x128, 20 per team; deletion rules per J12 and 6c | OQ-12, J5, I2c |
| OQ-Q10 (closed) | MVP versus later split | Closed by decision 14: photos and squads in MVP, cheap inline approach; phased delivery and cut order in 6c (Proposals) | MVP scope |

### 10.1f New questions from decision 14 (deletion and linking; OQ-D1 and OQ-D2 Decided = default by decision 16; OQ-D3 stays OPEN)

| ID | Question | Decision (default approved) | Blocks |
|---|---|---|---|
| OQ-D1 | "Removed together with all their other data": does that include the shared tactics and comments a leaving player created? Deleting them would destroy team content when a coach leaves | Personal data goes immediately (roster entry, photo, drafts, invitations, links to his account). Shared tactics and comments stay but lose his name ("former member"); a team admin may delete a former member's tactics (OQ-D4, decision 20), never an active member's. A leaving player may tick "also delete my shared tactics and comments", which deletes them. A team admin removing someone has no such option (team content), unless the person asks | I6, J12, H5, OQ-T6 |
| OQ-D2 | Linking a roster entry to a member is needed for self-removal to delete the photo at once. Who sets the link, and is it required? | The team admin sets an optional link when creating or editing the entry (pick from members); the leave dialog lists linked entries and deletes them; unlinked members ask the team admin | J10a, J12 |
| OQ-D4 (NEW, Decided = default, decision 20; N-12 added by decision 21) | Orphaned tactics of a former member: who may delete them? | A team admin MAY delete tactics authored by a FORMER member (label "Former member"), delete only, no edit; never tactics of active members; the Admin never. N-12 (Decided = default): a former member who rejoins by a new invitation does NOT get the old tactics back: they stay anonymised as "Former member" (the tombstone holds no identity, so nothing is re-linked) and stay deletable by the team admin; no re-linking feature. Rule is explicit in the roles table, E2 and STORY-061 | E2, I6, J12 |
| OQ-D5 (NEW, Decided; extended by decision 21) | Admin self-appointment as team admin | The creator of a team-admin invitation cannot accept it. An Admin appointed through someone else's link reads that team's tactics by design. Decision 21 (owner): an Admin who is also a PLAYER of a team MAY promote himself to team admin of it, so Admin blindness can be bypassed by design; stated in the roles table, I14, the Admin story and the privacy notice. Audit of every promotion (who, team, when) is a PM proposal, recorded server-side and visible to that team's team admins in the member list. QA's default (refuse self-promotion, O-5) is NOT adopted | I12, I14, H5 |
| OQ-D6 (NEW, Decided = default, decision 20) | Telegram ID exposure | Opaque user UID (u_ plus random) with a server-only Telegram-ID index: no member, team admin or platform Admin ever sees a Telegram ID, username or numeric ID in any list, tactic, comment, invitation or error (rule I15) | I5, I2a, I15, R12 |
| OQ-D3 | Backup and point-in-time-recovery retention of deleted inline data (devops flagged it as unchecked) | Devops checks and states the period; until then the notice uses the placeholder wording in 6c; the owner decides whether a shorter retention is worth a platform change (it is shared with the other tools) | H5, release |

### 10.1g Half court layout (new questions from decision 15; all Decided = default by decision 16; full court true to scale, no stretch, DS O47 closed)

| ID | Question | Decision (default approved) | Blocks |
|---|---|---|---|
| OQ-H1 | How far may the half court be stretched? The board aspect varies (phone portrait, desktop 16:9, ultra-wide) so the distortion varies by device, and the GIF needs a fixed frame | Stretch to the available board rectangle but cap the aspect ratio at about 2.2:1 (beyond that the court is centred with side margins) and use the standard 640x320 court area, 2:1, for the half-court GIF; designer confirms numbers | A18, C1, H6 |
| OQ-H2 | Which half does the half view show, and can the user choose? | The half where Side 1 attacks, goal at the top; no choice of half in MVP (flip is v1 with OQ-21); full-court pieces map by normalised coordinates with the designer's rule (DS 3.3) | A2, A18 |
| OQ-H3 | Metre-based quantities on a stretched court: threshold, keyboard step, bounds margin, piece size | Threshold and keyboard step in screen terms (section 5 items 2 and 12), margin in normalised units per axis, piece size a screen size; QA criteria rewritten accordingly | B2, A12, A4 |

### 10.1h Preset positions and iPad quality (questions from decision 18; ALL Decided = default by decision 19)

| ID | Question | Decision | Blocks |
|---|---|---|---|
| OQ-P1 | Do presets place only one side or both? E.g. Corner: the attackers' set-up plus the defenders' marking | Both sides and the ball. Side 1 is always "us" (attacking in Corner, Out, Start attack, Attack 5; defending in Start defence, Defence against 5); Side 2 is the opponent in the matching set-up | A8 |
| OQ-P2 | Which view is each preset defined for? | Each preset exists on exactly one court (N-10, confirmed with DS 8.17): HALF = Corner, Out, Attack 5 with GK; FULL = Start attack, Start defence, Defence against 5. The picker shows all six with a "Half court" / "Full court" pill. Applying a preset for the other court switches the court when idle and sets THAT court's layout (Undo goes back to the previous court and layout); while recording, presets for the other court are shown but disabled ("Stop recording to use"). The Left/Right mirror exists only for Corner and Out (both Half) | A8, DS |
| OQ-P3 | Does a preset set both court-view layouts or the current one? How does it meet per-view state? | A preset changes the layout of ONE court only (the court it belongs to, OQ-P2); the other court's positions are untouched (same rule as Reset). The first-entry rule into half (section 5 item 14) is unaffected | A7, A8 |
| OQ-P4 | Reset and presets | Reset always returns to the default formation (Reset is not a preset and does not repeat the last preset) | A8, A12 |
| OQ-P5 | Undo and confirmation | Applying a preset is ONE undoable operation outside the recording history (toast "Preset applied. Undo"); no confirmation dialog because Undo exists | A8 |
| OQ-P6 | Presets and recording | Allowed when recording is off, and when recording is on but no step exists yet (the layout becomes the start of the recording). Disabled once at least one step exists, with a hint (positions would jump unrecorded). "Preset as step 0 mid-recording" is v1 | A8, C1 |
| OQ-P7 | Presets and squads, labels | A preset moves positions only. Pieces keep identity: labels, numbers, names, photos and the GK badge stay with their piece, so an applied squad survives. Slot assignment: the goalkeeper piece takes the goalkeeper slot, field pieces fill field slots in piece order; in Attack 5 with GK the goalkeeper piece takes an attacker slot and keeps its badge. Mapping slots to squad roles is v1 | A8, J4 |
| OQ-P8 | Mirror and attacking direction | Corner and Out have a Mirror (left/right) toggle in the picker, remembered during the session; on the half court Side 1 attacks the top goal; on the full court the direction follows the board's current Side 1 attacking direction (designer confirms). Flip of whole sides remains v1 (OQ-21) | A8 |
| OQ-P9 | Preset names and tags | Preset names are the suggested vocabulary for v1 tags (corner, out, attack, defence). In MVP a saved tactic does not store the preset used; in v1 starting a recording from a preset may pre-fill the matching tag | G |
| OQ-P10 | Can a team save its own presets? | Built-in set only in MVP. Custom team presets (A20) in v1: team admin "Save current layout as preset", name up to 30 characters, positions only for the current view, cap 20 per team, usable by all players, deleted with the team | A20 |
| OQ-P11 | What exactly do the six names mean? This is futsal domain knowledge (OWNER) | PM reading: Corner = Side 1 takes a corner kick, Side 2 marks; Out = Side 1 takes a kick-in from the touchline, Side 2 marks; Start attack = kick-off with Side 1 having the ball at the centre; Start defence = kick-off with Side 2 having the ball, Side 1 set to defend; Attack 5 with GK = Side 1 plays 5 outfield attackers (the goalkeeper piece joins the attack) against a Side 2 defence; Defence against 5 = the same situation seen from the defending side (Side 1 defends against a Side 2 flying goalkeeper). DECIDED (decision 19): this reading stands, and "Attack 5 with GK" and "Defence against 5" are TWO separate presets (the designer drew both); there is no swap toggle. The owner still approves the final drawings | A8 |
| OQ-P12 | Phase and cut position | Phase 1 (settled by decision 19), right after per-view state and Reset; about 3 small stories. In the MVP cut order it sits near the end: reduce to four presets (Corner, Out, Attack 5 with GK, Defence against 5) before dropping the feature; before that the J9, J8, J7 and comments cuts go first | A8, section 6c |
| OQ-I1 | Which devices are Tier 1? | DECIDED by the owner (decision 21): ONE phone, iPhone 17 Pro, and ONE iPad, a 10.5-inch model (iPad Pro 10.5 / Air 3 class, an older iPad). Its latest iPadOS may be old, so QA first verifies the Safari capabilities on it (WebP encode, pointer events, Web Worker, memory for GIF); the JPEG fallback for photos stays (N-14). The Android reference mid-range phone is still to be named (QA O-1) | H7, QA |
| OQ-I2 | Apple Pencil | Treated as an ordinary pointer: same drag, same threshold (larger of 12 px and 1.5% of drawn court width), no pressure, tilt, hover, double-tap or scribble features. Finger-lift offset (OQ-14) not applied to Pencil | H7, A3 |
| OQ-I3 | Add to Home Screen / PWA | MVP: normal web page; v1: minimal web-app manifest and icon (full-screen look; the service worker itself is already MVP for offline use M4, decision 22; the manifest adds only install). Owner decides if standalone mode matters | H8, M4 |
| OQ-I4 | Split View and Slide Over | Supported down to 320 px width; nothing else promised (no multi-window state sync) | H7 |
| OQ-I5 | Storage limits and cleaning in Safari | Guest persistence uses small data (positions, steps); warn once that unsaved work may be cleared by the browser; QA verifies the real limits and the "not visited for a while" cleanup on the two iPads | H8, E6a |

### 10.1b Board themes (Decided = default)

| ID | Question | Decision (default approved) | Blocks |
|---|---|---|---|
| OQ-B1 (NEW) | Default theme for first-time guests and new users? | Wood (matches the owner's physical board and first reference) | A15, first impression, golden images |
| OQ-B2 (NEW) | Which theme does the exported GIF use? | MVP: the viewer's current theme; v1: explicit choice in the export dialog, defaulting to the current theme | C4, GIF palette tests |
| OQ-B3 (NEW) | Library thumbnails: drawn in the viewer's own theme, or one fixed look? | Drawn client-side by the shared renderer in the viewer's theme; if stored images are ever needed, store Wood only | E2, R19, storage |
| OQ-B4 (NEW) | What exactly is "White with lines"? | White court, dark markings and a neutral frame, as the print and GIF-friendly look; designer proposes, owner approves. No reference image exists yet | Design tokens |
| OQ-B5 (NEW) | Guest preference vs profile when a person logs in: which wins? | Profile value wins if one exists; otherwise the local choice is saved to the profile. Sync in v1 unless the platform already has user settings | D7 |

### 10.2 Priority 2 (Decided = default)

| ID | Question | Decision (default approved) | Blocks |
|---|---|---|---|
| OQ-5b (narrowed) | Do edits to a team-shared tactic show to members immediately? Can members copy a team tactic into their own drafts? | Edits live immediately; copy allowed from v1 (F6), always creating a draft | E4, F6 |
| OQ-10 | Step editing in MVP: text, labels and colours only? | Yes; delete, reorder, duration in v1 (B5) | E3, B5 |
| OQ-12 | Limits (UPDATED by decision 19, C-22 and C-24; one value each): steps 100 (warning at 80); actions per step 11; tactics per team 200; tactic name 60; step title 80, description 500; piece number up to 3 characters (text field), board short name 12; comment 500; team name 3-40; display name 30; teams per user 5 (memberships; Admin creates teams, nobody "owns" teams); roster / squads / uploaded stickers per team 30 / 12 / 20; roster, squad names 40, sticker name 30; picture input 10 MB and about 24 MP, output 128x128 WebP; invitation single use, 7 days | Decided = default | Validation, tests |
| OQ-13 | Supported browsers and devices; reference mid-range Android; device budget; test bot and test Telegram accounts | Tier 1 devices decided (decision 21): iPhone 17 Pro and one 10.5-inch iPad (OQ-I1). Test bot and test accounts APPROVED: a separate bot per environment; secrets handling stays with devops. Still to name: the Android reference phone | Test plan |
| OQ-14 | Accept the technical budgets (QA section 9) and usability check by the owner as the one available coach (decision 21); phone lift offset | Accept M1-M4; no lift offset unless testing shows a problem | Release gate |
| OQ-15 | Link previews and search indexing | No previews and noindex (team content is private anyway); revisit only if OQ-T1 approves public links | F1, hosting |
| OQ-16 | First visit offline (PWA)? | No; board works offline after first load | A1 |
| OQ-17 | Guest board persists across reload and login? | Yes, MVP (D5, E6a) | D5, E1 |

### 10.3 Priority 3 (Decided = default)

| ID | Question | Decision (default approved) |
|---|---|---|
| OQ-18b | Own default formation for half court (set-piece start)? | Yes, designer's DS 4.5. The meaning of the Undo toast (section 5 item 14) is a designer confirmation, not an owner matter |
| OQ-20 | Colour palette only vs free picker; dashed ring cue; colours saved | Preset 10 in MVP, picker v1; ring cue on; yes to saves |
| OQ-21 | Direction of attack, flip button | Side 1 attacks up/right; flip v1 |
| OQ-22 | Default numbers and formation | GK 1, field 2-5, 1-2-1 diamond |
| OQ-23 | Comments: flat or threaded, edit, notifications | Flat, delete only, no notifications in v1 |
| OQ-24 | Tags: shared or per user | Team-shared starter list plus team free tags in v1; case-insensitive, trimmed |
| OQ-25 | Expected user count | Tens of users, a handful of teams in the first months; revisit at 500 users |

### 10.4 Closed (owner decided)

| ID | Resolution |
|---|---|
| OQ-1 (allowlist) | Superseded by the Team model (decision 4). Hand-managed allowlist and D6 admin screen dropped |
| OQ-3 (pieces, goalkeepers) | Decided (decision 1) |
| OQ-5, draft part | Decided: draft private to author (decision 3). Remainder is OQ-5b |
| OQ-7 (guests and non-allowlisted viewing, gallery) | Superseded by the Team model; public viewing reopened as OQ-T1 |
| OQ-18 (half-court behaviour) | Decided (decision 2). Residual default formation is OQ-18b |
| OQ-19 (visual reference) | Decided (decision 5): `docs/first-design-reference` |
| OQ-T1, OQ-T4, OQ-T6, OQ-2, 4, 6, 8, 9, B1..B5, 5b, 10, 12..17, 18b, 20..25 | Decided = default (decision 8); see 10.1 to 10.3 (T4, T6 adapted by decisions 9 and 11) |
| OQ-T2, T3, T5 | Superseded by decision 9 (roles, only Admin creates teams, invitations) |
| OQ-R1, R2, R4, R5, R6 | Decided by the owner (decision 11); see 10.1c |
| OQ-R11 theme part | Decided (decision 12): theme in Settings only; the ball-colour part stays open |
| OQ-Q1, Q2, Q8, Q10, Q6 (consent part) | Decided by the owner (decision 14); see 10.1e. OQ-T6 draft rule changed (immediate) |

### 10.5 Pending owner decisions (platform) and the product name (OPEN; decision 16 deliberately did not approve these)

No PM default exists for these; they stay open until the owner answers. Source: `docs/04-platform-integration.md` section 13 (devops). Devops may give its own recommendation there; that is not an owner decision.

| ID | Question | Status and PM note |
|---|---|---|
| OQ-11 | Product name and spelling (the working directory "futsal-tacticts" looks like a typo), repository name and subdomain | ANSWERED 25.12.2026: the product name is "Futsal Tactics"; repository name and bot handle are follow-ups. Earlier note:  Needed before the Telegram bot, domain, repository and buckets are created, and for the GIF credit line. Product-name question stays open as the owner asked |
| PP-1 | Approve extending the shared `platform` project (new app, Telegram login) which means changes to shared Firestore and Storage rules and to the shared `platform-api` service, which also serve the family tools. Plus the cost and permission items devops lists (secret storage, token-signing permission, minimum instances) | Open, owner approval required. Blocks all backend work. Note: the role model needs a futsal Admin role in the shared access model that gives no data rights, must not be confused with the platform's existing administrator of the family tools, and a team-deletion path that also removes stored files (decisions 9 and 11) |
| PP-2 | Guest read path: whether a narrow public read path for guests is allowed as an exception to "guests never touch the backend" | Open. PM note: with OQ-T1 decided as team-only, there is no public tactic viewing in MVP or v1, so this is not needed now. Recommended to defer it together with F7 rather than approve an exception today |
| PP-3 | Write path: API only (like the existing `todo` tool) or the hybrid (direct client writes for tactics, API for sensitive operations) | STILL OPEN, awaiting the owner. Devops, developer and architect recommend API-only writes (Rules cannot meet validation, quota and rate-limit needs, STORY-091..093); PM requirement is only that the team isolation rules (R7) hold either way. Not decided by "approve all defaults" (decision 22) |
| PP-4 | GitHub account to use for the private `platform` repository and permission to clone and branch it | Open. Owner-only matter |
| PP-5 | Deploy: automatic on push to `main`, or manual workflow like the `asia-todo` tool since 11 Dec 2026 | Open. Owner decision, cost of CI minutes |
| PP-6 | Telegram front end: login widget first with a deep-link fallback, deep-link only, or another method devops verifies | Open. Devops recommends widget first; no PM default given. Must work in the Telegram in-app browser (R11) |

Devops proposals and the decided requirements (devops to align, no owner action needed): an implicit personal team per user is not adopted (a user without a team sees "ask a team admin for an invitation"); the roles owner, coach, player are replaced by Admin, Team admin, Player (decisions 9 and 11); the devops invitation proposal (7-day expiry, single use) matches the PM recommendation OQ-R3.

## 11. Parameters where designer and QA differ (single proposed value)

| Topic | Designer | QA | Proposed value (ratify) |
|---|---|---|---|
| Move threshold (UPDATED, decision 15) | 0.75 m or 12 px, larger wins | 1.5% of court width (about 0.6 m) | The larger of 12 px and 1.5% of the drawn court width, on screen, in both views (the half court is stretched, metres are ambiguous). QA updates AC-B2-2 to px and percent |
| Step duration | 900 ms default playback | 1.0 s step, 0.5 s holds | 1.0 s step, 0.5 s holds; designer aligns playback |
| Stop with zero steps | "Nothing recorded yet", recording continues | No animation, message "Make at least one move" | Both: message shown, recording continues |
| Keyboard piece movement | MVP (DS section 11) | v1 (QA-1) | MVP per designer; QA to write AC |
| Pieces on court switch (DECIDED) | Out-of-view pieces moved to default slots, Undo toast | Full to half to full must restore exactly (AC-A2-2) | Decided: per-view layouts. Full -> half -> full restores the full layout exactly; slots only when the half layout is first created; half again restores half as left; Reset returns the current view to default. QA rewrites AC-A2-2/3 |
| Edits during recording | Locked | Open choice | Locked |
| Reset during recording | Not specified | Choose | Confirm, then discard recording; current view only |
| GIF size | Court plus caption strip plus credit line | 640x320 (2:1) court, max 800x400 | Court area 640x320 plus strip height set by designer; crop or padding rule needed |
| Court proportions | 40x20 m, markings from DS 3.2 | Verify against current Laws of the Game | Designer cites the source before owner approval |
| Label model | Number in disc, optional name caption | Single "label" | Two fields per player (DS 4.2); AC-A5 applies to both |
| Accessibility | Board-level WCAG items in MVP | Full audit v1, axe smoke in MVP | Board baseline in MVP, full audit v1 |

## 12. Handoffs

For the designer (additional):
- Use "Side 1 / Side 2" for pieces and "Team" only for the user group (O25 resolved). Align DS O21 (save only the recorded view's layout). O17, O19, O20 are answered by OQ-T1, B1, B2; O18 (who creates teams) is answered by decision 9: only the Admin, so the no-team state and the switcher's "Create a team" entry go away; O23 (invite and leave rules) is answered by OQ-R3 (proposed) and OQ-T6.

For devops (decision 14): the inline Firestore approach of 7a is adopted for MVP (128x128 WebP photos, no Storage). Please align: tactics keep a shirt-number snapshot only, not a name (7a.4, X22); sticker output 128x128 and 20 per team if acceptable (7a allows 256 px); immediate hard delete in every path of J12 including a leaving player's linked roster entry and drafts; check and state the Firestore point-in-time-recovery and backup retention for deleted documents (OQ-D3, unchecked); input limits 10 MB and 24 megapixels match the PM proposal.

For devops (additional): align `docs/04-platform-integration.md` with the decided role model (decisions 9 and 11): three levels Admin / Team admin / Player (not owner/coach/player); the Admin role has no data rights and sees team names and member lists only; several team admins per team; a player in several teams; only the Admin creates teams; single-use invitations with 7-day expiry (OQ-R3, matches your proposal); no implicit personal team; first Admin added by hand during development; team deletion is a hard, irreversible delete including Storage and GIF cleanup; no public read path needed in MVP (PP-2); Telegram only (OQ-2).

For QA (decision 20): add devops' N35 to N47 to the test mapping (see change log item 24), the opaque-UID note for QN5, and criteria for: team admin deletes a former member's tactic (yes) and an active member's tactic (no); Admin cannot accept a team-admin invitation they created; Admin appointed through another person's link reads that team by design; no Telegram ID anywhere (I15).

For the designer (decision 18, presets and iPad):
- Presets: the preset picker (placement on phone and desktop, disabled state with hint, Mirror toggle, "Preset applied. Undo" toast, behaviour while recording); the six layouts as drawings with normalised coordinates for both sides and the ball (Corner, Out, Attack 5 with GK, Defence against 5 on the half court; Start attack, Start defence on the full court; optionally both views), mirrored variants, the goalkeeper piece joining the attack, and the layout of any custom-preset picker for v1 (A20). The owner approves the drawings (OQ-P11).
- iPad: board and chrome layouts for iPad portrait and landscape and for Split View / Slide Over widths down to 320 px; safe-area behaviour; no hover-only controls (tooltips need a touch alternative); touch targets at least 44 px; gesture rules on the court (drag without page scroll or zoom, how to scroll away from the court); how label and description editing looks with the on-screen keyboard open; iPad GIF dialog and download feedback; confirm DS section 10 (touch ergonomics) against H7 and the Pencil rule (OQ-I2).

For the designer:
- Half court: define the Reset button (placement, wording, confirmation) for the current view; define the switch-to-half Undo toast and confirm the interpretation in section 5 item 14; label it differently from "Undo last step" (B10); confirm which half and orientation half view shows, and whether half layouts use the full-court frame (section 5 item 5).
- Goalkeeper: apply the accepted blue disc, side ring and "GK" badge; use `docs/first-design-reference` as the visual source (section 3a).
- Team screens: no-team landing ("ask a team admin for an invitation", no create button), Admin console (team list with member lists, create, rename, delete with typed-name confirmation and an irreversible warning, appoint team admins), team admin invitation screen (create, copy, pending list, revoke), join page (team name only, login prompt), members list, team switcher including the Admin console entry, leave and remove confirmations, "not available" page reused for non-members and for Admin without a team role, Save dialog with target team.
- Simultaneous actions (decision 12): recording controls for the add-to-step toggle (visible and unmistakable when on), merge and split controls in the step list and in the post-Stop review, the Undo toast wording for merge and split, parallel playback and how a multi-action step is highlighted on the court, auto-suggested titles for several pieces, the refusal message for merge conflicts.
- Wide board (H6): redesign the desktop layout so the court uses much more of the width (collapsible or overlaid side panel, narrower panel, step list placement), keeping no vertical scroll at 1280x720; confirm the 85% proposal for the full court.
- Half court (decision 15, A18): goal at the top, stretched to the whole board width, non-uniform; draw the markings stretched (area arcs, centre) and keep pieces circular; confirm the aspect cap and the GIF frame (OQ-H1), which half is shown and the full-to-half mapping (OQ-H2, DS 3.3); mark it as schematic in the UI; replace metre-based rules in the design doc (threshold, keyboard step, 2 m margin, 20x20 m wording) per section 5 items 2 and 12 and OQ-H3.
- Squads and pieces (decision 13, 6c): roster and squad screens for the team admin (read-only for players), the quick pick for Side 1 and Side 2 with goalkeeper, the "arrange in formation" action, a photo piece (photo, side ring stack, number badge, GK badge, fallback to the number on small pieces), sticker pieces for the enemy side, and the privacy copy and consent statement for photo upload (v1). Confirm the ring contrast on Wood, White and Blue and that the ball stays distinct from every photo or sticker piece.
- Feedback stories: Settings menu (gear) with all colour settings and theme, disabled side-colour section while recording, board toolbar without colour controls (A16); ball colour rule and the yellow Side 2 versus yellow ball conflict (A17); step title with counter plus optional description in the step list and playback (B3); tactic-level comment thread (F3); Download GIF button placement on the board after recording or playback and on the tactic detail (C5).
- Align playback timing to 1.0 s steps and holds; define the GIF frame (caption strip height, credit line) and the court-to-GIF crop.
- Provide the Laws-of-the-Game source for court markings.
- Confirm the copy for locked controls during recording and the Reset-during-recording dialog.

For the designer (themes): define Wood, White with lines and Blue token sets (wood from `docs/first-design-reference`, blue from `docs/reference-blue-board.png`, white proposed); ensure the goalkeeper (blue), side colours, ball and selection or recording cues stay distinguishable on each theme; put the theme selector in the Settings menu only (no toolbar, playback or detail switch) and keep Settings reachable during playback and on a shared tactic; check GIF colours per theme; keep the chrome light (X14).

For QA (the QA review is DONE: `docs/03-qa-review.md` is the current QA document; N-04 of QA). The list below is historical; where it conflicts with docs/03 section 5 and with section 7a of this file, those win. Old list of what was to be rewritten:
- Terminology: "Side 1 / Side 2" for pieces; "Team" only for user groups.
- Rewrite AC-A2-2 and AC-A2-3 and add per-view layout, Reset, persistence and save/reload criteria (section 6, EPIC-A).
- Rewrite AC-D2-1..4, AC-E4-1..5, AC-F1-1..7, AC-F3-1..11 for team membership, "Shared with team", no public viewing; AC-A7 for per-view Reset; AC-C1-2 for the caption strip and themes.
- New AC for the role model and EPIC-I: Admin permissions (team CRUD, appoint team admins, sees team names and member lists), Admin blindness (no tactics, drafts, comments, counts, thumbnails, GIFs, via UI, API and guessed links, also for a user who is Admin plus Player or Team admin: team data only through the team role), team admin limits (his team only; cannot appoint team admins; cannot delete others' tactics), player in several teams (switcher, per-team scope, cap if approved), invitation lifecycle (single-use, expiry, revoke, already-used, expired, wrong team), leave and removal consequences (OQ-T6), the last-team-admin rule, team deletion (hard delete of tactics, comments, drafts, memberships and stored files, irreversible, typed-name confirmation if approved), no-team user message, first Admin by hand, OQ-12 limits (including step description), OQ-2 non-Telegram message.
- New AC for the feedback stories: A16 (colour settings only in the Settings menu, disabled while recording, theme entry points), A17 (ball distinct from all pieces on every theme and every allowed side colour; refused side colours; shape cue), B3 (title counter at 80, description limit, description not in the GIF caption, both editable on a saved tactic), F3 (tactic-level thread, scope per team, roles, deletion rules, Admin cannot read or post), C5 (GIF button visible on board after recording and during or after playback, on tactic detail, hidden or disabled with reason when no recording, uses the viewer's current theme).
- Replace the old AC wording for D2, E2, E4, F1, F3 that mentions "owner", "member", "allowlist" or reusable invite links.
- Simultaneous actions (decision 12): rewrite AC-B2-1..7 (one drag now creates a one-action step by default; threshold and cancel rules per action), AC-B3 (one title and description per step, multi-action titles), AC-B4-1..8 (parallel playback, step navigation per step, all actions start and end together, still pieces stay still), AC-B10 (operation-based Undo: new step, added action, replaced action, merge, split; no Redo), the 100-step cap (counts steps; drags may still join the current step at the cap), keyboard merge window (600 ms) with the add-to-step toggle, AC-C1 (GIF frames show all actions moving together; budgets with eleven moving pieces), E6a (a reload keeps an in-progress multi-action recording and the toggle state), the schema round trip (save, reopen, play) and the format shared by single- and multi-action steps. New AC for B12 (merge, split, refusal when the same piece moves in both steps, text rules, Undo toast), B13 (toggle off by default, one action per piece, replace and net-zero removal, step removed if empty), and merge and split available only on an unsaved recording in MVP.
- Theme in Settings only (decision 12): AC for A15, B11, F8 and A16: no theme control on the toolbar, in playback or on the tactic detail; Settings reachable in all three; theme change mid-playback keeps position and data; viewer of another's tactic sees only the theme section; per-viewer isolation unchanged.
- Wide board (H6): golden images at 1280x720, 1440x900 and 1920x1080 (court width share, no vertical scroll of the board, panel collapse or overlay); the full court is still 2:1.
- Half court layout (decision 15, A18): the half view shows the goal at the top and fills the board width on phone portrait and landscape, tablet and desktop; pieces stay circles (check the aspect of every piece at several board shapes); markings are stretched by design, so AC-A2-5 ("aspect ratio matches the reference, markings match the geometry") applies to the full court only and the half court gets a schematic-stretch criterion and golden images; AC-A2-1 orientation now "goal at the top". Replace every metre-based criterion with screen or normalised terms: AC-B2-2 threshold (larger of 12 px and 1.5% of drawn width, both views), A12 keyboard steps (1.25% and 5% of drawn width), AC-A4 bounds margin (normalised per axis, not 2 m on the half court), any test that measures a distance in metres on the half court. Normalised positions must be unchanged by a resize and by a switch between views (A13). GIF of a half-court tactic: fixed 2:1 court area, stretched drawing (OQ-H1); renderer parity board versus GIF versus thumbnail for the half court on several board shapes.
- Decision 14 additions (photos and squads now MVP, so these are due now, not later): photo upload accepts JPEG, PNG, WebP and rejects other types, SVG and HEIC with a clear message; input over 10 MB (about 24 megapixels) rejected before processing; smaller inputs resized on the device; output is 128x128 WebP with EXIF and location removed (fixture with GPS and orientation tags); no Storage object is ever created; inline field limits and key allow-list enforced by the backend; immediate removal (J12) in each path: player leaves, team admin removes from roster, team admin removes from team, team admin deletes on behalf of an account-less player, team deletion; after removal no name, photo or link remains in the roster, squads, any tactic view, the member list, a refreshed or second session, or any thumbnail; tactics fall back to the numbered disc; a squad that loses a player becomes incomplete and is flagged; deleted-then-reloaded checks on guest local storage; the leave dialog lists the linked entries; OQ-D1 behaviour once decided; the Admin and other teams cannot read roster, squads, photos or stickers; the photo consent checkbox is required to upload; built-in head set renders identically in board and GIF; GIF with and without photos within size and time budgets; sticker upload only by team admin.
- Roster, squads, photos and stickers (decision 13): AC for J1-J5 (roster limits and validation, squad of exactly 4, a player in several squads, only team admin can edit, players can only use, applying a squad assigns identities and keeps positions, one identity per piece, locked while recording, hand edit detaches, tactic stores reference plus number snapshot, deletion of a roster player removes name and photo from every view and falls back to the number, team deletion removes roster and files, Admin and other teams cannot read roster or squads: add to the isolation suite R7). For v1 and Later (write when scheduled): photo upload limits and re-encoding with metadata removed, consent statement, authenticated private image loading and no public URL, fallback to the numbered disc on a missing or failed image, lazy loading within the M1 budget, photo and ring contrast on all three themes (3:1 non-text contrast), GK still identifiable with a photo, accessible name unchanged, GIF with and without photos and the size and time budgets with ten photos, automatic flat-disc fallback, built-in sticker library renders identically on board and GIF and contains no ball-like icon, ball identifiable on every theme next to photo and sticker pieces, uploaded stickers (limits, formats, rejection of SVG and oversized files).
- Name the reference mid-range phone and Tier 1/2 devices (OQ-13 default approved but no device named yet).
- Cover the theme acceptance notes in section 6b (two-session isolation, persistence, GIF theme match, no theme in saved data, goldens and parity per theme, contrast and goalkeeper identifiability per theme).
- Rewrite AC-A2-2 and AC-A2-3 and add the per-view, Reset, persistence and save/reload criteria listed in section 6 (EPIC-A, "QA interplay").
- Replace AC-D2-1..4 (allowlist) with team-membership criteria; revise AC-E4-1..5, AC-F1-1..7, AC-F3-1..11 (especially F3-9) for "team members" instead of "public" and "allowlisted".
- Write AC for EPIC-I as in the role-model item above, including invitation rate limits and joining inside the Telegram in-app browser.
- Add a cross-team isolation suite as the top-priority security test (R7): direct link, list, search, thumbnails, GIF files, comments and guessed IDs, for members of other teams, non-members and logged-out users.
- Write AC for A3 (one GK per side, appearance), A12, A14, B10, E6a, H3 baseline and H5.
- Update AC-B2-2 (threshold), AC-C1-2 (GIF dimensions and frame formula with the caption strip), and AC-E3 (scope per X1).
- Confirm a persisted guest board survives the Telegram login redirect and popup flows and the invite join path on Tier 1 browsers.
- Define the usability session protocol for M2 and M3.

For devops (reference only; assessment lives in `docs/04-platform-integration.md`):
- Report on the points in A1a: existing Telegram login, identity and any group or tenant concept, where teams, memberships and invites should live, isolation enforcement in data rules, quotas and shared blast radius, identity sharing with other platform apps, API contract between the two repositories.
- Confirm whether a manual disable of a user or team is possible (replaces the allowlist, R4).
- Report on the new role model: how to express an Admin role with no data rights next to the platform's existing administrator, per-team isolation including the Admin, a complete team-deletion path (database, Storage, GIFs, thumbnails) and the backup retention period, and how a hand-added first Admin is done and later documented (OQ-R1).
