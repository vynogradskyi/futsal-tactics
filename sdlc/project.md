# Project profile: Futsal Tactics Board

Status: MINIMAL, written by the product manager so that `sdlc/backlog.md` has something to point to. Everything under "Stack assumptions" is PENDING devops (`docs/04-platform-integration.md`) and owner decisions (gates in `sdlc/backlog.md`). Requirements live in `docs/01-pm-requirements.md`; design in `docs/02-design-draft.md` and `docs/design-prototype.html`; QA material in `docs/03-qa-review.md` (QA review done; contradictions resolved in docs/01 section 7a).

## What it is

A web app: a magnetic tactics board for futsal. A guest opens the court, drags pieces with no login, records a sequence of moves (steps made of simultaneous actions), plays it back and downloads a GIF. Logged-in users (Telegram login) belong to teams; a team shares tactics, comments, a roster, squads, photos and stickers that no other team (and not the platform Admin) can see.

## Users and access modes (for acceptance criteria)

| Mode | Who | Can |
|---|---|---|
| Guest | anyone, no login | board, record, playback, GIF; local persistence only |
| Logged-in, no team | FORMER member only (left or removed, still has an access record) | same as guest plus message "ask a team admin for an invitation". A Telegram user without invitation gets no account (`invitation_required`, 403) and the same message |
| Player | member of one or more teams | save, share with team, comment, use roster and squads |
| Team admin | player plus management of an assigned team | invitations, remove players, roster, squads, stickers, delete comments in the team |
| Admin (platform) | granted by hand | create, rename, delete teams, appoint team admins, see member lists; NO tactics, drafts, comments, roster, photos. Exception by design (decision 21): an Admin who is also a Player of a team may promote himself to team admin of it and then reads that team (audited) |
| Multi-role | any combination | union of rights; Admin adds no data rights |

## Check matrix (proposal, to be ratified with QA and the owner)

- Screens: board (full, half), recording, playback, settings, save, my tactics, tactic detail, login, profile, teams, admin, roster.
- Tier-1 devices (decision 21): ONE phone, iPhone 17 Pro, and ONE iPad, 10.5-inch (iPad Pro 10.5 / Air 3 class, older; QA verifies its Safari capabilities first, including WebP encode; the JPEG fallback stays). Safari, portrait, landscape and Split View; finger and Apple Pencil. The Android reference phone is still to be named. Usability feedback comes from the owner (the one available coach).
- Devices and browsers: phone portrait and landscape (360x640 minimum), other tablets, desktop 1280x720 and up; latest two versions of Chrome, Safari (iOS), Firefox, Edge; Telegram in-app browsers (Android, iOS) as Tier 1. Reference mid-range phone not yet named.
- Languages: English (default, MVP), Russian and Ukrainian next.
- Themes: Wood, White with lines, Blue; court views: full, half.

## Stack assumptions (PENDING devops and owner)

- UI: new separate repository (name pending the product name, OQ-11). Web app, mobile-first, light interface chrome; board drawn by one pure renderer shared by board, playback, thumbnails and GIF frames.
- Backend: extends the existing `platform` project (vynogradskyi-platform), not a new backend: Firestore data and rules, Cloud Run `platform-api`, Firebase Hosting for the site, per `docs/04-platform-integration.md`. Telegram login through server-side verification and a custom token. No Storage service in MVP: photos and stickers are small inline images in Firestore (128x128 WebP).
- GIF encoding on the device in a Web Worker (spike first).
- Gates that block work are listed in `sdlc/backlog.md` (section "Open gates").

## Commands

PLACEHOLDER, to be filled by STORY-094 (sprint 1). Required entries: install, build, lint, unit test, e2e test (Playwright, includes the zero-request guard), one aggregate `test` command that the Definition of Done uses. Nothing is run until they are written here.

## Process (proposal approved by default, decision 22)

- Sprints 0 to 3 and the Definition of Ready and Done are in `sdlc/backlog.md`. Status words: Backlog, Ready, In progress, On review, Done.
- Commit format `feat|fix|docs: ... (STORY-NNN)`; no push unless the owner asks.
- Defaults pending a named architect: integer-centimetre coordinates in the canonical full-court frame (x 0..4000, y 0..2000); saved tactics hold the initial layout plus actions only; roster pieces hold shirt number plus roster or sticker ids, no free-text names; offline after first load through a service worker; GIF text uses bundled Latin and Cyrillic fonts.
- Write path (PP-3) is still an OPEN owner gate; the recommendation is API-only writes.
- Delivery path to the Tier-1 devices: pending the owner (STORY-132).

## Data

- Private data of the project: Telegram IDs, names, roster names and photos of players (possibly minors), team content. None of it goes into tasks; tasks hold anonymised descriptions and a path to local material only.
- Real accounts, tokens and bot secrets are never written to repository files or tasks.

## Roles: product-manager

- Maintains `sdlc/backlog.md`; does not change code or private data; no commits, pushes or deploys.
- Priority P0-P3 is officially "Not defined" until the owner agrees; PM proposals are marked "(PM proposal)".
- Decomposition of epics is done on the owner's request (this backlog was requested on 2026-12-21).
