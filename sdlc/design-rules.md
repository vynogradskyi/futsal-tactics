# Design rules

Updated: 2026-12-29. Mandatory for every agent that designs, builds or checks the interface. The file is owned by `designer`; a new rule enters only as a decision agreed by the owner. Implementation status is in `sdlc.md`. Source of the visual system: `docs/02-design-draft.md` (DS); this file holds the rules that are settled for building.

## Core principles

(Not yet written. The principles live in `docs/02-design-draft.md`, section 1.)

## Mobile composition

(Not yet written. DS 5 and 6 hold the phone composition until then.)

## Visual system and texts

(Not yet written. DS 2 holds the tokens and themes.)

## Accessibility and responsiveness

(Not yet written for the whole product. Rules that apply to everything below: touch and click targets at least 44 x 44 px; a visible focus ring on every theme; a state is never shown by colour alone; every icon-only control has an accessible name; reduced motion removes slides and width animation; no sideways scroll at 320 and 360 px; text may wrap, it is never clipped; RU and UK are longer than EN.)

## Navigation and side menu (STORY-139)

Status: designer decisions of 2026-12-29 for D1, D3, D5, D6 and D7 of STORY-139. They are the layout the developer builds on. N1 to N4 were approved by the owner on 2026-12-29 and are final rules. N5 (Settings off the board, STORY-151) was not covered by that approval; it is approved on 2026-12-31 by the product manager under the owner's delegation for EPIC-018 (`sdlc/rules.md`, "Owner delegation, EPIC-018", item PD-1), PM-confirmed and not owner-confirmed: the owner can still change it. The owner questions OQ-1 and OQ-2 are answered (below). Numbers are `config.layout` values (one module; CSS reads them through custom properties; tests read them from config). Widths below are the viewport widths of the verification matrix.

Terms: the menu is the signed-in person's navigation (STORY-139 table of items). The panel is the menu at 1024 px and wider; the drawer is the menu below 1024 px; the strip is the collapsed panel. A guest has no menu (owner, Q1): nothing in this section applies to a guest, whose header and board do not change.

### N1. Panel, strip and drawer (D1)

- Collapsed state is an ICON STRIP, not hidden. Reasons: every destination stays one press away (no dead end after a collapse, no hunting for a hidden toggle), the current place and the view stay visible, and the width is small. Hidden would also need a second entry button in the header, which the 1024 px header has no room for.
- Widths: expanded panel `menuWidth` = 232 px; strip `menuStripWidth` = 56 px (a 44 px target and 6 px on each side). The panel is a column beside the content, not over it; it starts below the header and runs to the bottom of the viewport (the header spans the full width above it). Border: 1 px right, the same colour as the header border.
- Width from the viewport: `menuMinWidth` = 1024 (as `railMinWidth`); `menuOpenMinWidth` = 1440 (owner, 2026-12-29, answer to OQ-1; one config value, not `railOpenMinWidth`) is the width from which the default state is expanded; from 1024 to 1439 the default is the strip (owner, Q7 and OQ-1), so 1280 and 1366 px screens start with the strip. The stored per-device choice (STORY-139 AC 10) overrides the default; the constraints of N5 can still override it for a moment.
- Expanded rows: 44 px minimum height, 12 px side padding, a 20 px icon, 12 px gap, the label up to the end of the row. A long label (RU "Управление командами", UK equivalents) wraps to a second line and the row grows; it is never cut and has no ellipsis. 232 - 24 - 20 - 12 = 176 px of text.
- Strip rows: a 44 x 44 icon button centred in the 56 px column. The label is not drawn in the strip, but every button keeps its accessible name (the same key as the expanded label) and shows its label as a tooltip to the right of the strip on hover and on keyboard focus; the tooltip must be visible outside the strip (the strip never clips it, so the strip does not scroll at 1024 px and wider; at those widths all rows fit even at 1024x600). The tooltip is not the only name: it repeats the accessible name.
- Groups, top to bottom, with a 1 px separator and 8 px space between groups: (1) collapse control, then the view control and the person's top block (D10, not set here); (2) Tactic board, My tactics, Team Library, then Team or Teams management (Public Library between Team Library and Team when STORY-145 exists); (3) Profile, Settings; (4) at the bottom of the column, pushed down with the free space: Back to Admin view (Admin in a team view only), then Log out as the last item. Order inside follows the STORY-139 table. When the list is taller than the column (a very low window) the group 1 to 3 area scrolls and group 4 stays reachable at the end of the scroll; this happens in the expanded panel only.
- Collapse control: the first focusable element of the menu; a 44 x 44 icon button with a chevron that points to the side the panel will move (left to collapse, right to expand); name "Collapse menu" or "Expand menu", `aria-expanded`, `aria-controls`. In the expanded panel it sits at the right end of its row; in the strip it is the first button of the column.
- Icons: one per item, drawn from `src/phase2/ui/Icon.tsx` (decorative, `aria-hidden`, text colour, no emoji, no image request). Existing: `team`, `compass`, `shared`, `draft`, `lock`, `warn`. Needed and not drawn yet: board (court), my tactics, library, profile, settings (gear), log out, shield (Admin), menu (three lines), chevron. The developer adds them as inline paths; a letter or emoji is not an icon.
- Current page: item with `aria-current="page"`, a 3 px bar on the inner (left) edge and a tinted background, in the strip and in the panel alike; the expanded label is also semi-bold. Colour is never the only marker (the bar and the weight are shape). Finer look of the marker is D4.
- Motion: width change 150 ms ease; none under `prefers-reduced-motion`.

