# Standing project rules

Updated: 21.12.2026. Agreed owner decisions with dates. They add to the common rules in `.kit/rules/common.md` and win where they conflict. A later explicit owner instruction wins; after a decision changes, update the documentation.

Dates: decisions given by the owner on 21.12.2026 carry that date. Decisions 1 to 22 of `docs/01-pm-requirements.md` (change log, section 0) carry no calendar date in the documents; they are written "date not recorded" and cite the decision number. Full text and reasons stay in `docs/01-pm-requirements.md` (requirements win over the backlog), `docs/06-stack-decision.md` and `docs/07-deploy-plan.md`; this file keeps only the decision itself.

Tags used in `docs/06`: [OWNER] stated by the owner; [REC] developer recommendation covered by the owner's blanket approval ("all proposals and defaults are approved", decision 22), cheap to reverse until STORY-094 lands. "Decided = default" in `docs/01` means the owner answered "approve all defaults".

## Process and Git

- Owner decision 21.12.2026: this is a solo project. There is no CI: no GitHub Actions run on push or pull request, and no Actions run of any kind before 1 January 2027 (free minutes). The same rule applies in `asia-todo` (there decided 11.12.2026).
- Owner decision 21.12.2026: Git flow is work branch -> rebase onto `main` -> local checks -> fast-forward merge into `main` -> push.
- Owner rule (date not recorded; `AGENTS.md`): no force-push, no `reset --hard`, no history rewriting without an explicit request.
- Owner decision 21.12.2026: remotes are HTTPS only (`https://github.com/<owner>/<repo>.git`); never convert a remote to SSH.
- Owner decision 21.12.2026: GitHub operations only as `GH_TOKEN="$(gh auth token -u vynogradskyi)" gh ...`.
- Owner decision 21.12.2026: deploy is manual (Firebase Hosting from the owner's machine, or devops on the owner's machine after approval). A push to `main` deploys nothing. Every write outside the repository (preview, live, domain, `.firebaserc`, any CI key) is approved separately by the owner.
- Manual deploy is an approved owner rule (2026-12-21): it deliberately deviates from `.kit/rules/common.md` "push to main = production deploy". PP-5 (deploy mode of the real app) is still open.
- Owner decision 21.12.2026: the repository is PUBLIC. It was created on 21.12.2026 as `vynogradskyi/futsal-tactics` (under the `vynogradskyi` account); the initial commit and the push of everything were made on the owner's order. Nothing secret or private goes into Git (see "Data and privacy").
- Owner decision 21.12.2026: the unconfigured kit workflow template (`.github/workflows/firebase-hosting.yml`) was removed on 21.12.2026 because it failed on every push.
- Owner decision (date not recorded; `AGENTS.md`): the working language of conversation, commits, `kt/` files and all project documents is English. The interface is English first, then Russian and Ukrainian; all UI texts live in i18n keys, never as strings in code.
- Decision 22 (21.12.2026 per `docs/06`; sprint 0 start, "approve all defaults, start sprint 0"): the developer's Definition of Ready and Done and sprints 0 to 3 (`sdlc/backlog.md`, `docs/05-dev-grooming.md` section 6) are adopted. There is no `architect` role; the developer's defaults apply and the owner decides.
- Owner rule (date not recorded; `AGENTS.md`, `sdlc/project.md`): cost control. Anything that can raise the Firebase or Google Cloud bill is marked "Costs" and reported to the owner before it is switched on. Hosting stays on Spark with no billing account and no Analytics.

## Product scope and phases

- Decision 1 (date not recorded): each side has 4 field players and 1 goalkeeper, 10 pieces plus the ball (11 in total). Goalkeepers are blue with a side-coloured ring and a "GK" badge. The two groups of pieces are "Side 1" and "Side 2"; "Team" means only the user group.
- Decision 16 (date not recorded): "approve all defaults, keep full court true to scale, start writing epics and stories for the whole site". The whole-site backlog is `sdlc/backlog.md`; the spare-pieces tray is NOT built in MVP (Later).
- Decisions 12 and 14 (dates not recorded): roster, squads (4 field players, goalkeeper separate), player photos and basic head stickers for the enemy side are in MVP, built the cheap way (small inline images, no Storage service).
- Decision 14 (date not recorded): phases inside MVP: (1) board, recording, themes, playback, GIF, local only; (2) Telegram login, teams, roles, invitations, library, comments (minimal); (3) roster, squads, photos, stickers. Phase 3 depends on OQ-9.
- Decision 18 (date not recorded): six built-in one-tap preset layouts: Corner, Out, Start attack, Start defence, Attack 5 with GK, Defence against 5 (two separate presets, no swap toggle). They move positions of both sides and the ball on ONE court, are one undoable operation, are allowed only before the first step exists, and Reset is not a preset. Final drawings still need the owner's approval (STORY-110).
- Decision 19 (date not recorded): analytics are NOT in MVP (v1 at the earliest); the guest zero-backend-requests metric (M4) stays strict. The owner is the only available coach, so usability feedback comes from him (decision 21).
- Decision 21 (date not recorded): no abuse-report feature; moderation is deletion by the team admin only.
- Decision 22 (21.12.2026 per `docs/06`): offline after first load is MVP, with a service worker. Same-origin static fetches (service worker, `version.json`) are allowed under the "zero requests" rule.
- Decision 8 (date not recorded; OQ-8 default): English is the default language, i18n from day one, no RTL UI; Russian and Ukrainian follow when the owner confirms.
- Non-goals (`docs/01` section 8, proposed and approved with the defaults): no native apps, no real-time co-editing, no club management, no payments, futsal only, no login to use the board, no dark interface theme in MVP (board themes are separate), no public gallery.

## Roles and access

