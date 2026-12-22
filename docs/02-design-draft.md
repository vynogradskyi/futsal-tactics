# Futsal Tactics Board: Design Draft (Draft 04)

Status: Draft for owner review. Items marked **Approved** are owner decisions (recorded in `docs/01-pm-requirements.md` Draft 03, section 0, or given directly to the designer). The owner has since **approved all earlier defaults** (revision 8, R25): everything that used to be marked Proposal is now Approved, except the items listed as open in section 13. No app code. Wireframes are ASCII and show structure, not final visuals.
Inputs: `docs/01-pm-requirements.md` (PM draft 03); reference 1 `docs/first-design-reference` (the owner's magnetic coach board photo, a JPEG without extension; it is the Wood theme); reference 2 `docs/reference-blue-board.png` (the Blue theme).
Convention: "MVP / v1 / Later" follow the PM's priorities. Section 12 answers the PM's designer questions. Section 13 lists open questions for the owner and for QA.
Draft 04 (owner feedback after trying the prototype): the owner's six requests are recorded as **Approved requests** (what must exist). How they look and behave is now Approved too (revision 8, R25).
Terminology (new in Draft 03, extended in Draft 04): a **Team** is a group of users with its own members, invite and tactics (the Team model). The two groups of pieces on the court are now called **Sides** (Side 1, Side 2). The PM document still says "team 1 / team 2" for the pieces; read it as Side 1 / Side 2 (open item O25). Draft 04 adds three **roles**: **Admin** (platform level), **Team admin** and **Player** (8.15). "Owner" and "Member" in older text mean Team admin and Player.

## Change log

### Draft 03 -> Draft 04

Owner requests applied (Approved as requirements; the design below is a Proposal until the owner confirms it):
1. Settings menu. All color and label-style controls (side colors, goalkeeper color, ball color, Labels) leave the board toolbar and live in one **Settings** menu opened by a gear button (new 8.13; 2.5, 6.1-6.4 updated). The toolbar no longer has Colors or Labels. Theme stays in the toolbar and is repeated in Settings (justification in 8.13: the theme is the only control that is used live while presenting, during recording and playback, and Settings is closed or locked in those moments; the duplicate costs nothing because both are one radio group).
2. Ball is always a different color from all players and goalkeepers (2.5, 4.4). **Revision 9 (PM final, C-19): the ball colour is derived and read-only**, there is no ball swatch and no auto-shift message. The app picks it from the list of 8 so it is never within CIEDE2000 25 of Side 1, Side 2 or goalkeeper blue (both default blues are checked), white by default. The ball is also pattern-distinct on every theme (pentagon and seams, no number, smaller, always on top). A live "Ball check" strip in Settings shows ball, both sides and both goalkeepers on Wood, White and Blue.
3. Step description. Each recorded step keeps its short title (80 characters, as before) and gets an optional multi-line **description** (500 characters, own counter; the first Draft 04 said 300, aligned to the PM's 500 as a proposal), added through an "Add description" control, shown during playback as caption detail (7.3, 8.1, 8.5).
4. Tactic-level comments. Tactic detail has one clearly labeled comment thread for the whole tactic, not per step (8.5).
5. Visible **Download GIF** button: after recording stops, during playback and on Tactic detail (7.2, 8.1, 8.5, 9.3). The prototype contains a real minimal GIF encoder (see the companion note below).
6. Roles (owner's model, 8.15): Admin (platform: creates, edits and deletes teams, assigns team admins, sees team names and member lists but no tactics, drafts or comments), Team admin (adds players and sends invitations for the team(s) he administers, plus everything a Player can), Player (creates, records, shares, comments within his teams). A user can hold several roles and, per revision 2, belong to several teams. New: Admin screen (8.14), role-aware Team screen (8.11 rewritten), demo role switcher in the prototype header.

New open questions: O32-O58 (13.1; O26-O31 were raised and are answered below; O36, O56, O57, O58 are now closed). New QA items: Q-16 to Q-33 (13.2).

Draft 04, revision 2 (owner decisions received after the first Draft 04; Approved):
- R1. A Player or Team admin **can belong to several teams**. The team switcher is **restored** (8.9, 8.10, 8.12 are not superseded). O26 is closed. Only an Admin creates teams, so there is no "Create a team" for non-admins and no user-facing creation of invite codes (joining with a code someone gave you stays). A tactic and its comments belong to exactly one team; switching the active team switches My tactics, the Team gallery and Save. Cap: **5 teams per user** (Proposal).
- R2. The **Admin can see team names and member lists** (not tactics, drafts, comments, or counts of them). The member list is on the Admin screen (8.14); the "No access to tactics" banner stays.
- R3. **Several team admins per team** are allowed (8.11, 8.14).
- R4. **Deleting a team hard-deletes** its tactics, comments, memberships and files, with no trash and no restore. O29 is closed. Proposal: the delete dialog says it is irreversible and requires typing the team name to enable the button (8.14).
- R5. The first Admin is added manually in development; there is no UI for it (8.15).
- R6. A user can hold several roles; the demo role switcher stays (8.15).
- Still **not decided** by the owner and kept as proposals: the invitation mechanism (single-use 7-day link per person vs reusable team link; Telegram-username invitations in the prototype are a proposal, O34), comment moderation by a team admin (O35), the Admin console as screens (O36), and the step description limit, now aligned to the PM's **500** characters as a proposal (was 300; 7.3.1, O33).
Draft 04, revision 3 (owner feedback, Approved requests; designs are Proposals):
- R7. **Theme only in Settings.** The Theme button leaves the board toolbar, the playback controls, the Tactic detail controls, and the desktop side panel; Profile no longer repeats the tiles. Theme is selected only in Settings (8.13), like every other setting. Tactic detail and Profile have a gear / "Open Settings" button that opens Settings showing the theme section only. The prototype's dark header strip keeps a quick switch labeled "Theme (prototype only)" for reviewers; it is prototype chrome, not product UI. Trade-off, stated plainly: changing the theme while presenting now takes 2 taps (Settings, then a tile) instead of 1; on desktop the drawer leaves the court visible so the change is seen live. The old argument for keeping Theme in the toolbar (8.13) is withdrawn.
- R8. **Simultaneous actions in one step** (new 7.3.2). A step can hold several actions (piece moves) that play at the same time over the same 1.0 s. Built with a Group toggle while recording  (the Shift-on-drop shortcut was removed in revision 9, C-15), "Merge with previous" and "Split last action out" on the step row, one numbered step with several piece chips, one title and one description. Rules chosen: a piece moved twice inside one step keeps only the **final** position (one straight path from its first start); Undo removes the last **action**; GIF and playback animate all actions in parallel. Open questions O37-O39, QA Q-20.
- R9. **Wider board** (3.3, 6.4, 10). Both court views now follow the viewport: wide viewports use the landscape layout (goal at the right) and tall viewports the portrait layout (goal at the top). **Half court part superseded by R13/R14 (revision 5).** The half court on desktop is no longer rotated to portrait. Frame padding and the board margin shrank (desktop frame 16 to 10 px, extra margin 8 to 3 px). Decision on proportions: a half court is 20 x 20 m, so it is square by nature and **cannot** be made 2:1 like the photographed full board without distorting the court or cropping it; it is therefore shown square, as large as the area allows. Full court is 1.83:1 and already fills 97% of the board area width on a 1280 x 800 desktop. See 3.3.
Draft 04, revision 8 (owner: "approve all defaults, run the alignment round"; QA review `docs/03-qa-review.md` section 4, contradictions C-01 to C-32, fixed on the design side):
- R25. **All earlier Proposals are Approved**, stale "Proposal" tags removed from sections 1 to 12; section 13 keeps only what is open.
- R26. **Tactic stores a reference, not copies (C-04, 4.7):** a roster piece stores the roster id and the shirt number only, no name, no image. Name and picture are looked up live; with the roster entry gone the piece falls back to a numbered disc without a name. Prototype and docs updated.
- R27. **Limits aligned with PM and QA (C-01, C-02, C-03, C-22, C-23; 12.3):** pictures 128 x 128 WebP from inputs up to 10 MB; 12 built-in head stickers (one manifest); 20 uploaded stickers per team; sticker name 30; roster name 40 plus a 12-character board short name; squad name 40; 12 squads per team; 30 players; display name 30.
- R28. **Invitations (C-07, C-08, 8.10, 8.11, 8.14):** single-use, 7-day, revocable personal link; Telegram-username invitation and reusable link removed; team-admin invitation link for the Admin; **one neutral page** for used, expired, revoked, malformed or unknown links; the prototype team-admin UI is rebuilt accordingly.
- R29. **Telegram login without an invitation = no account (C-09, 8.6, 8.12):** friendly "You are not invited yet" screen; the no-team state is only for former members.
- R30. **Comment deletion (C-10, 8.5, 8.15):** the comment's author and any team admin of that team; the tactic author has no extra right; the Admin never sees comments. Prototype role gating added (Player sees Delete on own comments only; Team admin on all). C-32: no one deletes another person's shared tactic.
- R31. **Presets (C-30 side, 8.17):** during recording a preset is allowed only before the first step exists (it sets the starting positions); the grouped preset step is removed; "preset as step 0" is Later (O55). "Attack 5 with GK" and "Defence against 5" stay two presets.
- R32. **Recording rules aligned with the PM (C-11 to C-14, C-17, 7.3.2):** merge is refused when the same piece moves in both steps; merge keeps the previous step's title and description and names the dropped ones in the Undo snackbar; split makes one step per action; **Undo is operation-based** with no time limit (merge and split reversible); the 100-step cap follows the PM, with a warning at 80 (see O57).
- R33. **GIF (C-18, C-25, C-26, 9.3):** 640 x 320 court area (2 : 1) for both views plus a 58 px caption strip with the step title and a credit line; timeline 0.5 s hold, then per step 1.0 s move and 0.5 s hold, 10 fps, no extra end hold, loop; the half court uses the same 2 : 1 stretched frame, thumbnails and detail too (3.6).
- R34. **Corrected arithmetic (C-30, 3.6):** 1.5% of 934 px is 14.0 px, 1.25% is 11.7 px and 5% is 46.7 px; the half court area is 224 x 224 units (x 192 to 416, y -12 to 212) so the stretch is exactly 2 : 1 at 2 : 1 frames. C-29: the tactic stores side colours, labels, court type, layout and steps; never theme or piece style (already so, 8.13).
- R35. **Revision 9: alignment with the PM's final docs/01 (decisions 17 to 20).** Prototype and this draft changed as follows.
  - **C-17, 100-step cap (7.3.2):** at 100 steps a new drag is not recorded and the piece **returns** to its previous position (animated), with the message "Step limit reached (100). The piece went back. Merge steps to make room, or stop recording." Warning at 80 steps unchanged. O57 closed.
  - **C-19, ball colour (2.5, 4.4, 8.13):** derived and read-only. The 8 ball swatches, the blocked-swatch error line and the "Ball changed" snackbar are gone; Settings shows the current ball colour as text plus the "Ball check on every board" strip. The app recomputes the colour on every change of side, goalkeeper colour or board theme (CIEDE2000 >= 25, white first). O56 closed, O32 reduced to the threshold values.
  - **C-27, last team admin (8.11, 8.14, 8.15):** the last team admin of a team cannot be removed or leave, not even by the Admin. In the Admin edit dialog the remove button of the only team admin is disabled with a visible reason; the Team screen keeps Leave team disabled with a reason. The only ways out are appointing another team admin first or deleting the team. A team that already has no team admin (new team, or after deletion of the account) still shows "No team admin yet". O58 closed.
  - **C-15 (7.3.2):** the Shift-on-drop shortcut is removed. Simultaneous actions are made with the Group toggle only; the Group hint no longer mentions Shift. O39 reduced to the Group toggle.
  - **O36 (8.14):** the PM default (OQ-R9) is small Admin screens: list, create, rename, delete team, appoint team admin. The screens stay in the design and the prototype; the hand-run procedure is only the fallback if the MVP must shrink.
  - **C-01 (4.7, 9.x, 12.3):** the JPEG fallback on browsers that cannot encode WebP (older Safari) is **accepted**. Former note N-8 is now an accepted decision.
  - **Decision 20 (8.10, 8.11, 8.14, 8.15):** (a) a team admin can **delete, not edit,** a tactic whose author is a **former member**; the card is labelled "Former member" and shows a Delete button for team admins only; tactics of active members never, and the Admin never. (b) Member lists, comments and tactics show **no Telegram ID and no ID field** anywhere; the read-only @username on the user's own Profile is the user's own handle and stays. (c) An Admin appointed through someone else's team-admin link **reads that team's tactics by design**; the Admin screen has a note and the privacy notice must say the same. (d) The **creator of a team-admin invitation cannot accept it**: opening it shows the neutral "This invitation is not available" page; the invitation dialog says so.
- R36. **Revision 9b: further owner feedback.**
  - **Positions as a SIDE menu (8.17).** The panel is on the **left** everywhere (Settings stays a right drawer and the step list stays on the right, so they never collide). Desktop and iPad landscape, 1024 px and wider: a **persistent, collapsible left rail** (300 px, inside the board row, the court shrinks to make room); open by default from 1280 px, collapsed at 1024 to 1279 px; the Positions button toggles it (`aria-expanded`), a Collapse button sits in the panel head. Recording start collapses it (room for the step list) and ending the recording restores it; it can be reopened before the first step; once a step exists an open rail stays but is disabled with the line "Presets are only available before the first step", so the court never jumps. Review and playback hide it. iPad portrait (600 to 1023 px) and phone landscape: a **left side drawer** (360 px or 62% of the width) over the board with a scrim. Phone portrait: **bottom sheet** (as Settings). One-tap apply, Left/Right mirror for Corner and Out, the 8 s Undo snackbar and the disabled state after the first step are unchanged.
  - **GIF longer than 60 s (9.3, 7.1, 8.1, 8.5).** Length = 0.5 s + 1.5 s per step, so the limit is **39 steps (58.5 s, shown as 59 s)**; 40 steps is 60.5 s (shown as 61 s). A length indicator "Animation 42 s / 60 s" with a thin bar shows in the recording panel, review, playback and tactic detail. Over 60 s: a warning in the same place with the exact copy "This animation is N s long. A GIF can be at most 60 s, which is about 39 steps (0.5 s + 1.5 s per step). Merge or delete steps to download or share the GIF. Playback still works."; **Download GIF and Share are disabled** (with a reason in the tooltip); activating the GIF action from anywhere opens the same warning in a dialog instead of creating a file; crossing 39 steps while recording shows a toast once (at the 40th step). Recording, playback and Save keep working. The 80-step warning and the 100-step cap are unchanged.
  - **Admin promotes himself (8.14, 8.15).** An Admin who is also a **Player of a team** sees, on that team's card, a button "Make myself team admin" with the note "You are a Player in this team. As team admin you will be able to read this team's tactics." A confirmation dialog states: you will be able to read the team's tactics, drafts and comments; the Admin role alone never sees them; this is allowed by design and the privacy notice says so; the team admins can see it. The owner accepted that this bypasses the Admin's blindness by design. The prototype also ticks the Team admin demo role (prototype-only simplification).
  - **Upload consent (4.7, 8.16):** unchanged, confirmed: the team admin ticks the consent checkbox at every photo or sticker upload.
  - **No abuse-report UI:** there is no report or flag button anywhere in the design or the prototype (checked); O42 is answered "no reporting in MVP".
  - QA: Q-32. Prototype checks: `/tmp` scripts t23 to t25 (cap return, last admin, former member, self-accept, no Shift hint).
- Notes for the owner, QA and PM (revision 9, all settled by the PM's final docs/01): **N-1** C-17 closed, the piece returns at the cap. **N-2** C-19 closed, the ball colour is derived and read-only. **N-3** C-15 closed, Shift on drop is removed (Group toggle only). **N-4** C-16 Reset: the designer keeps "disabled while recording, confirm only when steps exist, 8 s Undo snackbar". **N-5** C-18/C-26: QA's 2 : 1 and 0.5 + 1.0 + 0.5 s model adopted unchanged; the PM's "0.5 s hold at the end of every step" is read as the per-step hold. **N-6** C-09: the designer supports QA/04 (no account for strangers) but the PM's "no-team state for strangers" text in docs/01 D2 must change; O-3 stays with the owner. **N-7** C-27 closed, the last team admin is protected for everyone. **N-8** C-01 WebP: **accepted by the PM**, browsers that cannot encode WebP (Safari older than 14) store a JPEG instead; nothing else changes. **N-9** The PM requires one action per piece per step; the prototype's Group replace rule removes the action when the new drop is within the threshold of the step start, as in PM 5.15.
- New open questions: O55-O58 (O56, O57, O58 closed in revision 9). QA: Q-29 to Q-32.

Draft 04, revision 7 (preset positions, iPad quality):
- R22. **Preset positions** (new 8.17, **Proposal**): a **Positions** button (phone toolbar and top bar on desktop) opens a sheet with six built-in one-tap layouts with thumbnails in the current theme: Corner, Out (kick-in), Start attack, Start defence, Attack 5 with GK (3-2), Defence against 5 (box 2-2). Left/Right mirror for Corner and Out, apply with an Undo snackbar, distinct from Reset (Reset keeps the standard formation). Coordinates are listed in 8.17. While recording a preset becomes one grouped step (Proposal). Team-saved presets: later idea, not built. PM recommends the preset names double as tags.
- R23. **iPad quality** (new 10.1, **Proposal**): layouts for 768 x 1024, 820 x 1180, 1024 x 768, 1180 x 820, 1366 x 1024; landscape side panel, portrait bottom area and sheets (decided); touch, Pencil, no hover reliance (tooltips replaced by tap toasts), 44 pt targets, drag does not scroll or zoom, no callout or selection, safe areas, `visualViewport` keyboard handling, Settings and Positions drawer or sheet, GIF share on iPad, Safari 7-day storage eviction and Add to Home Screen as an open question. Tested by emulation only.
- R24. **Phone landscape layout fixed:** the empty 250 px step column is no longer reserved when there are no steps (10.1).
- New open questions: O49-O54 (13.1). QA: Q-26 to Q-28 (13.2).

Draft 04, revision 6 (owner approved all defaults; aligned with the PM's approved rules in 01-pm-requirements.md, decision 15):
- R17. **Full court stays true to scale** (O47 closed, **Decided**: no stretch). **Spare-pieces tray not built in MVP** (O48 closed, kept as **Later**, 3.7).
- R18. **Half court stretch is capped at about 2.2 : 1** (**Decided**, PM OQ-H1). When the board area would need more (phone landscape, ultra-wide), the court is limited in width (or height) to the cap and centred, with the frame margin around it. 3.6.
- R19. **Move threshold = max(12 px, 1.5% of the drawn court width)**, measured on screen, in both views (PM item 2). Replaces the metre rule of R15 (the 0.75 m rule and the smaller-axis variant are gone). **Keyboard step = 1.25% of the drawn court width, 5% with Shift**, equal on screen on both axes (about 0.5 m and 2 m on the Full court). Drawn width = the long side of the Full court, the sideline-to-sideline width of the Half court. Metres no longer appear in rules (3.6).
- R20. **The half court shows the half where Side 1 attacks**, goal at the top; no choice of half in MVP (flip is v1, PM OQ-21). The Side 1 goalkeeper stands at the halfway line side and the Side 2 goalkeeper on the goal line (the goal Side 1 attacks).
- R21. **The owner approved all defaults** proposed so far (revisions 1 to 5). Every item still tagged "Proposal" in this draft, except those listed as open in section 13, now has the status **Approved**; the tags are kept in the text until a clean-up pass so the history stays readable.

Draft 04, revision 5 (half court, owner feedback with a photo of a physical board):
- R13. **Half court: goal at the top in every orientation** (desktop, tablet, landscape and portrait phone), like the photographed board. This replaces the landscape half court of revision 3 (R9; the Full court still follows the viewport). 3.3.
- R14. **Half court is stretched (non-uniform) to fill the whole board area** (width and height), a known and accepted loss of true proportions (owner decision, **Decided**). Only the court drawing and the positions are stretched: pieces, the ball, rings, badges and names stay perfect circles, lines keep a constant stroke width. The margin around the half court is smaller (1.2 m at the sides, 1.6 m at the ends) so the court itself is bigger. 3.3, 3.6.
- R15. Stored positions stay **normalised court coordinates** (the same canonical full-court units for every view and device); the stretch is a render transform only (3.6). The move threshold rule of this item is superseded by R19.
- R16. Proposals raised: stretch the Full court (O47) and a spare-pieces tray (O48). Both answered in R17.
- New open questions: O47, O48. QA: Q-25.

Draft 04, revision 4 (squads, photos, stickers):
- R10. **Decided (owner):** photos and squads are in MVP. A squad is **4 field players**; the goalkeeper is separate. Photos are small inline images, auto-downscaled and cropped on upload. A player's photo and data are **removed immediately** when the player removes themself from the team. Enemy-side stickers are **very basic head stickers**: a small built-in set of simple head icons, plus **team-admin-only** upload of simple head-style images through the same small pipeline. **Photo and sticker uploads are Team-admin-only.** The consent for photos of minors is the **team admin's responsibility**; the upload UI carries a one-line consent confirmation.
- R11. **Proposals** (not decided): a **Piece style** setting in Settings with Discs / Photos / Stickers (a viewer preference, never stored in a tactic); the roster and squad screens (8.16); the Squad button on the board and its placement rule; ring and badge geometry (4.7); sizes and limits (O40-O46). New QA items Q-22 to Q-24.
- R12. The prototype has a working local pipeline: file or generated placeholder, circle crop with zoom and pan, 96 px JPEG, all in the browser with no network and **no real photos** (placeholder faces and heads are drawn with canvas in the prototype).
- Ball default: white, while the default Side 2 stays yellow (confirmed in 2.5 and 4.4). The prototype starts with a white ball and a yellow Side 2.

### Draft 02 -> Draft 03

Owner decisions applied (Approved):
1. Goalkeepers: exactly one per side, blue with a side-colored ring and a "GK" badge (4.3). Closes O2.
2. Court views: Full and Half each keep their own piece positions; switching away and back restores them; out-of-view pieces go to default slots only on the first entry into a view, with Undo (3.3). A Reset button returns the current view to its default positions, with undo or confirm (6.7). Closes the main part of O3.
3. Drafts are private to their author (8.2, 8.3).
4. Team model: teams with separate invites, tactics scoped per team (new 8.9-8.12; 5, 8.3, 8.4, 8.5, 8.6, 8.7 updated). The allowlist login copy is removed.
5. Three board themes, a per-viewer preference that is never stored in a tactic: Wood, White with lines, Blue (new 2.6; switcher in the Board toolbar 6.1-6.4, Playback 8.1, Tactic detail 8.5, Profile 8.7; GIF 9.3).

Designer changes and proposals (not approved):
6. Wood and frame colors frozen from reference 1 and Blue colors from reference 2 (2.6). All contrast numbers recomputed. Corrections: the old claim "white lines are 3.7:1 on the wood" is withdrawn (the reference wood is much lighter; plain white lines are 1.8:1). New proposal: a 1 px dark keyline on Wood lines (4.6:1 and 8.5:1). The piece outline is now a stack of a 2 px white ring and a 1.5 px solid dark ring, and each court surface is covered by at least one ring at 3:1 or better (2.1). Two older figures were also wrong and are fixed: `ink-muted` is 6.3:1 on white (was 5.9) and `accent` is 6.6:1 (was 7.1).
7. Board toolbar: "Teams" is renamed "Colors" (it edits side colors), a Theme button is added, and the toolbar uses stacked icon-over-label buttons so five items fit 360 px (6.1).
8. Visibility is now Draft / Shared with team. "Public" and the global gallery are not designed (open question O17); the Gallery screen becomes the team-scoped "Team gallery".
9. Team UX proposals: team switcher (8.9), invite and join flow (8.10), members and invite screen, basic (8.11), no-team state (8.12).
10. Theme persistence (local, synced to the profile when logged in), GIF theme (exporter's current theme, optional choice) and the low-contrast hint (2.6).
11. Blue theme overrides the default GK fill to deep navy (2.6, O16).
12. New open questions O15-O25 and QA items Q-13 to Q-15 (section 13).

Companion artifact (not part of the spec): `docs/design-prototype.html` is a clickable, single-file prototype (no build, works offline, open by double-click) of the board, the three themes, per-view state, Record/Play demo, Settings, step descriptions, the ball-color rule, GIF export, roles and the mock screens (8.2, 8.3, 8.5-8.7, 8.11, 8.13-8.15). It illustrates this draft with the same tokens; where they differ, this document wins. It is a design aid, not app code.
Prototype notes for Draft 04: (a) the GIF button is **real**: a self-contained encoder (SVG frame -> canvas -> one shared 256-color palette -> hand-written LZW) makes a looping GIF in the browser, with a progress dialog, cancel, preview and download; it is a demonstration of the flow and size, not the production exporter (golden-image and palette work stays with 3.5 and Q-8, Q-13). (b) The **Demo role** checkboxes in the prototype header (Admin / Team admin / Player) exist only in the prototype; they are not a product feature. Ticking any box logs the demo user in. (c) Teams, invitations and the Admin CRUD are in-memory mocks.

---

## 1. Design principles

1. Board first. The court is the product. Chrome (bars, buttons) is neutral, compact and gets out of the way. On a phone the board gets at least 70% of the screen height.
2. Looks like a real coach board, in one of three board themes (Wood, White, Blue; 2.6): thick round magnets with a slight shadow on a flat court with a frame. Flat and clean, not photo-realistic, so it stays readable at 340 px wide and renders identically to GIF.
3. Never color alone. Side, goalkeeper, draft/shared and recording are always also shown by shape, text or icon.
4. Guest-first. No dialogs on open. Login is requested only when the user does something that needs an account (Save, Share, Comment, Join a team).
5. One renderer. The same visual spec (geometry, colors, sizes) feeds the interactive board, thumbnails and GIF frames. Keep it flat: no blur, no SVG filters, no gradients that the GIF palette would band.

---

## 2. Visual system

### 2.1 Color tokens

Two groups. Theme-independent tokens (interface chrome, pieces, status) are below. Board-surface tokens (court, key area, lines, frame, margin) are defined per theme in 2.6. Values marked "sampled" are medians of a pixel patch from the owner's reference images (JPEG, so about +-4 per channel); the rest are proposals. All contrast ratios are WCAG 2.x relative luminance, recomputed for this draft against the sampled values.

| Token | Value | Use |
|---|---|---|
| `side-1-default` | `#C93A36` (red) | Side 1. Sampled from the red magnets in reference 1 (`#C93E39`), rounded |
| `side-2-default` | `#F2DD40` (yellow) | Side 2. Sampled `#F0DD40` |
| `gk-default` | `#1166C4` (blue) | Goalkeeper fill (4.3). Sampled from the blue magnet. Theme override on Blue (2.6) |
| `ball-default` | `#FFFFFF` (Draft 04; was `#FFD60A`) with a pentagon-and-seams pattern in the better of `#111` / white | Ball. Selectable colors and the distinctness rule: 2.5 and 4.4 |
| `piece-ring-white` | `#FFFFFF`, 2 px | Ring just outside the fill (outside the side ring on a GK) |
| `piece-ring-dark` | `#1A1A1A`, 1.5 px, solid | Outermost hairline |
| `ink` | `#1A1A1A` | Primary text |
| `ink-muted` | `#5B6168` | Secondary text (6.3:1 on `surface`, 5.5:1 on `app-bg`) |
| `surface` | `#FFFFFF` | Cards, sheets, dialogs |
| `app-bg` | `#EEF0F3` | App background outside the board |
| `accent` | `#1456C8` | Primary buttons, links, selection, focus (6.6:1 on white) |
| `rec` | `#D91E36` | Recording state only (5.0:1 with white text). Never used as a side default tint |
| `success` / `warning` / `danger` | `#1B7F4A` / `#8A5A00` / `#B3261E` | Status text on `surface`, all at least 4.5:1 |
| `focus-ring` | 2 px `#FFFFFF` + 2 px `#1456C8` | Double ring, visible on every board theme |

Number text on pieces: white on `#C93A36` is 5.1:1, white on `#1166C4` is 5.6:1, `#111` on `#F2DD40` is 13.7:1.

Why pieces have two rings. A fill alone cannot separate from every surface (red on the Blue court is 1.1:1, yellow on the Wood court is 1.3:1, the white preset on the White court is 1.0:1). So each piece wears a white ring and a dark ring. The table shows the contrast of each ring against each surface it can sit on; the ring marked in the last column carries the 3:1 requirement.

| Surface | Color | White ring | Dark ring | Carried by |
|---|---|---|---|---|
| Wood court | `#E4B787` | 1.8 | 9.5 | dark |
| Wood key area | `#56485F` | 8.4 | 2.1 | white |
| Wood margin | `#D6A878` | 2.2 | 8.1 | dark |
| Wood frame sheet | `#F5F3F0` | 1.1 | 15.7 | dark |
| White court | `#FFFFFF` | 1.0 | 17.4 | dark |
| White key area | `#E8ECF1` | 1.2 | 14.7 | dark |
| Blue court | `#5171B6` | 4.8 | 3.6 | both |
| Blue key area | `#6895C7` | 3.1 | 5.6 | both |
| Blue margin | `#342F7D` | 11.4 | 1.5 | white |

Each fill is also at 3:1 or better against one of the two rings it touches: red vs white 5.1, yellow vs dark 12.6, blue vs white 5.6. Rings are flat (no blur), so they survive the GIF palette.

### 2.2 Typography

- UI font: Inter (variable, self-hosted, Latin + Cyrillic subsets) with `system-ui` fallback. Needed for en/ru/uk; if the owner picks other scripts, revisit.
- Piece numbers: Inter 800, tabular figures, auto-fit (see 4.1).
- Scale (px): 12 caption, 14 body-small, 16 body (minimum for inputs, prevents iOS zoom on focus), 20 title, 28 page heading. Line-height 1.4.
- Text on pieces and court is part of the drawing: it is also rendered into GIF, so it uses only the bundled font, never a system fallback.
- Localization: Russian and Ukrainian strings run about 30-40% longer than English. No fixed-width buttons; labels wrap to two lines or ellipsize with a tooltip/aria-label; toolbar items use icon + short label.

### 2.3 Spacing, shape, motion

| Token | Value |
|---|---|
| Spacing scale | 4, 8, 12, 16, 24, 32 |
| Radius | 8 controls, 12 cards and sheets, 16 board frame |
| Frame thickness | 10 px phone and desktop (desktop was 16 px before revision 3) |
| Min touch target | 44 x 44 px (48 where space allows); 8 px gap between adjacent targets |
| Elevation | `e1` card, `e2` sheet/dialog, `piece-rest` (0 2 px 3 px @ 35%), `piece-lift` (0 6 px 10 px @ 40%) |
| Motion | 120 ms ease-out for UI; piece lift 100 ms; step playback default 900 ms per step, ease-in-out, linear path |
| Reduced motion | UI transitions off. Playback is content, so it still plays, but a "step by step" mode (tap to advance) is offered and chosen automatically if the user prefers reduced motion |

### 2.4 Chrome style

- Top bar 48 px (phone) / 56 px (desktop), `surface`, hairline bottom border.
- Primary action per screen is one filled `accent` button. Record is the exception and uses `rec`.
- Icons: 24 px outlined set (single family), always paired with a text label or aria-label.
- Chrome theme: light only in MVP, on every board theme (a dark board such as Blue does not make the interface dark). All colors are tokens so a dark chrome can be added in v1. Board themes are a separate, Approved feature (2.6). See Q10 in section 12.

### 2.5 Side color customization and contrast

Entry point (changed in Draft 04): the **Settings** gear button opens the Settings menu (8.13), and the Colors section of that menu holds everything below. The board toolbar has no Colors section any more. Colors are locked while recording (O5, proposal): the swatches are disabled and a note says why.

- MVP: preset palette of 10 swatches per side: red, yellow, blue, green, orange, white, black, purple, cyan, pink. Each swatch is an actual piece preview with its number. Selected swatch has a check mark (not only a ring).
- v1: "Custom" opens a hex/HSL picker (advanced).
- GK color is a third swatch row, default blue, applied to both GKs (see 4.3). Per-side GK color is Later. A GK left on "default" follows the theme override (2.6); a GK color picked by the user is used as picked on every theme.
- Auto text color: number color is black (`#111`) or white, whichever has the higher contrast with the fill; must reach 4.5:1 (7:1 target for the 1-2 digit numbers at 16 px+). If neither reaches 4.5:1 (mid-tone fills, e.g. `#8A8A00`), add a 1 px halo in the opposite color to the digits.
- Similarity check (non-blocking, shown inline under the swatches):
  - Side 1 vs Side 2: CIEDE2000 delta E below 25, or luminance contrast below 1.5:1 after a deuteranopia/protanopia simulation, shows "These colors may be hard to tell apart" with an icon, plus a suggested alternative swatch.
  - Identical colors: blocked for Side 2 ("Pick a different color than Side 1"), because it breaks the board.
  - A side color close to the GK color: same non-blocking warning ("Close to goalkeeper blue"). The old "Close to the ball color" warning is gone: the ball rule below fixes the problem instead of warning about it.
  - Close to the court (new, proposal): when the fill has less than 1.5:1 luminance contrast with the `court` color or the `court-key` color of the theme the editor is currently viewing (worst of the two), show "Hard to see on the Blue board" with an icon. A second line lists any other theme where it happens ("Also low contrast on: Wood"). It is advisory only: the double ring (2.1) keeps every piece legible on every surface, and the warning only protects how quickly the side color reads at a glance.
- **Ball color rule (Draft 04; revision 9 PM final: derived, read-only; thresholds are proposals).**
  - Ball colors are a separate ordered list of 8, each shown as a ball preview with its pattern: White (default), Lime `#B5E61D`, Orange `#FF7A00`, Magenta `#D6209B`, Cyan `#26C6DA`, Yellow `#FFD60A`, Black `#1A1A1A`, Silver `#B8BEC6`.
  - The user **never chooses** the ball colour. The app derives it: white if white is at least CIEDE2000 **25** from Side 1, Side 2 and the goalkeeper color, otherwise the first color of the ordered list that is. When the goalkeeper color is "default", both default blues are checked (`#1166C4` and the Blue-theme navy `#14206B`), so a tactic never needs a ball change just because a viewer switched theme.
  - The derivation runs again on every change of a side color, the goalkeeper color or the board theme, silently (no snackbar, no message). The user keeps full freedom over team colors. Settings only states the result ("The ball is white now ...").
  - Offline check (designer, run in the prototype over all 90 ordered pairs of distinct side presets x 11 goalkeeper options: 990 combinations): every combination leaves at least one valid ball color, so the derivation never dead-ends; the fallback is the candidate with the largest minimum distance.
  - Pattern is a second, color-independent cue (4.4): even if a custom color ever lands close, the ball reads as a ball.
  - Settings shows a **Ball check** strip: Side 1, Side 2, ball, both goalkeepers on a Wood, a White and a Blue swatch, so the user sees the result on all three boards at once.
- Secondary side cue independent of color: Side 2 pieces carry a thin dashed inner ring; Side 1 a solid inner ring (1.5 px, text color at 45%). It is subtle on a phone; included because red/yellow plus any custom pair can fail for color-blind users. Open for the owner (O9).
- Colors belong to the tactic (saved with it), with the user's last used colors remembered as the default for new boards (answers PM Q15 from the design side; product decision remains with the owner). The board theme does not belong to the tactic (2.6).

### 2.6 Board themes (Approved: three themes, per-viewer, never stored in a tactic; token values and behavior below are Approved decisions)

Themes: **Wood** (reference 1, the default), **White** (white court with dark lines, clean whiteboard look, best for print and GIF; no owner reference, designer proposal), **Blue** (reference 2).

Rules:
- The theme is the viewer's own preference. Changing it anywhere (board, during recording, playback, tactic detail) affects only that viewer's rendering. It is not saved in the tactic, not in a link, not in an export of the tactic, and never changes what another viewer sees. Opening someone else's tactic never changes the viewer's theme. There is no "unsaved change" state for it.
- Court geometry is identical in all themes (3.2). Only the board-surface tokens below change. The piece ring system, interface chrome and fonts are shared. The single renderer takes the theme as a parameter (board, thumbnails, GIF).
- Switching mid-playback keeps the position and does not pause; switching mid-recording changes no recorded data.

Tokens per theme:

| Token | Wood | White | Blue |
|---|---|---|---|
| `court` | `#E4B787` sampled (plank stripes `#E8BC8D` / `#E0B282`) | `#FFFFFF` | `#5171B6` sampled |
| `court-key` (penalty areas) | `#56485F` sampled (dark slate) | `#E8ECF1` | `#6895C7` sampled (lighter blue) |
| `court-line` | `#FFFFFF` plus a 1 px keyline `#6B4423` on both sides | `#1F2933` | `#FFFFFF` |
| `court-margin` (out-of-play strip) | `#D6A878` | `#F4F6F8` | `#342F7D` sampled (navy) |
| `frame` (board border) | sheet `#F5F3F0`, edge `#D9D5CC`, outer bezel `#101010` (reference: black bezel around a white sheet) | `#FFFFFF`, edge `#C9CED6` (so it separates from `app-bg`) | `#DDDDDC` sampled (aluminium), edge `#CBCBCA` |
| `gk-default` | `#1166C4` | `#1166C4` | `#14206B` (deep navy, override) |
| Texture | plank pattern, no raster | none | none |
| Decoration | none in MVP | none | none in MVP (reference has a red and white stripe in the top band, see O15) |

Contrast checks (WCAG 2.x):

| Pair | Wood | White | Blue |
|---|---|---|---|
| Line vs `court` | plain white 1.8 (fails 3:1). With keyline: keyline vs court 4.6, white vs keyline 8.5 | 14.8 | 4.8 |
| Line vs `court-key` | 8.4 | 12.4 | 3.1 (passes, little headroom) |
| Piece ring vs each surface | see the table in 2.1: every surface has a ring at 3:1 or better | same | same |
| Number text on default fills | white on red 5.1, white on blue 5.6, dark on yellow 13.7 | same | same; GK navy with white number is 14.5 |
| Default `gk-default` fill vs `court` | 3.1 | 5.6 | 1.2 with `#1166C4`, 3.0 with the navy override |

The Wood line problem: the reference wood is light honey, so plain white lines would fail. The keyline keeps the reference look (white lines) and restores contrast. It is drawn only in Wood. This is a deviation from the photo and needs the owner's confirmation (O1).

Fill vs court, for team color presets and custom colors (this drives the 2.5 warning, threshold 1.5:1 against the worse of `court` and `court-key`):
- Wood: yellow 1.3, orange 1.3, cyan 1.1 on the court; purple 1.3 on the key area.
- White: white 1.0, yellow 1.4 on the court.
- Blue: red 1.1 (this is the default Side 1), green 1.1, purple 1.4 on the court; pink 1.0 and orange 1.3 on the key area; the default GK blue 1.2 (hence the navy override).
- So the default red on Blue is a known weak spot: the red disc reads mostly through its white and dark rings. Options if the owner dislikes it: a lighter red default only on Blue, or a thicker white ring on Blue (O16). The viewer's colors are never recolored automatically: the author's side colors stay true on every theme.
- Hint chip (Approved): when a viewer opens a tactic whose side color is below 1.5:1 on their current theme, show once per session a dismissible chip under the board "Hard to see? Try another theme" with a Theme button.

Switcher (Approved):
- **Theme is chosen only in Settings (Draft 04 revision 3, R7).** There is no Theme button in the Board toolbar, the Playback controls, the Tactic detail controls or the side panel, and Profile has no tiles; Settings is the single place (8.13). Tactic detail has a gear in its top bar and Profile an "Open Settings" button; both open Settings with the **Board theme section only** (colors and labels are board-only). Trade-off: 2 taps instead of 1 to change theme during a presentation.
- It opens a popover (desktop) or a compact bottom sheet (phone, about 160 px high, so the board stays visible and shows the change live) with three radio cards: a 64 x 40 live mini court, the word Wood / White / Blue, and a check mark on the selected one. The choice applies immediately; there is no Apply button. Close with Esc, the close button or a tap outside. A line says "Only changes how you see the board."
- Radio group semantics, arrow keys, announcement "Blue board selected". Tiles carry words, so they never rely on color alone.
- Settings, including its Theme section, stays openable during recording and playback (theme changes rendering only; colors are locked while recording, 8.13).

Persistence (Approved; matches PM D7, OQ-B5):
- Guest: local storage. Logged in: the same local value is used immediately, and when sync exists it is also stored as an account setting (Profile) so it follows the user across devices. PM plans local-only for MVP and sync in v1 unless the platform already has a user-settings store.
- First login on a device: if the account has a theme, the account value wins and replaces the local one; if the account has none, the local value is uploaded.
- Default for new users and guests: Wood (OQ-B1).

GIF (Approved; matches PM C4, OQ-B2): the exporter's currently selected theme is used. MVP has no extra control. v1 adds a Theme row in the export options (9.3) preselected to the current theme; choosing there does not change the on-screen theme. White gives the smallest GIF and the best print, and the options row says so. GIF colors are checked per theme against the palette (QA, Q-13).

Thumbnails and previews (matches PM OQ-B3, OQ-15): library thumbnails are drawn client-side from the first frame in the viewer's theme. If a stored raster is ever needed, it is rendered in Wood. No link-preview images.

---

## 3. Court rendering

### 3.1 Style

Schematic-realistic: a flat floor in the chosen theme (2.6: wood with subtle plank stripes, plain white, or blue), markings with correct proportions, small shadows on pieces. No hall surroundings, no perspective. Rationale: correct geometry gives credibility with coaches (risk R9) while flat rendering keeps GIFs small (fewer colors, no banding).

### 3.2 Geometry (reference for the owner's approval)

Futsal court 40 x 20 m. Unit in the drawing model: 1 unit = 10 cm, viewBox `0 0 400 200` for the court itself, plus a 20-unit (2 m) out-of-play margin on every side (piece bounds, see 3.4), so the full-court drawing is 440 x 240.

| Marking | Spec |
|---|---|
| Boundary (touchlines, goal lines) | Rectangle 40 x 20 m |
| Halfway line | Full width at x = 20 m |
| Center circle and mark | r = 3 m; center mark |
| Penalty area | Quarter circle r = 6 m around each goalpost, joined by a 3 m line parallel to the goal line (the standard futsal "D"). Filled with `court-key`, as on both references (dark slate on wood, lighter blue on blue) |
| Penalty mark | 6 m from the goal line midpoint |
| Second penalty mark | 10 m from the goal line midpoint |
| Corner arcs | r = 25 cm (draw at a visible minimum of 0.5 m) |
| Goals | 3 m wide, drawn as a 0.8 m deep box outside the goal line, `court-line` color at 55% fill with a dark outline |
| Substitution zones | 5 m marks on the touchline, 5 m from the halfway line, on the bench side (v1; ignorable in MVP) |

Line weight: 8 cm real, drawn at a visible minimum of 2.5 px (non-scaling stroke), so lines stay crisp at any zoom. On Wood a 1 px keyline is added on both sides of every line (2.6).

### 3.3 Full court and half court

| | Full court | Half court |
|---|---|---|
| Real size | 40 x 20 m (+ margin 44 x 24) | 20 x 20 m (+ margin 22.4 x 23.2), the half containing the attacked goal; **drawn stretched** to the board area (3.6) |
| Phone portrait | Rotated 90 degrees: court is vertical (long side up), attacked goal at the top | Goal at the top, halfway line (with the half center circle visible) at the bottom |
| Phone landscape and desktop (any viewport wider than tall) | Horizontal, attacking to the right | **Goal at the top, halfway line at the bottom, in every orientation (revision 5, Decided).** The court is **stretched** to fill the whole board area (3.6): on a wide screen it becomes a wide landscape rectangle with the goal area on the top edge, as on the photographed physical board. Revision 3 (landscape, goal at the right, square) is superseded |
| Labels | Always upright regardless of court rotation | Same |

Direction of attack: Side 1 attacks "up" (portrait) / "right" (landscape). A small arrow glyph and the words "Side 1 attacks" are not drawn on the board; direction is communicated by the goal drawing and the default formation.

Data model suggestion (for developer and architect): store positions in canonical full-court coordinates (landscape, meters, origin at the top-left of the court). Rotation for portrait is a render transform only. A saved tactic therefore looks the same on phone and desktop. Each court view (Full, Half) has its own set of positions in these coordinates (3.3).

Per-view state (Approved): Full and Half each keep their own piece positions.
- Each view stores its own positions for the 10 pieces and the ball. Moving a piece in one view never changes the other. Colors, numbers, names and the GK role are shared by both views.
- Switching away and back restores a view exactly as it was left. Full -> Half -> Full gives back the Full layout unchanged; going to Half again gives back the Half layout as it was, not the default.
- First entry only: the first time a view is opened (in practice Half), pieces whose Full position is inside the visible area keep it, and pieces outside go to that view's default slots (4.5), with a toast "3 pieces moved into view. Undo". Undo cancels the switch: it returns to the previous view and the new view stays "not yet opened", so the next entry repeats the same placement. After the first entry there is no placement, no toast and no movement on any later switch.
- Reset (6.7) affects the current view only.
- Switching is disabled while recording and during playback (the court type belongs to the tactic; it is the view that was recorded). Whether the unused view's layout is saved with the tactic is O21.
- Both layouts are kept in the guest board's local storage (a reload or the login redirect keeps both).
- The segmented control shows the current mode with text ("Full" / "Half"), not only an icon.

Alternative considered and not used (O3, closed by the owner's decision above): half court as a zoom viewport, with off-view pieces docked as small chips at the edge.

### 3.6 Stretched half court (revision 5; **Decided** by the owner as a convenience trade-off, details are Approved decisions)

The owner knowingly accepts that the half court does not show real proportions, because a larger court is easier to use. Rules:
- **Fit:** the half court fills the whole board area inside the frame padding, both width and height (the prototype at 1280 x 800: 934 x 611 px, about 1.6 : 1 wider than real; at 390 x 844 phone portrait: 368 x 523 px). The stretch ratio is whatever the area needs (about 1.6 : 1 wider than real on a 1280 x 800 desktop, about 1.4 : 1 taller on a phone), **capped at 2.2 : 1** in either direction (R18): beyond it the court is limited in width (or height) and centred, and the rest of the frame stays board margin. The cap also gives the half-court GIF and thumbnails one predictable frame. Stretching is the only scaling, limited by the cap below.
- **What is stretched:** the court drawing (floor, key, penalty arc, center circle, spots, corners, goal) and the positions of pieces. The goal area becomes a flat ellipse on desktop, which is expected.
- **What is never stretched:** pieces, ball, rings, badges, name pills, photos, arrows' heads and line widths. The viewBox of the board is in real pixels; the court sits in a group with a non-uniform matrix; lines use a non-scaling stroke (2.5 px lines, 4.5 px key line as in 3.1). The ball and pieces stay perfect circles (tested: width equals height at every size below).
- **Margins and range:** the half court shows canonical x 192 to 416 (the goal line at 400 plus 1.6 m, the halfway line at 200 minus 0.8 m) and y -12 to 212 (1.2 m beyond each sideline): a 224 x 224 unit area, so a stretch of exactly 2 : 1 is a 2 : 1 court area. A piece center can go to the edge of this area; the margin keeps a piece fully visible at the stretched size.
- **Orientation:** goal at the top. A phone in portrait is the natural case and is unchanged in feel. A phone in landscape would need more than 2.2 : 1, so the court is limited in width (about 508 x 247 px at 844 x 390) and centred in the board area; pieces shrink to the 36 px minimum (4.1). Thumbnails, Tactic detail and GIF frames show the half court the same way (goal at the top) in the same 224 x 224 area with a fixed stretch of exactly **2 : 1** (QA C-18, PM OQ-H1; one frame for both views, 9.3).
- **Data:** positions are stored in canonical full-court coordinates (units of 10 cm of the true court) as before; rotation and stretch are render transforms only (3.3 data model). A tactic recorded on a phone looks the same, scaled, on a desktop. **"Metres" always mean true-court metres** (labels such as "7 meters from the left" in the accessible names, the 0.5 m and 2 m keyboard steps). On a stretched court 1 m is a different number of pixels along the two axes, so no pixel measuring is ever shown to the user.
- **Move threshold (Decided, PM item 2; implemented):** a drag becomes an action only when its **screen** distance is at least max(12 px, 1.5% of the drawn court width), in both views. Worked numbers (QA C-30 corrected): drawn width 934 px (half court at 1280 x 800): 1.5% = **14.0 px**, so the threshold is 14.0 px; drawn width 800 px or less: the 12 px floor applies; Full court at 1280 x 800 (the 40 m side is drawn about 850 px long): 12.7 px; a phone in portrait (the 40 m side drawn about 500 px long): the 12 px floor. On the Full court 1.5% of 40 m is 0.6 m, close to the old 0.75 m. The rule is isotropic on screen. A shorter drag returns the piece with the 120 ms animation and the "Move too short" hint (7.3). Tests compute the value from the actual drawn width.
- **Keyboard (Decided, PM item 12; implemented):** an arrow key moves the focused piece by 1.25% of the drawn court width on screen (Shift: 5%), the same distance on both axes. At a drawn width of 934 px that is **11.7 px** (Shift **46.7 px**); on the Full court it is exactly 0.5 m (Shift 2 m). Presses on the same piece within 600 ms still merge into one action (9, 11). "Metres" remain only as real-court metres in spoken labels.
- Playback, arrows and the ghost use the same transform, so a straight move in court coordinates is a straight line on the screen.

### 3.7 Spare-pieces tray (**Later**, not in MVP, owner decision; O48 closed)

The photographed physical board parks the pieces not in play in a row along the top edge. Idea: in Half court a thin tray (one piece tall) at the top (or the bottom) edge of the board; the default slots (4.5) of the pieces outside the half court become tray slots instead of "moved into view" placements; dragging a piece out of the tray puts it on the court, dragging it back parks it (a normal recorded move). It would remove the "3 pieces moved into view" toast and make the off-court pieces visible. Costs: less court height (about one piece, 44 px), a new "parked" state in the data (position null or in a tray zone, O48), and a rule for the ball. The prototype does not implement it, because it needs the data decision first.

### 3.4 Piece bounds

Piece centers are clamped to the court plus the 2 m margin. This lets coaches place a ball for a kick-in or a keeper behind the goal line. A piece dragged beyond the bound slides along the edge (it does not snap back), and the frame edge gets a brief 120 ms highlight. The frame area itself is never a drop target. In the Half view the margin is smaller (1.2 m at the sides, 1.6 m at the goal end, see 3.6), so a piece centre placed on the court line can be partly cut by the view edge.

### 3.5 SVG recommendation

Use inline SVG for the interactive board.

- Vector geometry stays crisp on every density and rotation; stroke sizes are controlled with non-scaling strokes.
- Pieces are `<g>` elements with transforms; they are DOM nodes, so they take focus, aria-labels and pointer events natively (accessibility), and hit-testing is free.
- Plank texture: one `<pattern>`, no raster image (keeps weight near zero and GIF-friendly).
- Pointer Events with pointer capture on the piece (works for mouse, touch and pen).
- For GIF frames and thumbnails use the same visual spec through one pure "draw state" function. Either rasterize the serialized SVG into a canvas or provide a Canvas 2D twin; this is a developer/architect choice. Designer constraints for both: no filters or blur, shadows as a pre-drawn offset ellipse, bundled font only, flat colors, 4-8 px safe padding. Piece shadow is a flat semi-transparent ellipse, not a Gaussian.
- Do not use Canvas for the interactive board; hit-testing, a11y and crispness would need manual rebuilding.

---

## 4. Piece design (magnets)

### 4.1 Anatomy

Round magnet seen from above, 3 layers: soft shadow ellipse (offset 2 px down), colored disc with a 4 px inner bevel ring (a slightly lighter ring at 12% white, for the magnetic-button look), then the double outline from 2.1. The label sits in the middle.

```
        ___
     .-'   '-.      outer hairline (dark, solid)
    /  .---.  \     white ring 2 px
   |  ( 7  )  |     side fill, number centered, Inter 800
    \  '---'  /
     '-._ _.-'
        ~~~         flat shadow
```

Sizes (not to scale with the court; a magnet is bigger than a real player so it stays tappable):

| Item | Visual diameter | Hit area |
|---|---|---|
| Player, phone | 40 px (min 36) | 48 px circle, invisible padding |
| Player, tablet / desktop | 44-56 px, scaled by board size: `clamp(36, 0.085 x board short side, 56)` | 48 px minimum |
| Ball | 60% of the player (about 24-32 px) | 44 px minimum |
| GK | Same disc as the player; the side ring adds 4.5 px per edge (see 4.3) | Same |

Hit-testing priority at overlaps: ball over players, the last moved piece over older ones. The dragged piece is always on top.

### 4.2 Labels: number vs name

Recommendation: two optional fields per player, because the owner's reference shows numbered magnets and the PM asks for "number or name".

- Number (primary, in the disc): up to 3 characters, digits preferred (the keypad is numeric by default), allows letters (e.g. "A", "10"). Default numbers: GK 1, field players 2-5 (adjustable, O6).
- Name (secondary, optional): up to 12 characters, shown in a small white pill below the disc (text `ink`, 11-12 px, max width 72 px, ellipsized with the full name in the tooltip and aria-label). Only shown when "Names" display is on.
- Global display toggle in the Labels control: Numbers / Numbers + names. Default Numbers.
- Auto-fit in the disc: 1-2 chars at 55% of the diameter; 3 chars at 40%; letter-spacing -2%. No wrapping, no ellipsis in the disc.
- Names are plain text only (strip control characters; render with `textContent`; the editor shows the character counter "7/12"). Emoji and non-Latin scripts are allowed; RTL text is isolated with `dir="auto"` inside the pill (QA item).
- Why a caption instead of the name inside the disc: a 40 px disc fits about 3 characters legibly; names would shrink below 9 px or truncate to nonsense.

### 4.3 Goalkeeper (Approved: one per side, blue with a side-colored ring and a "GK" badge)

Requirement: GKs must be recognizable without relying on color, and both sides' GKs must still be distinguishable from each other.

- Count: each side has 4 field players and exactly one GK, 10 pieces plus the ball. The "Goalkeeper" toggle in the piece popover moves the GK role to that piece and turns the previous GK of the side into a field player, so the count stays one.
- Reference note: in the owner's photo the red side's GK magnet is green and the yellow side's is blue. The owner decided on both blue, with a ring; the photo is not the source for GK color.
- Fill: `gk-default` blue for both GKs (on the Blue theme the default is the deep navy override, 2.6).
- Ring stack from the inside: blue disc, 1.5 px white gap ring, 3 px side-colored ring (red for Side 1, yellow for Side 2, or the chosen side color), then the standard 2 px white ring and the 1.5 px dark ring. The inner white ring is needed because red against blue is 1.1:1 and would vanish; the outer white ring keeps the silhouette on the dark key area. Red ring vs white 5.1 and vs dark 3.4; yellow ring vs dark 12.6.
- A small "GK" badge (9 px bold, white on dark, 14 x 10 px pill) at the top-right of the disc, hidden when the piece is smaller than 36 px (then the ring and blue remain).
- Number stays in the center (white on blue, 5.6:1; on the navy override 14.5:1).

### 4.4 Ball

- Smaller than players (60%), default **white** with a classic black pentagon-and-seams pattern, a white ring, a dark outline and a flat shadow. (Draft 03 had yellow; yellow is now one of eight selectable ball colors and is blocked whenever Side 2 or Side 1 is yellow-ish, which is the default.)
- **The ball never shares a color with a player or a goalkeeper** (rule and thresholds in 2.5): blocked in the picker when too close to Side 1, Side 2 or goalkeeper blue, and auto-shifted when a later player-color choice comes too close.
- Pattern-distinct, independent of color: five dark (or white, on a dark ball) patches plus seams around a center pentagon, drawn in whichever of `#111` / white contrasts better with the chosen ball color; **no number**, never an inner ring, 60% size, always on top (z-order). Players are flat discs with a number and a solid or dashed inner ring, so the two shapes read differently even in grayscale.
- Per theme: white ball on Wood (dark ring carries 9.5:1), White (dark ring 17.4:1), Blue (white ring 4.8:1 and dark ring 3.6:1), and on every key area and margin as listed in 2.1. Shown live in the Settings "Ball check" strip (8.13) with the correct goalkeeper blue per theme.
- Magnetism to players: the ball sticks to a player and moves with that player (4.4.1; owner request, 22.12.2026).
- Ball may leave the court into the margin (kick-in, corner).

#### 4.4.1 Ball possession: the ball sticks to a player (owner request, 22.12.2026; **Decided**: approved by the owner with the proposals for P-1 to P-3; STORY-134)

Purpose: show a player running with the ball by dragging only the player.

**States.** The ball is either **free** (its own court position, as before) or **held** by exactly one player (any side, goalkeeper included). A player holds at most the one ball.

**Attach, release, carry.**

| Gesture | Result |
|---|---|
| Ball dragged so that the gap between the ball's edge and a player's disc edge is 8 px or less (overlap included) | The ball jumps to the player's edge (gap 0) while still under the finger, and the player gets a highlight ring. Dropping there makes the ball **held** |
| Held ball (or ball snapped during the current drag) pulled until the gap exceeds 16 px | It unsticks and follows the pointer again. Dropping makes it **free** (or held, if another player is in range) |
| Held ball dragged around its holder, inside the range | It stays held, on the new side of the player |
| Holder dragged | The ball moves with the player, live during the drag, on the same side. A cancelled or too-short drag returns both |
| Another player dragged onto a free ball | Nothing attaches: only moving the **ball** gives possession (question P-1) |

- Distances are screen px between the drawn shapes, so the feel is the same on every screen. Two thresholds (8 in, 16 out) stop flicker at the border. The out distance is never below the move threshold, so a release is always a real move. Both values are config.
- Two players in range: the nearest one wins; a tie goes to the topmost.
- The side of the player where the ball sits is the direction from which it arrived (any angle). The coach can thus show a ball on the left or right foot.
- The move threshold of a drag (section 10) still applies: a drag too short to count returns the ball to where it was.

**Look.** A held ball touches the player's disc and stays on top; the touching position is the only permanent cue (no link line, no badge). The highlight ring on the candidate player appears only during the ball drag. The snap jump is 80 ms, none under reduced motion.

**Hit testing.** A held ball's 44 px hit area overlaps the player's. Inside the player's **visible disc** the touch goes to the player; only outside the disc does it go to the ball. Otherwise a coach who means to move the player would pull the ball off.

**Keyboard and screen reader.** Arrow keys on the holder carry the ball. Arrow keys on the ball use the same attach rule; on a held ball they release it, just beyond the out distance in the arrow direction. The ball's accessible name adds the holder ("Ball, held by number 4, Side 1"); attach and release are announced politely. Text goes to i18n keys (EN, RU, UK).

**Recording and playback.**

- Attaching, releasing or changing side is one ball action. Carrying is **not** an action: a player's run with the ball is one step with one player action. Undo of that run brings the ball back too.
- A step is played with the existing linear motion. A held ball follows its holder. A release travels from the holder's edge to the drop point. A pass to player B travels to B's edge at B's position at the **end** of the step, so in add-to-step mode a pass to a running player lands on that player.
- The step trail (7.4) draws no separate path for a carried ball; a pass or release is drawn as a ball path, as today.
- The GIF and thumbnails draw the held ball touching the player at their own piece sizes.

**What is stored.** A relation, not a distance: the holder's piece id and the angle (canonical court frame), in the initial layout and in ball actions. The ball's drawn position is derived from the holder and the drawn piece sizes. Coordinates alone would not work, because pieces are not to scale: a touching ball on a phone would leave a gap or overlap on a desktop, on the stretched half court or in a GIF. Boards saved before this feature have no holder, so their ball is free.

**Other operations.** Possession belongs to each view's layout. Reset and presets give a free ball (question P-2). A held ball stays with its holder on the first entry into Half court, even when the holder moves to a default slot.

**Owner answers (22.12.2026).**

- P-1. Dragging a player onto a free ball does not pick it up.
- P-2. The presets give a free ball; a held ball in Start attack and Start defence is not part of STORY-134.
- P-3. 8 px in and 16 px out, to be tried on a phone and tuned if needed.

### 4.7 Photo and sticker pieces (Draft 04 revision 4; photos and squads **Decided** for MVP, geometry and the setting are Approved decisions)

A piece can show a picture instead of a plain colored disc. The picture is data of the tactic's players (roster photo, 8.16; enemy head sticker, below); whether the viewer sees it is the **Piece style** viewer setting (8.13): Discs (nothing), Photos (roster photos where they exist, everything else stays a disc), Stickers (photos for your side, head stickers for the enemy side). Piece style is never stored in a tactic, like the theme.

```
 photo piece                          goalkeeper photo piece
      ___                                  _____  [GK]
   .-'   '-.   outer dark hairline      .-'     '-.
  / .-----. \  white ring 2 px          / .-----. \ side ring 3 px
 | | (face) | | side-colored ring 4.5   | | (face) | | white gap, blue ring 3.5
  \ '-----' (7)  number badge, bottom   \ '-----' (7)  number badge, bottom
   '-.___.-'    right, side-colored      '-.___.-'
```

- Photo disc: radius 18.5 (17 for a goalkeeper), cropped to a circle, over a neutral `#E9EDF2` so a transparent edge never shows the court. Outer size 26.5 (goalkeeper 27.25, the same as today), so hit areas and overlap behaviour stay as in 4.1; hit radius 29.
- **What a tactic stores (C-04, PM J5/X22, Decided):** for a piece that comes from the roster the tactic stores only the **roster reference and the shirt number**. It never stores image bytes or the player's name. The picture and the name are looked up in the roster when the board is drawn. **Fallback:** when the roster entry is gone (the player was removed or left) or the picture is missing, the piece is drawn as a plain **numbered disc without a name** (the number snapshot stays). A piece with a hand-typed label (no roster reference) keeps that label in the tactic, as before; typing another name over a roster piece turns it into a hand-labelled piece and drops the link. An enemy head sticker is stored as a **reference** to a built-in head or a team sticker.
- **Side identification stays**: a 4.5 px **ring in the side color** around the photo (goalkeeper: blue ring inside, side ring outside, as 4.3), then the standard 2 px white and 1.5 px dark rings (2.1), so every theme keeps its 3:1 ring. Side 2 also gets the thin dashed cue on its ring (2.5, O9). The ball rule (2.5) is unchanged: the ball never gets close to a side color, and a photo does not change that.
- **Number stays visible**: a 21 px circular badge in the side color at the bottom right (white 1.5 px outline, dark hairline), number in black or white by contrast, 12 px, 9 px for 3 characters. At the minimum 36 px piece the badge is still about 17 px. The optional name pill below (4.2) works as before.
- No photo (or style Discs): the normal colored disc with its number (4.1). A roster player without a photo shows his initials in the roster and a disc on the board.
- Works on all themes (ring system 2.1) and in thumbnails, step chips and the GIF: the photo is embedded as a small data image in the same SVG that the renderer draws, so the GIF frames contain it (prototype test: a frame rendered for the GIF shows the face colors at the piece position, not the side-color disc).
- **Enemy head stickers** (Decided: very basic heads): **12** built-in simple heads (C-03): plain, short hair, cap, beard, long hair, glasses, hood, headband, bald, curly hair, beanie, moustache, drawn as one flat head on a light background. **One catalogue manifest decides the number** (the prototype: the `HEAD_NAMES` list; the app: a manifest file); tests read the manifest. They replace the enemy disc contents only; the enemy keeps the side ring and the number badge, so the sides stay identifiable and the ball rule is untouched. The "enemy side" is a Settings choice (Side 2 by default). Choose one head for all enemy pieces in Settings, or select one enemy piece and use **Sticker** in its popover (6.6) for its own head. Default when the style is turned on: a different built-in head per enemy piece.
- Custom stickers: **Team admin only** uploads simple head-style images (same crop and 128 px pipeline as photos, a name of up to 30 characters, **up to 20 per team**; C-02). A player sees the team's stickers in the picker but has no upload button, with the line "Only a team admin can add custom stickers."
- Picture pipeline (Decided: small inline images, auto-downscaled and cropped; PM values, C-01): choose a file (JPEG, PNG or WebP, **up to 10 MB**, about 24 MP) or take a sample, crop in a circle with zoom, left/right and up/down controls, saved as a **128 x 128 px WebP** data image (JPEG on a browser that cannot encode WebP; a few KB, kept under 60,000 characters). Non-images and files over 10 MB are refused with a message. Everything happens on the device before saving. Only the roster (or the team sticker list) holds the image; a tactic holds a reference (see above).
- Privacy (Decided in part): photo upload is Team-admin-only; the upload dialog has a required checkbox "I confirm I have permission to use this picture. For a minor, the parent or guardian has agreed. The team admin is responsible for this consent." A photo and the player's roster data are deleted at once when the player leaves or is removed (8.16, 8.11); every piece that referenced that player, on any board or tactic, then falls back to a numbered disc (above), with no copy of the image left in a tactic.

### 4.5 Default setup

Full court landscape, attacking left to right for Side 1 (red) with a 1-2-1 diamond in each side's own half (GK on the goal line; two wings; a pivot), ball at center. Half court: a set-piece-ready default: Side 1 four attackers around the area, Side 2 GK plus four defenders in the area, ball on the corner (O7). Each court view has its own default slots, and Reset (6.7) returns the current view to them.

### 4.6 States

| State | Look |
|---|---|
| Rest | Disc, shadow |
| Hover (desktop) | Cursor `grab`, ring brightens +10% |
| Focus (keyboard) | Double focus ring (2.1), visible on wood |
| Selected | Accent ring 3 px outside the outline, and the quick popover (5.4) |
| Dragging | Scale 1.12, `piece-lift` shadow, cursor `grabbing`, 100 ms; others dim to 90% only in recording ghost mode (not in idle) |
| Moved in the active step (recording/playback) | Pulsing halo (1 pulse, no loop) + dashed path line from the start (faded ghost) to the end |
| Disabled (playback) | No pointer cursor; pieces are not draggable during playback |

---

## 5. Navigation and global shell

- Guest and logged-in states are always visible in the top bar: guest sees a "Log in" button (Telegram icon + text); logged-in sees the avatar (36 px, 44 hit area) with a menu.
- Team context (Approved, built on the Approved Team model; PM I7): the team switcher is interactive only when the user belongs to two or more teams (cap 5, Approved). With one team it is a plain label with the team name (no chevron). With no team there is no label, and the no-team state (8.12) is offered in the avatar menu. A platform Admin without a player role has no team and no chip. Placement: desktop top bar, a team chip `[ FC Example v ]` left of the avatar; phone library screens, a chip under the screen title; phone board screen, the top row of the avatar sheet. Opening it shows the switcher (8.9).
- Phone: board screen has a compact top bar only (logo, Full/Half, avatar). Global navigation (Board, Team gallery, My tactics, Team and invites, Profile) lives in the avatar/menu sheet on the board screen to protect board space. Library screens (My tactics, Team gallery, Profile) show a bottom tab bar: Board | Team | Mine | Profile. The "Team" tab opens the team gallery (8.4).
- Desktop: top bar with text nav (Board, Team gallery, My tactics), the team chip and the avatar menu; no tab bar.
- The theme switcher (2.6) is not a navigation item and is not a separate control any more: it lives only in Settings (8.13). Settings is reachable from the Board (toolbar gear, desktop top bar), Tactic detail (gear in the top bar) and Profile.
- Settings (Draft 04, 8.13): a gear button. Phone board: the toolbar item "Settings" (stacked icon + label). Desktop board: a "Settings" button in the top bar (and in the red recording banner). It is a board-screen control, not a navigation item.
- Roster (Draft 04 revision 4): a Roster entry in the desktop top nav and the "Roster and squads" card on the Team screen (no extra phone tab); the board has a **Squad** button (6.1).
- Role-aware navigation (Draft 04, 8.15): Board, My tactics, Team are shown for Player and Team admin. A user whose only role is Admin sees Board, **Admin**, Profile; My tactics, Team gallery, Tactic detail and Save show a "No access to team tactics" state instead of content. Admin appears for users who hold the Admin role (desktop top bar and phone tab bar).
- Guest tapping "My tactics", "Team gallery" or "Save" gets the login sheet (section 8.6), never an error page.
- Safe areas: top bar pads `env(safe-area-inset-top)`, bottom toolbar and tab bar pad `env(safe-area-inset-bottom)`. The board layout uses dynamic viewport height (`dvh`) so the browser URL bar collapse does not rescale the board mid-drag (resize is debounced and frozen during a drag).

---

## 6. Wireframes: Board (default landing, no login)

### 6.1 Mobile portrait (reference 390 x 844), Full court, idle

```
+------------------------------------+
| [=] Tactics board   [Full|Half] (A)|  top bar 48px; (A)=avatar or [Log in]
+------------------------------------+
|+----------------------------------+|
||  white frame                     ||
||  +----------------------------+  ||
||  |  [] goal                   |  ||
||  |    .-----.                 |  ||
||  |   /  (3)  \     (4)        |  ||  Side 1 attacks up
||  |  ( 2 )   (5)  ...          |  ||
||  |---------( )----------------|  ||  halfway line, center circle
||  |       (2)       (5)        |  ||
||  |  (1)GK     (3)  (4)        |  ||
||  |    '-----'                 |  ||
||  |  [] goal        o ball     |  ||
||  +----------------------------+  ||
|+----------------------------------+|
+------------------------------------+
|[Reset] [Positions] [Settings] [o Rec]|  bottom toolbar 56px + safe area
+------------------------------------+
```

- Toolbar (changed in Draft 04, revision 3 and revision 7): Reset (6.7), **Positions** (8.17, revision 7), Settings (gear, 8.13), Record. There is **no Colors, Labels or Theme** in the toolbar: side colors, goalkeeper color, ball color, Labels and the board theme all live in Settings. Three items fit 320 px with room for long Russian and Ukrainian labels. Buttons are stacked, an icon above a 12 px label. Record is the right-most filled `rec` button with a dot and the word "Record", min 44 px high.
- **Squad** button (Draft 04 revision 4, Approved): in the top bar next to Full/Half, with a people icon and the word "Squad" (text stays at 360 px because the logo text is hidden under 480 px). It opens a dialog "Place a squad": a radio list of the team's squads (name plus the 4 faces), a **Place on: Side 1 / Side 2** control, a one-line explanation and "Place squad". It puts the 4 field players on that side in the **default formation** (4.5) with their names, numbers and photos; the goalkeeper stays as it is; the labels of those 4 pieces are replaced. Undo snackbar (8 s) restores labels, photos, positions and the previous piece style. If the style was Discs it switches to Photos (said in the snackbar). Available only while idle (disabled with a tooltip while recording, reviewing or playing, like label edits). States: guest "Log in to use squads", no team, no squads ("A team admin creates squads in the roster", button to the roster), a squad with fewer than 4 players is shown disabled with "needs 1 more player".
- Court fills the width; vertical orientation; 340 px wide board shows about 14 px per meter. Estimated board height 600 px at 390 x 844.
- Nothing blocks first interaction: no cookie wall, no login prompt, no tutorial modal. A one-time dismissible hint chip "Drag a magnet" appears over the court center for 4 seconds on first visit only.

### 6.2 Mobile portrait, Half court

```
+------------------------------------+
| [=] Tactics board   [Full|Half] (A)|
+------------------------------------+
|+----------------------------------+|
||  +----------------------------+  ||
||  |  [] goal                   |  ||
||  |    .--------.              |  ||
||  |   / (2)  (GK)\             |  ||
||  |  |     o        |           |  ||
||  |   \ (3)    (4) /           |  ||
||  |    '----(5)---'             |  ||
||  |                            |  ||
||  |  - - - halfway - - - - -   |  ||
||  +----------------------------+  ||
|+----------------------------------+|
+------------------------------------+
|[Reset]    [Settings]    [o Rec]   |
+------------------------------------+
```

The half court is stretched (3.6) to fill the whole board area under the top bar and above the toolbar, goal at the top; pieces are 44 px, round, and the same toolbar remains. On a phone in landscape the same court is drawn flat (goal still at the top).

### 6.3 Mobile landscape (844 x 390)

```
+-----------------------------------------------------------+---+
|+---------------------------------------------------------+| R |
||  +---------------------------------------------------+  || e |
||  | [|        (2)        ( )         (4)         |]  |  || s |
||  | []  (1)GK     (3)  ---|---  (3)   (1)GK      []  |  || e |
||  | [|        (4)        ( )   o     (2)         |]  |  || t |
||  +---------------------------------------------------+  || T |
|+---------------------------------------------------------+| L |
+-----------------------------------------------------------+ R |
 top bar hidden; avatar + mode live in the right rail         +---+
```

- In landscape the top bar collapses into a 56 px right-hand vertical rail (Reset, Positions, Settings, Full/Half, Record, menu); the step column is shown only when steps exist (10.1). The board takes all of the remaining height and width (court 2.0:1 fits well). Answers PM designer Q1.

### 6.4 Desktop (1280 x 800)

```
+----------------------------------------------------------------------------+
| Futsal  Board  Team gallery  My tactics [FC Example] [Full|Half] [Settings] [Log in]|
+----------------------------------------------------------------------------+
|                                                         | Theme            |
|  +---------------------------------------------------+  | (o)Wd ( )Wh ( )Bl|
|  |  white frame (Wood: sheet + bezel)                |  |                  |
|  |  +---------------------------------------------+  |  | [Reset]          |
|  |  | [|    (2)       ( )      (4)      |]        |  |  | [ (o) Record ]   |
|  |  | []  (1)GK  (3) --+--  (3)  (1)GK  []        |  |  |                  |
|  |  | [|    (4)       ( )   o  (2)      |]        |  |  |                  |
|  |  |                                             |  |  |                  |
|  |  +---------------------------------------------+  |  |                  |
|  +---------------------------------------------------+  |                  |
|                                                         |                  |
+----------------------------------------------------------------------------+
```

Right column abbreviations: Wd / Wh / Bl are the three Theme tiles (Wood, White, Blue), each a mini court with its word.

- Side panel 320 px on the right: Reset and Record (and, in recording, the step list). Colors, Labels and Theme are all in Settings (8.13), opened from the **Settings** button in the top bar; on desktop it is a 400 px drawer on the right that leaves most of the court visible, so changes show live. In recording the red recording banner carries its own Settings button.
- Board is centered, keeps the aspect ratio (full court 1.83:1 fills about 97% of the board area width at 1280 x 800; half court is stretched to fill the whole board area, 3.6), frame padding 10 px and extra margin 3 px since revision 3, max width limited by the viewport height (no scroll on the board page at 1280 x 720 and above). Below 1024 px the panel becomes the phone toolbar.
- Pieces scale 44-56 px. Keyboard shortcuts documented in a "?" popover: R reset, Space record/stop and play/pause, arrow keys move the focused piece (section 11).

### 6.5 Guest and logged-in state

- Guest: `[Log in]` text button in the top bar (Telegram glyph + "Log in"). No nag banners. Save shows a lock-free normal button; the login interrupt happens at tap time (8.8).
- Logged in: avatar + name (desktop) / avatar only (phone). Menu: team switcher (when 2+ teams), Team and members, My tactics, Admin (Admin role only), Profile, Language, Log out.

### 6.6 Piece quick popover and label editing (answers PM designer Q5)

```
        +-----------------------+
        | [Edit label] [GK o]   |   popover anchored above the selected piece
        +-----------+-----------+
                    v
                   (7)
```

Gesture rules (no conflict with drag):
- Drag starts after 4 px of pointer movement (touch slop 6 px). Anything below that is a tap.
- Tap on a piece: select it and show the popover (Edit label, Goalkeeper toggle). Tap on empty court or Esc: deselect.
- Tap on an already-selected piece, or desktop double-click, or Enter/F2 on a focused piece, or the "Edit label" button: open the editor.
- No double-tap anywhere (iOS zoom/gesture conflict and an inconsistent delay).
- Editor: phone = compact bottom sheet above the keyboard (fields Number with numeric keypad, Name optional, counter, Done); desktop = popover with the same fields. Enter confirms, Esc cancels. The board remains visible above the sheet so the user sees which piece is edited (its selection ring pulses once).
- During recording, label editing is disabled (the popover shows only the GK toggle, also disabled) to keep steps pure (O5).

### 6.7 Reset and view state (Approved: a Reset button with undo or confirm; the exact behavior below is a Approved)

Reset sits in every toolbar (6.1-6.4), at least 44 px, with the text "Reset".

- Scope: puts the 10 pieces and the ball of the **current view** (Full or Half) back to that view's default slots (4.5). It does not touch the other view, side colors, numbers, names, or the GK role.
- No steps recorded: no confirm. The pieces animate home (200 ms, instant with reduced motion) and a snackbar "Board reset. Undo" stays for 8 seconds. Undo, or Ctrl/Cmd+Z while it is the last action, restores the positions.
- Steps already recorded (Review state): a confirm dialog first, because Reset also drops the recording. After confirming, the same 8 second Undo snackbar restores both positions and steps.

```
+--------------------------------------+
| Reset this view?                     |
| Pieces go back to their start        |
| positions. The 6 recorded steps      |
| will be deleted.                     |
|            [ Cancel ]  [ Reset ]     |
+--------------------------------------+
```

- The "Reset" confirm button uses the `danger` style; Cancel is the default focus.
- During recording: disabled with the tooltip "Stop recording to reset" (a reset in the middle would corrupt the steps). During playback: disabled.
- Reset never changes the theme (2.6) or the team.

## 7. Wireframes: Recording mode with step list

### 7.1 States of the control (answers PM designer Q3)

| State | Primary control | Board and chrome |
|---|---|---|
| Idle | `( o Record )` filled red with dot | Normal |
| Recording | `[ [] Stop ]` (square icon, filled `rec`) + `Group` toggle + `Undo` (operation-based, 7.3.2) | Top bar becomes a `rec` banner: pulsing dot + "Recording" + step count + elapsed time. Board frame gets a 3 px `rec` outline. Full/Half locked (disabled, with tooltip) |
| Review (just stopped) | Play (primary), "Record again", "Save", **Download GIF** (Draft 04) | Banner gone; step list kept |
| Playing | Pause | Pieces not draggable; captions shown |
| Paused | Play | Same as playing but frozen at the step; step list highlights the current step |

Recording indicator uses 4 simultaneous cues so it works without color: pulsing dot, word "Recording" in the banner, the outlined frame, and the changed button (square Stop). The pulse is 1.2 s opacity fade; with reduced motion the dot stays static. Screen readers get `aria-live="polite"` messages: "Recording started", "Step 3 added".

### 7.2 Mobile portrait: recording with the step list as a bottom sheet (answers PM designer Q2)

Collapsed (peek, 112 px): the sheet shows the latest step and the Stop button; the board shrinks to fit above it.

```
+------------------------------------+
| (o) Recording   03 steps    00:21  |  rec banner 48px
+------------------------------------+
|+----------------------------------+|  frame outlined in rec red
||  +----------------------------+  ||
||  |  [] goal                   |  ||
||  |   (3) . . . .> (2)ghost    |  ||  dashed path + faded start ghost
||  |  (5)     .(4)              |  ||
||  |------------( )------------|  ||
||  |    o ball     (2)          |  ||
||  +----------------------------+  ||
|+----------------------------------+|
+====================================+  sheet handle (drag up)
| (3) (4) Player 4 moves to the wing |  latest step, text editable
| [Undo]                 [ [] Stop ] |
+------------------------------------+
```

Expanded (60% height; drag handle or tap the step count):

```
+------------------------------------+
| (o) Recording   03 steps    00:21  |
+------------------------------------+
|  mini board (about 40% height)     |
|  +------------------------------+  |
|  |  . . . .> (4)                |  |
|  +------------------------------+  |
+====================================+
| Steps                      [Undo] |
| (1) (7) Player 7 moves forward  v  |  index, piece chip, text
| (2) (3) Pass to the pivot       v  |
|>(3) (4) Player 4 moves to the w..  |  active row, accent bar left
|   +--------------------------+     |
|   | Player 4 moves to the wing|     |  inline text field (16 px)
|   +--------------------------+     |
|                    [ [] Stop ]     |
+------------------------------------+
```

### 7.3 Step row anatomy (per-step text row)

```
| (2) (o3) [ Pass to the pivot__________ ] 12/80 [v] |
   idx  chip   text input (inline, 1-2 lines)   count menu
```

- Index in a 28 px numbered circle; the moved piece chip (a 24 px mini magnet with its number and side color) shows who moved.
- Text: inline editable input, 16 px, max 80 characters (O8), auto-suggested default "Player 7 moves" (localized; uses the name if set). The auto text is shown as editable text, not a placeholder, so the GIF always has content; the user can clear it, which hides the caption for that step.
- Row actions menu `[v]` (v1: delete, move up/down, duration, "simultaneous with previous"). In MVP the only per-step action is Undo for the last step.
- Tap the row (not the field) to preview that step on the board; in recording this previews without adding a step, and the next drag continues from the end (see 13.2 QA, an open edge case: editing the middle).
- Keyboard open: the sheet rises above the keyboard (`visualViewport`), the board keeps at least 30% of the height.

#### 7.3.1 Step title and step description (Draft 04; owner request, design is a Approved)

Every step now has two texts: the short **title** (the field above, 80 characters, unchanged, shown in the GIF) and an optional longer **description** (new, 500 characters, own counter) that explains the move to players. The title stays the single-line field the owner knows; the description is opt-in, so a quick recording is not slowed down.

States of one row (phone bottom sheet and desktop panel share them):

```
 a) active row, no description        b) description expanded
 | (2)(o3) [ Pass to the pivot ] 12/80 |   | (2)(o3) [ Pass to the pivot ] 12/80 |
 |        [ + Add description ]        |   |   Description (optional)            |
                                          |   +--------------------------------+ |
 c) collapsed, has a description          |   | Wait for the pivot to show,    | |
 | (2)(o3) [ Pass to the pivot ] 12/80 |   | then play the first touch...   | |
 |   [note] Wait for the pivot ... Edit|   +--------------------------------+ |
                                          |   46/500         [Remove] [ Done ]  |
```

- Affordance: a dashed 44 px button "Add description" with a plus icon, shown on the **active** row only (the newest step in recording, the tapped row in review), so the list stays calm. A row that already has a description always shows it as a note-icon line (2 lines max, ellipsis) with an "Edit" button (44 x 44), so it is discoverable on every row. Tapping a row (not its controls) makes it active also during recording; this only selects it and previews its arrow, it never creates a step.
- Expanded: a visible label "Description (optional)" (not a placeholder), a multi-line field (16 px, 3 lines tall, vertical resize on desktop, grows by scrolling), a counter "46/500" (12 px, `ink-muted`, linked with `aria-describedby`), "Done" (collapses) and, when text exists, "Remove" (clears it). Opening focuses the field (the user asked for it, so the keyboard is expected). Enter inserts a new line; there is no submit. `dir="auto"`, plain text only, control characters stripped, rendered with `textContent` and `white-space: pre-wrap`.
- Phone: the field sits inside the step sheet (7.2). The sheet scrolls the expanded row into view (`scrollIntoView`, nearest) and rises above the keyboard (`visualViewport`); in the collapsed peek state the description is not shown. Desktop: same inside the 320 px panel; the row grows, the list scrolls.
- Playback: the **caption bar** under the court shows `3/6  Title` in `ink` and, below it, the description in `ink-muted` 14 px, up to about 4 lines with its own scroll, so long text never covers pieces (8.1). Read-only rows in the step list show the same note line. In Tactic detail the Steps list shows the description under each title (8.5).
- Exports: the GIF caption strip keeps the title only (one line, 9.3); a description is not rendered into the GIF in MVP (option for v1, O28). Empty title still hides the caption for that step, but a description without a title is shown as the caption detail.
- Edge cases: 500 characters of unbroken text wraps with `overflow-wrap: anywhere`; the counter turns `warning` at 470; pasting longer text is truncated at 500 with the counter showing 500/500; Russian and Ukrainian text is about 35% longer, so the limit leaves room for a real paragraph (PM recommends 500; the field scrolls, so the sheet height does not grow without bound).

### 7.3.2 Simultaneous actions in one step (Draft 04 revision 3; owner request, design is a Approved)

Vocabulary: an **action** is one piece moved from A to B. A **step** is what the list numbers; it holds one or more actions that play **at the same time**. Before this revision every drag was its own step.

Recording, two ways to put several actions into one step:
1. **Group toggle** (works on touch). A 44 px toggle "Group" (plus icon, `aria-pressed`) in the step-list header next to Undo and Stop. While on, the next drags are added to the **last step** instead of creating new ones, and a line under the header says "Group is on: your next drags join step 3 and play together." It stays on until switched off or recording stops (sticky, visible, never a hidden mode). It is disabled until a first step exists.
3. **Afterwards**, on the active row: **"Merge with previous"** joins this step's actions into the step above (the step disappears from the list and later steps renumber); **"Split into N steps"** (shown only when the step has 2+ actions) turns the step into one step per action, in the order the actions were made. Both work in recording and in review. Merging or splitting never changes a piece's final position. Merge shows a snackbar with **Undo** that names what was dropped.

```
 one numbered step, several piece chips, one title, one description
 | (2) (o3)(o4)(o5) [ Player 3, Player 4 and Player 5 move ] 41/80 |
 |       + Together: Player 3, Player 4, Player 5                  |   plain-text list of the actions
 |       [ Merge with previous ] [ Split into 3 steps ] [ + Add description ]
```

- Row anatomy: the index circle, then up to **3 overlapped 26 px chips** (and "+N" if more), then the single title field and counter. Under the title a muted line "Together: names" lists every action in words, so the group never relies on chips or color alone. The input's accessible name adds "3 simultaneous actions". One title and one description per step (7.3.1).
- Title: when the title is still the auto-generated one it is regenerated from the actions ("Player 3 and Player 4 move", "Player 3, Player 4 and Player 5 move", "Player 3, Player 4 and 2 more move"). A title the user edited is never overwritten.
- **A piece moved twice inside one step (Group on): the later drop replaces the end position** (Approved; PM 5.15). The step keeps one action per piece: from the piece's start of the step to its final position, a single straight path. If the new drop ends within the move threshold of that start, the action is removed (and the step too if it becomes empty). If the user wants a two-leg move, they make two steps.
- **Merge is refused when the same piece moves in both steps** (QA C-11, PM 5.15): nothing changes and a message names the piece(s): "Cannot merge: Player 3 moves in both steps, and the middle position would be lost. Move on or split first." This replaces the earlier "final position wins" merge rule.
- Merge texts (PM 5.15, QA C-12): the merged step keeps the **previous step's title and description**; the later step's title (if it was edited) and its description are dropped and **named in the Undo snackbar** (9 s), so nothing disappears silently.
- **Undo** is operation based (PM 5.13, QA C-14): one "Undo" button in the step-list header reverses the latest recording operation, one at a time, with no time limit inside the current recording: a new step (the step goes and the piece returns), an action added or replaced (the action goes or the earlier end position returns), a merge (the two steps come back), a split (the parts are joined again). The snackbar Undo after a merge does the same as the header button. No Redo in MVP. It is a different Undo from the one after the court switch or Reset (their snackbars say what they undo).
- On the court (7.4): every action of the active step shows its ghost, dashed path and arrow at once (up to 11); during playback all of them move together.
- Playback and GIF: for a step the playback time is unchanged (1.0 s move, 0.5 s hold); all actions of the step are interpolated in parallel over the same 1.0 s (equal duration, no staggering in MVP; per-action delay is Later, O37). The scrubber, the caption bar, the step list and the GIF frames use the step as one unit; the GIF draws all arrows of the current step.
- Accessibility: Group is a toggle button with a text hint; the live region says "Action added in step 3, now 2 actions" / "Action replaced" / "Merged into step 2" / "Split". Row buttons are 44 px with step-numbered accessible names.
- Limits: 100 steps, warning "80 of 100 steps used" at 80, at most one action per piece per step (so at most 11 actions). **At the cap (PM final, C-17)** a new drag is not recorded and the piece **returns** to its previous position (animated), with the message "Step limit reached (100). The piece went back. Merge steps to make room, or stop recording." so the board always equals the recorded state. Adding to the current step with Group stays possible and merging frees room.

### 7.4 How the active step is shown on the court (answers PM designer Q2, second half)

- The moved piece(s) get a pulse ring once.
- A faded ghost (35% opacity) of the piece at its start position, and a dashed path line with an arrowhead to the end position (white 2.5 px with a dark outline for contrast on wood).
- Earlier steps are not drawn (to avoid a clutter); a toggle "Show all paths" (v1) draws them at 30% opacity.
- Selecting a row in the list scrubs the board to the state after that step and highlights the row.

### 7.5 Desktop: recording

```
+----------------------------------------------------------------------------+
| (o) Recording  03 steps  00:21                     (rec banner, full width) |
+----------------------------------------------------------------------------+
|                                                          | Steps            |
|  +----------------------------------------------------+  | (1)(7) Player 7..|
|  |   frame outlined red                               |  | (2)(3) Pass to ..|
|  |  +----------------------------------------------+  |  |>(3)(4) [Player 4 |
|  |  |   (3)......> (2)    dashed path, ghost       |  |  |        moves to  |
|  |  |  (5)       (4)                                |  |  |        the wing ]|
|  |  +----------------------------------------------+  |  |                  |
|  +----------------------------------------------------+  | [Undo] [[] Stop] |
+----------------------------------------------------------------------------+
```

The step list scrolls independently; new steps auto-scroll into view with a 120 ms highlight; the text of the newest step is not auto-focused on phones (it would pop the keyboard after every drag) but is on desktop only if the user pressed Enter (O5).

### 7.6 Step creation feedback (touch)

On drag release (a move of at least max(12 px, 1.5% of the drawn court width), measured on screen in both views, 3.6): the row slides in, a 1-line toast-less feedback (haptic tick where supported, and the count in the banner bumps). A drag below the threshold, a cancelled drag (Esc or pointer cancel, two-finger touch), or a drop on the same spot does not create a step; the piece returns to its start with a 120 ms animation on cancel.

---

## 8. Other screens

### 8.1 Playback (after Stop or opening a saved tactic)

Mobile:

```
+------------------------------------+
| [<] Corner: near-post run  (A)     |
+------------------------------------+
|+----------------------------------+|
||  +----------------------------+  ||
||  |  ...  court playing ...    |  ||
||  +----------------------------+  ||
|+----------------------------------+|
| +------------------------------+   |  caption bar: step title, then the
| | 3/6  Player 4 moves to wing  |   |  description (muted, up to ~4 lines)
| | Run behind the defender and  |   |
| | show for the pass.           |   |
| +------------------------------+   |
|  |--o-----o-----o=====o-----o--|   |  scrubber with tick per step
|  [|<]   [ ||/> ]   [>|]    1x  [@] |  prev, play/pause, next, speed v1, loop v1
| [Download GIF] [Save] [Steps]      |
+------------------------------------+
```

- Play/pause is a 56 px circle button; prev/next 44 px.
- Caption bar sits under the court (not on it) so it never hides pieces; in the GIF the caption is rendered in a strip below the court as well (design the GIF export frame: court + caption strip + small credit line "made with <product>", O10).
- Scrubber ticks are 44 px tall hit areas; the current step is also written ("3/6") for screen readers.
- Pieces are not draggable in playback; a tap on the board does nothing except to dismiss popovers. A "Edit" button (when the user owns the tactic) switches to the editing mode.
- Desktop: board left, the step list read-only on the right with the active row highlighted; controls below the board.
- **Download GIF** (Draft 04, owner request: a visible button): a labeled 44 px button with a download icon and the words "Download GIF". It is in the step-list header right after Stop (Review state, 7.1), in the second action row under the playback controls on the Board, and on Tactic detail (8.5). Disabled with a tooltip while recording, and when there are no steps ("Record at least one step to make a GIF"). Progress, cancel, result and errors: 9.3.
- Caption detail (Draft 04): the caption bar shows the step title, and under it the step description when one exists (7.3.1).
- Theme (2.6): not a playback control any more (revision 3). The viewer changes it in Settings; the change applies live and does not pause or restart playback, and it affects only this viewer.

### 8.2 Save dialog

Trigger: Save button (appears after Stop, and in the toolbar of an existing tactic). Guest tapping it first gets the login sheet (8.8); after login the dialog opens with the board intact (a guest-created board must survive the login redirect; see 13.3 and D5). A logged-in user with no team is first guided to create or join one (8.12), then the dialog opens.

Mobile (full-height sheet) / desktop (modal, 480 px):

```
+--------------------------------------+
| Save tactic                      [x] |
+--------------------------------------+
| Name *                               |
| [ Corner kick, near post__________ ] |
|                              24/60   |
|                                      |
| Tags            (v1)                 |
| [corner x] [attack x] [+ Add tag]    |
| Suggested: out-of-play kick-in       |
|            free kick pressing        |
|                                      |
| Team                                 |
| [ FC Example                    v ]  |
|                                      |
| Visibility                           |
| (o) Draft - only you can see it      |
| ( ) Shared with team - every member  |
|     of FC Example can view and copy  |
|                                      |
| Preview [thumbnail 16:9 first frame] |
|                                      |
| [ Cancel ]            [ Save ]       |
+--------------------------------------+
```

- Name required (validation inline on blur and on submit, message under the field, `aria-describedby`). Default name suggestion "Tactic 21 Dec".
- Team row: defaults to the active team (8.9). With one team it is plain text; with two or more it is a select. A tactic belongs to exactly one team (PM). The Save dialog always names the team, so a user in several teams cannot save into the wrong one by accident. A user whose only role is Admin cannot save: the Save screen shows the "No access to team tactics" state (8.15).
- Visibility is a radio group with two-line descriptions, defaults to Draft (privacy-safe). Draft (Approved: private to its author) has a lock icon + the word "Draft" and the description "only you can see it"; no teammate, link or team role can open it. Shared with team has a people icon + "Team" and is visible to all members of that team and no one else. Switching to it shows a one-line notice "Everyone in FC Example can view and copy it". There is no Public option: a global public gallery is an open question (O17) and is not designed.
- Tags: chips with remove buttons (44 px targets), a suggested starter list, free text with Enter/comma to add (custom tags are v1, MVP can show the field hidden).
- Save button shows a spinner and is disabled while saving; on success a snackbar "Saved" with "View" and "Copy link" (shared only; the link opens for team members, 8.5). On failure the dialog stays open with an inline error and Retry; typed values are not lost.

### 8.3 My tactics (team-scoped)

Scope (Approved, built on the Approved Team model): the list shows the logged-in user's own tactics inside the **active team** (their drafts plus what they shared with the team). Tactics of other members are in the Team gallery (8.4). Drafts are private to their author. Switching team (8.9) swaps the list. Not available to the platform Admin role (8.15).

Mobile:

```
+------------------------------------+
| My tactics                  (A)    |
| [ FC Example  v ]                  |  team chip, interactive with 2+ teams
+------------------------------------+
| [ Search my tactics...        (Q) ]|
| [All][Draft][Team]    Sort: Newest |
| Tags: (corner)(attack)(pressing)>  |  horizontal chip scroll (v1)
+------------------------------------+
| +-----------+  +-----------+       |
| | thumb     |  | thumb     |       |
| | [6 steps] |  | [4 steps] |       |
| |-----------|  |-----------|       |
| | Corner nea|  | Press 2-2 |       |
| | [lock Draft]  [people Team]      |
| | corner    |  | pressing  |       |
| |      [...]|  |      [...]|       |
| +-----------+  +-----------+       |
|                                    |
|        ( + New tactic )  FAB       |
+------------------------------------+
| Board | Team | [Mine] | Profile    |
+------------------------------------+
```

- Cards (2 columns on phone, 3-4 on desktop) rather than a list, because thumbnails are the fast way coaches recognize a tactic (answers PM designer Q7). A compact list toggle is v1.
- Thumbnail: MVP = first frame (cheap, static), drawn in the viewer's board theme (2.6). v1 = first frame plus end ghosts and arrows ("summary frame"). Steps count badge and court type (full/half) icon on the thumbnail corner. Desktop hover (or long-press on touch) plays a preview, if performance allows; not required.
- Card text: title (2 lines max), visibility pill with icon + word (lock "Draft" or people "Team"), up to 2 tags + "+N", relative date.
- Overflow menu (44 px): Open, Rename, Duplicate (v1), Change visibility (Draft / Shared with team), Delete (danger style, a confirm dialog naming the tactic, "Delete" and "Cancel" buttons; for a shared tactic the text adds "Teammates will lose access"; no undo snackbar necessary but welcome). Moving or copying a tactic to another team is not designed (PM E7, Later).
- Filters (v1): status segmented control (All / Draft / Team), tag chips (multi-select; active chips filled + check mark), text search, sort menu (Newest, Name). Tags belong to the team (PM G). Active filters shown with a "Clear all" link and a result count announced in a live region.
- Desktop: left filter column (240 px: status, tags, sort) + card grid; search at the top; the team chip sits in the top bar.

Empty state (no tactics in this team yet):

```
|        +--------------------+          |
|        |  mini empty board  |          |  small illustration: empty court + one magnet
|        +--------------------+          |
|     No tactics in FC Example yet       |
|     Record a move on the board and    |
|     save it to this team.              |
|        [ Open the board ]              |
```

Empty-after-filter: "Nothing matches 'pressing'" + "Clear filters" button. A user who is in no team sees the no-team state instead (8.12).

### 8.4 Team gallery and search (team-scoped)

The former public Gallery becomes the Team gallery: tactics that members **shared with the team**, for the active team only. Drafts never appear here, not even for the Team admin. A global public gallery is an open question (O17, PM OQ-T1) and is not designed in this draft.

```
+------------------------------------+
| Team gallery                (A)    |
| [ FC Example  v ]     8 members    |
+------------------------------------+
| [ Search tactics, tags...     (Q) ]|
| (corner)(out-of-play)(attack)(...)>|
| Sort: [Newest v]      24 results   |
+------------------------------------+
| +-----------+  +-----------+       |
| | thumb     |  | thumb     |       |
| | [5 steps] |  | [8 steps] |       |
| | Pressing 3|  | Kick-in   |       |
| | (a) Ivan  |  | (a) Olena |       |   author avatar + name
| | 3 comments|  | 0 comments|       |
| +-----------+  +-----------+       |
+------------------------------------+
```

- Guests cannot browse: opening the Team gallery gives the login sheet (8.6); after login, someone with no team gets the no-team state (8.12). Cards of others: no overflow menu; actions live on the detail page.
- Search is one field matching title, tags and description (G4), only inside this team; suggestions appear as tag chips. Results update on submit and on 300 ms debounce; a result count is announced.
- Pagination: infinite scroll with a visible "Load more" button as a keyboard fallback; 12 cards per page.
- Empty: "Nothing shared with FC Example yet. Share one of your tactics." with a button to My tactics. If the user is the Team admin and the only member, the empty state also offers "Invite players" (8.11).
- Future-proofing: if the owner ever approves a wider gallery (O17), the header can take a scope control (Team / Everyone) without redesigning the cards. Nothing of that is shown now.

### 8.5 Tactic detail with comments and share

Mobile:

```
+------------------------------------+
| [<] Team gallery             (A)   |
+------------------------------------+
|  +------------------------------+  |
|  |   court playback             |  |
|  +------------------------------+  |
|  | 3/6  Player 4 moves to wing  |  |
|  |--o-----o====o-----o-----o----|  |
|  |  [|<]  [ ||/> ]  [>|]         |  |
| Corner: near-post run              |
| (a) Ivan - 2 days ago  [people Team]
| (corner) (attack)                  |
| Description text, up to 3 lines... |
|[Download GIF] [ Share ] [Copy to mine]|
+------------------------------------+
| Steps (6)                      [v] |   collapsible, read-only, shows each
+------------------------------------+   step title and its description
| +================================+ |   accent-outlined card = the tactic thread
| | (chat) Tactic discussion (3)   | |
| |        [Whole tactic]          | |   pill, always visible
| | One thread for this whole      | |
| | tactic. Not tied to one step.  | |
| | (a) Olena  1 d ago             | |
| |  Nice, try a back-post option. | |
| | (a) Ivan (author)  1 d ago     | |
| |  Thanks!                       | |
| | Comment on the whole tactic    | |   visible label
| | [ Write to the team...    [>]] | |   guest: "Log in to comment" button
| +================================+ |
+------------------------------------+
```

- Share: a sheet with the link (Copy, with "Copied" confirmation text) and the Web Share API sheet where supported (including Telegram). The text says "Only members of FC Example can open this link" (a non-member or logged-out person sees the same "not available" page, below). Draft tactics show "Only you can open this link. Share it with the team to let teammates open it." with a "Share with team" button.
- Theme (2.6): chosen in Settings only; the gear in the top bar of this screen opens Settings with the Board theme section only. It affects only this viewer and never writes to the tactic.
- Copy to mine: logged-in team members only; creates a draft copy in the same team and opens it with a snackbar. Guests see Log in.
- **Download GIF** (Draft 04): a primary 44 px button "Download GIF" (download icon) in the action row under the player, left of Share. It opens the progress dialog (9.3) with the viewer's current theme. Available to anyone who can open the tactic. Disabled only when the tactic has no steps.
- **Tactic-level comment thread** (Draft 04, owner request): there is exactly **one** comment thread and it belongs to the **whole tactic**; steps cannot be commented on separately. To make that unmistakable: the thread is a separate card with a 2 px `accent` outline, a chat icon, the title "Tactic discussion (3)", a persistent pill "Whole tactic", a one-line explanation ("One thread for this whole tactic, visible to everyone in FC Example. It is not attached to a single step."), and a visible field label "Comment on the whole tactic" (not placeholder-only). The Steps list above it says "Steps are read-only here. Comments are written on the whole tactic below." The send button has the accessible name "Send comment to the tactic thread". Rules for who may comment: any Player or Team admin of the tactic's team; a platform Admin has no access to the tactic at all and never sees comments (8.15).
- Comments: flat list, newest last, 500 character limit (O8), a "tactic author" label on the author's own comments. **Who can delete a comment (Decided; PM decision 16, QA C-10): the comment's own author and any team admin of that team, nobody else.** The tactic's author gets **no extra right** (he deletes his own comments only, unless he is also a team admin of that team); the platform Admin cannot see comments at all. The Delete button (trash icon, 44 x 44, accessible name "Delete the comment by Olena") appears only on comments the viewer may delete and opens a confirm "Delete this comment? It disappears for everyone in FC Example. This cannot be undone." [Delete] [Cancel]. Posting shows the comment instantly with a sending state, with a retry on failure. Under the field a quiet line says who can delete.
- Desktop: two columns: board and controls left (about 60%), right column with title, tags, description, steps and the tactic discussion card.
- Deleted, draft, other-team or nonexistent tactic opened by link, or any tactic opened by a non-member or logged-out person: a full-page state "This tactic isn't available" with a button to the board (and Log in for guests). The same message for all cases, to avoid leaking existence (QA case).

### 8.6 Login via Telegram

Triggered from: the top bar "Log in", Save, Share, Comment, Copy, My tactics, Team gallery, and an invite link (8.10). Sheet (phone) / modal (desktop):

```
+--------------------------------------+
| Log in                           [x] |
+--------------------------------------+
|  Log in to save and share tactics.   |
|  Your board stays exactly as it is.  |
|                                      |
|  [ (paper plane) Log in with Telegram]|   44-48 px, Telegram blue button, brand glyph + text
|                                      |
|  Join a team with an invite link.    |
|  Why Telegram?  (link)               |
+--------------------------------------+
```

States:
- Waiting: button replaced by spinner + "Waiting for Telegram..." and a Cancel link; timeout after 2 minutes returns to the default state with "Login took too long. Try again."
- **Telegram login without an invitation = no account (C-09; the platform design, docs/04 5.1, wins over PM D2):** the allowlist is gone, but a Telegram user who has no invitation and no membership is **refused**: no user or access record is created. The screen is a friendly message, not an error: a lock icon, "You are not invited yet", "Your Telegram account is fine, but this board is open to invited people only. Ask a team admin for an invitation, then open their link.", "Nothing was saved: no account was created for you." and one button, Back (the guest board stays untouched). It uses the same wording style as the neutral invitation page (8.10). The **no-team state (8.12) exists only for former members and for people who left their last team**; they already have an account.
- Failure (tampered/expired data, network): "We couldn't log you in. Try again." plus Retry; technical detail stays out of the UI.
- Button contrast: the Telegram brand blue (`#27A7E7`) with white text is 2.7:1, which fails; use a darker blue `#1B7FB8` (4.5:1) for the button background or dark text, keep the glyph. If the official Telegram widget is mandatory, wrap it in a card with our explanatory text and ensure the widget is reachable by keyboard (QA).
- The login flow may leave and return to the page (redirect/popup). The board draft must be kept in local storage before leaving and restored afterwards (13.3).
- A non-Telegram user (PM Q2) sees the same sheet plus the line "Telegram is required for now"; no dead ends. The board remains fully usable as a guest.

### 8.7 Profile

```
+------------------------------------+
| Profile                            |
+------------------------------------+
|        (  avatar 96px  )           |
|        [ Change photo ]            |
|                                    |
| Display name                       |
| [ Ivan K.__________________ ] 8/30 |
| Telegram       @ivan_k  (read only)|
| Language       [ English  v ]      |
| Roles          [Team admin][Player]|   words in pills; the team (one) is a row below
| Board theme    [ Wood     v ]      |
| Teams          FC Example +1   >   |
|                                    |
| [ Save changes ]                   |
|                                    |
| [ Log out ]                        |
+------------------------------------+
```

- Avatar: shows the Telegram photo by default (if provided) with initials fallback. Upload (v1): JPEG/PNG/WebP, up to 2 MB (proposal, Q11); circular crop preview; validation messages inline ("Use a JPEG, PNG or WebP under 2 MB"); upload progress bar; failure keeps the old photo.
- Board theme (2.6): not repeated in Profile (revision 3); an "Open Settings" button opens Settings with the Board theme section. Default Wood. Guests have it locally; logged-in users have it saved on the account when sync exists. It is a viewer preference and never part of a tactic.
- Roles and Team rows (Draft 04): the Roles line lists the user's roles as pills (read-only; roles are assigned by an Admin or a team admin, 8.15). The Teams row opens the Team screen (8.11) with the list of the user's teams (n of 5); it is hidden for a user whose only role is Admin.
- Display name validation, counter, and Save disabled until a change. Users without a Telegram username see "No username" in the read-only line.
- Log out: confirm not needed; returns to the board and keeps the current board state.
- No allowlist admin screen (Approved: the allowlist is replaced by teams). Team admins manage members and invitations of their team in 8.11; the platform Admin manages teams and team admins in 8.14.

### 8.8 Login interruption on Save (guest flow)

1. Guest records, taps Save.
2. Login sheet opens with "Log in to save. Your board stays as it is."
3. After login: the Save dialog opens directly with the previous work intact.
No state is lost; the board is also stored locally so a reload does not erase it (PM Q12; strongly recommended).

### 8.9 Team context and switcher (Approved, built on the Approved Team model; restored in Draft 04 revision 2)

- A user can belong to several teams (**cap 5, Approved**; owner decision R1). One is the **active team**; it scopes My tactics, the Team gallery, and the default of the Save dialog. A tactic and its comments belong to exactly one team. The board itself is not team-scoped: guests and unsaved boards need no team.
- The chip shows the team name (up to 24 characters, then an ellipsis with the full name in the aria-label) and a chevron only when there are 2+ teams (5).
- Sheet (phone) / dialog (desktop); the prototype implements it:

```
+------------------------------------+
| Teams                          [x] |
+------------------------------------+
| (o) FC Example         Team admin  |  56 px rows, check + word for current
| ( ) Sunday Futsal      Player      |  the role is per team
|  2 of 5 teams                      |
+------------------------------------+
| Team and members               >   |  current team (8.11)
| Join with an invite code           |
+------------------------------------+
```

- No "Create a team" entry: only an Admin creates teams (8.14). No user-facing invite-code creation; a team admin shares a link or an invitation (8.10, 8.11, O34).
- Switching swaps the library lists (skeleton for over 300 ms) and keeps the user on the same screen. It never touches the board. The last active team is remembered locally and, like the theme (2.6), synced to the account when sync exists; on a new device the first team in the list is active.
- Role text (Team admin / Player) is shown as words and is **per team**: the same person can be a Team admin of one team and a Player in another. Coach is v1 (PM).
- Long team names in Russian and Ukrainian: rows wrap to two lines; the chip ellipsizes.

### 8.10 Invite and join flow after Telegram login (Approved)

An invitation is created by a **Team admin** of the team (or, for a team-admin invitation, by the platform **Admin**). **Decided (PM OQ-R3/I3/I12, QA C-07):** an invitation is a **personal link, valid for one use, expires after 7 days and can be revoked** by the team admin at any time. There is no pre-adding by name or Telegram username and no reusable team link; the earlier username invitation and the reusable link of the prototype are removed. The landing shows only the team name. The Admin does not know Telegram IDs, so a team admin is appointed either by choosing an existing user or by a **team-admin invitation link** (role Team admin, same rules, created in the team dialog of 8.14).

Guest opens an invite link:

```
+------------------------------------+
|  You're invited to join            |
|  (FC)  FC Example                  |  initials badge, no photo
|                                    |
|  [ Log in with Telegram to join ]  |
|  Your board stays exactly as it is.|
|                                    |
|  [ Open the board ]  (text link)   |
+------------------------------------+
```

After login (or when already logged in) the confirm step:

```
+------------------------------------+
| Join FC Example?                   |
| You will see tactics shared with   |
| this team. Members will see your   |
| name and photo.                    |
|         [ Cancel ]  [ Join team ]  |
+------------------------------------+
```

- Success: the user lands on the Team gallery of that team (8.4), which becomes the active team, with the snackbar "You joined FC Example". A "Back to board" link returns to the preserved guest board.
- The invite token is kept in session storage before the Telegram login leaves the page (the Telegram in-app browser may redirect or open a popup), and the flow resumes afterwards. The guest board is also kept (D5).
- States, each with an icon, text and one action:
  - **One neutral page for every unusable link (C-08, PM I4):** used, expired, revoked, malformed, unknown or for a deleted team all show the same page, with no hint of which: a lock icon, "This invitation is not available", "The link may have been used, may have expired or may have been withdrawn. Ask a team admin to send you a new one." and one button (Open the board, or OK on the Team screen). Distinct messages would leak the state of a link.
  - Already a member: "You're already in FC Example." Button: Open team.
  - Team or per-user limit reached: "You're in the maximum number of teams (5). Leave one to join this team." Button: Your teams.
  - Already a member: "You're already in FC Example." Button: Open team.
  - Network failure: inline "Couldn't join. Try again." with Retry; the token is kept.
- "Open an invitation" (from the switcher or the Team screen): a labeled 16 px field for a pasted link, Open button, same states. It only **uses** a link someone gave you; invitations are created only by team admins (8.11) and the Admin (8.14). The prototype accepts the code DEMO once; anything else shows the neutral page.
- A join-approval step (the Team admin approves each request) is v1 in the PM plan and is not designed here.

### 8.11 Team screen: members and invitations, role-aware (Approved; rewritten in Draft 04)

One screen, two views, chosen by role (8.15). The header card shows the team name and a pill "You: Team admin" or "You: Player" with one sentence on what that means.

Team admin view (Your teams card, with the switcher radios, sits above):

```
+------------------------------------+
| FC Example          [You: Team admin]
| You manage this team. Players you  |
| add can create, record, share and  |
| comment on tactics in FC Example.  |
+------------------------------------+
| Invite players                     |
| Personal link, works once, 7 days. |
| [ + Create invitation link ]       |
| New link, ready to send            |
| [ https://.../join/hVw88z5w ][Copy]|
| Open invitations (3)               |
| (link) ...2mXd  5 days left  Copy Revoke
| (link) ...4cLs  7 days left  Copy Revoke
+------------------------------------+
| Members (4)                        |
| (a) Ivan K. (you) [Team admin]     |
| (a) Olena         [Player]   [bin] |
| (a) Petro         [Player]   [bin] |
+------------------------------------+
```

Player view (read-only):

```
+------------------------------------+
| FC Example             [You: Player]
| You see who is in your team. Only  |
| the team admin can add or remove   |
| players. Ask Dana to invite someone.|
+------------------------------------+
| Members (4)   [lock] Read-only     |
| (a) Dana          [Team admin]     |
| (a) Ivan K. (you) [Player]         |
| (a) Olena         [Player]         |
+------------------------------------+
```

- Team admin controls: "Create invitation link" (primary, 44 px) creates one personal link (single use, 7 days) and shows it in a highlighted block with Copy ("Copied" as text and a toast) and the line "Send it to one person, in any messenger. Once it is opened, it is used up."; below, **Open invitations (n)** lists each open link by its last four characters with "Single use, expires in N days", Copy and Revoke (44 x 44, accessible name with the last four characters; Revoke has an Undo toast). Used, expired and revoked links disappear from the list. There is no username field and no reusable link. A trash button per Player ("Remove Olena from FC Example? They will lose access to this team and its tactics."). He cannot remove himself or another team admin here (an Admin does that, 8.14). Whether the last team admin can be removed: refused for everybody, including the Admin (QA C-27, PM to confirm).
- Team admin scope: a user is a Team admin **per team**. Controls appear only for teams he administers; in his other teams he sees the Player view. **Several team admins per team** are allowed (R3); all are listed with the pill "Team admin", and an Admin assigns them (8.14). There is no way to manage a team he does not administer.
- Your teams card: a radio list of the user's teams ("2 of 5") with a role word each; selecting one switches the active team (8.9). "Join with an invite code" sits below the members.
- Player view: no invite block, no username field, no remove buttons. A visible lock line says it is read-only so the missing controls do not look like a bug. "Leave team" is available (confirm: "Leave FC Example? You will lose access to tactics shared with this team. Your photo and player data in the roster are deleted immediately."; **Decided:** the photo and roster data go at once; what happens to his shared tactics and drafts is still open, O27). The last team admin cannot leave: the button is `aria-disabled` and says "You are the only team admin. Ask an Admin to appoint another one first. The last team admin cannot leave or be removed, not even by the Admin."
- Not shown to anyone on this screen: tactics. It is members and invitations only.
- Desktop: a single 560 px column page, same order. Phone: same order inside the library layout with the tab bar.
- Invite landing preview card (what the invited person sees, 8.10) stays at the bottom of the prototype screen for review only.
- Copy, confirmation and error rules from Draft 03 still apply (object named in dialogs; "Copied" as text).

### 8.12 No-team state and team creation (Approved)

A logged-in user with no team sees this in My tactics, the Team gallery and when saving. Two kinds of users land here: someone who **left or lost their last team** (a person who never had an invitation cannot log in at all, 8.6), and a user whose **only** role is Admin; for the latter the text is the dedicated "No access to team tactics" state of 8.15 instead, with an "Open Admin" button:

```
|     You're not in a team yet       |
|     Tactics are saved in a team.   |
|     [ I have an invite code ]      |
|     Ask a team admin to invite you |
```

- Team creation belongs to the platform **Admin** only (8.14; owner decision R1, closes O18): there is no "Create a team" button for other users. A user without a team sees "Ask a team admin to invite you" and "I have an invite code"; an invite link opens the join flow (8.10).
- The board stays fully usable without any team.

### 8.13 Settings menu (Draft 04; owner request, design is a Approved)

All color and label-style controls live here. The board toolbar has none of them.

```
Phone (bottom sheet, up to 85% height)      Desktop (400 px drawer, right)
+------------------------------------+      +-----------------------------+
| Settings                    [Close]|      | Settings            [Close] |
+------------------------------------+      +-----------------------------+
| Colors                             |      | Colors                      |
|  Side 1   (o)(o)(o)...             |      |  Side 1 / Side 2 swatches   |
|  Side 2   (o)(o)(o)...  warnings   |      |  Goalkeeper color           |
|  Goalkeeper color  [auto](o)...    |      |  Ball color: automatic,     |
|  Ball: white (automatic)           |      |    read-only text           |
|  "Ball changed from white to ..."  |      |  Ball check on 3 boards     |
|  Ball check: Wood / White / Blue   |      | Labels                      |
| Labels   (o) Numbers  ( ) + names  |      | Board theme  [Wd][Wh][Bl]   |
| Board theme  [Wd][Wh][Bl]          |      +-----------------------------+
+------------------------------------+      the court stays visible and updates live
```

- Open: gear button (5): phone toolbar "Settings"; desktop top bar "Settings" and the same button in the recording banner. Close: the Close button, Esc, or (phone) a tap on the dimmed board. Focus moves to Close on open and returns to the gear on close.
- Behavior: no Apply or Save button; every change applies at once and the board redraws behind the menu (live preview). On phone the sheet covers most of the board, so the Ball check strip and the swatch checks are the preview; on desktop the drawer leaves the court visible.
- Sections: **Colors** (Side 1, Side 2, Goalkeeper color incl. "default (follows theme)", a read-only line with the derived ball color, advisory warnings and the ball rule, 2.5; Ball check strip), **Labels** (Numbers / Numbers + names, 4.2), **Board theme** (the three tiles of 2.6). The theme section is the **only** theme control in the product (R7). Opened from Tactic detail or Profile, Settings shows only the Board theme section and is titled "Board theme" (Colors, Labels and Piece style are board-only).
- **Piece style** (Approved, revision 4): a radio group "Discs / Photos / Stickers" with one explanatory line each (4.7). With Stickers selected the section also shows an **Enemy side** control (Side 1 / Side 2), a row of head stickers (8 built-in plus the team's custom ones) that sets the head for all enemy pieces, a note that a single enemy piece can get its own via its popover, and for team admins an "Add a head sticker" button (upload dialog with crop and the consent line). Players see "Only a team admin can add custom stickers." Piece style is a viewer preference, never stored in a tactic; picking a sticker is tactic data, so it is locked while recording (note and `aria-disabled`), the style radios are not.
- Recording: Settings can be opened, but the Colors section is locked (disabled swatches, a yellow note "Colors are locked while recording, so every step keeps the same look", O5). Labels and Theme stay editable (Theme never touches recorded data; label display is a viewer choice).
- Theme placement trade-off (owner decision R7, replaces the Draft 04 argument): theme is a setting like the others, so it is only in Settings. Cost: changing it mid-presentation takes 2 taps (gear, tile) instead of 1. Mitigations: the desktop drawer leaves the court visible and updates live; the choice is remembered per viewer, so it is rarely changed.
- Not in Settings (stay where they are): Reset (6.7), Record, Full/Half. Language and the default theme remain in Profile (8.7).
- Text and layout: swatch rows wrap; headings and notes wrap in ru/uk; swatches are 44 px with 4 px gaps (8 px between rows).
- Accessibility: `role="dialog"` (non-modal on desktop, scrim on phone), labeled by its title; swatch rows are radio groups with arrow keys; struck-out ball swatches are `aria-disabled` with a title that names the conflict ("Lime (too close to Side 2)"); the ball-shift message and the locked note are in live regions.

### 8.14 Admin screen: teams and team admins (Draft 04; owner's role model, design is a Approved)

For users who hold the **Admin** role. It manages the platform's teams, their team admins and (read-only) member lists, and shows **no tactics, drafts, comments or counts of them**.

```
+------------------------------------+
| Admin                       (A)    |
+------------------------------------+
| [lock] No access to tactics        |
| You manage teams, members and team |
| admins and can see names and member|
| lists. You cannot see, open or     |
| count tactics, drafts or comments. |
+------------------------------------+
| Teams (3)           [+ Create team]|
| FC Example        4 members [Edit][bin]
|  Team admins (2): (shield) Ivan K. (shield) Dana
|  > Members (4)      (expands: name + role pill each)
| Sunday Futsal     4 members [Edit][bin]
|  Team admins (2): Sasha, Marta     |
| Lviv Juniors      3 members [Edit][bin]
|  Team admins: [!] No team admin yet|
| Tactics, drafts, comments: [lock] not available, not even as counts
+------------------------------------+
```

- The "No access to tactics" banner and the closing "Tactics: not available to the Admin role (by design)" row state the limit explicitly, as the owner asked. The screen shows a team's name, its team admins and an expandable **member list** (name and role word per member, R2). It shows nothing from the team's content: no tactics, drafts, comments, titles, or counts of them.
- Create / Edit dialog (several team admins per team, R3): "Team name" (required, 40 characters, counter, duplicate-name check "A team with this name already exists") and "Team admins": chips with a remove button each (accessible name "Remove team admin Dana"), a select of other users and "Make team admin". Hint: "A team admin can add players to this team only. This does not give anyone access to other teams." **Revision 9 (C-27):** the last team admin of an existing team cannot be removed: his remove button is `aria-disabled` and a visible line (lock icon) says "The last team admin cannot be removed, by anyone, including the Admin. Appoint another team admin first, or delete the team." A team that has no team admin yet (just created, or a legacy state) shows a warning pill "No team admin yet" (icon + text) and the dialog says nobody can add players meanwhile. The dialog also says "You cannot accept an invitation you created yourself" next to the team-admin invitation button; if the Admin opens such a link he gets the neutral "This invitation is not available" page (decision 20). The screen carries a note: an Admin appointed team admin through someone else's team-admin link reads that team's tactics by design (also in the privacy notice). Member lists show names and role pills only, never a Telegram ID or an ID field.
- Delete (R4, **hard delete**): a danger dialog "Delete FC Example permanently?" with a warning line (icon + text): "This cannot be undone. The team, all its tactics, comments and files, and its N memberships are deleted for good. There is no trash and no restore." The button "Delete permanently" stays disabled until the admin types the exact team name (case-sensitive, trimmed) in a labeled field (Approved). Members who had it as their active team fall back to their next team or the no-team state. Because the Admin cannot see the content, the dialog never lists tactic counts.
- Phone: cards as above, tab bar with an Admin tab. Desktop: a 560 px column; a table is not needed at this size (O30 if the platform grows).
- Empty: "No teams yet" with "Create the first team". Loading and error: 9.2.
- Admin does not add ordinary players (that is the team admin's job, 8.11). Whether an Admin can also add players to a team is open (O31). The **first Admin is created manually in development** (database or seed); there is no UI for creating an Admin (R5).

### 8.15 Roles and permissions (Draft 04; owner's model is Approved, the UI is a Approved)

Three levels, and one user can hold several (for example Admin + Team admin) and belong to several teams (cap 5, Approved):

| Capability | Admin | Team admin | Player |
|---|---|---|---|
| Create, rename, delete teams (delete is permanent and removes tactics, comments, files) | yes | no | no |
| Assign or remove team admins | yes (the **last** team admin of a team cannot be removed, not even by the Admin, C-27) | no | no |
| Invite players (single-use links), revoke invitations, remove players | no (but creates the team-admin invitation link) | **only the team(s) he administers** | no |
| Delete another person's shared tactic | no | **no** (QA C-32), **except a tactic whose author is a Former member: delete only, never edit** (decision 20; the card says "Former member") | no |
| Delete a comment | no (never sees comments) | **any comment in his team** | **only his own comments** |
| See team names and member lists | **yes, all teams** (read-only) | his teams | his teams, read-only |
| Create and record tactics, Save, Download GIF | **no** | yes (everything a Player can) | yes |
| Share with the team, comment on a tactic | **no** | yes, in his team | yes, in his team |
| Open any team's tactics (library, detail, drafts, comments) or see counts of them | **no access** | his teams only | his teams only; drafts only his own |
| Use the board without saving (sandbox) | yes (same as a guest) | yes | yes |

- Effective rights are the **union** of the roles a user holds; Team admin applies **per team** (a user can administer FC Example and be a Player in Sunday Futsal). A user with only Admin has no team: My tactics, Team gallery, Tactic detail, Save and the Team screen show the full-page state "No access to team tactics. The platform Admin role manages teams and team admins only." with "Open Admin" and "Back to board". It is explicit, never an empty list or an error. Admin + Team admin sees both worlds: the Admin screen and his own team's tactics, and the two never mix (the Admin screen never lists his own team's tactics).
- **Self-promotion (revision 9b, owner decision):** an Admin who is also a Player of a team may appoint himself team admin of that team from the Admin screen (explicit button plus a confirmation notice). He then reads that team's tactics; this bypasses the Admin's blindness by design and is stated in the privacy notice. An Admin who is not a member of a team cannot do this.
- A Team admin always has Player abilities; ticking both in the prototype adds nothing. A Player never sees Admin, Add players, Remove or Invitations.
- Where roles are shown: pill "You: Team admin / You: Player" on the Team screen, role pills on member rows, a Roles line in Profile, and the avatar tooltip. Words, not color.
- **Demo role switcher (prototype only):** three checkboxes "Admin / Team admin / Player" in the prototype header (not part of the product). At least one stays ticked; any change logs the demo user in. Use it to review each combination: Player (read-only Team screen), Team admin (add players, invitations), Admin only (Admin screen, no tactics), Admin + Team admin (both).
- The first Admin is added manually in development, no UI. Admin assigns team admins; several per team are allowed.
- Server-side enforcement matters more than the UI: every tactic endpoint must refuse a user who has no team role, even with a guessed link (this joins the "This tactic isn't available" rule of 8.5 and QA item Q-10).

### 8.16 Roster and squads (Draft 04 revision 4; in MVP by owner decision, the screens are Approved decisions)

Where: a **Roster** screen reached from the Team screen ("Roster and squads" card, 8.11), the desktop nav and the Squad dialog. It is team content, so a platform Admin without a player role gets the "No access" state (8.15). It follows the active team (8.9).

```
+------------------------------------+
| Roster                      (A)    |
| FC Example         [You: Team admin]
| Add players with a photo, name and |
| number, then group 4 into squads.  |
+------------------------------------+
| Players (8)           [+ Add player]|
| (face) Ivan K. (you)   #7  [pen][bin]
| (face) Olena           #10 [pen][bin]
| (AB)   Bohdan          #6  [pen][bin]   initials, "No photo: shown as a disc"
+------------------------------------+
| Squads (2)           [+ Create squad]|
| First four                    [pen][bin]
|  (7)(10)(4)(5)  Ivan K., Olena, ...|   4 faces with number badges
| Second four  [!] needs 1 more      |
+------------------------------------+
```

- **Team admin**: adds, edits and removes players, creates, edits and deletes squads, uploads photos. **Player**: the same screen read-only with the line "Read-only for players" (no buttons at all). The goalkeeper is not part of a squad (squad = 4 field players, Decided).
- Player dialog: Name (required, **up to 40 characters**, counter), **Short name on the board** (optional, up to 12 characters; when empty the board uses the first 12 characters of the name; the piece label limit of 4.2), Number (required, 3 characters), Photo (optional): the crop widget (4.7) with file chooser, "Use a sample face" (prototype only), Remove, zoom and position sliders, and a **required consent checkbox** shown as soon as a new picture is chosen: "I confirm I have permission to use this picture. For a minor, the parent or guardian has agreed. The team admin is responsible for this consent." Save refuses without it and says why. Editing a player changes what every piece that references him shows (name, picture), because tactics store only the reference and the number (4.7).
- Squad dialog: Squad name (required, **up to 40 characters**, counter) and a checklist of roster players with face, name and number; a live "2 of 4" pill; once 4 are chosen the others are disabled; Save needs exactly 4 and names the missing count otherwise. A squad whose player was removed shows a warning pill "needs 1 more" and cannot be placed until edited.
- Removing a player from the roster, from the team (8.11) or by the player leaving **deletes the photo and roster data immediately** (Decided), takes him out of every squad, and the pieces that referenced him fall back to numbered discs without a name (4.7). The confirm says "Their photo and data are deleted now."
- Placing a squad on the board: 6.1 (Squad button). The pieces get the player's number, name and photo; positions go to the default formation of the current view.
- Empty: "No players yet. Add the first one." and "Add at least 4 players first" before the Create squad button works. Loading and errors follow 9.1-9.2. **Limits (C-22, C-23; QA limits table, section 12.3):** 30 players, **12 squads** and 20 uploaded stickers per team; roster name 40, board short name 12, squad name 40, sticker name 30.

### 8.17 Positions: one-tap preset layouts (Draft 04 revision 7; owner request, design is a **Approved**)

Six built-in layouts put all 11 pieces (both sides and the ball) into a ready set-up with one tap. They are different from Reset (6.7): **Reset always returns to the standard formation of 4.5**, a preset never changes what Reset does.

**Control.** A **Positions** button (layout icon plus the word "Positions"): phone and tablet portrait: the second item of the bottom toolbar (Reset, Positions, Settings, Record); desktop and iPad landscape: top bar next to Squad. It opens a sheet that uses the Settings pattern (8.13): bottom sheet on a phone or in portrait, 400 px right drawer on desktop and iPad landscape, side drawer on a phone in landscape. Close button, Esc, scrim tap. **Revision 9b (owner): this is now a LEFT side menu**, see R36: persistent collapsible rail from 1024 px, left side drawer on iPad portrait and phone landscape, bottom sheet on a phone in portrait. The sheet and drawer descriptions above (400 px right drawer on desktop) are superseded.

```
+------------------------------------------+
| Positions                          Close |
| One tap puts all 11 pieces into a layout.|
| Corner and Out from  [ Left | Right ]    |
| +---------+ +---------+ +---------+      |
| | thumb   | | thumb   | | thumb   | ...  |
| | Corner  | | Out     | | Start.. |      |
| | 1 line  | | 1 line  | | 1 line  |      |
| | [Half]  | | [Half]  | | [Full]  |      |
| +---------+ +---------+ +---------+      |
| Team-saved presets: later idea.          |
+------------------------------------------+
```

- **Thumbnails** are drawn with the same court and piece renderer as the board, in the viewer's current theme, side colors and piece style, so a preset always looks like what will appear (Q-26). Two columns in a drawer or on a phone, three columns on a tablet in portrait. Each card: thumbnail, name (15 px bold), one line of explanation, a pill "Half court" or "Full court". The whole card is one 44 px+ button.
- **Left / Right option** (Corner and Out only): a two-state control "Corner and Out from: Left | Right" at the top of the sheet. It mirrors the preset across the long axis of the court (canonical y becomes 200 - y), so the corner and the kick-in side flip, the thumbnails update at once, and the choice is kept for the session. "Left" and "Right" are screen sides in the Half view (goal at the top). The other presets are symmetric and have no option.
- **Apply:** tap a card. The sheet closes, the pieces glide to their places in 260 ms (instant with reduced motion), a screen-reader message says "Corner placed", and a snackbar "Corner placed. Undo" stays 8 s. **Undo restores the previous layout exactly**, including the court that was shown before. No confirmation dialog (it is undoable and it is not saved).
- **Per-view state (3.3):** a preset belongs to one court. If it is for the other court, applying it switches the court (when idle) and sets that court's layout; Undo goes back to the previous court and its layout, and a court that had not been opened yet is "not yet opened" again. Presets for the other court are shown but disabled while recording ("Stop recording to use", also a toast).
- **Recording (Decided, QA/PM alignment):** a preset can be applied while recording **only before the first step exists**, and then it sets the **starting positions of the recording** (the recording's initial frame, PM 5.6): no step is created. Once the first step exists the Positions button is **disabled** (title: "Presets can only be used before the first step"; the touch toast shows the same words) and the sheet cannot be opened. Undo removes the first step and so re-enables presets. Presets for the other court need the recording to be stopped first (the court is locked while recording). **"Preset as step 0 in the middle of a recording"** (a preset that becomes a recorded step) is **Later** (O55). The earlier "grouped preset step" behaviour is removed. In review and playback the Positions button is disabled.
- **Two presets for 5 against 4 (decided):** "Attack 5 with GK" (Side 1 attacks with the flying goalkeeper, Half court) and "Defence against 5" (Side 1 defends against it, Full court) **stay two presets**; they are mirror situations seen from different halves.
- **Teams (later, not built):** team-saved presets (a team admin saves the current board as a named preset that appears after the built-in ones) are a later idea (O52). **PM recommendation (for the PM to confirm):** the preset names double as tags, so a tactic recorded from "Corner" is suggested the tag "corner" in the Save dialog (8.1); the tag column below lists the suggested words. The prototype does not wire this.

**Coordinates.** Normalised canonical court coordinates (units of 10 cm, 400 x 200, x to the right, y downward, origin at the top-left of the full court; Side 1 attacks to x = 400; 3.3 data model). In the Half court the shown area is x 192 to 416 and the goal at x = 400 is drawn at the top, canonical y runs left to right on screen ("Left" is y = 0). Pieces: GK = goalkeeper (id 1), 2 to 5 are the field pieces of the side. Ball = the ball.

| Preset | Court | Mirror | Suggested tag | Idea |
|---|---|---|---|---|
| Corner | Half | Yes | corner | Corner kick for Side 1. The ball lies in the corner arc and the taker (5) stands BEHIND it, just outside the corner on the diagonal through the ball and the corner point, in the out-of-play margin (owner's reference photo; see the margin note below). Attackers: 2 at the top of the area (penalty line), 3 far post, 4 near post edge. Side 1 GK stays back as a safety. Side 2: GK on the line, 2 and 3 on the posts, 4 and 5 mark. |
| Out (kick-in) | Half | Yes | kick-in | Kick-in for Side 1 on the touchline in the attacking third. The taker (4) stands just outside the line, 1.5 m behind the ball (away from the goal), with the ball on the line. 2 short support, 3 runs along the line, 5 pivot with marker. Side 2 marks man to man. On a phone the taker is partly cut by the view edge (the Half margin is 1.2 m). |
| Start attack | Full | No | build-up | Build-up from the goalkeeper, Side 1 in a 1-2-1 (2 deep, 3 and 4 wide, 5 pivot) with the ball 3 m in front of the GK, at its feet. Side 2 waits in a 1-2-1 mid block above the halfway line. |
| Start defence | Full | No | pressing | Side 1 defends in a 1-2-1 zone (2 deep, 3 and 4 half-wide, 5 high) against Side 2 building from the halfway line with the ball on Side 2 pivot (5). |
| Attack 5 with GK | Half | No | flying goalkeeper | Attack with a flying goalkeeper (power play). **Standard chosen: 3-2**: three in front (3, 5 pivot, 4), two behind (2 and the goalkeeper 1 as a field player). Side 2 defends GK plus a **box 2-2** (2 and 3 deep, 4 and 5 up). |
| Defence against 5 | Full | No | defence vs flying goalkeeper | Defence against a flying goalkeeper. **Standard chosen: box 2-2** with the goalkeeper for Side 1 (2 and 3 deep, 4 and 5 up) against Side 2 attacking with 5 in a 3-2 (Side 2 GK as the deepest of the two behind). Full court because Side 1 defends its own half. |

| Preset | Side 1 (x,y) | Side 2 (x,y) | Ball |
|---|---|---|---|
| Corner | GK (230,100), 2 (338,96), 3 (362,138), 4 (366,58), 5 (411,-11) | GK (391,100), 2 (384,68), 3 (384,132), 4 (352,76), 5 (352,118) | (398.5,1.5) |
| Out (kick-in) | GK (230,100), 2 (272,58), 3 (318,40), 4 (285,-6), 5 (352,98) | GK (391,100), 2 (330,58), 3 (355,140), 4 (288,72), 5 (336,110) | (300,1) |
| Start attack | GK (14,100), 2 (80,100), 3 (130,40), 4 (130,160), 5 (176,100) | GK (388,100), 2 (316,100), 3 (262,62), 4 (262,138), 5 (230,100) | (44,100) |
| Start defence | GK (12,100), 2 (84,100), 3 (136,56), 4 (136,144), 5 (170,100) | GK (388,100), 2 (304,100), 3 (252,52), 4 (252,148), 5 (228,100) | (199,100) |
| Attack 5 with GK | GK (300,132), 2 (300,68), 3 (352,38), 4 (352,162), 5 (360,100) | GK (391,100), 2 (366,68), 3 (366,132), 4 (334,78), 5 (334,122) | (314,128) |
| Defence against 5 | GK (12,100), 2 (44,62), 3 (44,138), 4 (84,72), 5 (84,128) | GK (178,134), 2 (178,66), 3 (130,36), 4 (130,164), 5 (136,100) | (160,144) |

Corner taker (fix after owner report): the taker (411,-11) is behind the ball (398.5,1.5) on the diagonal through the ball and the corner point (400,0), about 12.5 units (1.25 m) from the ball; with the Half margins (3.6) the disc is partly cut by the view edge on a phone (about a third), whole-ish on larger screens; the Right option mirrors y. Pieces outside the court lines are allowed (3.4, docs/01 A4).

Ball rule: the ball sits on the corner arc (Corner), on the touchline (Out), at the goalkeeper's feet (Start attack, Defence against 5 with the flying goalkeeper's side), at the center circle (Start defence) or at the flying goalkeeper (Attack 5). Rules checked in the prototype for every preset: 11 pieces, every center inside its court bounds (3.4), field pieces at least 30 units apart on the Full court so that 64 px pieces do not overlap, the ball never under a piece. Marking pairs in the Half court are close on purpose.

States: **disabled** (review or playback), **recording** (same-court presets only), **photo style** (photo or sticker pieces keep their pictures, a preset moves them), **ball colour** (the ball colour rule 2.5 is unaffected). Accessibility: the sheet is a dialog with the Settings focus behavior (Close gets focus, Esc closes, focus returns to the Positions button); the Left/Right control is a radio group with arrow keys; each card button has the name, the court and the explanation as its accessible name, and the thumbnails are decorative-with-label.

## 9. States: empty, loading, error

### 9.1 Principles

- Loading: skeleton placeholders matching the final layout (cards, rows), not spinners, for lists over 300 ms. Under 300 ms show nothing. Spinners only for button-level actions.
- Empty: illustration (one small magnet and court), one sentence, one action.
- Error: say what happened, what is kept, and what to do (Retry). Inline where it occurred; full-page only when the route fails. Never red-only: always an icon and text.
- Board never waits on the network: the court and pieces render from the bundle immediately; time to the first drag is target below 5 s (PM success metric), design target below 1 s on 4G.

### 9.2 Catalog

| Place | Loading | Empty | Error |
|---|---|---|---|
| Board | Instant (static) | n/a | Offline: a small "Offline - board works, saving is unavailable" chip in the top bar |
| My tactics | 6 skeleton cards | "No tactics yet" (8.3) | "Couldn't load your tactics" + Retry, previous list stays if cached |
| Team gallery | Skeleton cards | "Nothing shared with FC Example yet" / "Nothing matches" + Clear (8.4) | Same as above |
| Team switch | Skeleton cards on the current screen | n/a | "Couldn't switch team" + Retry, previous team stays active |
| Invite landing | "Checking invite..." spinner | n/a | Invalid invite or limit messages per 8.10 |
| Team and invites | Skeleton member rows | Team admin alone: "Invite your first player" over the invite block | "Couldn't load members" + Retry |
| Theme change | Instant (local) | n/a | If the account sync fails the local choice stays and nothing is shown (retry silently) |
| Tactic detail | Court skeleton + text lines | n/a | "This tactic isn't available" (deleted/private) or "Couldn't load" + Retry |
| Tactic discussion (comments) | 3 skeleton lines | "No comments on this tactic yet. Be the first." | Inline "Couldn't post. Retry" under the draft text; the text is kept |
| Admin teams list | Skeleton cards | "No teams yet" + Create the first team | "Couldn't load teams" + Retry |
| GIF | Progress dialog (9.3) | n/a (disabled with a tooltip when there are no steps) | "Couldn't create the GIF on this device" + Retry |
| Save | Button spinner, form disabled | n/a | Inline banner in the dialog + Retry |
| Avatar upload | Progress bar on the avatar | n/a | Inline message under the avatar; the old photo stays |
| Login | "Waiting for Telegram..." | n/a | Per 8.6 |

### 9.3 GIF generation (PM designer Q9)

Entry points (Draft 04): the visible **Download GIF** buttons in 7.1 (Review), 8.1 (Playback) and 8.5 (Tactic detail). The flow below starts from any of them. **Frame and timing (revision 8; PM C1 and QA C-18, C-25, C-26):** each frame is **640 px wide**: a **640 x 320 court area (2 : 1)** for both views (Full court shown true to scale with a small margin; the half court in the 2 : 1 stretched frame of 3.6), a **58 px caption strip** below it (white, a 2 px top line) holding the step title (`i/n  Step title`, 18 px, one line, ellipsized) on the left and a small **credit line** (11 px, muted, right aligned; the text is a configuration constant until the product name exists, OQ-11; the prototype shows "Made with Futsal Tactics Board"). Total 640 x 378. The step description is not rendered (7.3.1, O28). **Timeline (one formula, `timeline()`):** 0.5 s hold on the start layout, then for every step 1.0 s of movement followed by 0.5 s of hold, 10 frames per second, identical consecutive frames merged into one longer delay, **no extra hold at the end**, loop forever. Total length = 0.5 + 1.5 x steps seconds. Measured in the prototype for the 3-step demo tactic: 34 distinct frames, about 1.2 MB on Wood and 0.9 MB on White (targets: 3 MB, hard cap 8 MB, QA limits table). The progress dialog, cancel, ready state with preview and Download (and Share where supported, 10.1) and the failure state use a real in-browser encoder. **Length limit (revision 9b, owner decision):** a GIF cannot exceed 60 s (0.5 s + 1.5 s per step, so at most 39 steps); above that the creator sees the length indicator and the warning of R36 and Download GIF and Share are disabled; playback still works.

Options step (v1, Approved; in MVP the GIF simply uses the exporter's current board theme, PM C4, and this step is skipped):

```
+--------------------------------------+
| Download GIF                     [x] |
| Board theme                          |
| (o) Wood    ( ) White    ( ) Blue    |  3 mini-court tiles with words
| White prints best and is smallest.   |
|           [ Cancel ] [ Create GIF ]  |
+--------------------------------------+
```

The theme is preselected to the exporter's current theme. Choosing another one here changes only the GIF, not the screen, and is not remembered on the tactic. A GIF is a file: once exported, it keeps the exporter's theme for everyone who receives it. Progress dialog:

A dialog that cannot be dismissed accidentally, but always has Cancel:

```
+--------------------------------------+
| Creating GIF                         |
| [=========>         ]  42%           |   determinate by frame count
| Frame 25 of 60                       |
| Keep this tab open.        [Cancel]  |
+--------------------------------------+
```

Done: "GIF ready - 1.8 MB" with Download (primary) and Share/Copy (where supported) buttons, and a small looping preview. Failure (out of memory, too long): "Couldn't create the GIF on this device. Try a shorter tactic or a smaller size." with Retry and "Smaller size" (a lower resolution, v1 choices C2). Soft warning before starting if the estimate exceeds the limit (steps x frames x resolution): "This may take a minute on your phone." Progress text is a polite live region updated at 10% steps, not every frame.

### 9.4 Other global states

- Session expired: a non-blocking banner "Session expired. Log in again" with a button; unsaved changes remain.
- Unsaved recording and navigation/reload: browser `beforeunload` plus an in-app dialog "Discard this recording?" with Keep recording / Discard; the local autosave offers "Restore your last board" on the next visit (E6).
- Storage full or blocked (private mode): small notice, the board still works.

---

## 10. Touch drag ergonomics (answers PM designer Q8, risk R6)

| Topic | Decision |
|---|---|
| Min size | Visual 36-40 px minimum on a phone; hit area 48 px; 44 px absolute minimum for the ball |
| Scrolling | The board screen does not scroll at all (it fits the viewport). The SVG board has `touch-action: none` so a drag never scrolls or pull-to-refresh; the rest of the page keeps native behavior. Also `overscroll-behavior: none` on the board screen |
| Browser zoom | Page zoom is not disabled globally (accessibility). Pinch on the board does nothing; half court serves as the zoom |
| Multi-touch | The first pointer owns the drag; extra pointers are ignored. Two fingers on the board never creates a step; a pointer-cancel (system gesture, call) returns the piece to where it began |
| Finger occlusion | While dragging, the piece lifts (scale 1.12) and a 64 px translucent halo shows the grab zone. No vertical offset in MVP (keeps drop precision predictable); QA to validate on 360 px devices, and an optional "drag offset" setting is the fallback (O12) |
| Start threshold | 4 px mouse, 6 px touch; under that it's a tap (select) |
| Snapping | No grid snapping. Magnet-like behavior at the court bounds (slide along the edge) and between the ball and a player (4.4.1). Optional v1: snap to markings (penalty mark, center) with a 0.4 m radius and a tick haptic |
| Overlap | Pieces may overlap; overlap is allowed; the dragged piece is on top. Tight clusters: pick the topmost; a long-press (400 ms) on a stack cycles to the piece underneath (v1) |
| Edge handling | Pieces cannot leave the bounds; reaching an edge highlights the frame briefly. Edge gestures (iOS back swipe) can conflict within 16 px of the screen edge; the frame (10 px) plus 4 px page padding keeps pieces away from the OS gesture zone |
| Haptics | `navigator.vibrate(8)` on pick-up and drop where supported (not iOS); no reliance on it |
| Cursor | `grab` / `grabbing` on desktop; `default` in playback |
| Layout shift | Board resize is debounced and frozen while a pointer is down (URL bar collapse on mobile browsers) |
| Landscape | Board gets full height; vertical rail on the right; 56 px rail buttons (answers PM designer Q1) |

### 10.1 iPad and tablets (Draft 04 revision 7; owner request, design is a **Approved**; tested only by emulation, see the end)

**Target devices:** iPad (Safari, also an installed web app) in portrait 768 x 1024 and 820 x 1180, in landscape 1024 x 768 and 1180 x 820, and iPad Pro 12.9" 1366 x 1024 (and 1024 x 1366). Input: finger, Apple Pencil and a trackpad or mouse. Nothing may need hover.

| Topic | Decision |
|---|---|
| Layout family | Below 1024 px width (iPad portrait 768 x 1024 and 820 x 1180) the phone layout is used with larger spacing: top bar, board, bottom toolbar (Reset, Positions, Settings, Record), step list under the board. From 1024 px width (iPad landscape, iPad Pro, also 1024 x 1366 in portrait) the desktop layout is used: top bar with Squad, Positions and Settings, board, **right side panel** (320 px, 360 px from 1280 px width) with Reset, Record and the step list. |
| Side panel or sheet (decided) | **Landscape: side panel. Portrait: the step list stays a bottom area under the board (as on a phone) and Settings and Positions are bottom sheets**; a portrait iPad is too narrow (768 px) to give 320 px to a panel without shrinking the board to 450 px, while the bottom area leaves the full width to the board. 1024 x 1366 (iPad Pro portrait) is at the 1024 px boundary and uses the desktop layout (the board 704 px wide is still better than a sheet that covers it). |
| Board size | The board fills the board area (6.4): iPad portrait Full court 768 x 1024: about 748 px wide (vertical court); Half court (3.6) is stretched to the whole area, goal at the top. Landscape: about 97% of the area width; the panel keeps 320-360 px. Pieces 44-56 px (4.1); on 1366 px wide screens the same sizes are fine, bigger pieces are not needed. |
| Targets | Every control on the board screen is at least 44 x 44 pt (checked at all 8 viewports below), the toolbar buttons are 52-56 pt; spacing at least 8 px between neighbouring buttons. The Full/Half control, the Squad and Positions buttons are 44 pt tall. |
| No hover (Approved) | Hover is only decoration (`@media (hover: hover)`), never the only way to learn something. **Tooltips do not exist on touch**: every `title` text that explains a disabled button ("Stop recording to reset") is also shown as a toast when a touch or pen user taps the disabled button; explanations that matter are visible text (for example the Positions sheet text) and not only a tooltip. Context menus on long-press are not used. |
| Drag and gestures | The board SVG has `touch-action: none` (a drag never scrolls, pans or zooms the page, no pull-to-refresh), `html` has `overscroll-behavior: none`, buttons and controls have `touch-action: manipulation` (no double-tap zoom), the board, the frame and the pieces have `-webkit-touch-callout: none` and `user-select: none` (no magnifier, no text selection, no "Copy / Look up" callout while dragging). Page pinch zoom stays possible outside the board (accessibility). Edge swipes: the 10 px frame plus 3 px margin keep pieces 13 px from the screen edge (10). |
| Apple Pencil | A Pencil is a pointer with `pointerType: pen`: it uses the same drag code as touch (start threshold 6 px; 4 px for a mouse). No tilt, pressure or hover features are used. Palm rejection is done by iPadOS. Scribble (handwriting into text fields) works in the label and description fields because they are normal text inputs of 16 px or more. Pencil-hover on M2 iPads is not used. |
| On-screen keyboard | Editing a label (popover) or a step description (step list): the page uses `visualViewport` to set `--kb` = the height covered by the keyboard; bottom sheets (label editor sheet, Settings, Positions) sit at `bottom: var(--kb)` and their height is reduced by it; the bottom toolbar is hidden while the keyboard is up; the focused field is scrolled into the middle of the visible area 300 ms after focus. Fields are 16 px or larger so Safari does not zoom in. The hardware keyboard works as in section 11. |
| Safe areas | `viewport-fit=cover`; top bar pads `env(safe-area-inset-top)`, the bottom toolbar `env(safe-area-inset-bottom)` (home indicator), left and right insets pad the page body in landscape (rounded corners, Dynamic Island on a phone). |
| Settings drawer | iPad landscape: the 400 px right drawer, as on desktop (the board stays visible and recolours live). iPad portrait: a bottom sheet up to 85% of the height. Same on Positions. |
| GIF download | Safari on iPad (iPadOS 13+) honours the download attribute and shows its Downloads list; saving the file to Photos needs an extra step. So the GIF-ready dialog shows **Download** and, where the browser supports sharing files (`navigator.canShare({ files })`, Safari 15+ on iPad), a second button **Share or save to Photos** that opens the system share sheet (Save Image, AirDrop, Messages, Telegram). The dialog also says that the GIF is one file of a few hundred KB to a few MB. In the Telegram in-app browser the share button is the reliable path. Not verified on a real iPad. |
| Offline and storage | The guest board is kept in localStorage (3.3). **Safari deletes all script-writable storage of a site after 7 days without a visit** (Intelligent Tracking Prevention) unless the site is added to the Home Screen; storage is also limited to about 5 MB. Consequences: a guest's local layouts can disappear after a week away; logged-in tactics live on the server and are unaffected. Photos (about 3-10 KB each, 4.7) stay small. Decision needed: show a quiet hint to guests ("Log in to keep your tactics", Proposal), and consider offering **Add to Home Screen** as a PWA (O53). |
| Orientation change | Rotating the iPad keeps the piece positions (stored in court coordinates), recomputes the layout, closes nothing, and keeps an open Settings or Positions sheet open (it changes between sheet and drawer). A drag in progress is cancelled by the rotation and the piece returns (6.x cancel rules). |
| Split View, Slide Over | Below 700 px of width the phone layout applies (Slide Over is about 320-400 px); the board must remain usable at 320 px (6.1). In Split View at half width (about 507 or 694 px) the phone layout is used. |

**Phone landscape fix (revision 7).** On a phone in landscape (for example 844 x 390) the 250 px step column on the right was always reserved, even when no steps exist, so the board only had about 530 px and the rest was empty. The step column now appears **only when there are steps** (recording, review, playback), so an idle board gets the whole width (court 2:1 at the available height, half court capped at 2.2 : 1 and centered, 3.6). The 64 px right rail stays.

**Tested (emulation only):** headless Chrome with touch emulation at 768 x 1024, 820 x 1180, 1024 x 768, 1180 x 820, 1366 x 1024, 1024 x 1366, 844 x 390 and 390 x 844 in Full and Half: no page overflow, the board fills the area, all board controls are 44 px or larger, touch drag moves a piece without scrolling or zooming, Settings and Positions stay inside the viewport, the Share button appears when `navigator.canShare` exists. **This is emulation of viewport size and touch events in Chrome. It is not an iPad and not Safari.** Not covered: real Safari rendering, `visualViewport` and the real keyboard, Pencil, Scribble, safe areas on real hardware, callout and selection behavior, the real share sheet, storage eviction, Split View.

---

## 11. Accessibility

Target: WCAG 2.2 AA for chrome and the interactive board (PM lists accessibility as v1; the board-level items below are cheap now and costly later, so I recommend doing them in MVP).

- Contrast: text 4.5:1 (tokens verified in 2.1), UI and graphics 3:1, including court lines (4.6:1 or better on every theme except 3.1:1 on the Blue key area, 2.6) and the focus ring. Number text on custom side fills is auto-contrasted (2.5).
- Not color alone: side (inner ring solid/dashed, O9), GK (ring + "GK" badge), draft/shared (icon + word), recording (dot + word + frame + button shape), errors (icon + text).
- Keyboard: Tab order is top bar, court pieces (Side 1 GK first, then Side 1 by number, Side 2, ball), toolbar, side panel/sheet. Pieces are one tab stop each (11 items acceptable) with:
  - Arrow keys: move 1.25% of the drawn court width (0.5 m on the Full court); Shift+Arrow: 5% (2 m). Each key press is a drag release for step creation, but consecutive presses within 600 ms of the same piece merge into one step (so a held arrow does not produce 20 steps).
  - Enter or F2: edit the label. Space: pick up / drop (alternative to arrows with Enter to confirm, Esc to cancel). Delete: none.
  - `Esc`: cancel a drag or close popovers; focus returns to the trigger.
- Screen readers: the SVG has `role="application"` only on the board group (with an instruction label), pieces `role="button"` with `aria-label` like "Side 1, number 7, goalkeeper, at 12 meters from the left, 8 from the top"; a live region announces moves ("Number 7 moved to the attacking half, left"), and step additions; the court itself has a short text alternative. A visually hidden text description of the current formation is generated per step in playback.
- Focus: visible double ring (2.1), never removed; focus is trapped in dialogs/sheets and restored on close.
- Targets: 44 px minimum everywhere, 8 px spacing; the scrubber and chips follow the same rule.
- Motion: respects `prefers-reduced-motion` (2.3); no flashing; the recording pulse is a slow fade.
- Text: layout holds at 200% text zoom; inputs are 16 px; fields have visible labels (no placeholder-only labels), error text linked via `aria-describedby`.
- Language: `lang` attribute follows the UI language; names with mixed scripts set `dir="auto"`.
- Switchers: the theme switcher is a radio group (arrow keys, one tab stop, selection announced: "Blue board selected"); the same holds for every swatch row in Settings. Theme tiles and swatches carry words, titles and a check mark, never color alone.
- Pointer alternatives: every drag action has the keyboard equivalent above; no path-based gesture is required.
- Settings (8.13): focus moves into the menu on open and back to the gear on close, Esc closes; swatches are radio groups with arrow keys; the ball color is plain text, not a control; the recording lock note is announced politely; the Ball check strip has a text alternative per board ("Wood board: Side 1, Side 2, ball and goalkeeper").
- Step description (7.3.1): the field has a visible label and a counter tied with `aria-describedby`; "Add description", "Edit", "Remove" and "Done" are 44 px with accessible names that include the step number; the caption detail is plain text in the existing caption region (not announced on every frame; announced on step change, same as the title).
- Tactic thread (8.5): the card is a labeled region ("Tactic discussion"), the send button names its target.
- GIF (9.3): the dialog is modal with a focus trap, a determinate `progressbar` role with `aria-valuenow`, polite 10% announcements, Escape cancels.
- Pictures and squads (4.7, 8.16): every photo or sticker piece keeps its number and side ring as text-and-shape cues, and its accessible name adds "with picture"; roster avatars have empty alt text because the name is next to them; the crop canvas has a text alternative and every crop control is a labeled 44 px control with a keyboard path (file chooser, sliders, buttons); the consent checkbox is a real checkbox linked to its text; the squad checklist is real checkboxes with a live "n of 4" status.
- Roles (8.15): role pills carry words; blocked areas are explained in text, not just hidden or empty.

---

## 12. Answers to the PM's questions for the designer

1. Court style, half-court orientation, landscape.
   Schematic-realistic flat court (Wood by default, or White or Blue, 2.6) with correct futsal markings (3.2). Half court shows the attacked half with the goal at the top in every orientation, stretched to fill the board area (revision 5, 3.6). Full court is horizontal in landscape and desktop viewports. On a phone in portrait, the full court is rotated to vertical to use the screen height. Landscape: the board fills the whole screen, controls move to a right-hand rail (6.3). Positions are stored once in landscape coordinates; rotation is a render transform.
2. Step list on desktop and phone; how the active step is shown.
   Desktop: 320 px right side panel. Phone: bottom sheet with a 112 px peek and an expanded state at 60% (7.2). Active step: highlighted row with an accent bar, the moved piece pulse, the faded start ghost and a dashed arrow path on the court (7.4).
3. Visual states for Record, Stop, Play, Paused; recording indicator.
   See the table in 7.1. The indicator uses a pulsing dot, the word "Recording" in a red top banner with a step count and timer, a red frame outline, and a square Stop button; screen readers receive live announcements.
4. Piece design.
   Number in the disc (up to 3 chars, auto-fit), optional name as a caption pill below (up to 12 chars, ellipsis) (4.2). GK: blue fill + side-colored ring + "GK" badge (4.3). Ball: 60% size, pentagon pattern, on top (4.4). Contrast: double outline and auto text color so any team color works; non-blocking similarity warning, blocking only for identical colors (2.5).
5. Label editing without conflicting with drag.
   Drag threshold separates tap from drag; tap selects and shows a popover; tap on a selected piece, double-click on desktop, Enter/F2 or the popover button opens the editor, which is a bottom sheet on phone and a popover on desktop. No double-tap gesture (6.6).
6. Telegram login placement.
   Never on open. Triggered only by actions that need an account (Save, Share, Comment, Copy, My tactics, Team gallery, an invite link) through a light sheet that promises the board stays as it is (8.6, 8.8). The top bar always shows the state: "Log in" button for a guest, avatar for a user. The guest board is stored locally before leaving for Telegram and restored on return.
7. Library layout.
   Cards with thumbnails (first frame in MVP, summary frame with trails in v1), a steps-count badge, a visibility pill with icon + word, up to two tags, filters as status segmented control, tag chips, search and sort (8.3). Same card in the Team gallery with an author and a comment count; both lists are scoped to the active team (8.3, 8.4).
8. Touch ergonomics.
   Section 10: 40 px visual / 48 px hit, `touch-action: none` on the board only, no snapping in MVP, single-pointer drags, a lift and halo, a 6 px start threshold.
9. Empty, loading, error states.
   Section 9, including the GIF progress dialog (9.3), failed saves and uploads, and the "no tactics yet" state.
10. Dark/light theme in MVP?
    Interface chrome: light only in MVP. Board themes (Wood, White, Blue) are a separate Approved feature (2.6) and do not change the chrome. Tokens are structured so a dark chrome can be added in v1 (follows the system theme, with a manual override in Profile). Rationale: effort goes into the board, recording and GIF.

Extra design requests to the PM (new, from this draft):
- E-1. Move "guest board survives login/reload" (D5, E6 local part) to MVP: Telegram login likely leaves the page; without it, Save loses the user's work.
- E-2. Add "Undo last step" during recording to MVP; a mistaken drag otherwise forces a full restart. Full undo/redo (A11) can stay v1.
- E-3. Add keyboard movement of pieces to MVP (11) as a low-cost accessibility baseline.
- E-4. Define GIF layout (court + caption strip + credit) as part of C1 acceptance.
- E-5. Add "court type" as a saved property of a tactic and lock switching during recording.
- E-6. Board themes are a renderer parameter, not data: no theme field in the tactic, golden images per theme, GIF palette check per theme (2.6, O19, O20).
- E-7. Team UX stories to add to EPIC-I: team switcher and chip (8.9), invite landing and join flow (8.10), members and invite screen (8.11), no-team state (8.12), Reset with undo/confirm (6.7).
- E-8. Draft 04 stories to add: Settings menu (8.13); ball-color rule and auto-shift (2.5, 4.4); step description (7.3.1); tactic-level comment thread (8.5); Download GIF entry points (7.1, 8.1, 8.5, 9.3); roles and permissions (8.15); Admin screen (8.14); role-aware Team screen with invitations (8.11). The PM's "owner / member" wording becomes Team admin / Player, and "team creation by any user" becomes Admin-only (PM OQ-T2).

---

### 12.3 Limits used by the design (one value each; QA limits table, PM values)

| Item | Value |
|---|---|
| Move threshold | max(12 px, 1.5% of the drawn court width), screen px, both views |
| Pointer start threshold (tap vs drag) | 4 px mouse, 6 px touch |
| Keyboard step | 1.25% (Shift 5%) of the drawn width, both axes; same-piece presses within 600 ms merge |
| Steps per recording / actions per step | 100 (warning at 80) / 11 (one per piece) |
| Step title / description | 80 / 500 characters |
| Tactic name / comment | 60 / 500 characters (plain text) |
| Piece number / board short name | 3 / 12 characters |
| Roster name / squad name / sticker name | 40 / 40 / 30 characters |
| Display name / team name | 30 / 3 to 40 characters |
| Teams per user | 5 |
| Players / squads / uploaded stickers per team | 30 / 12 / 20 |
| Built-in head stickers | 12 (catalogue manifest) |
| Invitation | single use, 7 days, revocable, neutral error page |
| Picture input / output | JPEG, PNG or WebP up to 10 MB and about 24 MP / 128 x 128 WebP (JPEG fallback on browsers that cannot encode WebP, **accepted by the PM, C-01**), data URL under 60,000 characters |
| GIF | 640 x 320 court area (2 : 1) + 58 px strip, 10 fps, loop, 0.5 s + (1.0 s move + 0.5 s hold) per step, target 3 MB, hard cap 8 MB |

## 13. Open questions

### 13.1 For the owner

- O1. Frozen Wood tokens (2.6): please confirm the sampled wood `#E4B787`, slate key area `#56485F` and frame, and the 1 px keyline on Wood lines (the photo has plain white lines, which fail contrast on this light wood).
- O2. Goalkeepers: closed. Approved: one per side, blue with a side-colored ring and a "GK" badge (4.3).
- O47. **Closed (Decided).** The Full court stays true to scale (no stretch). The cap on the half-court stretch is 2.2 : 1 (R18). Still open only as a detail: whether the half-court GIF uses the fixed 2 : 1 frame suggested by the PM (OQ-H1); thumbnails and GIF frames use a fixed 1.7 : 1 stretch for now.
- O48. **Closed (Decided: Later).** The spare-pieces tray is not built in the MVP. The idea stays in 3.7 for a later version.
- O49. Presets: are the six set-ups and their coordinates right for the owner's teams (8.17)? In particular the corner routine, the 3-2 flying-goalkeeper shape and the box 2-2 defence are one standard each; a 4-0 box and other shapes could be added. Should the presets take the side colours into account (Side 1 is always "us" attacking up)? Is a preset allowed while recording (as one step), or only before?
- O50. Presets for the other direction: Defence against 5 and Start defence are Full court only (Side 1 defends its own half, which the Half view never shows). Alternative: a Half view flip (PM OQ-21) so a half court can show the defended half.
- O51. Preset names as tags (PM recommendation): confirm, and decide whether the tag is added automatically, suggested in the Save dialog, or only searchable. Not wired in the prototype.
- O52. Team-saved presets (a team admin saves the current layout under a name): later. Who may create (team admin only?), how many, visible to all team members, relation to the tactic limit.
- O53. iPad and Safari: add-to-home-screen / PWA to avoid the 7-day storage eviction and to get a full-screen board? A quiet guest hint "Log in to keep your tactics"? Which iPad models and iPadOS versions are supported (the 7-day rule, `canShare` with files need Safari 15 or later)?
- O54. iPad portrait: confirm the decision (step list under the board, sheets) against a right-hand panel at 820 px; and whether a hardware keyboard needs the shortcuts popover (11) on iPad.
- O55. Later: a preset applied in the middle of a recording as a step ("step 0 mid-recording", an extra grouped step named like the preset). Not built; presets are allowed only before the first step (8.17).
- O56. **Closed (PM final, C-19):** the ball colour is derived and read-only; implemented in revision 9.
- O57. **Closed (PM final, C-17):** at 100 steps the piece returns to its previous position with a message; implemented in revision 9.
- O58. **Closed (PM final, C-27):** the last team admin cannot be removed or leave, not even by the Admin; implemented in revision 9 (Admin dialog and Team screen).
- O3. Half court: mostly closed (Approved: per-view positions, first-entry placement with Undo, Reset; 3.3, 6.7). Remaining: should Half have its own start formation (PM OQ-18b)?
- O4. Direction of attack: Side 1 always attacks up/right. Do you want a flip button (swap sides) in MVP?
- O5. During recording, may labels and colors change? Approved default: locked. Should a step's text field auto-focus after each drag on desktop (faster typing) or never (less intrusive)?
- O6. Default numbers and formation (1-2-1, GK number 1, field players 2-5)? Or shirt-like numbers (1, 4, 5, 7, 10)?
- O7. Half court default scene: set-piece ready (4 attackers vs GK + 4 defenders, ball in the corner) or just the same formation compressed?
- O8. Text limits: step text 80, comment 500, tactic name 60, label number 3, player name 12 characters. OK? (PM Q11 is related.)
- O9. Side distinction beyond color: solid vs dashed inner ring on Side 1 / Side 2. Welcome or too busy for the magnetic look?
- O10. GIF branding: caption strip below the court and a small credit line; product name and logo needed (PM Q13). Is the spelling of "futsal-tacticts" intended?
- O11. Closed: the allowlist and its admin UI are replaced by the Team model (PM decision 4). Team member management is in 8.11.
- O12. Phone drag: if testing shows the finger hides the piece, may we add a "lift offset" (piece rendered about 24 px above the finger)? Default would stay without.
- O13. Languages for UI and default (PM Q8): affects font subsets and layout checks.
- O14. Ball possession (PM Q4): does the ball stick to a player? **Answered 22.12.2026: yes** (4.4.1; decided, P-1 to P-3).
- O15. Blue theme decoration: the reference has a red and white stripe and a logo disc in the top band, plus a lettered caption. Draw none of it (proposal, saves board space), or add the stripe on desktop only?
- O16. Default red and default GK blue on the Blue court are 1.1:1 and 1.2:1 (2.6). Accept the ring system and the navy GK override (approved default), or add a Blue-only lighter red, or a thicker white ring on Blue?
- O17. Global public gallery and per-tactic public links (PM OQ-T1): open. Not designed here. If approved later, the Team gallery header can take a scope control and Save a third visibility option.
- O18. Who may create a team (PM OQ-T2)? Superseded by the owner's role model: the platform Admin creates, edits and deletes teams (8.14). Confirm that ordinary users cannot create teams (O26).
- O19. Default theme for new users and guests: Wood (PM OQ-B1 proposal). Confirm, and confirm local-only storage in MVP with account sync in v1 (PM OQ-B5).
- O20. GIF theme (PM OQ-B2): the exporter's current theme in MVP with an options row in v1 (approved default)?
- O21. Is the layout of the unused court view saved with the tactic, or only the recorded view (3.3)? Approved default: both layouts are saved, playback uses the recorded view.
- O22. Reset (6.7): confirm only when steps exist, undo snackbar otherwise, disabled while recording (approved default). Does Reset also reset the ball and the GK role? Approved default: ball yes, GK role no.
- O23. Invite and membership rules (PM OQ-T5, OQ-T6): superseded by the single-use 7-day link (O34); remaining: what happens to a leaving member's shared tactics and drafts. Dialog wording in 8.10 and 8.11 waits for this.
- O24. Team gallery name and tab label "Team" (5, 8.4): fine, or prefer "Library" / "Shared"?
- O25. Terminology: the design doc uses "Side 1 / Side 2" for the two groups of pieces and "Team" for the user group. The PM doc uses "team" for both; align the PM wording?

- O26. Closed (owner decision R1): a user can belong to several teams (cap 5 is an approved default); only an Admin creates teams; no user-facing invite-code creation. Still open inside it: who moves a user between teams (nobody needs to now).
- O27. A Player may leave a team (the prototype offers Leave team). What happens to his drafts and shared tactics in that team (PM OQ-T6)?
- O28. Step description in the GIF: Draft 04 keeps the GIF caption to the step title only. Should the description be an export option (v1), or always shown as a second line?
- O29. Closed (owner decision R4): deleting a team hard-deletes its tactics, comments, memberships and files. Still open: typing the team name to confirm, and the wording "irreversible" (8.14).
- O30. An Admin may also hold Team admin or Player roles (confirmed by R6). Approved default: he becomes a Team admin of specific teams only through the normal assignment, and sees those teams' tactics only in that role.
- O31. May the Admin add players directly, or only team admins do that (8.11, 8.14)? Approved default: only team admins; the Admin assigns team admins and can see member lists.
- O32. Ball colors (2.5): confirm the white default, the list of 8 and the delta E 25 threshold. The colour is derived and not user-selectable (PM final), so there is no opt-out.
- O33. Step description limit: 500 characters (PM recommendation, now used; Draft 04 first said 300), 7.3.1, extends O8. Confirm. (Mentions of players in comments are not designed.)

- O34. **Closed (Decided, C-07):** single-use link per person, 7 days, revocable; no username invitation, no reusable link; team-admin invitation link for the Admin (8.10, 8.11, 8.14).
- O35. **Closed (Decided, C-10):** a comment can be deleted by its author and by any team admin of that team, nobody else; the tactic author has no extra right; the platform Admin never sees comments (8.5, 8.15).
- O36. **Decided default (PM OQ-R9):** the admin console is built as small screens (list, create, rename, delete team, appoint team admin), as in 8.14 and the prototype. A hand-run procedure is only the fallback if the MVP must shrink.

- O37. Simultaneous actions: all actions of a step play with the same duration (1.0 s) and start together. Do you also want a per-action delay or a different duration for one action (for example a slow ball pass and a fast run)? Approved default: not in MVP.
- O38. **Closed (Decided, PM OQ-S1):** a piece dragged twice inside one step: the later drop replaces the end position; a merge of two steps that both move the same piece is refused (7.3.2).
- O39. Should a step title be required to be unique or limited to the number of actions shown? (The Shift part of the old question is gone, C-15.)

- O40. Privacy and consent (partly Decided: the team admin is responsible, one-line consent in the upload UI). Open: is the checkbox enough legally in the target countries, do we need a stored record of who confirmed and when, and a privacy notice for players? Who may see a roster photo: every team member (approved default), nobody outside the team.
- O41. Minors: the owner decided the team admin carries the consent. Open: an age flag per player that blocks photo use without a second confirmation, a different default for minors (initials only), and a rule about photos in shared GIFs that leave the app.
- O42. Sticker moderation: uploads are team-admin-only head images, up to 20 per team. Do we still need reporting, automatic checks (image size and type only in MVP), or a platform-Admin takedown (the Admin cannot see tactics, but could see team stickers)? Default: no review in MVP. **Answered (revision 9b): no reporting UI, no review in MVP.**
- O43. **Closed (Decided, C-01, C-02, C-04):** pictures are 128 x 128 WebP from inputs up to 10 MB (about 24 MP), kept under 60,000 characters as a data URL, held only in the roster and team sticker list; a tactic stores a reference and the shirt number only; at most 30 players, 12 squads and 20 stickers per team (4.7, 8.16, 12.3).
- O44. Roster size and squads: **closed with 30 players and 12 squads per team** (C-23). Still open: may a player be in several squads (the prototype says yes)? A fifth-player or goalkeeper squad is not designed.
- O45. Piece style: confirm that Photos and Stickers are a viewer preference (like theme) and that the assigned pictures belong to the tactic; confirm that Stickers shows our photos too. Also confirm the Squad button position (top bar) and that placing a squad replaces labels without a confirm (Undo snackbar only).
- O46. Matching roster players to users: a roster player may be linked to a team member (the prototype links the demo user). Does a player edit his own name or number (only the team admin can today), and how is a player who is not a Telegram user (a guest player) handled? Approved default: roster players need not be users; only linked ones are purged when the user leaves.

### 13.2 For QA

- Q-1. Visual regression baseline: confirm the owner approves the reference renders of the court (full, half, portrait, landscape), a piece in each state, and a GIF frame; QA keeps the images as golden files. Who updates them when tokens change?
- Q-2. Device matrix proposal for MVP:
  - Phones portrait: 360 x 640 (smallest), 390 x 844, 412 x 915; landscape 844 x 390 and 915 x 412.
  - Tablet: 768 x 1024 and 1024 x 768.
  - Desktop: 1280 x 720 (no vertical scroll on the board), 1440 x 900, 1920 x 1080.
  - Browsers: Chrome (Android and desktop), Safari iOS (latest and one back; URL bar behavior), Safari macOS, Firefox, Edge; Samsung Internet if available.
  - Input: touch, mouse, keyboard-only, and one screen reader pass (VoiceOver iOS, TalkBack) on the board.
- Q-3. Define a "move" for step creation: a drag of at least max(12 px, 1.5% of the drawn court width) is a step (the same in Full and Half). Test: a tiny drag, drop at the same place, drag cancelled by Esc/pointer cancel, a second finger placed mid-drag, drag outside the bounds (slide along the edge, step uses the clamped end point), a held arrow key (merge within 600 ms).
- Q-4. Recording edge cases: zero steps then Stop (what is shown? proposal: "Nothing recorded yet" and recording continues), 50+ steps and the sheet performance, reload mid-recording (autosave restore), tapping a middle step row in recording (preview only; confirm the behavior), switching court type (locked), orientation change mid-recording (positions kept).
- Q-5. Layout stress: Russian/Ukrainian and long names at 200% text zoom; piece labels with 3 characters, emoji, RTL; step text 80 characters in a 2-line row; toolbar with long labels on 360 px; pseudo-localization pass (+40% length).
- Q-6. Drag ergonomics on real phones: finger occlusion at 36 px pieces on a 360 px phone; accidental scroll or pull-to-refresh on the board; iOS Safari edge back-swipe near the frame; URL bar collapse during a drag; browsers with page zoom enabled.
- Q-7. Contrast: verify tokens with a tool; check all 10 presets for number legibility on every theme; check the similarity check for red/orange, yellow/white, blue/purple, and a color-blind simulation; the ring stack on every preset over each theme's court, key area, margin and frame (2.1 table).
- Q-8. GIF visual checks: caption strip legible on a phone, colors do not band (yellow and wood), piece numbers readable at the export size, ball visible, first and last frame equal the board states.
- Q-9. Telegram login visuals: the no-team, expired, cancelled, failed and timed-out states, and the invalid-invite and already-member states (8.10), each have the specified copy; the official widget is keyboard reachable; the guest board survives login (compare piece positions before and after).
- Q-10. Access-state visuals: the "tactic isn't available" page is identical for private, deleted and nonexistent tactics; draft/shared pills match the stored status after change; a draft is never visible to another member.
- Q-11. Accessibility pass: keyboard-only completion of "move a piece, record, stop, play, save"; focus return after dialogs; live-region announcements not too chatty during a drag; reduced-motion behavior.
- Q-12. Performance targets for the board: 60 fps drag on a mid-range phone with 11 pieces; no layout shift; first drag under 5 s on a throttled 4G profile.
- Q-13. Themes: golden images for each theme (full, half, portrait, landscape, a piece in each state, a GIF frame). Re-measure line, ring, number and fill-vs-court contrast on each theme (2.1 and 2.6 tables). GK identifiable on every theme including Blue. GIF palette banding and size per theme. Two-session test: switching theme in one session never changes another viewer, a saved tactic holds no theme, and opening someone else's tactic keeps the viewer's theme. Theme survives reload and (when sync exists) a new device.
- Q-14. Per-view state: move pieces in Full, switch to Half (first-entry placement, toast, Undo), move in Half, switch back and forth: both layouts persist across reload and the login redirect; Reset affects only the current view, shows confirm when steps exist, and its Undo restores positions and steps; Reset disabled while recording.
- Q-15. Team UX (updated in Draft 04): invite landing for guest, logged-in, already-in-a-team, invalid and regenerated invites (identical copy for invalid cases); personal Telegram invitation: send, resend, revoke, duplicate, invalid username; invite resume after Telegram login in the Telegram in-app browser; a tactic of another team is never reachable (list, link, search); no-team state; the invite block is Team-admin-only.
- Q-16. Settings: the toolbar has no Colors or Labels at 320, 360, 390 px, landscape and desktop; Settings opens from every entry point, focus returns to the gear, Esc and scrim close it; colors lock while recording and unlock after Stop; a color change is reflected on the board and in thumbnails without reload; long ru/uk headings wrap at 200% text zoom.
- Q-17. Ball rule: for all side presets x goalkeeper options x themes the ball is at least delta E 25 from every player color (run it as a unit test on the color functions); picking a close player color shifts the ball and shows the message once; a blocked ball swatch cannot be chosen with mouse, touch or keyboard; the ball keeps its pattern and has no number on every theme, in thumbnails and in the GIF; switching theme never leaves a clashing ball.
- Q-18. Step description and GIF: 500-character limit and counter, paste over the limit, ru/uk and RTL text, empty title with a description, edit during review, caption detail in playback and Tactic detail; Download GIF from Review, Playback and Detail: progress, cancel mid-way, 20+ steps on a mid-range phone, Half and Full, each theme, the downloaded file opens and loops, first and last frame match the board, the caption shows the title only.
- Q-19. Roles: matrix test of 8.15 for every combination of the three roles (7 combinations) on UI and API: Admin alone gets the "No access" state on My tactics, Team gallery, Tactic detail, Save and is refused by the API for any tactic, draft or comment id, including a guessed link, and no endpoint returns tactic counts to an Admin, while team names and member lists are returned; Team admin manages only the teams he administers (a team admin of A is only a Player in B, test changing ids); Player sees no add or remove controls and the API refuses them; Admin + Team admin sees both; several team admins per team; removing a team admin takes effect on the next request; a user in 5 teams cannot join a 6th; a team switch swaps My tactics and the gallery and never shows another team's tactic or comment; hard delete leaves no reachable tactic, comment, file or membership and the old links show the standard "isn't available" page; the typed-name confirm cannot be bypassed by Enter on an empty field.
- Q-20. Simultaneous actions: Group on/off, merge, split, merge with the same piece moved twice (final position kept, Undo restores), undo action vs undo step, reload mid-recording; playback of a 3-action step (all pieces start and end together, scrubber mid-point shows all halfway), the step list and caption with several chips at 320 px and 200% text zoom, the title regeneration rule (auto vs edited), 11 actions in one step, GIF of a merged step (all arrows, all pieces moving together), screen reader announcements. Theme: no theme control anywhere except Settings (board toolbar, playback, detail, Profile, side panel); Settings opens theme-only from Detail and Profile.
- Q-25. Stretched half court (3.6): at 1280 x 800, 1440 x 900, 820 x 1180, 1180 x 820, 844 x 390, 390 x 844 and 360 x 640 the goal is at the top, the court fills the area width, and every piece and the ball are circles (width equals height); lines look equally thick on all sides; a drag of 9 px records no step and 30 px does (12.5 px threshold at 934 px wide); an arrow key moves 1.25% of the drawn width on both axes and Shift 5%; the stretch never exceeds 2.2 : 1 (phone landscape: court limited and centred); the piece lands under the pointer after the drop; rotating a phone keeps the stored positions; Full court is not stretched; thumbnails, detail and GIF frames of half-court tactics also have the goal at the top; White and Blue themes; the wood grain looks acceptable when stretched; a piece at the edge of the court is not clipped.
- Q-21. Board size (superseded for Half by revision 5, see Q-25): at 1280 x 800, 1440 x 900, 1920 x 1080, 844 x 390 and 390 x 844, in Full and Half, the court fills at least 90% of the limiting dimension of the board area; half court is landscape (goal right) in wide viewports and portrait (goal up) in tall ones, positions kept when the viewport rotates; pieces and the popover stay usable at the smaller margin; the frame is never clipped.
- Q-22. Photos on the board: a photo piece on each theme and at the smallest piece size (36 px) on a 360 px phone: the face, side ring, number badge and GK badge are all readable; Side 1 vs Side 2 can be told apart in grayscale (ring plus dashed cue); selected, focused, dragged and ghost states; a piece without photo falls back to the disc; thumbnails, step chips, the quick popover and the GIF frames show the photo; the ball stays distinct from every ring color.
- Q-23. Upload pipeline: non-image, over 10 MB, tiny, very wide, rotated (EXIF) and transparent PNG inputs; crop controls by keyboard and touch; output is 96 x 96 and small; nothing is sent over the network (check devtools); consent checkbox blocks saving; only a Team admin sees upload controls and the API refuses others; custom sticker limit.
- Q-24. Squads and removal: only 4 players can be chosen; a squad cannot be saved with fewer; placing a squad on Side 1 and Side 2, in Full and Half, replaces only the 4 field pieces, keeps the goalkeeper, goes to the default formation and Undo restores everything; placing is disabled while recording; a player leaving or being removed immediately loses roster entry, photo, squad slot and board labels (check storage and API, including copies embedded in saved tactics); Players see the roster read-only.
- Q-26. Presets: every preset applies on Wood, White and Blue and with photo style; thumbnails match the result (current theme, colors, mirror); Undo restores positions and the court exactly (also when the court was switched and was not yet opened); Reset after a preset returns the standard formation; Left/Right mirrors Corner and Out only and the thumbnails update; during recording a preset creates exactly one grouped step and Undo removes it; presets of the other court are disabled while recording; disabled in review and playback; no two field pieces overlap on the Full court; ball placement per preset; a preset with the ball colour rule at the smallest board.
- Q-27. iPad (real device, Safari): at 768 x 1024, 820 x 1180, 1024 x 768, 1180 x 820 and 1366 x 1024, portrait and landscape: no page scroll or bounce while dragging with a finger and with Apple Pencil, no double-tap zoom, no magnifier or callout, no selection; edge swipes; rotating while a sheet is open; safe areas; Settings drawer and Positions; all controls at least 44 pt; the tap-toast for disabled buttons; the on-screen keyboard with label and description fields (field stays visible, sheet lifts, no page zoom); hardware keyboard; Split View and Slide Over.
- Q-28. iPad GIF and storage: Download GIF in Safari (where does the file go, is the Share button shown and does the share sheet offer Save Image), in the installed web app and in the Telegram browser; guest layouts after 7 days without a visit; localStorage quota behavior with photos.
- Q-29. Roster references (C-04): save a tactic with roster pieces, then remove the player: the saved tactic document holds no image bytes and no name (only the roster id and the number); the piece renders as a numbered disc; a hand-labelled piece keeps its label; a squad placed on the board stores references only.
- Q-30. Invitations and login (C-07 to C-09): one link works once; a second use, an expired link (7 days), a revoked link, a malformed and an unknown link show the identical neutral page (byte-identical text, same status); a team admin sees only his team's links; the Admin can create a team-admin link; a Telegram user with no invitation gets no account and sees the friendly screen; a former member sees the no-team state.
- Q-31. Recording rules (C-11 to C-14, C-17, 8.17): merge of two steps with the same piece is refused; merge keeps the previous title and description and the Undo snackbar names the dropped ones; split gives one step per action; Undo reverses add, replace, merge, split in order with no time limit; the warning at 80 steps; at 100 steps a new drag is not recorded and the message shows (the piece returns, O57 closed); presets are allowed only before the first step and disabled afterwards; comment delete buttons follow the rule (own comment, any comment for a team admin, none for the tactic author, no comments at all for the Admin).
- Q-32. Revision 9 rules: the ball colour is never selectable and always passes CIEDE2000 >= 25 on Wood, White, Blue (990 combinations); at 100 steps the piece animates back to where it was; the last team admin has a disabled remove button with a reason in the Admin dialog and a disabled Leave on the Team screen (also for the Admin); a Former member tactic shows the label and Delete (no edit) only for a team admin of that team, never for a Player or the Admin; no Telegram ID or ID field in member lists, comments or tactics; the Admin screen has the team-admin-link note; the creator of a team-admin invitation sees the neutral page when opening it; Shift on drop does nothing special.
- Q-33. Revision 9b: Positions side menu at 1440, 1280, 1100, 1180 x 820, 820 x 1180, 844 x 390 and 390 x 844 (rail, drawer or sheet as specified, no overlap with the step list or Settings, the court refits); presets still apply and Undo; after the first step the rail is disabled or closed and the button is disabled. GIF: 39 steps shows 59 s and can be made, 40 steps shows 61 s with the exact warning and disabled Download and Share, in recording, review, playback and detail. An Admin who is a Player can promote himself only after reading the notice. No report buttons.