### N2. Where the current view shows (D3)

The view (Admin, or a team name) matters only for a person with two or more views (STORY-143 AC 4). A person with one view has no view control and no context line (STORY-139 AC 6); his page titles and the team page already name what he is in.

- The chip is gone from the header (STORY-139 AC 6). In its place the header carries a CONTEXT LINE: plain text, not a control, directly under the page title (the title is the first line, the context line the second line of the same title cell). It is drawn at every width, in the menu closed, collapsed and expanded states alike, so the rule is one rule. Text: a 14 px icon (`shield` for Admin, `team` for a team) then the name, 0.8rem, one line, ellipsis after 24 characters (the same cut as the sheet control), the full name in the `title` attribute and read by assistive technology as "View: <name>" (new key, sr-only prefix). The icon differs by shape, so the Admin and team views are not told apart by colour.
- Row height: the title cell is the height of the 44 px buttons beside it. A one-line title (20 px) plus the context line (16 px) fits it, so the header does not grow. If a page title wraps to two lines (N3) the header is allowed to grow to at most 68 px.
- Where it is also: the top of the expanded panel holds the view control with the same name (STORY-139 AC 6); the strip holds the view control as a 44 x 44 button with the shield icon for Admin, or the team's two initials (as the avatar uses initials) inside a rounded square for a team; its accessible name is "View: <full name>. Change view" (new key) and its tooltip shows the name. The drawer shows the view control at its top like the panel.
- On the board in a team view the context line sits under "Futsal Tactics"; in the Admin view there is no board.

### N3. The header at 360 and 320 px (D3, D5)

