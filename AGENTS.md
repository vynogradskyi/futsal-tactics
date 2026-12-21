# Instructions for work sessions on this project

Futsal Tactics Board (working name; the product name is still open, OQ-11): a web app with a magnetic tactics board for futsal. A guest drags pieces with no login, records a step-by-step animation and downloads a GIF; logged-in users (Telegram) belong to teams that share tactics, comments, a roster, squads, photos and stickers.

The project uses the shared process kit [vynog-ai-sdlc-kit](https://github.com/vynogradskyi/vynog-ai-sdlc-kit), connected as a submodule in `.kit/` (after cloning: `git submodule update --init`).

Reading order before any work:
1. `sdlc/project.md` — project profile: what it is, stack, commands, private data, verification matrix, release, role specifics.
2. `.kit/rules/common.md` — common rules (documents, kt/, Git and the `vynogradskyi` account, secrets, release).
3. `sdlc/rules.md` — agreed decisions of this project (take precedence over the common ones), `sdlc/sdlc.md` — status, the needed sections of `sdlc/deploy.md`.
4. Before touching the interface — `sdlc/design-rules.md`; before sign-in/backend — `.kit/rules/platform.md` (and `docs/04-platform-integration.md`).

Requirements and decisions: `docs/01-pm-requirements.md` is the source of requirements; `sdlc/backlog.md` holds epics, stories and the open gates. Stack: `docs/06-stack-decision.md`; deploy: `docs/07-deploy-plan.md`; development grooming: `docs/05-dev-grooming.md`.

Every task is run with `kt/<ID>.progress.md` (`kt/README.md`). "Continue" → `ai/skills/continue-work/SKILL.md`. Writing tasks — `ai/skills/create-backlog-item/SKILL.md`, implementing — `ai/skills/implement-backlog-task/SKILL.md`. Roles — `ai/agents/`.

## Process

- Solo project. There is no CI and no GitHub Actions workflow is started until 1 January 2027 (to confirm: the owner's decision is recorded in `sdlc/rules.md`; the same rule is used in `asia-todo`). Verification is local; the exact commands are not yet defined (`sdlc/project.md`, "Commands", is a placeholder until STORY-094), so do not invent them.
- Git flow: work in a branch, rebase onto `main`, merge into `main` fast-forward only. No force-push, no `reset --hard`, no history rewriting without an explicit request.
- Remotes are HTTPS only (`https://github.com/<owner>/<repo>.git`); never convert a remote to SSH.
- Deploy is manual: `firebase deploy --only hosting` from the owner's machine (`docs/07-deploy-plan.md`; the deploy mode, PP-5, is still an open gate, so ask before deploying). A push to `main` must not be assumed to deploy anything; this overrides the "push to main = production deploy" line of `.kit/rules/common.md` for this project (approved by the owner on 2026-12-21; recorded in `sdlc/rules.md`).
- GitHub — only `GH_TOKEN="$(gh auth token -u vynogradskyi)" gh …`.

## Language

- The working language is **English**: conversation with the assistant, commit messages, PR descriptions, `kt/` files and all project documents (`sdlc/`, `docs/`, `design/` notes).
- Product texts: the interface is English first, then Russian and Ukrainian. All texts live only in i18n keys (locale JSON files), never as strings in code.
- `.kit/rules/common.md` is a shared kit and is not changed from here.

## Public repository warning

This repository is **PUBLIC**. Nothing secret or private goes into Git: no secrets, no tokens, no `.env` files, no real photos of people, no real Telegram IDs, names or team data. Mockups, tests and examples use synthetic data only. Private details stay in local, Git-excluded folders (`sdlc/project.md`, "Data"). Check `git status` against `.gitignore` before every commit.

## Key project constraints

Details and sources: `docs/01-pm-requirements.md` (section numbers in brackets).

**Guest mode and offline**
- Guest mode makes zero backend requests (metric M4): no auth, database or storage call before login or save. Same-origin static fetches (service worker, `version.json`) are allowed. The board works offline after the first load.
- No analytics in the MVP; no abuse-report feature (moderation is deletion by the team admin only).

**Roles and privacy**
- Three levels: Admin (platform), Team admin, Player; a user can hold several. Admin blindness: the Admin sees team names and member lists only, never tactics, drafts, comments, roster, photos or stickers, nor counts of them. Exception by design: an Admin who is also a Player of a team may promote himself to team admin; every promotion is audited (who, team, when).
- User ids are opaque (`u_` plus random); a Telegram ID is never shown to anyone (members, team admins, Admin, errors, API answers).
- Team deletion is a hard, irreversible delete of everything in the team.
- Consent for photographing people (including minors) is the team admin's responsibility (upload checkbox, minimal consent record). Photos and stickers are small inline images (128x128), deleted immediately when removed. The platform backup question (OQ-D3) and the legal check (OQ-9) are still open.

**Tactics and data model**
- A tactic belongs to exactly one team; drafts are private to the author; data isolation is enforced by the backend, never by the UI alone.
- A saved tactic stores the initial layout plus the steps' actions only; keyframes and `from` are derived, never stored. Roster pieces store the shirt number plus roster or sticker ids only: no names or images are copied into a tactic.
- Coordinates are integer centimetres in the canonical full-court frame (x 0..4000, y 0..2000).
- The ball colour is derived and always distinct from every player and goalkeeper. Theme and piece style are per-viewer preferences, never stored in a tactic.

**GIF**
- The GIF is built on the client. A GIF is allowed up to 60 s (39 steps); beyond that show a warning and disable the download. Quality-reducing fallbacks (480 px, 8 fps, a lower step cap) need the owner's approval before they are built.

**Open platform gates: do not treat as approved.** PP-1 (changes to the shared platform), PP-3 (write path; API-only writes are only a recommendation), PP-4 (GitHub account for the private `platform` repo), PP-5 (deploy mode), PP-6 (Telegram front end), OQ-D3 (backup and point-in-time-recovery check) and OQ-9 (legal check, a release gate before photos ship). Current status: `sdlc/backlog.md`, "Open gates".

**Cost and decisions**
- Anything that can raise the Firebase or Google Cloud bill is marked "Costs" and reported to the owner before it is switched on.
- Product questions are not decided by the assistant; they go to the owner.