- Decision 9 (date not recorded): three levels. Admin (platform): creates, renames and deletes teams and appoints team admins; has NO access to tactics, drafts or comments. Team admin: adds players to his own team only, sends invitations, and can do everything a player can; a team may have several. Player: creates and records tactics, shares and comments inside a team. A user can hold several roles; rights are the union, and the Admin role adds no data rights.
- Decision 11 (date not recorded): the first Admin is added by hand during development (no bootstrap or Admin-management screen in MVP; a documented procedure and a last-Admin guard come before production). The Admin sees team names and member lists but no tactics, drafts, comments, roster, photos, stickers or counts of them. A player may be in several teams (team switcher in MVP). Deleting a team hard-deletes its tactics, comments, drafts, memberships and stored files; irreversible, no grace period.
- Decision 16 (date not recorded): up to 5 teams per user (Decided = default; the owner set no limit himself).
- Decision 19 (date not recorded): invitations are single-use, valid 7 days, revocable; no pre-adding by name, no reusable link. One neutral "not available" page covers used, expired, revoked, malformed, unknown and deleted-team links. Login without an invitation gets 403 `invitation_required`, creates no account and shows "ask a team admin for an invitation". Login is Telegram only.
- Decisions 17 and 19 (dates not recorded): comment deletion: the comment's author deletes his own, a team admin deletes any comment in his team (comments only), the tactic author gets no extra right, the Admin never sees comments. A team admin cannot delete tactics of active members.
- Decision 20 (date not recorded): users have an opaque UID (`u_` plus random); the Telegram ID lives only in a server-only index and is never shown to anyone. A team admin MAY delete (not edit) tactics of a FORMER member, labelled "Former member". The creator of a team-admin invitation cannot accept it. Removing the last team admin is refused for everyone, including the Admin.
- Decision 21 (date not recorded): an Admin who is also a Player of a team MAY promote himself to team admin of it; Admin blindness can be bypassed by design. Every promotion is audited (who, team, when), visible to that team's team admins, and stated in the privacy notice. QA's default (refuse) is not adopted.
- Decision 4 (date not recorded): a draft is private to its author; shared tactics are visible only to members of the tactic's team. No public viewing, public link or gallery in MVP or v1 (OQ-T1, default).

## Data and privacy

- Owner decision 21.12.2026: the repository is public. Never in Git: `.env` and `.env.*` (except `.env.example`), secrets of any kind, Telegram bot tokens, real Telegram IDs, usernames and names, roster names, real photos of people, real team content, GIFs or exports from real teams, probe reports with device identifiers, `kt/*.progress.md`, `.firebase/`, `node_modules/`. Tests, mockups and examples use synthetic data only. `git status` is checked against `.gitignore` before every commit. Private material goes to an ignored local folder.
- Owner decision 21.12.2026: the Firebase project id lives only in the local `.env` (`FIREBASE_PROJECT_ID`, `FIREBASE_PROJECT_NAME`). It is loaded into the shell without printing it and is never echoed into chat, documents or logs.
- Decision 22 (21.12.2026 per `docs/06`): a saved tactic stores the initial layout plus the steps' actions only; keyframes and `from` are derived, never stored ([OWNER]). Roster pieces store only the shirt number plus roster or sticker ids; no free-text names or image bytes in saved tactics; names and photos are read live from the roster ([OWNER]). Theme and piece style are never stored.
- Decision 22 (21.12.2026 per `docs/06`): one coordinate unit, integer centimetres in the canonical full-court frame (x 0..4000, y 0..2000).
- Decision 14 (date not recorded): a player's photo and all other personal data are removed immediately and hard when he leaves, when a team admin removes him from the roster or the team, and on team deletion; no soft delete. Photos and stickers are small inline images only (128x128 WebP, JPEG fallback), input over 10 MB or about 24 megapixels is rejected, metadata is removed. Limits: roster 30, squads 12, uploaded stickers 20 per team.
- Decision 14 (date not recorded): consent for photographing minors is the team admin's responsibility (accepted by the owner). Decision 21 (date not recorded): consent is confirmed by an upload checkbox and recorded minimally (team admin UID, timestamp, roster or sticker id, consent text version), stored with the photo and deleted with it.
- Decision 19 (date not recorded): the GIF offers "with photos / without photos", default without; built-in stickers are always included.
- Decision 16 (date not recorded): shared tactics and comments of a leaving player stay, detached from his name ("Former member"), unless he chooses to delete them (OQ-D1). A former member who rejoins does not get old tactics back (decision 21, N-12).

## Board and UX

- Decision 15 (date not recorded): the half court has the goal at the TOP and is stretched to the whole available board width (non-uniform scale), schematic and not to scale; pieces stay circles. Decision 16 (date not recorded): the stretch is capped at about 2.2:1 and the half-court GIF uses the fixed 640x320 court area. Decision 16: the full court stays TRUE TO SCALE (2:1), no stretch. Metre-based rules are not used on the half court; the move threshold is the larger of 12 px and 1.5% of the drawn court width, keyboard steps are 1.25% and 5%.
- Decision 2 (date not recorded): full and half court each keep their own layout; full -> half -> full restores the full layout exactly; Reset returns only the current view to its default; a saved tactic stores only the recorded view. The designer's O21 (save both layouts) is overridden.
- Decision 7 (date not recorded): three board themes (Wood, White with lines, Blue). Decision 12 (date not recorded): the theme is chosen ONLY in Settings (no switch on the toolbar, in playback or on the tactic detail). It is a per-viewer preference, never stored in a tactic; Wood is the default. All colour settings live in Settings, not in the board toolbar.
- Decision 10 (date not recorded): the ball colour is not user-selectable; it is derived and always distinct from every player and goalkeeper (CIEDE2000 at least 25 on every theme, per `docs/01` C-19). The ball is always on top (decision 22).
- Decision 10 (date not recorded): each step has a title (up to 80 characters, with counter) and an optional description (up to 500 characters); the GIF caption shows only the title.
- Decision 12 (date not recorded): a step may hold several simultaneous actions. Add-to-step is a visible toggle, off at the start of every recording; one action per piece per step (the later drop replaces the end position); merge with the previous step is refused when the same piece moves in both; split makes one step per action; Undo is operation-based and has no Redo in MVP. Merge and split work on the unsaved recording only; on saved tactics they are v1.
- Decision 22 (21.12.2026 per `docs/06`): a drag that does not count as a move returns the piece to its start in every mode.
- Decision 19 (date not recorded): timing is one `timeline()`: a 0.5 s hold at the start, then per step a 1.0 s move plus a 0.5 s hold; playback and GIF loop forever. Limits: 100 steps (warning at 80), at most 11 actions per step; at the cap a drag that would create a step is refused and the piece returns.
- Decision 21 (date not recorded): a GIF is allowed up to 60 s (0.5 s + 1.5 s x n, up to 39 steps). From 40 steps the recording shows a warning and the Download GIF button is DISABLED with the reason; playback, saving and sharing still work; nothing is truncated or sped up silently.
- Decision 22 (21.12.2026 per `docs/06`): quality-reducing GIF fallbacks (480 px frame, 8 fps, a step cap below 39) must NOT be built or enabled before the owner approves them ([OWNER]). GIF text uses bundled Latin and Cyrillic fonts; determinism is asserted only for bundled glyphs.
- Decision 10 (date not recorded): the Download GIF button stays visible where a recording exists (board after Stop, during or after playback, tactic detail).