- The menu button is the FIRST element of the header, at the left edge, before the Back arrow and the title. Reasons: the drawer opens from the left (the same side as the desktop panel), a person sees one rule "menu on the left" at every width, the right edge keeps the gear (board) and, on the board, the toolbar. The avatar and the chip that used the right edge are gone, and their room goes to the title.
- Button: 44 x 44, three-line icon, name "Open menu", `aria-expanded`, `aria-controls`; no visible text. In the short landscape layout (667x375, 844x390), where the header is the 140 px column on the right, the menu button is the first item of that column's top row, 44 x 44, with the gear at the end of the same row and the title under them; the drawer still opens from the left.
- Library, team, profile and admin pages: row = menu button, Back arrow (44 x 44, as now), title cell (flex 1, `min-width: 0`). Widths at 360 px with 8 px side padding and 6 px gaps: 360 - 16 - 44 - 44 - 12 = 244 px for the title. At 320 px the side padding is 4 px and the gaps 4 px: 320 - 8 - 88 - 8 = 216 px. The title may take two lines (the existing 2-line clamp stays as the last safety net).
- Acceptance numbers for the title (replaces the QA finding of STORY-143 TC-12): at 360 px the longest page title of EN, RU and UK (for example "Администратор платформы") shows in full in at most two lines with no ellipsis; at 320 px likewise at most two lines and no ellipsis; the context line is one line; no sideways scroll. The two-line wrap is accepted at 320; at 360 it happens only if the title does not fit 244 px.
- Board header at 360 px: row 1 = menu button, title (with the context line), the recording indicator when recording, the offline chip when offline, the gear at the right edge; row 2 = the toolbar as today (full width). Row 1 holds 244 px of title and chips between the two 44 px buttons. "Futsal Tactics" is about 120 px and the recording indicator about 90 px, so both fit; when more is shown (offline chip, long RU/UK words, 320 px) the chips WRAP to the start of the toolbar row (flex wrap stays); nothing is clipped, hidden or pushed outside the screen. The header height of the board at 360x640 does not grow from this change (the buttons that give the row its 44 px replace the avatar and the chip).
- The header never carries a view chip or an account button for a signed-in person on any width.

### N4. Positions rail and the menu from 1024 to 1279 px (D6)

- Column order, left to right: menu (panel or strip), Positions rail, board, step list. The menu is the outer column because it is global navigation; the Positions rail is a board tool next to the board. When STORY-149 moves Positions to the right, the order becomes menu, board, step list, Positions.
- Floor (STORY-139 AC 18): the board column is never narrower than at 1024x768 with only the rail open: 1024 - 300 = 724 px (step list closed).
- Left budget from `menuMinWidth` to 1279: 300 px in total. Two states are allowed: (a) strip 56 + rail 244 = 300 (the rail is 56 px narrower than its normal 300 while the strip is beside it; the rail content must fit 244 px, cards wrap, no sideways scroll; the developer checks it); (b) the menu expanded (232) with the rail closed. Never an expanded menu and an open rail together in this range (232 + 300 would leave 492 px at 1024 and 568 at 1100).
- Behaviour: with the menu expanded (stored choice or pressed Expand) and the Positions button pressed, the menu goes to the strip for as long as the rail is open and the rail opens at 244; the stored choice is not changed and the panel comes back when the rail closes. With the rail open and Expand pressed, the rail closes (session state only) and the menu expands. Last explicit action wins; each move announces nothing more than the control's `aria-expanded` change; focus stays on the control that was pressed.
- Recording at 1024 to 1279: as AC 11 the menu goes to the strip and the rail closes; the step list (300 px) opens: board column = 1024 - 56 - 300 = 668 px, 56 px narrower than before the menu (724). EXCEPTION to the 724 px floor, accepted by the owner on 2026-12-29 (OQ-2): the strip stays during recording at 1024 to 1279 px and the board column there is 668 to 923 px (668 at 1024); the floor is stated as "724 px, except while recording at 1024 to 1279 px with the strip".
- From 1280: the default is the strip (`menuOpenMinWidth` 1440, OQ-1): strip 56 plus rail 300 are both open by default, board column = 1280 - 356 = 924 px (no step list), 1366 - 356 = 1010 px; in recording the rail closes and the board column at 1280 is 1280 - 56 - 300 = 924 px. If the person expands the menu at 1280 (stored choice): panel 232 plus rail 300, board column = 748 px, above the floor of 724; the menu may stay expanded in recording from 1280 (748 px) but AC 11 of STORY-139 still sends it to the strip below `menuOpenMinWidth` (1440). From 1440 the default is expanded: panel 232 plus rail 300, board column = 1440 - 532 = 908 px; in recording 1440 - 232 - 300 = 908 px. The rail is always 300 from 1280 (the 244 rule applies only from 1024 to 1279).
- Below 1024: the menu drawer and the Positions drawer are never open together (opening one closes the other; Escape closes only the top one; focus returns to the opener). The step list and the 400 px Settings panel are never covered by the menu.
- Config: `menuWidth` 232, `menuStripWidth` 56, rail width 300 minus `menuStripWidth` while the strip is beside it (derived, not a separate magic number).