## Limits

- Decision 19 (date not recorded), OQ-12 single values: steps 100 (warning 80); actions per step 11; tactics per team 200; tactic name 60; step title 80; description 500; piece number up to 3 characters (a text field); board short name 12; comment 500; team name 3 to 40; display name 30; teams per user 5; roster 30, squads 12, uploaded stickers 20 per team; roster and squad names 40, sticker name 30; picture input 10 MB and about 24 MP, output 128x128; invitation single use, 7 days. All numbers live in the single `config` module in code.

## Devices and verification

- Decision 21 (date not recorded): Tier-1 devices are ONE phone, iPhone 17 Pro (Safari), and ONE iPad, 10.5-inch older class (Safari), portrait and landscape, Split View down to 320 px, finger and Apple Pencil (Pencil is a plain pointer). The exact iPad model and iPadOS are read from the device (open item); QA verifies Safari capabilities on it first. The Android reference phone is still to be named. Tier-1 desktop: Chrome, Safari, Firefox, latest two versions.
- Decision 21 (date not recorded): the owner does the real-device checks himself. Real-device and emulation results are never merged in a report. A separate test bot per environment is approved (secrets stay with devops).
- Decision 22 (21.12.2026 per `docs/06`): the iPad and iPhone passes are mandatory for UI stories; WebKit synthetic touch is not equivalent to a finger.

## Hosting and deploy

- Owner decision 21.12.2026: the production address is `https://futsal-tactics.vynogradskyi.com`. DNS records are entered by the owner himself, only those the Hosting wizard shows, touching no other record. Whether the domain is Connected and HTTPS works is still to confirm.
- Owner decision 21.12.2026: Firebase Hosting runs in a SEPARATE Spark project (no billing account, no Analytics), not inside `vynogradskyi-platform`. Its id is `FIREBASE_PROJECT_ID` from the local `.env`. This follows the `asia-todo` precedent (new free Spark project only for the site, decided 08.12.2026 there).
- Owner decision 21.12.2026: the preview channel was deployed on 21.12.2026. Order for any deploy: build `public/` with `node tools/build-public.mjs`, preview channel (does not touch `live`), smoke on both Tier-1 devices, then live, then the custom domain. `public/` is built from an explicit allow-list; the prototype and the probe are approved as public and noindex.
- Owner rule (date not recorded; `sdlc/project.md`): a CI service account (`roles/firebasehosting.admin`) and its key are created only on the owner's explicit request and after 1 January 2027.

## Stack defaults (`docs/06-stack-decision.md`, ADR-001, ACCEPTED by the owner)

Where developer and architect disagreed, the developer's recommendation was taken.

- [OWNER] One npm package, no workspaces; boundaries enforced by lint (developer over architect). A `contract` package is extracted only at schema freeze.
- [OWNER] Schema `schemaVersion: 0` (experimental) until the reducer supports all operations plus undo and property tests (planned sprint 4 or 5), then v1 is frozen; a migration function exists from day one.
- [OWNER] Guest storage is a versioned `localStorage` snapshot behind a `BoardStore` port; IndexedDB only if the probe shows a need (developer over architect).
- [OWNER] Scene tests: coarse structural assertions plus a few full snapshots; pixel goldens are a small second layer.
- [OWNER] The UI talks to the backend only through ports (`TacticsRepo`, `AuthPort`, `TeamsApi`); the write path PP-3 stays open.
- [OWNER, 2026-12-21] React 18 (replacing the Preact recommendation); [REC] TypeScript strict, Vite with a minimal hand-written config; plain CSS with tokens in `tokens.ts`; `buildScene()` plus an SVG painter and a Canvas2D painter; GIF in a module Worker with a main-thread sliced fallback; pure reducer plus append-only operation log; npm, Vitest + fast-check, Playwright, `intl-messageformat`; build target `es2020` and `safari15` (hypothesis, to be confirmed by the device probe).
- No analytics, no cookies, no third-party request on the guest board; the Firebase SDK is loaded only through dynamic `import()` and never for a guest.

## Open gates (not decided)

Do not treat these as approved or start work that depends on them.

- PP-1: changes to the shared `platform` project (rules, API, Secret Manager). Blocks all backend work.
- PP-3: write path (API-only is the recommendation of devops, developer and architect; awaiting the owner).
- PP-4: which GitHub account owns the private `platform` repository and permission to clone and branch it. Note: the futsal repository itself now lives under `vynogradskyi`.
- PP-5: deploy mode for the real app (manual is the working assumption; automatic on push to `main` is a separate owner decision because of cost).
- PP-6: Telegram front end (login widget with deep-link fallback, deep-link only, or another method).
- OQ-D3: check of live Firestore backups and point-in-time recovery for deleted inline data. Blocks STORY-082 and the phase 3 release.
- OQ-9: legal check (EU users, minors) before photos ship; a release gate for phase 3.
- OQ-11: product name. The working name is "Futsal Tactics Board"; the domain is `futsal-tactics.vynogradskyi.com`. The name is not decided; it blocks the repository name, the bot name and the GIF credit text.
- PP-2 (guest read path) is not needed while visibility is team-only and stays formally open.

## Keeping documentation current

- Agent proposals live in `docs/` with status "proposal"; after the owner agrees, the decision is moved here with a date.
- Requirements in `docs/01-pm-requirements.md` win over the backlog when they disagree. A new general rule goes into this file or `sdlc/design-rules.md` only with the owner's explicit consent.


## Developer decisions during the unattended phase 1 run (21.12.2026, "assumed, to confirm" unless stated)

Made by the developer role while the owner was away; the owner's blanket approval of defaults applies, but each item below is a judgement call to confirm. Architect-type questions were settled by the developer's documented defaults (no `architect` role).

- Add-to-step toggle persistence: `sdlc/backlog.md` (BD-04, QA default) said no toggle state persists, `docs/03` AC-S011-1 and AC-S024-7 say the toggle returns after a reload while recording. Assumed: persist it WHILE RECORDING only (docs/03 wins, it is the acceptance document); it is never persisted outside a recording; reset on Stop. PM-confirmed 21.12.2026, BD-04 in the backlog aligned (see below).
- Leaving a recording: Discard keeps the pieces where they stand (the board becomes the last shown state); a new Record starts from the board as it is. Record or Discard over a finished recording asks for confirmation (AC-S022-9). To confirm.
- Drawn court width for the move threshold on the Half view: DS 3.6 worked numbers use the whole stretched area width (934 px gives 14.0 px), the prototype used 20 m of it. Assumed the DS numbers (area width). Full view: the 40 m side. To confirm with the designer.
- Piece diameter: `clamp(36, 0.085 x board short side, 56)` from DS 4.1, where the board is the drawn area (court plus margin); the prototype used 0.11. To confirm visually on the iPad.
- Playback interpolation is linear (AC-S031-1) and playback loops forever. (The earlier assumption "under `prefers-reduced-motion` a move snaps to its end" is REPLACED by the PM-confirmed decision below.)
- Phone layout of the step panel is a plain panel under the board, not the DS 7.2 bottom sheet. PM-confirmed for phase 1; the bottom sheet is STORY-133 (see below).
- Net zero in add mode: the UI snaps a drop within the move threshold of the step-start position to that position, so the reducer compares exact integers.
- Wood plank texture is drawn as bands and joints through the same viewport transform (no raster pattern), so it follows rotation and stretch.
- Positions menu (STORY-109..112), all "to confirm":
  - Reset (STORY-008) and the court switch (STORY-006/007) are not built yet, so AC-S109-5 (Reset after a preset) is untested and a preset is today the only way to change court; presets are therefore correct on their own court and switch it.
  - Preset drawings: the DS 8.17 table multiplied by 10, except three nudges of at most 0.2 m so the ball is not under the taker's disc at 360 px (Corner taker 3910,110 to 3890,130, Corner ball 3970,30 to 3980,20, Out taker y -90 to -110). The owner approved the drawings, so he should look at these three.
  - The measurable spacing rule (BD-10): players at least one piece diameter apart and the ball centre outside every disc, tested on a 344 x 480 and a 960 x 560 board area; the ball may touch its taker.
  - DS piece numbers 2 to 5 map to piece ids `-1` to `-4` of each side (the goalkeeper is `-gk`, number 1).
  - The Undo offer after a preset is a snapshot of the whole previous board (and recording); any other change to the session drops it; visible text "Preset applied." with a button "Undo" (accessible name "Undo preset"). The DS text "Corner placed. Undo" is not used because docs/03 AC-S109-4 says "Preset applied. Undo".
  - The Positions button is aria-disabled (focusable, title and toast give the reason) rather than `disabled`, when a step exists, in review and in playback. The open rail stays operable to collapse it.
  - Applying a preset in a recording with zero steps replaces the recording's initial layout and drops leftover net-zero operations.
  - Not built yet: the 260 ms glide of the pieces (they jump), three columns on a tablet in portrait (two everywhere); the drawer is used for 600 to 1023 px and for a phone in landscape, the bottom sheet only for width up to 599 px in portrait.
  - From 1024 px the workspace is a row (rail, board, step panel) even on a tall window.

## PM-confirmed review of the assumed list (21.12.2026)

The product manager reviewed the assumed list above. These are PM-confirmed, NOT owner-confirmed: the owner can still change them. Every other assumed item above is ACCEPTED unchanged (still "to confirm" by the owner where marked).

- Reduced motion (replaces the earlier "a move snaps to its end"): playback is content (docs/02 line 182) and still runs; it is not collapsed into one snap. Under `prefers-reduced-motion` playback opens in a step-by-step "tap to advance" mode: each Next or Previous shows the step end at once (pieces jump, no in-between positions), there is no auto-loop and no auto-advance until the user presses the visible "Play automatically" control, which starts the normal looping playback. A scrubber position inside a move shows the step end. UI transitions and pulses stay off.
- Phone step panel: a plain panel under the board is accepted for phase 1. The design-system bottom sheet (docs/02 7.2: 112 px peek, expands to 60%) is STORY-133, tied to STORY-115.
- BD-04 aligned with docs/03 AC-S011-1 and AC-S024-7: the add-to-step toggle is restored after a reload while recording and reset on Stop.
- Record and Discard confirm dialogs name the number of steps that will be lost (docs/01 5.11), through an ICU plural message.

## Developer decisions, STORY-006..021 run (21.12.2026, "assumed, to confirm")

Judgement calls made by the developer role without an owner or PM answer; each is the minimal conservative choice and can be changed.

- Half court and views (STORY-006..008):
  - Switching the court is possible only when no recording exists (idle). In review (a finished recording) it is disabled as well, because the court type belongs to the recording (DS 3.3 names recording and playback; review is the same recording).
  - On the first entry into Half, the ball counts as a piece in "N pieces moved into view"; with nothing to move there is no toast (AC-S007-2 says a toast appears; "0 pieces moved" would be meaningless).
  - Round spot marks (penalty marks) are drawn as true circles on the stretched Half court; the centre circle, the penalty arcs and the goal stay stretched, as DS 3.6 says ("the goal area becomes a flat ellipse, expected").
  - Reset restores positions only: stacking order, colours, labels, numbers, theme stay. The Ctrl/Cmd+Z second route to the Reset Undo and the 200 ms glide home (DS 6.7) are not built.
  - One generic Undo offer (preset, reset, first entry into Half), one at a time, 8 s, replaced by any other change.