### N5. Settings on pages other than the board (D7)

Settings opens as today (right panel 400 px at 1024 and wider, bottom sheet below 1024, modal, Escape and an outside press close it; the menu is `inert` behind it) from the Settings item on every page, and from the gear on the board. What the panel holds depends on what the open page can SHOW, so no control is a dead one. Groups are absent, not disabled.

| Group | Board `/` | Tactic page `/tactics/<id>` | My tactics, Team Library | Team, Profile, Admin console |
|---|---|---|---|---|
| Language (EN, RU, UK) | yes | yes | yes | yes |
| Theme (Wood, White, Blue) | yes | yes | yes (thumbnails use the viewer's theme) | no (nothing shows it) |
| Labels (numbers, numbers and names, none) | yes | yes | no (thumbnails draw none) | no |
| Piece style | yes (only one style exists: the group stays absent until phase 4, as today) | same | no | no |
| Side colours and goalkeeper (with the ball check and the warnings) | yes | no (a tactic's colours are its own, never a viewer setting) | no | no |

- On the board the panel is the whole of today's panel; the board stays visible behind it and shows theme and colour changes at once (owner, 25.12.2026). The 400 px panel does not move or reflow the board: at 1280 with the default strip the visible part of the board column is 1280 - 56 - 400 = 824 px (648 px if the person has expanded the menu: 1280 - 232 - 400; 1440 - 232 - 400 = 808 px at the first width with the expanded default); at 1024 with the strip, 1024 - 56 - 400 = 568 px (about 59% of the board column); that is the preview room and it is enough; below 1024 the bottom sheet is as today.
- On the tactic page the preview is the tactic stage behind the panel (its own theme radios on that page stay as they are).
- On pages where the group has no visible effect the group is not drawn; the Theme and Language choices stay per-viewer, stored in the same store as the board's, never in a tactic. On Team, Profile and Admin console the panel holds the Language group only; it keeps the title "Settings" and the close button.
- Build consequence (for the developer's grooming): the panel is a shell-level component that takes the groups of the open page; the board passes its look colours and lock state only on `/`; elsewhere it reads and writes the viewer's preferences store (`prefs.ts` already does this for theme and labels).
- Focus: closing returns focus to the control that opened it (the Settings item, the gear, or the menu button when the drawer has closed).

### N6. Settings sheet on a phone in portrait (QA finding on STORY-151, 2026-12-31)

Status: designer decision of 2026-12-31 under the owner delegation for EPIC-018 (technical and visual question, no product trade-off); PM-confirmed 2026-12-31 under the delegation (PD-37, PD-38; STORY-153). It makes N5 true on phones: the owner's request of 2026-12-25 is "Settings opens over the current screen so that theme and colours are previewed on the board". Found: at 360x640 the bottom sheet starts at y = 96 and covers the board (starts at y = 170) completely, and on the tactic page only the title stays visible.

Scope: width below 1024 and portrait (height greater than width): phones at 360x640, 390x844, 320x568 and the portrait tablets below 1024. The short landscape layouts (667x375, 844x390) and 1024 and wider are not changed by N6 (the landscape sheet is to be re-checked by QA in the follow-up; if it also covers the board it gets its own finding).

Chosen: a **short sheet with a peek state**, not a drag-only gesture and not an auto-collapse.

- Height: the sheet is at most `settingsSheetMaxVh` = 45 dvh (288 px at 640, 380 px at 844), and 40 dvh (`settingsSheetMaxVhLow`) when the viewport height is 600 px or less (227 px at 568). Reason: at 360x640 the court is about 328 x 164 px from y = 170 to about 334; a sheet of 288 px starts at y = 352 and the whole court stays visible; at 320x568 the court (288 x 144) ends near 314 and the sheet starts at 341. The sheet never starts above the court's bottom edge. The content scrolls inside the sheet (vertical only, no sideways scroll at 320 and 360 px); the sheet title row (title and close button) is pinned and does not scroll.
- Peek state: the top row of the sheet is a 44 px high handle row holding a drag-handle graphic (visual hint) and a real button "Collapse" / "Expand" (`aria-expanded`, accessible name from i18n keys, 44 x 44 minimum, works with keyboard). Collapsed (peek) height is `settingsSheetPeek` = 56 px: the handle row and the title row only; the whole board is free to look at and to touch. Opens expanded; the choice is session state, not stored. A vertical drag on the handle row is an optional extra; the button is the rule. Escape, the close button and an outside press (outside = above the sheet) still close it; in peek an outside press does not close it (the person is looking, and a tap on the board is a likely mistake: only the close button and Escape close in peek).
- No dimming: below 1024 in portrait the scrim over the board and the tactic stage is fully transparent (it still catches the outside press) so that the preview shows true theme and colours. On Team, Profile and the Admin console the sheet holds Language only, there is no preview, and the scrim may stay as today.
- Targets stay 44 x 44 (radios, swatches, the Collapse button, close). The cost of the short sheet is scroll inside it: with Theme, Labels, Side colours and the warnings the content is about 2 to 3 screens of the sheet at 640; this is accepted. The expanded groups keep their order of N5 (Language, Theme, Labels, Piece style, Side colours), so what changes the board most (Theme, then Side colours) is not first; the person scrolls to Side colours, or uses Peek to look. Recommendation kept simple: no reordering.
- Focus and keyboard: opening moves focus to the title row (as today); Collapse keeps focus on the Collapse button; closing returns focus as in N5. Reduced motion: the height change is instant. RU and UK titles and button names wrap and never clip.
- The board does not resize or reflow (as at 1024 and wider): the sheet covers the lower part of the page only.

Rejected: (a) auto-collapse while a control is being changed: the sheet moves under the finger, a tap-and-it-jumps pattern, and focus and screen readers lose position; (b) a drag-only handle: not reachable by keyboard and not discoverable; (c) a floating mini preview inside the sheet: duplicates the board and its cost is a second render of the court; (d) a taller sheet with the board scaled down: changes the board size, which is an owner-level trade-off (see the owner question below).

Follow-up story (not a change to STORY-151): "Settings sheet on a phone in portrait: short sheet with peek and a transparent scrim" (PM numbers it; depends on STORY-151, small). Config: `settingsSheetMaxVh` 45, `settingsSheetMaxVhLow` 40 (at height 600 or less), `settingsSheetPeek` 56.

Proposed wording for the follow-up's acceptance criteria:

- AC-1. At 360x640 and 390x844 in portrait, with Settings open on the board (`/`) or a tactic page, the whole court (the tactic stage) is visible above the sheet; the sheet height is at most 45 dvh (40 dvh at a height of 600 px or less, so 320x568 too).
- AC-2. Changing the theme, the labels (and on the board the side colours) with the sheet open shows the result on the court behind it at once, without dimming (the scrim over the page is transparent).
- AC-3. The sheet content scrolls inside the sheet; the title row and the handle row stay in view; no sideways scroll at 320 and 360 px; all targets are 44 x 44 or more.
- AC-4. The Collapse / Expand button toggles the peek (56 px) state; `aria-expanded` is correct; in peek only the close button and Escape close the sheet; opening always starts expanded.
- AC-5. 1024 and wider, and the short landscape layouts, behave as before (the 400 px panel; the landscape sheet is re-checked).
- AC-6. The strip tooltip of item 1 below is not drawn while Settings is open (see cosmetic items).

Test cases to add or replace: replace the STORY-151 phone case that only checks that the sheet opens with TC "(360x640, board) open Settings; the court rectangle is fully above the sheet's top edge; change the theme and read the court's colour change; collapse to peek: the sheet is 56 px high and the board is tappable; expand: the content scrolls inside"; repeat at 320x568 and 390x844, on a tactic page, and in RU and UK (long labels wrap, no clip); keyboard: Tab reaches Collapse, Space toggles it, Escape closes.

What it changes in STORY-151: nothing built or tested is reverted. The AC of STORY-151 that says "bottom sheet below 1024, as today" stays true for 1024 and wider and for the landscape layouts, and for portrait gets the exception "see N6 and the follow-up story"; the QA finding is recorded as accepted-as-known against STORY-151 and closed by the follow-up.

Cosmetic items from the same QA run:

1. The strip tooltip stays drawn over the scrim while the pointer rests on an item at 1024 and 1280 (the menu is `inert` behind Settings). Decision: fix it (small): when Settings opens, strip tooltips are hidden and cannot show while the menu is `inert`; they come back when Settings closes and the pointer moves. Goes into the follow-up (AC-6); no separate story.
2. The short Language-only sheet on Team and Profile is pinned to the bottom of the screen. Decision: keep as is. A bottom-pinned sheet is the one place the person finds Settings on every page and it is in thumb reach; the sheet's height is its content (no empty space is added), and centring a short sheet would make it a dialog of a third kind. No change and no story.

### Owner questions (not decided here)

- OQ-3 (new, for information, a recommendation is given). Settings on a phone in portrait now takes up to 45% of the screen height, with the court visible above it and a peek state to see everything. There is no owner-level trade-off in the recommended variant: the board keeps its size. The alternative (a taller sheet with the board shrunk or shifted up while Settings is open) would show more controls at once but make the court smaller and would move the board under the person's finger; not recommended. Nothing is needed from the owner unless he prefers the alternative.

- OQ-1 and OQ-2: ANSWERED by the owner on 2026-12-29 (all recommendations approved): `menuOpenMinWidth` = 1440 (the 85% court-width rule is kept) and the strip stays during recording at 1024 to 1279 px (board column 668 px; exception to the 724 px floor, N4). The question text below is kept as the record; the figures in it for the 1280 expanded case are replaced by those in N4 and N5.
- OQ-1. Court size from the menu. With the owner's Q7 default (expanded from 1280 px) the board column at 1280x720 is 748 px with the rail open (today 980) and 1048 px with the rail closed (today 1280): a court about 24% and 18% smaller. AC-S005-1 ("85% of the viewport width") then reads 79% of the viewport at 1280 with the rail closed; it must be read as "of the content column" as it was already for the rail. Recommendation: keep Q7 for the rule (expanded by default) but set `menuOpenMinWidth` to 1440 so the default at 1280 and 1366 is the strip (board column 924 with the rail open, 1224 closed); it is one config value, and the person who wants the panel expands it once and the choice is remembered. If the owner keeps 1280 the court is as above.
- OQ-2. Recording from 1024 to 1279. The strip stays (so the person can leave), and the board column is 668 px (56 px, about 8%, narrower than 724 without the menu). Recommendation: accept. The alternative is to hide the strip while recording at those widths (668 becomes 724) and put an "Open menu" button in the header there; it adds a second control and a state, so not recommended. Also: if the Positions rail content does not fit 244 px (N4) the fallback is the rail at 300 and a 668 px board column with the rail open, the same 8% loss.

## Readiness check of an interface change

1. Check the affected scenarios against the matrix of `project.md` (widths, low landscape, desktop, languages, access modes); say where only emulation was used.
2. Long texts and translations do not overlap; keyboard, focus, Escape, hit areas.
3. In the report separate what is implemented from what is proposed, and checked environments from unchecked ones.