- Labels (STORY-009):
  - Three display modes (AC-S009-1): Numbers, Numbers and names, None. DS 8.13 lists two (Numbers, Numbers + names); the third hides the numbers as well. "Names" alone (without numbers) is not offered. The mode is a viewer preference in `futsal.settings`, never part of a tactic.
  - One popover with the fields (number, name, Goalkeeper, Done) opens on a tap (backlog AC); the DS two-step "quick popover, then editor" is not built. On a phone in portrait it docks to the bottom as a sheet. A tap on a selected piece closes it (selection toggles, as before) instead of opening the editor. Opened from the keyboard (Enter, Space or F2) the number field takes focus; opened by a tap it does not, so a phone keyboard does not jump up.
  - Text is a draft: Enter or Done confirms, Escape or Cancel discards. The goalkeeper toggle applies at once. Making the current goalkeeper "not goalkeeper" is not possible (each side always has exactly one; the button is disabled with a hint). Numbers are not swapped when the role moves.
  - Names are board-only and stay in the guest snapshot on this device; they appear in a GIF only when the viewer's label mode shows names.
  - Labels and the goalkeeper role are editable only in idle (locked in recording, review and playback; the pieces are not interactive in review and playback anyway).
  - The name pill width is estimated without a font (narrow glyph 0.58 em, wide glyph 1 em, at most 72 design px) so Node, Worker and browser draw the same; over-wide text is squeezed, never cut.
  - Settings now moves focus to its Close button on open (DS 8.13) instead of the checked theme radio.
- Ball colour (STORY-010):
  - The derivation is the DS 2.5 algorithm: white if it is at least CIEDE2000 25 from Side 1, Side 2 and the goalkeeper colour, otherwise the first of the ordered candidates (lime, orange, magenta, cyan, yellow, black, silver) that is; with no safe candidate the largest minimum distance wins. With the default goalkeeper colour both default blues (`#1166C4`, `#14206B`) are checked, so the result does not depend on the theme. The ball colour is never stored; board, thumbnails and GIF compute it from the same colours. The ten palette hex values are the prototype's.
  - AC-S010-2 says "a message says so" while DS 2.5 says "silently": Settings always states the current result ("Ball: white. ...") in a live region and, when a colour change moves the ball, also says from which colour to which (STORY-014). No snackbar. A side colour is never refused because of the ball (the exhaustive test shows a safe ball always exists: worst case distance 26.4 over all 990 combinations).
- Colours (STORY-014):
  - The palette is the ten colours of DS 2.5 (hex values from the prototype). The goalkeeper row has an extra "Automatic (follows the board)" swatch. Side 2 equal to Side 1 is blocked in both directions (the swatch is `aria-disabled`, its name says "Green (used by Side 1)", pressing it toasts "Pick a different colour than the other side."); no other blocking.
  - Advisory lines under each row, shown from the first render: sides closer than CIEDE2000 25 or under 1.5:1 luminance contrast for protanopia or deuteranopia (Machado 2009 matrices, severity 1) with a suggested swatch; "Close to the goalkeeper colour" (CIEDE2000 under 20, the DS threshold; the goalkeeper colour is the theme default of the viewed theme, or the chosen one); "Hard to see on the <theme> board" and "Also low contrast on: ..." for under 1.5:1 against the court or key area. Consequence of the DS rule: the default yellow Side 2 shows "Hard to see on the Wood board" and the default red shows the Blue board in "Also low contrast on", because the contrast really is under 1.5:1. To confirm with the designer whether the defaults should be silent.
  - The number text is `#111111` or white, whichever contrasts more; every palette colour and both default goalkeeper blues reach 4.5:1, so the halo of DS 2.5 is not drawn (asserted by a test; add the halo if a colour is ever added that fails it).
  - Colours are part of the guest snapshot (`board.look.colors`), shared by both views, untouched by Reset and presets; the Positions thumbnails use them. The "last used colours as default for new boards" idea of DS 2.5 and the saved-tactic `sideColors` come with STORY-043.
- Colour lock (STORY-021): the lock applies in the `recording` mode only (from Record until Stop); in review, after Discard and in idle colours change freely, as AC-S021-1 says "after Stop they unlock". Labels and the goalkeeper role are locked in every non-idle mode (see STORY-009 above), the theme and the labels display mode are viewer settings and never locked. A swatch pressed while locked toasts "Colours are locked while there is a recording." instead of doing nothing silently.

## Developer decisions, STORY-004..133 run (21.12.2026, "assumed, to confirm")

Judgement calls made by the developer role without an owner or PM answer; each is the minimal conservative choice and can be changed.

- Settings layout (STORY-013): a right panel (400 px) in landscape or from 1024 px, a bottom sheet (85% height) in portrait below 1024 px (DS 8.13, 10.1); it stays modal with a scrim on every size so Esc and an outside tap close it (AC-S013-1); the DS "non-modal on desktop" is not built.
- Piece style (STORY-019): stored in `futsal.settings` as `pieceStyle: 'discs'` although it has one value, so the setting is ready for phase 3; the stored value is never trusted.
- Leaving a recording (STORY-030): "Restore your last board" (AC-S030-2) is automatic with no prompt; browser Back is not intercepted (no routing); the browser's own `beforeunload` prompt covers leaving. The cancel button of the Record and Discard confirmations reads "Keep recording".
- Playback caption (STORY-033): shown inside the playback bar; the opening hold shows "Start position".
- Keyboard moves (STORY-004): no separate "pick up" mode; arrows move a focused piece directly (the backlog AC), so the Esc-cancels-a-pick-up part of AC-S004-3 has nothing to cancel. The announcement is "{piece} moved to {x} m, {y} m" (court metres) and "{piece} is at the edge of the court".
- Court size (STORY-005): AC-S005-1's "85% of the viewport width" is measured with the Positions rail closed, because the rail (open by default from 1280 px, DS R36) takes 300 px; with it open the court fills 97% of its column. On a phone in portrait the court is height-limited. The tools moved into the header row (one row from 1024 px) to give the court the height; on a phone in landscape they are a 140 px right rail.
- iPad portrait court (STORY-115): BD-11 ("at least 90% of the container width at 768 and 1024") wins over DS 10.1's "vertical court": the Full court turns upright only when its area is narrower than 600 px (`layout.rotateBelowAreaWidth`); a tablet in portrait shows the wide court with the step list under it.
- Resize while a pointer is down (AC-S005-4): a change of height alone is frozen (URL bar); a change of width still applies and cancels the drag (AC-S003-6).
- Phone step sheet (STORY-133): in the page flow (board shrinks above it), peek = handle plus the active step; no auto-collapse on a touch of the board.
- Touch (STORY-116): the Pencil uses the finger's 6 px start threshold (BD-13; it used the mouse's 4 px before). The finger lift offset is a config value with default 0 (OQ-14 "no lift offset unless testing shows a problem"), so "not hidden under the finger" is not yet met in the sense of a visible offset; the owner decides after the iPad test. The grab offset is kept (a piece grabbed off-centre does not jump), so BD-12's "within 1 px of the pointer" is measured from the grab point. A touch while a Pencil is down is ignored as a palm.
- Keyboard (STORY-118): the keyboard counts as open at 120 px covered (a URL bar is less); with it open the label editor is a sheet above it on every width; in the step description Enter is a line break and Ctrl or Cmd with Enter confirms; Escape in a step field restores the value it had on focus.
- Storage (STORY-120): one warning per page load as a toast; `navigator.storage.persist()` is not requested (it can prompt in some browsers); the "Log in to keep your tactics" hint of DS 10.1 waits for phase 2.
- Shell (STORY-101): in phase 1 the navigation lists Board only and there is no Login button, because a button that leads nowhere would break "no login" (PP-6 is open); `config.features.accounts` switches the rest on in phase 2. Board is the current page, shown as text (not a link). The navigation text is visible from 600 px and read-only text for assistive technology below.
- States (STORY-102): the offline chip is shown in the header only while offline (DS 9.2); the error screen offers Reload and a two-step "Start with a fresh board"; the loading placeholder is static HTML ("Loading the board…") outside the catalogue because it shows before any script runs.
- Accessibility (STORY-084): axe-core is not added (large dependency); structured role and name checks replace it. Step events are announced politely after the drop, never during a drag. The manual screen reader pass (VoiceOver, TalkBack) is a device check for the owner.
- i18n (STORY-085): the "+40% text" check uses letter spacing as a stand-in for a pseudo-locale, because a pseudo-locale switch would be a test hook in production code. The no-hard-coded-strings check is a unit test over the TypeScript AST, not an ESLint rule, so it also reports in `npm test`.
- Performance (STORY-087): budgets are enforced on desktop engines and a Chromium phone profile (4x CPU, Fast 4G); they guard regressions, the M1 p75 on real phones is the owner's measurement (the Android reference phone is still unnamed, QA O-1).

## Developer decisions, fonts, goldens, iPad GIF (21.12.2026, "assumed, to confirm")

- Caption font (STORY-035, BD-19): Inter Bold, subsets Latin and Cyrillic only (32 KB). Latin Extended (36 KB more, Polish, Czech, Turkish and similar names) is NOT bundled to stay under the 60 KB target; those letters fall back to the system font in a caption. One weight is registered for 500..700, so the credit line (500) draws in Bold too. The files are copied from the `@fontsource/inter` package without adding it as a dependency; licence file `src/gif/fonts/OFL-Inter.txt`. If the owner wants Latin Extended, add the `inter-latin-ext-700-normal.woff2` file and a face in `src/gif/fonts.ts`.
- Pixel goldens (STORY-089): the Playwright image comparison with threshold 0.01 and 0.02% differing pixels, three PNGs of about 65 KB each (no PNG optimiser was available offline, so they are plain canvas output). Produced on macOS Chromium; a Linux or CI run may need its own regenerated set. Not in `npm run test:e2e` and not in `npm run check` (it is a separate script, `npm run test:goldens`, part of `npm run verify`); the Definition of Done asks for it when render, gif or tokens change.
- GIF share failure (STORY-119): only a closed share sheet (AbortError) is silent; any other share error shows a short note and the Save link stays. New catalogue key `gif.shareFailed`.
- STORY-089 and STORY-119 go to "On review" with the emulation part done; both explicitly list what stays open for the owner's devices, and Firefox is not run (no Firefox project in the Playwright config).

## QA pass 2 decisions (22.12.2026, "assumed, to confirm")

Small judgement calls made by the qa-tester role while fixing defects; the minimal conservative choice each, open to change by the owner or PM.

- A recording log longer than `config.recording.maxOps` (2000) is written to the guest snapshot in its shortest equal form (`compact` in `src/core/recording.ts`) instead of being dropped on the next start. The steps, actions and texts are identical; only the undo history inside that recording is given up after a reload. The reader's 2000-entry limit stays (it guards against hostile data).
- A step description keeps its line breaks (`cleanMultiline`: LF kept, CRLF and CR become LF, other control characters stripped); a title never holds one. A line break counts as one character of the 500.
- A drop the recording refuses (step cap) puts the piece back where the recording says it is, as a drop that is too short already did.
- Not decided here, needs a PM or designer ruling: auto-suggested step titles (AC-S026-1, AC-S028-2/3), the dropped-text Undo toast and the piece named in the merge refusal (AC-S025-2/3), the ghost, dashed path and arrow of the active step (AC-S032-4), the soft warning before a large GIF (AC-S037-2; worst case measured at 6.5 MB for 39 steps with all pieces moving), and whether Undo of a merge or split should remap later text edits instead of dropping them.

## QA pass 3 decisions (22.12.2026, "assumed, to confirm")

- Phone step sheet (STORY-133): on a short phone the open sheet is 60% of the height only while the court keeps at least 150 px; otherwise it gives way (at 360x640 it is about 283 px, not 384, because the header alone is 207 px). At 402x874 it is exactly 60%. The cleaner fix, a slimmer phone header, is a designer decision (STORY-005).
- Keyboard (STORY-118, BUG-001): with the keyboard open the sheet is 60% of what is left above it; a focused field is moved into view whenever the visual viewport changes, never on a timer.
- Toolbar (STORY-109): the GIF length sits under the step count and keeps its room (hidden, so not read out) from the start of the recording, so the first step does not shift the court.
- Status rule used in this pass: Done when every criterion that emulation can prove passes and what is left is a device pass that STORY-122 owns; On review when a criterion of the story itself is a device, manual or designer item (084 screen reader, 087 device targets, 089 manual matrix, 110 golden baseline and the owner's look, 116 on-device precision, 119 iPad runs, 133 deviation and designer peek).

## Missing acceptance criteria built (22.12.2026, "assumed, to confirm")

Built by the developer role after QA found criteria written in the stories but not built. Where the text was ambiguous the minimal conservative choice was taken; each is open to change by the owner, PM or designer.

- Generated step titles (AC-S028-2, -3): wording "{piece} moves", "{piece} and {piece} move", "{n} pieces move" ("pieces", not "players", because the ball counts; docs/01 writes "3 players move" and leaves the wording to the designer). A piece is named by its name when it has one, otherwise by its spoken label ("Side 1 player 2"), because shirt numbers repeat between sides. The generated title is derived, never stored: a step carries a flag until the user edits the title, so old recordings read back the same way. A title the user clears stays empty and its caption is hidden; the list then reads "Step n". The generated title is also drawn in the GIF caption (docs/02 7.3: "the GIF always has content"); AC-S035-6 (no title, no caption) now applies only to a title the user cleared.
- Merge Undo and refusal (AC-S025-2, -3): the Undo snackbar after a merge lasts 8 s like the other offers (docs/02 says 9 s), is shown on every merge, and quotes a dropped title or description up to 60 characters (`config.undo.droppedQuoteMax`) then cuts with an ellipsis. Its Undo restores the state from before the merge in one step (the same result as the header Undo while nothing else changed); any other change drops it. The refusal names every piece that moves in both steps, joined with commas, by name when it has one, otherwise by its spoken label.
- Active step on the court (AC-S032-4): drawn for the active step in recording and review only, not during playback (the pieces move then) and not for the start position; no "Show all paths" and no pulse ring (v1 / not in the criterion). The path is white 2.5 px with a dark outline (DS 7.4), dash 7 on 5 off, ghost opacity 35%; values in `config.trail`. The designer has not seen it.
- Soft warning before a large GIF (AC-S037-2): "estimated large job" is defined as more than 30 steps (`config.gif.largeSteps`, 46 s of animation; the 3 MB goal is set for 30 steps). It is a confirm dialog (Create GIF / Cancel) shown before the Worker starts, not a banner, so it cannot be missed on a phone; it states an upper-bound size from the worst case measured in QA pass 2 (`config.gif.worstBytesPerStep`, 6.5 MB / 39). Nothing about the GIF changes: no lower resolution, frame rate or step cap. The owner can move the threshold or turn the question into a note.
- Quoted user text in messages (QA, 22.12.2026): a title, description or piece name that is quoted inside a sentence (the merge Undo message, the merge refusal) is wrapped in a bidi isolate (`isolate`, FSI and PDI), so RTL text and an unterminated override typed by the user cannot reorder the sentence. It is never applied to text drawn into a GIF caption or shown in an input (`dir="auto"` there). After Merge, Split or the merge Undo the focus goes to the active step row when the pressed control is gone or disabled.

## Phase 2 architecture (architect-confirmed, Plan agent, 22.12.2026)

Decided by the architect pass of the unattended phase 2 run (branch `feat/phase-2-foundation`); "assumed, to confirm" with the owner. The open gates PP-1, PP-3, PP-4, PP-5, PP-6, OQ-D3 stay open; none of this touches the platform repository, a live Firebase project or a deploy. Detail and the file map: `docs/08-platform-port-plan.md`.

1. Dependency direction: `core` <- `contract` <- `backend` / `adapters` <- `features`.
2. The domain is pure code in `src/core/teams/` (roles, the permission matrix `can(actor, action, ctx)`, the invitation state machine, the last-admin guard, the 5-team cap, quotas, `validateTactic`). `can()` feeds the UI, the backend and the rules tests.
3. Ports live in `src/core/ports/` (`ports.ts` became `ports/index.ts`, keeping `Clock` and `IdGenerator`): `auth.ts` AuthPort, `teams.ts` TeamsApi, `tactics.ts` TacticsRepo, `comments.ts` CommentsApi. Reads are `watchX(args, onData, onError) => unsubscribe`; writes are async and return `Result<T, ApiError>`; the error codes are the closed set `invitation_required | invitation_unavailable | forbidden | not_found | quota | rate_limited | invalid | revoked`.
4. `backend/src/` holds framework-free `platform-api` logic: handlers `(ctx, req) => Result` with `ctx = {uid, store, clock, ids, rand, hash, config}` (no `Date.now`, no `Math.random`), `store/{Store,memory,firestore}.ts`, a tiny `http.ts` router built from the route table. Fake mode runs the same handlers over `MemoryStore` (no separate mock); `src/adapters/fake/` wires a FakeTransport with `can()` read filtering. `FirestoreStore` uses `firebase-admin` against the emulator only and throws unless the project id starts with `demo-`.
5. The contract is zod schemas plus a route table in `src/contract/` (`schemas.ts`, `routes.ts`, `fixtures.ts`); JSON Schema export through `npm run contract:export`; no OpenAPI. The tactic schema rejects `from` and `after`. zod is used only in phase 2 chunks, the backend and tests, never the main bundle (lint). Coordinates are integer centimetres inside the board bounds (court plus the 200 cm margin of `config.court.margin`), not strictly 0..4000 by 0..2000, because piece centres may legally stand in the margin.
6. PP-3 stays neutral: reads through Firestore listeners behind the ports, ALL writes through API endpoints behind the ports. Rules ship API-only (`allow write: if false`); the client-write clauses are documented in a `PP-3-alt` comment block. The places that change under the other answer are listed in docs/08 section 7.
7. The flag `VITE_PHASE2=off|fake|real` (default `off`) becomes `__PHASE2__` through `vite` `define`; `src/main.tsx` does `if (__PHASE2__ !== 'off') import('@/phase2/boot')`, which is dead code when off. `src/phase2/boot.ts` is the composition root. The off build must contain no `phase2`, `firebase`, `Telegram`, `fake`, `MemoryStore` or `zod` (a unit test greps a fresh build). Size budget: main entry 200 KB gzip, a second entry for the phase 2 chunks (150 KB) is added when the fake build is part of the checks.
8. Playwright for phase 2 is a separate config (`playwright.phase2.config.ts`, own port, builds `VITE_PHASE2=fake` into `dist-fake`); the existing config keeps testing `off`. Scripts: `build:fake`, `build:real`, `test:e2e:p2`, `test:emu` (not in `check`; it skips loudly without Java), all wired into `verify` when they exist.
9. Real Firebase adapters live in `src/adapters/firebase/*.ts`, load `firebase/app|auth|firestore` by dynamic import only (lint: static imports are rejected in that folder), are unit-tested against mocked modules and never pointed at a live project; `.firebaserc` stays absent.
10. Telegram: `backend/src/telegram.ts` verifies the payload (HMAC-SHA256 keyed with SHA256 of the bot token, constant-time compare, `auth_date` age 300 s plus 30 s skew, one generic error). The client DevLogin persona picker is compiled only into fake builds and signs with a synthetic token so the real verifier runs. The real widget (`TelegramWidget.tsx`) is behind `VITE_TELEGRAM_REAL=1` plus a bot name from the environment and is off everywhere (PP-6).
11. Login continuity: `core/pending.ts` `PendingIntent {kind: save|join, inviteToken?, returnTo}` in `sessionStorage` key `futsal.pending`; the invitation token travels in the URL fragment only, is moved to memory and cleared with `history.replaceState`. The board store is flushed before login and the intent resumes on boot. Logout clears team caches and keeps the guest snapshot.
12. Routing: `wouter` 3.x exact pin, only in phase 2 chunks; the guest board has no router. Routes: `/`, `/login`, `/join`, `/teams`, `/teams/:id`, `/tactics`, `/tactics/:id`, `/profile`, `/admin`. The `firebase.json` SPA-fallback change is documented in docs/08 only (the live config is not changed).
13. Rules: `backend/firestore.rules` per docs/04 6.4 plus the `deleting` closure; `telegramIndex`, `profiles`, `audit`, `invites`, `inviteIndex` closed; default deny. Tests: `@firebase/rules-unit-testing` 6.0.0 with `firebase` 13.5.1 (the peer range of that version; the plan said v12), `tests/rules/*.emu.test.ts`, `tests/backend/*.test.ts` (MemoryStore) and `*.emu.test.ts` (FirestoreStore) through one shared `describeStore(factory)`.

Verified in slice 1 (22.12.2026): the emulator pin is `firebase-tools` 15.40.0 (jar 1.22.0, the one already cached; 16.0.1 would need 1.23.0), `JAVA_HOME` = the Homebrew openjdk@21 path; `npm run test:emu` passes the smoke test (docs/08 section 4).


## Developer decisions, phase 2 slice 2 (22.12.2026, "assumed, to confirm")

Judgement calls of the developer role while building the pure domain, the Store and the Telegram verifier; each is the minimal conservative choice and open to change by the owner or PM. No gate (PP-1, PP-3, PP-4, PP-6, OQ-D3) is touched.

- Promotion: the run brief listed `member.promote/demote` under the team admin, but docs/04 6.6, docs/03 AC-S047-3 and N48 say the Admin ONLY (a team admin and a player get 403). The documents win: `can()` allows promote and demote to the Admin only, target an active member of an open team; self-promotion is allowed for an Admin who is an active member of the team (`isSelfPromotion` tells the audit to write `selfPromotion: true`).
- Quotas (STORY-091 gives no numbers beyond the documented ones; every number is in `config.teams`): documented are 5 teams per user, 200 tactics per team, team name 3 to 40, tactic name 60, comment 500, display name 30, invitation 7 days. ASSUMED: 100 tactics per author per team, 200 comments per tactic, 60 members per team, 30 pending invitations per team, token of 24 random bytes (192 bits, 48 hex characters), 20 random characters for ids.
- Telegram verifier: clock skew into the future is 30 s (the run brief; docs/03 proposes 60 s); `auth_date` exactly 300 s old is still accepted, 301 s is refused; the user id must match `[1-9][0-9]{0,15}` and be at most 2^52 - 1 (assumed maximum); required fields are `id`, `first_name`, `auth_date`, `hash` (`last_name`, `username`, `photo_url` optional); values are non-empty and at most 512 characters; hash is lowercase hex only. Replay inside the window is not blocked (stateless; docs/03 TG-7 leaves single-use to the owner and devops): a replay verifies the same way and creates nothing, because a user is created only by the invitation path.
- The config key of the verifier limits is `config.loginVerify`, not `config.telegram`, because the off-build guard (tests/unit/offBuild.test.ts) forbids the word "telegram" in the guest bundle and `config` is part of it.
- Invitation outcomes: the creator of a team-admin invitation is refused even when he is already a member of that team (AC-S055-5 over AC-S055-10 for that one case); an existing member opening a pending link is a no-op (the link is not consumed, nobody is promoted or downgraded); the same person repeating a used link is the same success only while he is still an active member (an old link never restores a removed member, N9). Used, expired, revoked, malformed, unknown and deleted-team tokens all give the one frozen `UNAVAILABLE` outcome (`invitation_unavailable`); a link is valid strictly before `expiresAt` (exactly at 7 days it is refused). The "constant-ish" timing is only structural (a malformed token still hashes and reads the index); no timing measurement is claimed.
- A quota refusal (`quota`) of the 5-team cap or of members per team does not consume the invitation.
- `validateTactic` is hand-written in `src/core/teams/validate.ts` (core has no zod) and is cross-tested against the contract schema by a property test. It is stricter than the contract in two places: a tactic name must be 1 to 60 characters after trimming (the contract has no minimum), a team name 3 to 40 (the contract allows 1 to 60). Tags are trimmed, lower-cased and de-duplicated.
- Store: path-addressed, JSON documents only (`undefined`, `NaN`, class instances refused as Firestore refuses them); a transaction reads before it writes; `MemoryStore` runs every operation, plain or transactional, under one lock (serial schedule, no retry needed); `update` merges top-level fields only and fails with `not_found` on a missing document; `recursiveDelete` returns the number of documents removed and also removes subcollection documents of a missing parent. The Firestore store (slice 4) must pass the same `describeStore` suite.
- The picture of a member is shown only for an https URL that is not a Telegram host and does not embed the username (AC-ID-4 hypothesis, kept conservative: otherwise no picture). The display name defaults to the Telegram first name cut to 30 characters; a returning login refreshes only the raw profile fields, never the display name.
- `backend/src/telegramSign.ts` (the test signer, synthetic token constant) is imported only by tests today; a unit test asserts that nothing in `src/` outside `src/phase2` and `src/adapters/fake` can import it or any backend file.
