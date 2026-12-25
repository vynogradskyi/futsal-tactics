# Futsal Tactics Board: Platform Integration Assessment

Status: assessment and proposal, read-only investigation. Nothing was changed, deployed, committed or pushed in any repository. No credentials or secrets were read or used.
Date: 2026-12-21.
Owner decision (given): the backend of this app EXTENDS the existing `platform` project (`vynogradskyi-platform`); the UI lives in a NEW, separate repository (this directory, `futsal-tacticts`).
Update 25.12.2026 (owner): OQ-9 does not block phase 4 while all members are 18+; OQ-11 product name is "Futsal Tactics"; OQ-D3 answered (point-in-time recovery 7 days, weekly backups 56 days); PP-5 stays open. Where this document lists them as open, the update wins; see `sdlc/rules.md` "Owner decisions, 25.12.2026".
Context only: `docs/01-pm-requirements.md` (being updated concurrently). Requirement IDs (A1, D1, OQ-1, R2 ...) refer to that file.

Everything under "Proposal" or "Recommendation" is a recommendation to the owner. Items marked **[owner]** need an owner decision before work starts (cost, permissions, production data, deletion, tariffs).

## Change log

### 2026-12-21, second alignment round (owner answers and QA findings N-05, N-06, N-08, N-12, N-14, C-28)

1. A Team admin may delete (never edit) a tactic whose author is a former member (PM decision 20, OQ-D4). Rules sketch, N8, N41, N44 updated; a former member's tactics and comments get `authorUid = null` in a resumable anonymising pass, which also removes the UID from them and means a person who rejoins does not get them back (N-12 provisional default). N50 added. Section 13.4 items 12, 13, 14, 15, 16, 17 marked decided.
2. Promotion of an existing member is a separate call, by the Admin only: `POST .../members/{uid}/promote` and `.../demote` (6.6). The owner accepted that an Admin who is also a Player of the team may promote himself; QA's default of refusing it is overridden. The creator of a team-admin invitation still cannot accept it. Minimal audit record per promote and demote (proposal). N48.
3. Environments (5.3): emulator for automated tests, a separate test bot and token per environment, four throwaway test accounts, one Secret Manager secret per environment; nothing created. Staging placement stays open inside PP-1. N49.
4. Abuse reports: none (nothing planned). GIF over 60 seconds: client-side only, no backend impact. Tier-1 devices (iPhone 17 Pro, one old 10.5-inch iPad): client testing only (WebP fallback). Section 8.
5. Revocation latencies (QA C-28): membership removal within 5 seconds including open listeners, account disable within 30 seconds. 5.2, N9, N11.
6. Image validation (QA N-14): JPEG accepted next to WebP for photos; WebP, PNG and JPEG for stickers; same 128x128 size and 60,000-character limit; client feature-detects WebP encoding. 7a.1, 7a.3, N25.
7. Gates unchanged and open: PP-1, product name, PP-4, PP-5, PP-3, PP-6 and OQ-D3 (section 13.1); plus the N-12 answer and the staging placement.

### 2026-12-21, alignment round (owner: "approve all defaults, run the alignment round")

Aligned with `docs/01-pm-requirements.md` (decisions up to 22) and `docs/03-qa-review.md` section 4 (C-01 to C-32).
1. Tactics store a roster reference and shirt number only; no name snapshot, no image bytes (QA C-04). Author names are no longer stored in tactics or comments; "former member" comes from the tombstoned member document. 7a.1, 7a.4, section 7, N42, N44.
2. Login without an invitation: kept as HTTP 403 `invitation_required`; no Auth user, map entry, access record or profile is created (QA C-09). PM D2 wording must change. 5.1, N38.
3. Invitations replaced: single-use, 7 days, revocable, one per person, hash-only token storage (no "show again"), neutral refusal for every invalid state (QA C-07, C-08). Team admins are appointed by the Admin through a one-time `teamAdmin` invitation link, not by entering a Telegram ID. The reusable-link text, the "store the token" option and the Telegram-ID assignment option are removed. 6.6, rules sketch, N17 to N20 rewritten, N35 to N40.
4. Roles Admin / Team admin / Player, several teams per user (cap 5), Admin reads team names and member lists only. Table in section 6 corrected; member documents hold no Telegram ID; no counts derived from team content.
5. Comment deletion: the comment's author and any Team admin of that team; not the tactic's author, never the Admin; Team admins cannot delete others' tactics (QA C-10, C-32). Rules sketch, N8, N41.
6. Limits: stickers 20 per team at 128x128 WebP (was 30 and 256 px), squads 12 (was 20), roster 30, photo 128 px and 10 MB / about 24 MP input (QA C-01, C-02, C-23). 7a.1, 7a.3, 7a.7, N26, N27.
7. Presets built into the client; no analytics collection or SDK in MVP; guests make zero backend requests; GIF is client-side. 6.3, 8, N46, N47.
8. Privacy: deletion is immediate with inline Firestore; PITR and backups remain UNCHECKED (OQ-D3). 7a.5 lists exactly what the owner must check or approve. The Storage alternative is marked "not planned".
9. New: opaque UID (`u_` + random) with a server-only `telegramIndex`, replacing `tg:<numeric id>`, so no Telegram ID appears in member lists or tactics (PM privacy rule, QA QN5). Needs owner/PM confirmation (13.4, item 12). Manual first-Admin bootstrap now creates two documents.
10. N-test list checked for consistency: not renumbered (QA's mapping in docs/03 6.3 keeps working); N17 to N20 rewritten in place; N24 and N30 apply only to the Storage alternative; N35 to N47 added. QA's mapping table needs rows for N35 to N47 and the opaque-UID note for QN5.
11. Platform gates unchanged and still open: PP-1, product name, PP-4 GitHub account, PP-5 deploy mode, PP-3 write path, PP-6 login widget (section 13.1). Section 13 restructured; answered questions moved to 13.3.

## 0. Summary

1. The platform project was found and read: `/Users/vvinogradskiy/platform-release` (a checkout detached at `8780201`, 15 Dec 2026), with two linked worktrees in `/Users/vvinogradskiy/Private/platform-wt/` (`fix-30-upload-denied`, `storage-keep-softdelete`). Remote: `https://github.com/vynogradskyi/platform.git` (note: the repo name is `platform`, not `vynogradskyi-platform`; `vynogradskyi-platform` is the Firebase project ID). Default branch per `origin/HEAD`: `codex/platform-foundation`.
2. The platform is a good fit for the "who may use which tool" part (ACL `access/{uid}`, per-app roles, deny-by-default Rules, Cloud Run API, a documented checklist for a new tool). It already hosts two apps (`familyTree`, `todo`) and one earlier separate-repo tool (`asia-todo`) that is a direct precedent for our deploy model.
3. It does NOT fit as-is for four things we need, so the `platform` repo must change (these are `platform` tasks, not tasks in our repo):
   - **Identity.** Every Rules function, the API verifier and the client accept only a verified e-mail with provider `google.com` (or `password` for the family tree). A Telegram custom-token session has provider `custom` and no e-mail, so it is rejected everywhere today.
   - **Team isolation.** The platform has per-app roles only (`viewer` / `editor`), not tenants, teams or per-team membership.
   - **Three-level roles.** Admin (no access to team data), Team admin and Player do not fit the platform's single viewer/editor role per app (section 6).
   - **A third `appId`.** `futsal` must be added to `APP_IDS`, to `knownApp()`, `validAccess()` and to Storage Rules.
4. Recommended architecture (minimal): Telegram login via a Cloud Run endpoint in `platform-api` that verifies the Telegram payload and mints a Firebase custom token with an opaque UID (`u_` plus 20 random characters, mapped server-side from the numeric Telegram ID, so no Telegram ID is ever visible in a document), only for users with `access/{uid}` or a valid single-use invitation; roles NOT in claims: the platform ACL `access/{uid}` (`viewer` = may use futsal, `editor` = futsal Admin) plus team membership documents (`teamAdmin`/`player`) under `apps/futsal/teams/{teamId}/members/{uid}`; membership, invite and team-admin changes through the API; tactics embedded as one document each; GIF export on the client; first Admin bootstrapped by an owner-only CLI command; UI repo on its own Spark Hosting project, as `asia-todo` does.
5. Owner decision of 21 Dec 2026 applied (section 6): three access levels, Team admin and Player roles, single-use 7-day invitations, drafts private to the author, "shared with team" only, no public gallery, no guest access to stored data. Open gates and questions are in section 13.

## 1. How the platform project was located

| Check | Result |
|---|---|
| Worktrees under `/Users/vvinogradskiy/Private/platform-wt/` | `git rev-parse --git-common-dir` from `fix-30-upload-denied` points to `/Users/vvinogradskiy/platform-release/.git`, so the main checkout is `/Users/vvinogradskiy/platform-release` |
| Remote | `origin https://github.com/vynogradskyi/platform.git` (HTTPS) |
| Local state | `HEAD detached at 8780201` ("Merge pull request #35 from vynogradskyi/storage-keep-softdelete", 15 Dec 2026), clean tree. Branches: `codex/platform-foundation` (origin default), `fix/30-upload-denied`, `storage-keep-softdelete`, many `asia/*` remote branches |
| `gh repo view vynogradskyi/platform` and `gh repo list vynogradskyi` | **Not visible to the active `gh` account**: `Not Found (HTTP 404)`; the list shows only old public repos. The repository is therefore private (or `gh` is authenticated as another account for this host). I did not switch accounts or touch credentials (forbidden by the owner's rules). Local git history and the `.git` metadata were enough for this assessment |
| Sibling project showing the pattern | `/Users/vvinogradskiy/Private/asia-release` (remote `vynogradskyi/asia-todo`), whose `sdlc/deploy.md` and `.kit/rules/platform.md` describe the tool-on-subdomain model |

What was NOT verified (no cloud access was used): the live state of Firebase project `vynogradskyi-platform` (enabled providers, the currently active Rules, whether the default Storage bucket exists, IAM, billing alerts). Everything below is from the repository's documents and code, last updated mid-December 2026. Any "today the platform does X" statement means "the repository says so"; devops must confirm against production before work.

Documents read: `README.md`, `AGENTS.md`, `docs/access.md`, `docs/integration.md`, `docs/deploy.md`, `docs/status.md`, `firestore.rules`, `storage.rules`, `firebase.json`, `.firebaserc`, `.github/workflows/*`, `api/src/app.ts`, `api/src/shared/policy.ts`, `api/src/familyTree/auth.ts`, `src/client.ts`; and from `asia-todo`: `.kit/rules/platform.md`, `sdlc/deploy.md`.

## 2. What the platform provides today

### 2.1 Overview

One shared Firebase backend (project `vynogradskyi-platform`, Blaze) for personal and family tools. One user directory, a separate sign-in session per site, and a permission per tool. Public sites (hub, CV, tree snapshot) live on Spark in other Firebase projects.

| Piece | In the repo | Notes |
|---|---|---|
| Authentication | Google sign-in (popup) via `src/client.ts`; e-mail/password for the family tree only, created by an owner CLI command (tree STORY-042) | Session per origin, `browserSessionPersistence`; Firestore disk cache is not enabled; private state cleared on sign-out |
| ACL | `access/{uid}` = `{enabled, globalRole: 'user'|'admin', email, apps: {familyTree?, todo?: 'viewer'|'editor'}}` | Shared code: `api/src/shared/policy.ts` (`APP_IDS`, `APP_PROVIDERS`, `identityAllowed`, `parseAccess`, `roleFor`), mirrored by hand in `firestore.rules` and `storage.rules`. Clients cannot write `access` (even admins). Written by owner CLI (`npm run access`) or by invite acceptance in the API |
| Firestore | Rules: deny by default (`match /{document=**}` false). Generic envelope path `apps/{app}/documents/{id}` for `familyTree` only; `todo` is API-only (clients read, never write) | Rules call `get()` on `access/{uid}`; billed once per distinct document per request |
| Storage | Rules in `storage.rules`: per-app prefixes `apps/{appId}/...`, size and MIME limits, no client overwrite, no download tokens (reads use `Authorization: Firebase <ID token>` against the REST endpoint) | The Dec 2026 deploy notes describe a bucket `vynogradskyi-platform.firebasestorage.app` and CORS/lifecycle commands (`npm run family:storage`, `todo:storage`); status of the bucket in production must be re-checked |
| API | `platform-api`: Hono (Node 24) on **Cloud Run**, region `europe-west1`, service `platform-api`, built with `gcloud run deploy --source api` (not in CI). Routes: `/health`, `/v1/family-tree/*`, `/v1/todo/*`. Each tool is behind an env flag (`FAMILY_TREE_API_ENABLED`, `FAMILY_TREE_STORIES_ENABLED`, `TODO_API_ENABLED`), own CORS origin list, per-account rate limits, `no-store` answers, ID-token verification with `checkRevoked=false` plus a 30 s ACL cache | Admin SDK writes bypass Rules, so the API re-checks everything in one transaction |
| Hosting | **None in `platform` on purpose**: `firebase.json` has no Hosting and no Functions, so a platform deploy cannot create a paid site. Tool sites live in their own Spark projects | |
| CI | `.github/workflows/checks.yml`: `npm ci`, `check`, Rules tests and API tests on the Emulator Suite with `demo-platform`, no cloud credentials. `api-image.yml`: docker build only, no push or deploy | CI never deploys. Rules and API releases are manual, explicit owner decisions, recorded in `docs/deploy.md` |
| Conventions | Language mix: docs in English, some Russian. Every release step is a separate owner decision. Back up the active Rules before a release. Rollback is documented per release (Cloud Run traffic to the previous revision; republish saved rulesets) | `AGENTS.md`, `docs/deploy.md` |
| Extension points | `docs/integration.md` "Connecting a tool"; `asia-todo/.kit/rules/platform.md` gives a checklist | See section 3 |

### 2.2 Multi-app model (not multi-tenant)

- An "app" is an `appId` string. A user has at most one role per app: `viewer` or `editor`, plus a global `admin` that counts as `editor` in every known app.
- Per-app data lives under `apps/{appId}/...`. Isolation between apps is done by path-specific `match` blocks plus `knownApp()`.
- There is **no tenant or team concept** inside an app. The `todo` app adds its own membership model on top (`apps/todo/members/{uid}` with `role`, `childId`, `revokedAt`), and the tree adds `apps/familyTree/members/{uid}` (card link). Both are examples of "app-level membership beside the ACL", which is the pattern we extend.
- Invitations exist for `todo` only: an admin command writes `apps/todo/invites/{emailLower}`, and a signed-in Google user WITHOUT `access/{uid}` may call exactly one exempt endpoint, `POST /v1/todo/invites/accept`. The e-mail used to find the invite comes only from the verified ID token. This is the closest existing pattern to our invites, but it is keyed by verified e-mail; Telegram users have no verified e-mail (gap G3).

### 2.3 Existing user and profile model

- Identity: Firebase Auth UID. Authorization: `access/{uid}`. `email` is required (`validAccess`: `a.email is string`) and is "for the owner's verification, authorization is bound to UID".
- There is no generic profile document. Per-app profile-like data lives in app membership (`todo` members: `displayName`, `childId`, `gender`; tree members: `personId`).
- A user account and a person record in an app are explicitly separate entities.

### 2.4 Domains and hosting precedent (asia-todo)

- Tool site: own Firebase project on Spark (`asia-todo`), Hosting site, `*.web.app` control address, `todo.vynogradskyi.com` CNAME at GoDaddy. Domain added to platform Authentication > Authorized domains (`npm run todo:domains`).
- Client config: `VITE_FIREBASE_*` of the platform project and `VITE_API_BASE_URL`, kept out of Git (`.env.local`, CI repo variables).
- CI: `.github/workflows/firebase-hosting.yml` with a service account `roles/firebasehosting.admin`, key in GitHub secret `FIREBASE_SERVICE_ACCOUNT`. Since 11 Dec 2026 `asia-todo` runs it **manually** (`workflow_dispatch`, `gh workflow run`) because of GitHub Actions minutes cost; tests run locally and in a pre-push hook. This conflicts with the brief "push to `main` = CI = deploy"; see question PP-5.
- CSP is released in report-only mode first; `connect-src` includes `https://*.run.app` until narrowed to the `platform-api` host.

## 3. How a new app plugs in (platform checklist, adapted)

Source: `asia-todo/.kit/rules/platform.md` and `platform/docs/integration.md`.

In the **futsal repo** (this one): own Spark Firebase project and Hosting site, `.firebaserc`/`firebase.json` with security headers, CI service account, subdomain CNAME, static guest page (board works with no Firebase before login, which matches M4/A1), a pinned copy of the Firebase SDK (`web/vendor`, no CDN) loaded on demand, adapter around the shared client (`platform/src/client.ts`, `policy.ts` are meant to be imported or copied as a build input, not re-implemented).

In the **`platform` repo** (separate tasks there, owner-approved, tested on emulators first):
1. New `appId: 'futsal'` in `APP_IDS`, `knownApp()`, `validAccess()` (`hasOnly([...])`), Storage Rules.
2. Rules for `apps/futsal/...` and Storage, with emulator tests (`demo-platform`, synthetic users).
3. Authorized domain, bucket CORS (if Storage is used), API routes `/v1/futsal/*` with their own flag (`FUTSAL_API_ENABLED`), CORS origin list and rate limits.
4. Role assignments by administrative command, never by browser.
5. Release: manual, from `platform`, Rules first (with backup), API revision with the flag off, then the site, then flag on.

## 4. Gaps for the futsal app

| ID | Need | Platform today | Gap | Where the fix lives |
|---|---|---|---|---|
| G1 | Telegram login (D1) | Google and e-mail/password only. `identityAllowed()` requires `emailVerified` and provider in `APP_PROVIDERS` | Need a login endpoint, custom-token minting, a new identity branch in Rules, API verifier and client | `platform` (+ UI in futsal repo) |
| G2 | New app id | `APP_IDS = ['familyTree','todo']`, `validAccess` hardcodes both | Add `futsal` in code, Firestore and Storage Rules (three places that must change together; the file comments say so) | `platform` |
| G3 | `access/{uid}` requires `email: string` | Telegram has no verified e-mail | Allow empty or absent e-mail for Telegram UIDs, or store `''`. `validAccess` checks `a.email is string`, so `''` passes with no schema change; cleaner is an explicit optional `telegramId` field | `platform` |
| G4 | Teams with per-team data isolation | No tenant concept | `apps/futsal/teams/{teamId}/members/{uid}` and Rules that check it | `platform` |
| G5 | Reusable per-team player invite | `todo` invites keyed by verified e-mail | New invite keyed by a secret token, accepted by a Telegram user who may have no `access/{uid}` yet | `platform` |
| G6 | ~~Public tactic link for guests~~ | Closed by the owner: no guest access, no public gallery | None. The platform's deny-unauthenticated default already fits | n/a |
| G7 | GIF export | No equivalent | Client-side; no platform work in MVP (section 8) | futsal repo |
| G8 | CORS origins | Each API prefix has a hard-coded origin list (`TODO_ORIGINS`, `FAMILY_TREE_ORIGINS`) | Add a futsal list; note `app.ts` has per-prefix CORS and a 405 write guard that must be extended for the new prefix | `platform` |
| G9 | Custom-token signing permission | Not used today | Cloud Run service account must be able to sign tokens (IAM) | cloud config, **[owner]** |
| G10 | Bot token secret | No Telegram code or secret exists (grep for "Telegram" in code and docs found nothing) | Secret storage and rotation | cloud config, **[owner]** |
| G11 | First Admin bootstrap and Admin/Team admin screens | `npm run access` requires an existing Auth user with a verified Google provider, so it cannot grant a Telegram UID | New owner-only CLI `futsal:admin grant` (6.6); Admin screens are API-backed UI in the futsal repo | `platform` |
| G12 | Profile (name, photo) (D4) | None | `apps/futsal/profiles/{uid}` | `platform` |

## 5. Telegram login (G1, G9, G10)

### 5.1 Recommended flow

1. The UI shows the Telegram login. Minimal default: the widget. The deep-link flow below is a fallback to build only if the real-device spike fails in the Telegram webview; both feed the same verifier:
   - Telegram Login Widget or its redirect form (payload: `id`, `first_name`, `last_name?`, `username?`, `photo_url?`, `auth_date`, `hash`).
   - Bot deep-link flow (fallback for webviews that block the widget): the UI asks the API for a one-time nonce, opens `https://t.me/<bot>?start=<nonce>`, the bot webhook (also in `platform-api`) confirms the nonce with the Telegram user ID from the message, and the page polls and receives the custom token. This also gives us the user's chat with the bot, which enables "send GIF to my Telegram" (section 8).
   - Telegram also offers an OpenID Connect login for websites; not verified here, only worth checking if the widget spike fails.
2. The UI posts the payload to `POST /v1/futsal/auth/telegram` on `platform-api` (Cloud Run, not a browser-side check).
3. The endpoint verifies, in this order and rejecting with one generic error: required fields present and no duplicates; build `data_check_string` = all fields except `hash`, sorted by key, `key=value` joined by `\n`; `secret_key = SHA-256(bot_token)`; `HMAC-SHA-256(secret_key, data_check_string)` hex compared in constant time; `auth_date` is not older than 5 minutes (injectable clock, QA T-series) and not in the future beyond a small skew.
4. Authorization check: the API looks up the server-only map `apps/futsal/telegramIndex/{telegramId}` to a UID. A token is minted only if that UID exists and its `access/{uid}` is enabled (returning users, the bootstrap Admin), or the request carries a currently valid single-use invitation (then the API creates the UID, the map entry and `access/{uid}` with `apps.futsal: 'viewer'`, see 6.6). **Anyone else gets HTTP 403 with the code `invitation_required`** (PM D2 message: "ask a team admin for an invitation"); no Auth user, no access record, no profile and no map entry is created, so strangers cannot create accounts or consume quota. An invalid, expired, used or revoked invitation gets the same neutral refusal as on the join page (`invitation_unavailable`, 6.6). Roles are never put in the token.
5. Mint with Admin SDK `createCustomToken(uid, {futsal: true})`. The UID is opaque (`u_` + 20 random characters), created once per Telegram ID and stored in `telegramIndex/{telegramId}` (server-only, closed to clients). Reason: the numeric Telegram ID must never be visible to members or the Admin (PM privacy rule, QA QN5), and UIDs appear in member lists and in `authorUid` fields; a `tg:<id>` UID would expose the ID in every such document. The `u_` prefix and the `futsal` claim namespace these accounts away from Google UIDs. Never use the username as a key (it changes). Cost: one extra read at login. **This replaces the earlier `tg:<numeric id>` UID idea; flagged for owner/PM confirmation (section 13.4, item 12).**
6. The UI calls `signInWithCustomToken` and then loads state. Custom-token sessions have `firebase.sign_in_provider == 'custom'`.
7. Profile data (`first_name`, `username`, `photo_url`) are stored server-side in `apps/futsal/profiles/{uid}` (closed to clients; only the display name and picture reach the member list) from the verified payload, never from a client-supplied field after login.

### 5.2 Required platform changes

- Futsal rules never use the generic `allowed()` helper or the `globalRole: admin` shortcut (6.1); they use `futsalGate()` and membership checks.
- `policy.ts`: `APP_IDS` gets `futsal`; `APP_PROVIDERS.futsal = ['custom']` and `identityAllowed` extended: for `futsal`, provider `custom` AND claim `futsal == true` AND `uid` matches `^u_[a-z0-9]{20}$` (no e-mail requirement). Mirror exactly in `firestore.rules` as a new function, for example `telegramUser()` (`request.auth.token.firebase.sign_in_provider == 'custom' && request.auth.token.futsal == true && request.auth.uid.matches('u_[a-z0-9]{20}')`), and in `storage.rules`. The comments in `policy.ts` already require all three to change together; add one test per place.
- Keep `futsal` closed to Google/password and keep `familyTree`/`todo` closed to `custom`, so a Telegram account can never reach family data even if someone sets a role by mistake. Add negative Rules tests.
- `firebaseTokenVerifier`: `email_verified` stays false for custom tokens; the futsal path must branch on provider instead of `emailVerified`. The ACL cache (30 s) and `checkRevoked=false` behavior carry over; revocation of access is by `access/{uid}.enabled=false` (within about 30 s), which satisfies the OQ-1 default of 1 hour.
- **Revocation latency (QA C-28), two numbers, both tested:** removing a member or a Team admin from a team takes effect in Rules on the next request and must reach open screens within **5 seconds** (the client listens to its own `members/{uid}` document and drops every team listener and cached team data on a permission error or `revokedAt`; test N9 with an open listener, QA QN8). Disabling an account (`access/{uid}.enabled = false`) takes effect in Rules on the next request and in the API within **30 seconds** (the ACL cache `ACCESS_CACHE_MS`); test N11. The 5 s figure is a design target for the client and has not been measured on the emulator.
- Custom claims must not use reserved names. Do not put roles in claims; keep authorization in Firestore (reasons and comparison in 6.2). The token carries only `{futsal: true}`; the UID stays the same opaque value whatever roles the person holds, so adding, changing or removing a role never requires a new UID or a re-mint.
- `createCustomToken` signs through IAM `signBlob` when running on Cloud Run without a key file. The `platform-api` service account likely needs `roles/iam.serviceAccountTokenCreator` on itself. Not verified. This is an IAM change: **[owner]**. Do not create or download a service account key.

### 5.3 Secrets (G10)

- The bot token is a secret: Cloud Run secret reference from Google Secret Manager (`--set-secrets`), never in Git, env files, Markdown or logs. Platform docs today mention plain environment variables (flags, bucket name); no secret mechanism is documented there, so devops must confirm that Secret Manager is enabled and its cost (small for a handful of secrets, but it is a new billed service on Blaze) **[owner]**.
- Two bots: production and staging, each with its own token and its own domain (BotFather `/setdomain` allows one domain per bot; QA OQ-13 already asks for a staging bot and four throwaway accounts).
- Rotation: BotFather can revoke a token; the app must tolerate a new Secret Manager version without a code change (read at start, restart on rotation).
- Tests never use a real token: unit tests use a synthetic bot token and the emulator suite (QA section 7.4). The verifier must accept an injectable clock and token.
- **Environments and test bots (owner approved a separate test bot and test accounts per environment; nothing has been created and nothing will be until PP-1 is granted):**

| Environment | Backend | Telegram bot and token | Accounts | Purpose |
|---|---|---|---|---|
| Local and CI | Firebase Emulator Suite, `demo-platform`, no cloud credentials | none: the verifier takes an injected synthetic bot token and clock; tests compute valid and invalid payload hashes themselves (QA T1 to T16) | synthetic Telegram IDs | all automated tests: Rules, API, isolation, invitations, N-tests |
| Staging (real Telegram smoke) | a place that is not production data (see below) | a separate **test bot** (own name, own token) with BotFather `/setdomain` set to the staging domain or the `web.app` address (one domain per bot) | four throwaway Telegram accounts (Admin, Team admin, two Players; QA OQ-13), never real people | real widget and webview behaviour, join by invitation, session survival |
| Production | `vynogradskyi-platform` | the production bot, its own token, production domain | real users | live |

  Rules for the setup: one Secret Manager secret per environment (for example `futsal-bot-token-staging` and `futsal-bot-token-prod`, names indicative), mounted into the matching Cloud Run revision only; the token never appears in Git, logs, env files in the repo, Markdown or test output; rotation per environment through BotFather and a new secret version. A payload signed by the test bot must be rejected by production and the reverse (test N49). The staging site must not point at the production API, and the production API must not accept the staging origin in CORS. Staging data is disposable and wiped by the owner-run procedure; test accounts are listed in `sdlc` (IDs only, no tokens).
  Where staging runs is an open item inside PP-1: (a) a second Firebase project (new billing, cleanest isolation, owner approval), or (b) a no-traffic tagged Cloud Run revision of the production API with the staging bot token and a flag, writing only to an obviously separate test team in the production database (cheaper, but test data lives in production and must be cleaned). Recommendation: emulators for everything automated and (b) only for the short real-Telegram smoke, with a written clean-up step, unless the owner prefers (a).
- The bot webhook (deep-link flow only) must verify Telegram's secret-token header; the webhook URL is a public Cloud Run route and needs its own rate limit.

### 5.4 Risks specific to Telegram (extends R2, R10, R11)

- Replay: a captured valid payload can be replayed within the freshness window. Mitigation: short window (5 min) plus optional single-use record (`hash` stored in a TTL collection) if the owner wants it; cost is one Firestore write per login, negligible.
- The widget and the Telegram in-app browser (webview) are known to be awkward (popups, back-button, swipe-to-close). Hence the deep-link alternative, and the need for D5/E6a (guest board survives login). `browserSessionPersistence` in the platform client keeps the session per tab; for a PWA-like Telegram webview, decide whether `local` persistence is acceptable (it changes the platform client's behavior, so it must be a per-app option, not a platform-wide change).
- Telegram IDs are stable, usernames are not; display only.
- A user who deletes their Telegram account or whose ID is reused: IDs are not reused by Telegram. Account deletion (H5) is manual in MVP.

## 6. Access model: three levels (owner decision, supersedes the earlier owner/coach/player draft)

Decided by the owner and replacing: roles owner/coach/player, the reusable team link, the implicit personal team per user, any public gallery or public link, and any guest access to stored data. Aligned with docs/01 (PM) decisions 9 to 21 on 21 Dec 2026: invitations are single-use, 7 days, revocable, one per person (OQ-R3).

| Level | Scope | Can | Cannot |
|---|---|---|---|
| **Admin** | Platform level (whole futsal app) | Create, rename and hard-delete teams; appoint Team admins by one-time invitation links (several per team); read team names and member lists (display name, role) | Read or write any team's tactics, drafts or comments, nor any count derived from them; read the roster, squads, stickers or invitations. Nothing but team names and member lists |
| **Team admin** | One or more assigned teams; a team may have several | Everything a Player can in that team, plus: create single-use player invitation links, see and revoke the team's pending invitations, remove players, manage the roster, squads and stickers, delete any comment in that team | Touch any other team; create teams; appoint Team admins; read others' drafts; delete others' tactics |
| **Player** | One or more teams (cap 5 per user, PM default) | Create and record tactics, keep private drafts, share a tactic with the team, read the team's shared tactics, comment inside that team, delete own comments | Anything outside that team; invite, add or remove members |

Multiple roles: roles are independent facts, so one person can be Admin and Team admin, or Team admin of team A and Player in team B. Being Admin never grants access to tactics, drafts or comments by itself; a person who is also Team admin or Player of a team reads that team's data **only through that membership**. Because an Admin can assign Team admins, an Admin could assign themselves to a team and then read it. This is accepted by the owner (bounded: the Admin must already be a Player of that team; visible in the team's Team admin list; audited, section 6.6).

Guest access: there is no read access to any stored data without login. The local guest board (no backend, PM D5/E6a) is a separate matter; this assessment assumes it stays.

PM document status: the PM document already carries the three-level model, single-use invitations and the Admin scope. Remaining PM wording that still differs from this document is listed in section 13 (items 15 to 17).

### 6.1 How roles map onto the platform's `access/{uid}` (viewer/editor)

The platform ACL has one coarse role per app (`viewer`/`editor`) and a separate `globalRole: user|admin`, where `admin` means editor of every known app. Three levels do not fit that, so the mapping is:

| Fact | Where it lives | Value |
|---|---|---|
| "This Telegram user may use the futsal app at all" (gate, immediate kill switch) | `access/{uid}` (opaque UID) | `enabled: true`, `apps.futsal: 'viewer'`, `globalRole: 'user'`, `email: ''` (no Telegram ID here; the ID lives only in the closed `telegramIndex`) |
| Admin | same document | `apps.futsal: 'editor'` (the CLI `npm run access grant` already knows `editor`) |
| Team admin or Player of team T | `apps/futsal/teams/{T}/members/{uid}` | `role: 'teamAdmin'` or `'player'`, `revokedAt: null` |

Rules for the mapping, each needing a test:
- `apps.futsal: 'editor'` means Admin **only for the futsal management functions**. No data rule for tactics, comments, members or invites may call the generic `allowed('futsal', ...)`, because that function treats `editor` and `globalRole: admin` as write power. Data rules call only a new `futsalGate()` (enabled and `apps.futsal` present) plus the membership check.
- `globalRole: 'admin'` on a Telegram UID is ignored by every futsal rule (no shortcut). It gives no futsal Admin and no futsal data access.
- Cross-app isolation: futsal (`u_`) accounts stay rejected by `familyTree` and `todo` rules (they require provider `google.com`/`password`); Google accounts are rejected by futsal rules (provider `custom`, claim `futsal` and a `u_` UID required).

### 6.2 Roles in custom claims or in Firestore? Decision: Firestore only

Recommendation: **do not put roles in custom claims.** The custom token carries only `{telegram: true}`.

| | Custom claims | Firestore membership docs (recommended) |
|---|---|---|
| Revocation | Stale until the ID token refreshes (up to an hour) or revoked tokens are checked on every request (the platform API deliberately uses `checkRevoked=false`) | Immediate: Rules read the document on every request; the API ACL cache is 30 s |
| Several teams and roles | Claim size limit (1000 bytes) and one claim set per user; every membership change requires re-minting | One document per team membership, unlimited |
| Matches platform convention | No: the platform keeps authorization out of tokens ("Firebase token is not proof of the right to a tool") | Yes, same as `access/{uid}`, todo `members` and tree `members` |
| Cost | Free in Rules | One extra billed read per request for the membership doc (ACL doc is already read) |

How multiple roles are stored: the ACL document holds the Admin fact, each team membership document holds a Team admin or Player fact. Several teams per user (owner decision): one membership document per team, each with its own role, so the same user can be Team admin of A, Player in B and Admin on the ACL. The PM cap (belong to at most 5 teams) is enforced by the API at join and assignment time. A "my roles" view is one read of `apps/futsal/users/{uid}` (server-written mirror: `{teamIds: string[], isAdmin: bool}`, display only; Rules never trust it for authorization).

### 6.3 Team and data layout (all under `apps/futsal/`)

```
telegramIndex/{telegramId}                   telegram numeric id -> opaque uid (server-only; the only place the ID is stored besides profiles)
users/{uid}                                  mirror for the UI: teamIds[], isAdmin (server-written, own read only)
profiles/{uid}                               Telegram display name, picture URL, numeric id (server-only, closed)
teams/{teamId}                               name, status, teamAdmins[] summary (uid, displayName), memberCount; readable by Admin and by members
teams/{teamId}/members/{uid}                 role, displayName, picture, joinedAt, revokedAt         (members and Admin: read; no client writes)
teams/{teamId}/tactics/{tacticId}            tactic with embedded steps                              (members only; NOT Admin)
teams/{teamId}/tactics/{tacticId}/comments/{commentId}                                              (members only; NOT Admin)
teams/{teamId}/roster/{playerId}             roster player record, may have no login; photo (7a)   (members read, Team admin writes; NOT Admin)
teams/{teamId}/squads/{squadId}              4-player squads (7a)                                    (same)
teams/{teamId}/stickers/{stickerId}          opposing-side stickers (7a)                             (same)
teams/{teamId}/invites/{inviteId}            single-use invitation: tokenHash, role, expiry, used, revoked  (no client access; API lists them)
inviteIndex/{tokenHash}                      {teamId, inviteId} (no client access; O(1) lookup)
audit/{auto}                                 closed: role grants and removals, invitations, team create/delete (no client access)
```
No analytics collection exists in MVP (PM H4: analytics is v1); a rules test keeps `apps/futsal/analytics` and any unlisted path denied (N46). Presets are built into the client (A8) and need no collection; custom team presets (A20, v1) would be a later team subcollection.

The Admin reads `teams/{teamId}` and `teams/{teamId}/members/*`, and nothing else below the team: not `tactics`, not `comments`, not `invites`. Member documents therefore must hold only name, role and dates (no Telegram ID, no counts or other facts derived from tactics, drafts or comments). Admin sees the Telegram display name, not the numeric ID, unless the owner later decides otherwise.

### 6.4 Firestore Rules sketch (illustrative; to be implemented with emulator tests)

```
function tg() { return request.auth != null
  && request.auth.token.firebase.sign_in_provider == 'custom'
  && request.auth.token.futsal == true
  && request.auth.uid.matches('u_[a-z0-9]{20}'); }
function acl() { return get(/databases/$(database)/documents/access/$(request.auth.uid)).data; }
function gate() { return tg() && validAccess(acl()) && acl().enabled && ('futsal' in acl().apps); }   // NOT globalRole
function isAdmin() { return gate() && acl().apps.futsal == 'editor'; }
function isTeamAdmin(teamId) { return isMember(teamId) && mem(teamId).data.role == 'teamAdmin'; }
function mem(teamId) { return get(/databases/$(database)/documents/apps/futsal/teams/$(teamId)/members/$(request.auth.uid)); }
function isMember(teamId) { return gate() && exists(/databases/$(database)/documents/apps/futsal/teams/$(teamId)/members/$(request.auth.uid))
  && mem(teamId).data.revokedAt == null; }

match /apps/futsal/teams/{teamId} {
  allow get, list: if isAdmin() || (gate() && isMember(teamId));   // metadata only; list needs a query filter
  allow write: if false;                                           // API only (Admin: create/delete; Team admin: nothing here)
}
// Admin may read member lists (owner decision 21 Dec) but is NOT in the tactics, comments or invites rules below.
match /apps/futsal/teams/{teamId}/members/{uid} { allow get, list: if isAdmin() || isMember(teamId); allow write: if false; }
match /apps/futsal/teams/{teamId}/tactics/{id} {
  allow get, list: if isMember(teamId)
    && (resource.data.visibility == 'team' || resource.data.authorUid == request.auth.uid);   // drafts private, even from the Team admin
  allow create: if isMember(teamId) && request.resource.data.authorUid == request.auth.uid
    && request.resource.data.visibility in ['private', 'team'] && validTactic(request.resource.data);
  allow update: if isMember(teamId) && resource.data.authorUid == request.auth.uid
    && request.resource.data.authorUid == resource.data.authorUid && validTactic(request.resource.data);
  // PM decision 20 / OQ-D4: the author deletes his own; a Team admin of THIS team may delete (never edit) a tactic whose author is a FORMER member.
  // A former member's tactics have authorUid == null (set when he leaves or is removed, 6.6 item 7), so the rule needs no lookup of the author's membership.
  allow delete: if isMember(teamId) && (resource.data.authorUid == request.auth.uid
    || (resource.data.authorUid == null && isTeamAdmin(teamId)));
}
match /apps/futsal/teams/{teamId}/tactics/{id}/comments/{c} {
  allow get, list: if isMember(teamId) && get(.../tactics/$(id)).data.visibility == 'team';
  allow create: if isMember(teamId) && request.resource.data.authorUid == request.auth.uid && validComment(request.resource.data);
  // PM decision 21: the comment's author and any Team admin of THIS team; not the tactic's author, never the Admin
  allow delete: if isMember(teamId) && (resource.data.authorUid == request.auth.uid || isTeamAdmin(teamId));
  allow update: if false;
}
match /apps/futsal/teams/{teamId}/invites/{i} { allow read, write: if false; }
match /apps/futsal/inviteIndex/{h}             { allow read, write: if false; }
match /apps/futsal/users/{uid}                 { allow get: if tg() && request.auth.uid == uid; allow list, write: if false; }
match /apps/futsal/telegramIndex/{id}          { allow read, write: if false; }
match /apps/futsal/profiles/{uid}              { allow read, write: if false; }   // shown through members docs
match /apps/futsal/audit/{a}                   { allow read, write: if false; }
// everything else keeps the platform default: match /{document=**} deny
```

Team admin scoped writes: all membership and invite changes are **API-only** (Admin SDK, one transaction). The API re-reads `access/{uid}` and `members/{uid}` of the **caller for the path's teamId** and refuses if the caller is not `teamAdmin` of exactly that team (404, not 403, so team IDs are not discoverable). There is no client path that lets a Team admin write outside their team, because Rules grant them no extra write, and no endpoint takes a team ID from the body that differs from the path.

Tactic and comment writes by Players are shown as direct client writes (above). If the owner chooses API-only writes (open gate PP-3, section 13.1), replace the create/update/delete rules with `false` and add the same checks to the API. Either way the member check, author check and visibility rule are the same.

Moderation (decided, PM decisions 21 and 20): a Team admin may delete any comment in his team and may delete (never edit) a tactic whose author is a FORMER member; he may NOT delete or edit the tactics of active members; nobody deletes a comment across teams; the Admin never does. Test N41.

### 6.5 Storage Rules sketch

MVP uses no Storage when faces and stickers are stored inline (7a.2); the Storage rules for the alternative are in 7a.2. For later GIFs or images, add under `storage.rules`:

```
match /apps/futsal/teams/{teamId}/gifs/{tacticId}/{file} {
  allow get: if tgGate() && firestore.exists(.../teams/$(teamId)/members/$(request.auth.uid))
              && firestore.get(.../teams/$(teamId)/members/$(request.auth.uid)).data.revokedAt == null;
  allow create: if <same member check> && request.resource.size < 8 * 1024 * 1024
              && request.resource.contentType == 'image/gif' && resource == null;   // no overwrite
  allow update, delete, list: if false;     // API deletes; no client list; no download tokens
}
```

Admin is not in these rules either (no access to team objects). The team delete removes this prefix. No public URLs, no download tokens (platform convention). A cross-service Storage to Firestore permission is required for `firestore.get` and has to be confirmed in the real project, as `docs/deploy.md` already says for other tools.

### 6.6 Invitations (single-use, 7 days, revocable) and how roles are granted

Aligned with PM OQ-R3 / I3 / I4 / I12 and QA C-07, C-08. There is no reusable team link and no entry by Telegram username or ID.

**One invitation = one person, one role, one team.** Two kinds, same mechanism:
- Player invitation: created by a Team admin of that team (`POST /v1/futsal/teams/{teamId}/invitations`, role `player`).
- Team-admin invitation: created only by the Admin for a team (role `teamAdmin`). This is how the Admin appoints Team admins without knowing anyone's Telegram ID (PM I12). A Team admin cannot create a team-admin invitation; a Player cannot create any.

Flow:
1. The API generates a 128-bit random token and stores **only its SHA-256 hash**: `teams/{teamId}/invites/{id}` = `{tokenHash, role, label?, createdBy, createdAt, expiresAt (+7 days), usedBy?, usedAt?, revokedAt?}` and `inviteIndex/{tokenHash} = {teamId, inviteId}`. The link `https://<futsal-domain>/join#<token>` is returned **once** at creation (fragment: never sent to Hosting, not logged). Because only the hash is stored the link cannot be shown again; the Team admin sees pending invitations (label, created, expires, status) through the API and can revoke and recreate. `label` is an optional private note of at most 30 characters for the Team admin (for example "for the goalkeeper"); it is deleted with the invitation and is not a name field of the player.
2. The invited person opens the link. The page shows only the team name (PM I4) after a neutral validity check, then Telegram login. At login the token travels with the verification request, so a first-time user is created (opaque UID, `telegramIndex`, `access/{uid}` with `apps.futsal: 'viewer'`) only if the token is currently valid (section 5.1). The login does not consume the invitation.
3. `POST /v1/futsal/invitations/accept {token}`: one transaction: look up `inviteIndex/{sha256(token)}`; check not revoked, not expired, `usedBy` empty, team `active`; check the caller's membership cap (5 teams per user, PM default); create `members/{uid}` with the invitation's role; set `usedBy`, `usedAt`; update `users/{uid}.teamIds`; write an audit record. Two people racing on one link: exactly one wins, the other gets the neutral refusal. The same user repeating after success gets the same success with no write. A user who is already a member of that team gets a no-op and the invitation is not consumed (a Team admin is never downgraded to Player). A person removed from the team can be invited again by a new invitation; an old invitation never restores access.
4. **One neutral refusal** for used, expired, revoked, malformed, unknown and deleted-team tokens (QA C-08): same status, same body, same shape, no team name, no timing difference worth exploiting (`invitation_unavailable`). Per-account limit of 5 attempts a minute and a per-IP limit.
5. Invitation self-accept: the API refuses to let the creator of a team-admin invitation accept it (`usedBy != createdBy`), so an Admin cannot turn a link he made himself into access to a team. Only the Admin creates team-admin invitations (N39); an invitation of an existing member is a no-op and never promotes (QA N-08).

**Promotion of an existing member (separate call, PM I12, QA N-06/N-08).** `POST /v1/futsal/teams/{teamId}/members/{uid}/promote` makes an ACTIVE player of the team a Team admin; `.../demote` reverses it. Who may call:
- **The Admin only.** A Team admin cannot promote or demote (PM I12: only the Admin appoints Team admins; a Team admin appointing others would also let a Team admin create more Team admins without the platform's knowledge). A Player cannot.
- **Owner decision (21 Dec): an Admin who is also a Player of the team MAY promote himself.** This bypasses Admin blindness by design and is accepted. It is bounded: the target must already be an active member of that team (so the Admin first needed a Team admin's player invitation), the promotion appears at once in the team's Team admin list that every member can read, and nothing else widens (his own private drafts stay his; other members' drafts stay private to their authors even from Team admins). QA's default of refusing self-promotion (AC-S055-9) is overridden and must be flipped to "allowed and audited".
- Refused: target not an active member of that team (never promotes a former or removed member, or a non-member), target already a Team admin (no-op), demoting the last Team admin (C-27), a team in `deleting`.
- **Audit (minimal, proposal):** one closed record per promote or demote in `apps/futsal/audit/{auto}` written in the same transaction: `{op: 'promote'|'demote', teamId, targetUid, byUid, selfPromotion: boolean, at}`; no names, no content. The Admin and members cannot read the audit (closed collection, read by the owner through the console or CLI); the team-visible trace is the Team admin list. The same minimal audit already covers invitation create, accept and revoke, member removal and team delete.
6. Revoke: `DELETE .../invitations/{id}` by the creating team's admin (or the Admin for team-admin invitations) sets `revokedAt` and removes the index entry.
7. Remove a player: `DELETE /v1/futsal/teams/{teamId}/members/{uid}` by a Team admin of that team: sets `revokedAt`, erases the member's displayName and picture (tombstone), deletes his private drafts, removes the link to his roster entry (J10a), and in resumable batches sets `authorUid` to `null` on his shared tactics and comments so they show "Former member" (PM OQ-D1) and, with the UID gone, carry no residue and cannot become his again if he rejoins; rules cut access at once (membership revoked first, then the anonymising pass, which costs about one write per shared tactic or comment he wrote). Leaving a team is the same operation by the member.

**Roles and removal rules.** A team may have several Team admins. The API refuses to remove or demote the last Team admin of a team, for everyone including the Admin (QA C-27; the Admin who wants an empty team deletes it). A user may hold roles in several teams, up to 5 teams (PM default OQ-T4); the cap is checked at accept time.

**Admin creates and hard-deletes teams.** `POST/PATCH/DELETE /v1/futsal/teams` (Admin only, API-only). Owner decision: deleting a team **hard-deletes** its tactics, comments, memberships, invites and any Storage objects; there is no archive and no restore. Because the Admin cannot read tactics, the UI must show the member count and require typing the team name; the delete is audited (who, when, team ID, counts, never content). Quotas (teams, members per team) are owner-set.

Delete cascade (design):
1. The API marks `teams/{teamId}.status = 'deleting'` first (one write). Rules treat `deleting` as closed: every member read and write fails immediately, so no new data can appear during cleanup. The invite and `inviteIndex` entry are deleted in the same step.
2. A server-side recursive delete removes `tactics/*` (and their `comments/*`), then `members/*`, in batches of at most 500 writes (Admin SDK `recursiveDelete` or an explicit batched loop; both run in `platform-api` on Cloud Run with a request timeout and no client involvement). A Cloud Function is not needed and would add a new deployable the platform does not have (`firebase.json` has no Functions on purpose).
3. `roster/*`, `squads/*` and `stickers/*` are deleted in the same batches. Storage objects under `apps/futsal/teams/{teamId}/` (only in the Storage alternative of 7a.2; none in the recommended inline form) are deleted by prefix. The 7-day bucket soft-delete retention applies to them (7a.5).
4. The `users/{uid}.teamIds` mirror is updated for every member, then the team document is deleted last, and a final audit record is written.
Failure and retry: the delete is **idempotent and resumable** because the team stays in `deleting` until everything is gone; the same `DELETE` repeated by the Admin finishes the job (the platform's story delete already works this way: 503, repeat to finish). A crash mid-way leaves a closed, half-empty team, never an open one. Risks: a very large team (many tactics) can exceed one request's time, so the API processes a bounded chunk per call and returns `202` with a "continue" status, or hands the loop to a Cloud Tasks job (new service, new cost, not recommended for MVP); orphaned `users` mirror entries are tolerated and cleaned by the same repeat; a soft-delete bucket policy on Storage may keep deleted objects for its retention (the platform already keeps a 7-day soft-delete retention on the bucket), so "hard" delete of Storage objects is subject to that policy unless the owner changes it. Cost: roughly one billed delete per document plus one read per document listed; a team of 200 tactics with 1000 comments is about a thousand operations, negligible. No backup exists after a delete, so the owner confirms this irreversibility (decided, PM OQ-R5).

**Bootstrap of the first Admin (development: manual, revisit before production).** Owner decision: during development the first Admin is added by hand. Nothing is automated and no real data or credentials are touched by this document. Two acceptable manual forms, in order of preference:
1. Firebase **emulator** (and a staging project, if one is created): create two documents in the Emulator UI or by a one-off local script against `demo-platform`: `apps/futsal/telegramIndex/<synthetic telegram id>` = `{uid: 'u_<20 random lowercase letters or digits>'}` and `access/u_<same>` = `{enabled: true, globalRole: 'user', email: '', apps: {futsal: 'editor'}}`. Use a synthetic ID in tests.
2. Production Firestore (only when the owner decides): the owner creates the same two documents (`telegramIndex/<own numeric Telegram id>` and `access/<chosen u_ uid>`, uid made with any random generator) in the Firebase Console while signed in as project owner, exactly as `docs/access.md` describes for the first administrator (the Console bypasses client Rules). The numeric ID is the owner's own Telegram ID; no secret is involved. Read the documents back and record only the fact in `sdlc/history.md`, not the ID.
Note to revisit before production: replace the manual write with the owner-only CLI `futsal:admin grant --telegram-id <id> [--apply]` (creates the two documents, dry run by default, existing Firebase CLI session, no key files, refuses to remove the last active Admin, writes an audit entry), because the current `npm run access` accepts only existing Google users. Also decide then how further Admins are added (the owner said Admin adds Team admins, not Admins; today only the CLI or Console can). Rejected: an environment list of bootstrap IDs (permanent code path) and "first login becomes Admin" (race and takeover). Verification once done with the owner's real account: Admin can create a team and read its member list, and cannot read its tactics.

### 6.7 Negative test cases (mandatory; Firestore/Storage Rules on emulators in `platform`, API tests, plus UI-level checks)

Isolation and Admin separation
- N1 Admin (`apps.futsal: editor`, not a member) reads `teams/T/tactics/*` (including drafts and shared), `.../comments/*`, invite docs and Storage objects: all denied; list queries on them denied; collection-group queries denied.
- N2 Admin writes (create/update/delete) tactics, comments, members, invites by client: denied. Admin reads `teams/T` metadata and `teams/T/members/*`: allowed (positive test).
- N3 Admin who is also Player of T reads T: allowed; reads T2 (not a member): denied.
- N4 Telegram account with `globalRole: 'admin'` but no futsal Admin role: no futsal Admin power, no data access.
- N5 Player of A reads/writes B, guesses B's `teamId`, `tacticId`: denied. Player of A cannot list teams other than their own.
- N6 Team admin of A: adds or removes a member of B, creates, lists or revokes B's invitations: refused (404); body `teamId` different from the path ignored or refused.
- N7 Team admin of A reads a teammate's `private` draft: denied. Player reads a draft by direct get and by query without the filter: denied.
- N8 Player creates a tactic with `authorUid` of another user; changes `authorUid` or `createdAt` on update; changes visibility of someone else's tactic: denied. Player deletes someone else's tactic: denied. A Team admin cannot delete or edit the tactic of an ACTIVE member (including one who is also a Team admin of another team), cannot edit a former member's tactic, and cannot delete a tactic of another team; **a Team admin of the same team CAN delete (not edit) a tactic whose author is a former member** (`authorUid == null`), after which the shared link shows the neutral "not available" page (comments: N41; former members: N44).
- N9 Revoked member (`revokedAt` set): every read/write denied on the next request, an open listener or screen is cleared within 5 seconds (QA C-28, QN8); an invitation link does not restore them (a new invitation creates a new membership).
- N10 Team in `deleting` state: all member reads and writes denied while the Admin can still read its metadata and members; a repeated DELETE finishes; after completion nothing remains under the team path (tactics, comments, members, invites, inviteIndex, Storage prefix).
- N11 Disabled `access/{uid}` (`enabled: false`): Rules deny on the next request and the API within 30 seconds (cache), including teams where the user is Team admin (QA TG-14).
- N12 Player or Team admin tries to grant roles (write `members`, `access`, `users`, `teams`): denied. A client write to `access/{uid}` is denied for everyone, Admin included.
- N13 Cannot remove the last Team admin of a team (several are allowed; two Team admins can coexist and both manage the team); cannot remove the last Admin through the app.
- N13b A user with memberships in several teams: roles are independent (Team admin in A does not act as Team admin in B); removal from A leaves B intact; joining a sixth team is refused (PM cap).
- N13c Admin who is also Team admin of A reads A's tactics but not B's.

Identity and cross-app
- N14 Google-signed or password account on futsal paths: denied. A futsal custom token on `familyTree`/`todo` Firestore and Storage paths and API: denied (provider `custom`).
- N15 A custom token with a UID not matching `u_[a-z0-9]{20}`, or without the `futsal` claim: denied. Unauthenticated: denied everywhere, no guest read of any stored data.
- N16 `futsal` appId unknown to the old rules (before release) fails closed.

Invitations (single-use, 7 days, revocable; rewritten from the reusable-link version, same numbers)
- N17 Invalid, malformed, unknown, used, expired, revoked, and deleted-team tokens: the join and the accept endpoint answer identically (`invitation_unavailable`: same status, body and shape; no team name; per-account and per-IP rate limit); the token is found by hash lookup only.
- N18 Replayed accept by the same user: same success, no duplicate, no write. Accept by a user who is already a member (including a Team admin using a player invitation): no-op, no downgrade, invitation not consumed.
- N19 A user without `access/{uid}` cannot call any endpoint except login-with-invitation and accept; every other endpoint answers 403. Login without an invitation: see N38.
- N20 The invitation token never appears in logs, Hosting access logs, API answers other than creation, the audit log or Firestore (only its hash does).

Telegram verification (QA T1-T16): wrong hash, missing hash, tampered field, extra or duplicated field, old `auth_date`, future `auth_date`, wrong bot token, replay inside the window, non-numeric ID, ID of 0 or negative, huge ID.

Added in the alignment round (21 Dec 2026); numbers continue after N34 so earlier references (including QA's mapping in docs/03 section 6.3) stay valid. The earlier N1 to N34 were checked for consistency and are NOT renumbered: N17 to N20 are rewritten in place, N13b/N13c stay, N24 and N30 apply to the Storage alternative only, N26 and N27 use the corrected counts below.
- N35 Single-use race: two users open the same invitation at once; exactly one becomes a member, the other gets the neutral refusal; the invitation records one `usedBy`.
- N36 Expiry boundary: accepted just before 7 days, refused just after; accept racing a revoke ends in exactly one of the two outcomes; revoked or expired invitations never create a membership.
- N37 Neutral page equality: responses for used, expired, revoked, malformed, unknown and deleted-team tokens are byte-equal in status, body and headers, with no team name; response times within a fixed tolerance.
- N38 Login without an invitation: HTTP 403 with code `invitation_required`; **no** Auth user, `telegramIndex`, `access`, `profiles` or `users` document is created; a repeated attempt creates nothing; login with a bad invitation gets `invitation_unavailable` and creates nothing; a returning member or a former member with an existing `access/{uid}` can log in (a former member sees the no-team state).
- N39 Invitation creation: Team admin of A cannot create invitations for B; a Team admin cannot create a `teamAdmin` invitation; a Player cannot create any; only the Admin creates `teamAdmin` invitations; only the creating team's admin (or the Admin for `teamAdmin` ones) can list and revoke them; the Admin cannot list player invitations.
- N40 Cap of 5 teams: accepting an invitation into a sixth team is refused without consuming the invitation; removal from one team frees a slot.
- N41 Comment delete matrix: the comment's author yes; any Team admin of that team yes; a Team admin of another team no; another Player no; the tactic's author (who is not the comment author) no; the Admin no; a revoked member no. The tactic rule is in N8: a Team admin deletes only a former member's tactic, never edits one.
- N42 Tactic scan: no stored tactic contains a name, image bytes, Telegram ID or numeric ID, theme or piece style; pieces hold only `rosterId` or `stickerId` and a shirt number; after a roster player is removed no field in any tactic identifies him beyond a dangling random id and the number.
- N43 ID leak scan: no document or API answer readable by a member or by the Admin (members, tactics, comments, roster, invitations, errors) contains a numeric Telegram ID, username or a `tg:`-style UID; UIDs are opaque.
- N44 Former member: after leave or removal the member document has no display name or picture, his drafts and roster link are gone, his shared tactics and comments have `authorUid == null` and show "Former member", his UID cannot read the team, and a Team admin of that team can delete (not edit) those tactics while a Team admin of another team cannot. **Rejoin (QA N-12):** if the same person later joins again by a new invitation he gets a fresh membership; the old tactics and comments stay anonymous and are NOT his again (QA default, since their `authorUid` is null; PM has not answered N-12, so this is provisional, section 13.1). The anonymising pass is idempotent and resumable: a repeated call finishes it, and an interrupted pass leaves access already cut.
- N45 Admin removes or the last-Team-admin guard: refused for the Admin as well as for Team admins.
- N46 Guests and analytics: a browser test of the guest board (move, record, play, apply a built-in preset, export a GIF) makes zero requests to any Firebase, Google API or `run.app` host (PM M4); Rules deny reads and writes of `apps/futsal/analytics` and of any unlisted path; no analytics SDK is bundled in MVP.
- N47 Presets and GIF are client-side: applying a preset and exporting a GIF produce no backend request even when signed in.
- N48 Promotion (second alignment round): the Admin promotes any active player of any team to Team admin; a Team admin and a Player cannot call promote or demote; a target who is not an active member (former, removed, never joined, other team) is refused; an Admin who is also a Player of the team can promote himself and the audit record has `selfPromotion: true`; an Admin who is not a member of the team cannot promote himself; each promote and demote writes exactly one audit record with no names or content; an invitation of an existing member never promotes (QA N-08); demoting the last Team admin is refused (N45).
- N49 Bot environments: a payload signed with the staging bot token is rejected by a production-configured verifier and the reverse; a CORS preflight from the staging origin to the production API is refused; the bot token never appears in logs or answers.
- N50 Former-member tactic delete edge cases: delete by a Team admin of the same team is allowed; the tactic then returns the neutral "not available" for everyone; the roster, squads and other tactics are untouched; a Team admin who is also the Admin deletes only through this Team admin role, not as Admin.

## 7. Data model sketch

Version everything (`schemaVersion`). Coordinates are normalized to the canonical full-court orientation. Sketch only; limits come from the PM list.

```ts
// apps/futsal/telegramIndex/{telegramId}   (server-only)
{ uid: 'u_k3j9...', createdAt: Timestamp }

// apps/futsal/users/{uid}   (server-written, own read)
{ teamIds: string[], isAdmin: boolean, updatedAt: Timestamp }

// apps/futsal/profiles/{uid}   (server-only, from the verified Telegram payload)
{ telegramId: number, displayName: string, username?: string, photoUrl?: string, lang?: string, createdAt: Timestamp }

// access/{uid}   (existing collection, existing schema; no Telegram ID)
{ enabled: true, globalRole: 'user', email: '', apps: { futsal: 'viewer' | 'editor' } }

// apps/futsal/teams/{teamId}
{ name: string, status: 'active'|'deleting', teamAdmins: Array<{uid: string, displayName: string}> /* one or more */, memberCount: number,
  createdBy: uid, createdAt: Timestamp, schemaVersion: 1 }       // no counts derived from tactics or comments

// .../members/{uid}   (tombstoned on leave or removal: displayName and picture erased, role removed)
{ role: 'teamAdmin'|'player', displayName: string, picture?: string, joinedAt: Timestamp, revokedAt: Timestamp|null, addedBy: 'invitation'|'admin' }

// .../invites/{inviteId}   (no client access; one person, one role, 7 days)
{ tokenHash: string, role: 'player'|'teamAdmin', label?: string /* <=30, private note */, createdBy: uid, createdAt: Timestamp,
  expiresAt: Timestamp, usedBy?: uid, usedAt?: Timestamp, revokedAt?: Timestamp }

// .../tactics/{tacticId}
{ schemaVersion: 1, title: string /* <=60 */, courtType: 'full'|'half',
  sideColors: { s1: string, s2: string },
  pieces: Array<{ id: string, side: 1|2, kind: 'player'|'gk'|'ball',
                  number?: string /* shirt number, <=3 chars */, rosterId?: string, stickerId?: string }>,  // 11; NO name, NO image
  initial: number[],                         // ints in 1/100 m, order of pieces
  steps: Array<{ title: string /* <=80 */, description?: string /* <=500 */,
                 actions: Array<{ pieceId: string, from: [number, number], to: [number, number] }> /* 1..11, simultaneous */,
                 after: number[] }>,         // <=100 steps
  visibility: 'private'|'team',              // 'private' = draft (author only); no 'public'
  authorUid: uid | null,                     // opaque; the name is looked up in members; null = Former member (set on leave or removal)
  version: number, stepCount: number, createdAt: Timestamp, updatedAt: Timestamp }

// .../comments/{commentId}
{ authorUid: uid | null, body: string /* <=500 */, createdAt: Timestamp }        // one flat thread per tactic (PM F3)
```

Notes: steps embedded (one read per playback; at the stated limits a tactic is tens of KB, far under 1 MiB); `visibility` replaces the old public concept; the author name is NOT stored in the tactic or comment; the Telegram ID is never copied into the team-visible documents (members see display names only, per PM privacy); needed indexes (to add in `platform`): `tactics (visibility, updatedAt desc)`, `tactics (authorUid, updatedAt desc)`, later `tactics (tags array-contains, updatedAt desc)`. Drafts and "shared" are listed with two queries (`visibility == 'team'` and `authorUid == me`) because the Rules depend on those filters.

## 7a. Rosters, squads, photos and stickers (new owner requirements)

Requirements: a Team admin creates 4-player squads from the team roster; roster players may have PHOTOS used as piece faces; the opposing side may use custom STICKERS (uploaded images). Roster players are people who may never have a login, so they are records, not users.

### 7a.1 Data model (all under `apps/futsal/teams/{teamId}/`; same visibility as other team data)

```ts
// roster/{playerId}        playerId = random id; NOT a Firebase UID; no access/{uid} is ever created for it
{ displayName: string /* <=40 */, number?: string /* <=3 */, photo?: PhotoRef,
  linkedUid?: string /* reserved, not in MVP: link to a member who later logs in */,
  createdBy: uid, createdAt: Timestamp, updatedAt: Timestamp, schemaVersion: 1 }

// squads/{squadId}          created and edited by the Team admin only
{ name: string /* <=40 */, playerIds: string[] /* 1..4 roster ids, unique; squad = 4 field players, goalkeeper separate (PM OQ-Q2) */,
  createdBy: uid, updatedAt: Timestamp, schemaVersion: 1 }

// stickers/{stickerId}      uploaded images for the opposing side
{ label: string /* <=30 */, image: ImageRef, createdBy: uid, createdAt: Timestamp, schemaVersion: 1 }

// ImageRef (both PhotoRef and sticker image), one of two forms (see 7a.2):
{ kind: 'inline', mime: 'image/webp'|'image/jpeg'|'image/png', dataUrl: string }       // recommended
{ kind: 'storage', path: string, mime: string, size: number, width: number, height: number }  // alternative
```

Tactic side: a piece in a tactic holds a **roster reference (`rosterId`) and the shirt number only**, or a `stickerId` for the opposing side (PM J5, QA C-04). **No name, no image bytes and no other personal data are copied into a tactic**, so removing a roster player leaves no residue in any tactic (N42). Consequences: deleting a player or sticker removes the face from every tactic at once (a privacy benefit); if a referenced id is missing the renderer falls back to the plain numbered disc, so old tactics and shared links never break. A tactic may reference only ids of its own team (checked on save, N31).

Limits (PM/QA table, QA 5.0): 30 roster players, 20 stickers and 12 squads per team; names 40 / 30 (sticker) / 40 (squad) characters; shirt number up to 3 characters; a squad is at most 4 field players with the goalkeeper separate (decided, OQ-Q2). Squads and roster are a convenience layer: the 11 pieces on the court still come from the PM model.

Permissions (matches the owner's levels): read by every member of the team; write (create, edit, delete) by the Team admin of that team only, including photos and stickers; **no access for the platform Admin**, because the roster holds names and photos of people who never consented to a platform-wide view and may be minors. Players without a login have no rights at all, only a record. Only the Team admin uploads stickers (decided, PM J9).

Rules sketch (extends 6.4; `isTeamAdmin(teamId)` is `isMember(teamId)` plus `mem(teamId).data.role == 'teamAdmin'`; Rules need the team to be `active`, not `deleting`):

```
match /apps/futsal/teams/{teamId}/roster/{id}   { allow get, list: if isMember(teamId);
  allow create, update: if isTeamAdmin(teamId) && validPlayer(request.resource.data);  allow delete: if isTeamAdmin(teamId); }
match /apps/futsal/teams/{teamId}/squads/{id}   { allow get, list: if isMember(teamId);
  allow create, update: if isTeamAdmin(teamId) && request.resource.data.playerIds.size() <= 4; allow delete: if isTeamAdmin(teamId); }
match /apps/futsal/teams/{teamId}/stickers/{id} { allow get, list: if isMember(teamId);
  allow create, update: if isTeamAdmin(teamId) && validSticker(request.resource.data); allow delete: if isTeamAdmin(teamId); }
// validPlayer/validSticker: key allow-list; strings within limits; for kind 'inline': dataUrl.size() < 60000 and matches: photos '^data:image/(webp|jpeg);base64,.*', stickers '^data:image/(webp|png|jpeg);base64,.*' (JPEG accepted for browsers that cannot encode WebP, QA N-14)
// Rules cannot check that referenced player ids exist and are unique, nor the real image content: do that in the API if writes go through it (open write path, PP-3).
```

If the owner chooses API-only writes (PP-3), replace the writes with `false` and put the same checks, plus the cross-reference checks (every `playerId` belongs to this team, no duplicates, counts) in the API.

### 7a.2 Where the images live: recommendation and alternative

**Recommended (minimal): small inline images in Firestore, no Storage at all.** Faces are drawn at about 36 to 48 px on the court and in the 640x320 GIF, so a 128x128 WebP (about 4 to 8 KB, about 5 to 11 KB as base64) is enough, and a sticker is also 128x128 WebP (PM J9, QA C-02; the earlier 256 px proposal is dropped), inline `dataUrl` below 60,000 characters. A full roster of 30 players plus 20 stickers is roughly 300 to 450 KB in total, far below any document-size problem (each player is its own document anyway).

Why this is the minimal and safest choice:
- No Storage Rules, no bucket CORS change on the shared bucket, no cross-service Storage to Firestore permission, no download tokens, no signed URLs, no cross-origin canvas tainting (the image is a `data:` URL, same-origin by definition).
- The original photo is never stored, only the cropped, re-encoded face, so EXIF, GPS and the rest of the picture are gone by construction.
- Delete is one Firestore delete (also covered by the team hard-delete cascade). Storage's 7-day soft-delete retention does not apply (but see the Firestore backup note in 7a.5).
- No Cloud Functions and no server-side image decoding (the platform's story photos run `sharp` and a HEIC decoder in a 1 GiB Cloud Run service; we avoid that load).
- The roster loads in one query and is cached in memory for the session.

Trade-offs: the server cannot verify that the bytes are a real image (Rules check only prefix and size); photos are limited to face-size (no large images); the roster query returns the image strings with the documents. If the owner wants large images or originals later, switch to the Storage form below. The `ImageRef.kind` field makes the two forms coexist without a migration.

**Alternative: Storage objects (NOT planned; kept as reference only).** Not part of the MVP and not part of the minimal recommendation: QA marks N24 and N30 as not applicable while images are inline. Reactivate only if the owner explicitly asks for larger images. The limits in the sketch below (100 and 300 KB) are from before the PM/QA alignment and would have to be redone then.

```
apps/futsal/teams/{teamId}/roster/{playerId}/photo.webp      <= 100 KB, image/webp or image/jpeg
apps/futsal/teams/{teamId}/stickers/{stickerId}.webp|.png    <= 300 KB, image/webp or image/png
```

Per-team prefixes mean one prefix delete removes a team's objects. One fixed file name per player means a replacement overwrites, so a deleted photo cannot linger under another name.

```
function memS(t) { return firestore.get(/databases/(default)/documents/apps/futsal/teams/$(t)/members/$(request.auth.uid)); }
function memberS(t)    { return tgGateS() && firestore.exists(.../teams/$(t)/members/$(request.auth.uid)) && memS(t).data.revokedAt == null
                          && firestore.get(.../teams/$(t)).data.status == 'active'; }
function teamAdminS(t) { return memberS(t) && memS(t).data.role == 'teamAdmin'; }
match /apps/futsal/teams/{teamId}/roster/{playerId}/{file} {
  allow get: if memberS(teamId);                                    // only team members read
  allow create, update: if teamAdminS(teamId) && file in ['photo.webp', 'photo.jpg']
    && request.resource.size <= 100 * 1024 && request.resource.contentType in ['image/webp', 'image/jpeg']
    && request.resource.metadata.size() == 0;                       // no custom metadata (no download token)
  allow delete: if teamAdminS(teamId);
  allow list: if false;
}
match /apps/futsal/teams/{teamId}/stickers/{file} {
  allow get: if memberS(teamId);
  allow create, update: if teamAdminS(teamId) && file.matches('[A-Za-z0-9]{20}[.](webp|png)')
    && request.resource.size <= 300 * 1024 && request.resource.contentType in ['image/webp', 'image/png']
    && request.resource.metadata.size() == 0;
  allow delete: if teamAdminS(teamId);
  allow list: if false;
}
```

The platform Admin and all non-members are absent from these rules. Each read costs three billed Firestore reads inside the rule (ACL, membership, team), once per request.

Reading without public URLs: the platform convention applies. No `getDownloadURL`, no permanent tokens, no public bucket access. The client reads with the Storage SDK `getBlob`/`getBytes`, or the REST endpoint `GET https://firebasestorage.googleapis.com/v0/b/{bucket}/o/{encoded path}?alt=media` with `Authorization: Firebase <ID token>`, and turns the result into a blob URL or ImageBitmap that is released on sign-out. Signed URLs (V4, from the API, 5 minutes or less) are not planned; they would only be needed to hand an image to a third party, which nothing requires. The platform notes that production behavior of Firebase's reserved download-token metadata has not been confirmed; check it before real photos are uploaded, and add test N30.

### 7a.3 Resizing and cropping (client-side, no Cloud Functions)

1. Accept `image/jpeg`, `image/png`, `image/webp` from the file picker or camera (`accept` attribute and a magic-byte sniff), input at most 10 MB and about 24 megapixels (guards mobile memory); larger input is rejected before decoding. iPhone HEIC arrives as JPEG through Safari's picker; direct HEIC upload is out of scope.
2. Decode with `createImageBitmap(file, {imageOrientation: 'from-image'})` so the EXIF orientation is applied before anything else.
3. Crop UI: a circle or square mask with drag and zoom, so the Team admin chooses the face; the output is the square crop.
4. Draw to an `OffscreenCanvas` or `<canvas>`: photos and stickers both 128x128 (square crop; stickers keep alpha).
5. Re-encode with `toBlob`: WebP quality 0.8. **Feature-detect, do not assume:** browsers that cannot encode WebP (older Safari, which silently returns PNG) are detected by checking the returned `blob.type`; then use JPEG 128x128 at the same limits for photos, or PNG for stickers that need transparency. **Decided (QA N-14, accepted): both formats are valid; the rules and the API accept WebP and JPEG for photos and WebP, PNG and JPEG for stickers**, same 128x128 size and the same 60,000-character limit (a 128x128 JPEG is about 6 to 10 KB, a PNG sticker larger but within the limit; reduce quality or colours stepwise otherwise). Tier-1 devices include an old iPad (10.5-inch), so this fallback must be exercised on it. Re-encoding discards EXIF, GPS, XMP and thumbnails. Check the output size against the limits before writing; reduce quality stepwise if above.
6. Write inline (recommended) or upload to the fixed path (alternative). The raw file is never uploaded or kept.
Testing needs a fixture JPEG with GPS and orientation tags (N32).

### 7a.4 Cleanup

- **Player removed from the roster:** delete the roster document (with the inline photo in it, or its Storage object first, then the document; an interrupted removal leaves a harmless orphan that the repeated call finishes). Remove the player's id from squads that list it. Tactics keep only the dangling random `rosterId` and the shirt number, so the piece renders as a plain numbered disc; no name or image remains anywhere in them. If the player was linked to a member account (J10a) the link goes in the same operation.
- **Sticker deleted:** delete the document (and object); tactics fall back to the plain disc.
- **Removing a member (login) is different from removing a roster player:** it revokes access only; roster records belong to the team and are removed separately by the Team admin.
- **Team hard delete:** extend the cascade in 6.6 with `roster/*`, `squads/*` and `stickers/*` (Firestore) and, in the Storage alternative, `bucket.deleteFiles({prefix: 'apps/futsal/teams/{teamId}/'})`, run while the team is in `deleting`. Idempotent and resumable like the rest. In the recommended form no Storage call exists at all.

### 7a.5 Privacy promise: immediate deletion, backups UNCHECKED

- **Inline Firestore (recommended): deletion is immediate.** Removing a roster player, a sticker, a member or a team deletes the documents at once; no soft delete exists for Firestore and there is no Storage object (PM decision 14, J12). Tactics hold no personal data (7a.1), so nothing else needs rewriting.
- **Backups and point-in-time recovery are UNCHECKED (PM OQ-D3, open).** If PITR or scheduled backups are enabled on the platform database, deleted documents may persist for that period. I did not read the live project and I will not. The promise to users stays "removed from the app immediately; copies in platform backups, if any, expire within [period to be confirmed]" until the check below is done. Photos already exported inside a GIF or screenshot cannot be recalled.
- **Storage soft delete** (the platform bucket keeps a 7-day retention, bucket-wide, shared with the family and todo tools; `storage-keep-softdelete`) matters only for the Storage alternative, which is not planned, and for any future stored GIFs. The futsal work must not change it.
- **What the owner must check or approve so that this can be closed (nothing here was run):**
  1. Is Firestore point-in-time recovery enabled for the `(default)` database of `vynogradskyi-platform`, and with what retention (Firebase Console > Firestore > Disaster recovery; or read-only `gcloud firestore databases describe --database='(default)' --project vynogradskyi-platform`, field `pointInTimeRecoveryEnablement`)?
  2. Are scheduled backups configured, and what is their retention (`gcloud firestore backups schedules list` and `gcloud firestore backups list`, or the Console)?
  3. Is there any scheduled Firestore export to a bucket, and does that bucket have a lifecycle rule (Cloud Scheduler jobs and bucket listing; Console)?
  4. Do Cloud Run or API logs ever contain document content (the platform code logs only error classes; a log-retention review is optional)?
  Either the owner runs these checks and gives me only the yes/no and the retention numbers, **or** the owner explicitly approves me running those read-only commands with the existing owner Firebase/gcloud session. They read database and backup configuration only, never document content, and need no secrets. Until then the notice carries the placeholder, and OQ-9 (legal check for minors) remains a release gate for the phase that ships photos.

### 7a.6 GIF export and cross-origin images

- Inline form: images are `data:` URLs, drawn onto the canvas with no network access. The canvas is never tainted and the Web Worker receives `ImageBitmap`s (transferable). No CORS needed.
- Storage form: an `<img src=url>` or `crossOrigin` load of a Storage URL taints or fails the canvas, and `<img>` cannot send the `Authorization` header anyway. The working pattern is `fetch` with `Authorization: Firebase <ID token>`, then `createImageBitmap(blob)`; a blob is same-origin, so the canvas stays clean. This needs the bucket CORS to allow the futsal origin for `GET, HEAD` with headers `Authorization, Content-Type, Range` (the platform's `family:storage` script already shows the shape). The CORS entry is bucket-wide and additive: an owner-approved change in `platform`, not tested against the real bucket yet.
- Either way: decode every face once per session, keep the bitmaps in memory, pass them to the single pure renderer used for board, thumbnails, playback and GIF (A6), and release them on sign-out. A face that fails to load must not fail the export (fallback disc, note in the progress UI). The credit line and caption strip are unchanged.
- Size effect: faces change nothing in the GIF size budget except slightly more colours; the 256-colour fixed palette must then be computed from the frame content or a face-friendly palette, which affects GIF quality and the 3 MB target. Add faces to the early GIF spike (R1).

### 7a.7 Cost and quota estimates (assumptions stated; prices and free tiers not re-verified)

Assume 10 teams, 30 roster players and 20 stickers each (the caps), 100 active users, about 20 sessions per user per month.

| Item | Inline (recommended) | Storage |
|---|---|---|
| Stored data | about 30 x 8 KB + 20 x 8 KB = about 0.4 MB per team; about 4 MB total in Firestore | not planned |
| Reads per session start | about 60 documents (roster, stickers, squads); about 120,000 per month, within the Firestore daily free quota as I know it (verify) | about 40 image requests x 3 rule reads = 120 reads per session plus the 45 documents; about 330,000 per month |
| Egress | in Firestore document reads, small | about 1 to 2 MB per session; about 2 to 4 GB per month, cents to low dollars, check Storage pricing for `europe-west1` |
| Writes | one per edit | one per upload plus one document |
| Extra services | none | CORS change, cross-service permission, bucket IAM |

Both stay small at this scale. The decision is risk and simplicity, not money. Caching the decoded faces for the session and not re-reading on every board load is the main cost control.

### 7a.8 Privacy and security risks

| # | Risk | Mitigation |
|---|---|---|
| S1 | Photos and names of real people, possibly minors (youth teams), people who never created an account or consented | Team admin is responsible for consent (stated in the UI at upload and in the privacy notice); readable only by team members, never by the platform Admin; deletion on request by the Team admin; the team hard delete removes everything; no public URLs; face-size images only |
| S2 | Hidden personal data in photos (EXIF GPS, device, timestamps) | Client re-encode through a canvas strips metadata; originals never uploaded; test N32. A hostile client could upload a raw file within the limits: accepted for MVP because only the team's own admin writes and only team members read; an upgrade is a server re-encode in `platform-api` (what story photos do), at the cost of an upload endpoint and image libraries |
| S3 | Malware or script payload in an uploaded file | Content-type allow-list (no SVG, HTML, GIF with scripts); fixed file names and sizes; the app renders only through `createImageBitmap`/canvas, never `innerHTML` or SVG; Rules check size and prefix only (they cannot verify content), so the real defence is "decode through the browser and never execute"; `X-Content-Type-Options: nosniff` on responses |
| S4 | Inappropriate or copyrighted stickers (club logos, offensive images) | Uploaded only by the Team admin, visible only inside the team, never public; no automated moderation (a paid vision API is not justified); the Admin cannot see stickers, so enforcement is the Team admin's duty plus deleting the team. Residual risk accepted; add terms in the privacy and acceptable-use notice |
| S5 | Storage form: token URLs or an open bucket expose a photo permanently | No tokens, no `getDownloadURL`, N30; the inline form removes the problem |
| S6 | Admin sees roster and photos by mistake via a generic rule | Roster, squads and stickers are in the isolation matrix; tests N21 |
| S7 | Cross-team references (a tactic or squad using another team's players or stickers) | Ids validated on save; Rules and API allow only same-team ids (N26, N31) |
| S8 | Deleted photos persisting in Firestore backups or PITR (unchecked, OQ-D3) | Privacy notice placeholder; the exact checks the owner must do or approve are listed in 7a.5 |
| S9 | Large uploads exhaust phone memory | 10 MB and about 24 MP input limits; decode via `createImageBitmap` with downscale where available |

### 7a.9 New negative tests (continue the numbering of 6.7)

- N21 Platform Admin (not a member) reads or lists `roster`, `squads`, `stickers` documents and, in the Storage form, the objects: denied. Admin who is also a Player of the team: read allowed, write denied.
- N22 A Player (not Team admin) creates, edits or deletes a roster player, squad, sticker, or uploads, replaces or deletes an object: denied. Revoked Team admin: denied at once.
- N23 Team admin of team A writes team B's roster, squads, stickers or objects, including by changing the `teamId` in the path or the body: denied (404 in the API).
- N24 Non-member, revoked member, member of a `deleting` team, disabled `access`, unauthenticated, Google-signed user: cannot read a photo or sticker (document or object); `list` on Storage denied; anonymous GET of an object path returns 401 or 403.
- N25 Limits: object over the size cap, wrong content type (SVG, HTML, GIF for a photo, PNG for a photo), object name outside the whitelist, custom metadata present, overwrite with a different name; inline `dataUrl` too long, wrong prefix (a PNG or GIF photo; an SVG, HTML or GIF sticker), wrong field type, extra keys: all denied; **JPEG photo and JPEG or PNG sticker of 128x128 within the limit: accepted** (QA N-14).
- N26 Squad with more than 4 players, duplicate ids, ids that do not exist or belong to another team, a 13th squad, or a roster of more than 30: refused (API; Rules for what they can check).
- N27 A 21st sticker: refused; a sticker or photo that is not 128x128 WebP within the inline length limit: refused (cap 20 stickers, 128 px).
- N28 Removing a roster player deletes the roster document (face included), removes the id from squads, and tactics fall back to the plain numbered disc with no name or image left (N42); a repeated removal is a no-op; no photo bytes remain readable afterwards.
- N29 Team hard delete leaves no `roster`, `squads`, `stickers` documents and no objects under the team prefix (client-visible); interrupted and repeated cascade completes.
- N30 No client can set or read a download token; the objects have no public access; `getDownloadURL` for these paths fails for a member (the Storage form only).
- N31 Saving a tactic that references a `playerId` or `stickerId` of another team, or a missing one: refused on save; rendering a tactic whose player was deleted shows the fallback disc and does not throw.
- N32 Client resize unit test: a fixture JPEG with EXIF orientation and GPS tags yields a correctly oriented image with no EXIF, GPS or XMP bytes, within the size and dimension limits; an oversize, truncated or non-image file is rejected without a crash.
- N33 A roster player has no login: no `access/{uid}` or Auth user is created for it, and no endpoint lets a roster id authenticate.
- N34 GIF export with a failing face (corrupt data URL, 403 on an object) completes with the fallback disc; export after sign-out or team removal does not use stale faces.

## 8. GIF export and Storage use

Owner answers applied: a GIF longer than 60 seconds is handled entirely on the client (the length limit, warning or split is a client decision) and has no backend, Storage or cost impact; there is no abuse-report flow, so no report endpoint, collection or moderation queue is planned. Tier-1 devices are an iPhone 17 Pro and one old 10.5-inch iPad: no backend impact; the effect is on client testing (WebP encoding fallback, GIF speed on the old iPad).

Unchanged recommendation: **client-side encoding in a Web Worker for MVP**, no Storage, no backend call, works for guests (PM X9). Server-side render stays the last-resort fallback only (CPU, memory, renderer parity risk R13). Storage is not used in MVP (faces and stickers are inline, 7a.2); GIF export with faces and stickers is covered in 7a.6. Stored GIFs (v1, only if asked) would use the member-only path in 6.5 with authenticated reads. Because the public link and gallery are gone, there is no public-GIF requirement. "Send to my Telegram" through the bot (client uploads, bot calls `sendAnimation`, nothing persisted) stays an optional v1 idea for the webview download problem.

## 9. Separate repo: deploy, CI, domain/HTTPS

Follow the `asia-todo` model so there is no new infrastructure pattern.

| Item | Proposal |
|---|---|
| Repository | New `vynogradskyi/<name>` (spelling pending OQ-11; the working directory name `futsal-tacticts` looks like a typo). HTTPS remote only; `gh` from the personal account |
| Firebase project | A new project on **Spark** (no billing account), one Hosting site. Never move it to Blaze |
| Hosting config | `firebase.json` with `public` dir, SPA rewrite, headers `Cache-Control: no-cache` for HTML, `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, `Cross-Origin-Opener-Policy: same-origin-allow-popups` (the widget popup), CSP report-only first, `connect-src` limited to the platform Firebase hosts and the `platform-api` Cloud Run host |
| Client config | `VITE_FIREBASE_*` (platform's web SDK config) and `VITE_API_BASE_URL` in `.env.local` and in GitHub repo variables, not in Git. Web SDK config is not secret but follows the platform's rule of not committing it |
| Shared client and policy | Import `platform/src/client.ts` and `policy.ts` as a build input (pinned commit or copied with a documented sync), never fork the rules. The futsal login path adds `signInWithCustomToken`, so the shared client needs a small, backward-compatible extension in `platform` |
| CI | A workflow `firebase-hosting.yml` modeled on `asia-todo`: `test` (unit, Playwright smoke, axe), `build`, `deploy` to channel `live` from `main`. Service account with `roles/firebasehosting.admin` (+ `roles/serviceusage.apiKeysViewer`); JSON key stored directly as GitHub secret; never printed, never committed. **Decision needed (PP-5):** automatic on push (the brief) or manual `workflow_dispatch` (what `asia-todo` chose on 11 Dec 2026 to save Actions minutes) |
| Platform CI | Unchanged: `platform` CI runs checks only and never deploys. Platform changes for futsal ship from the `platform` repo by owner decision, before the futsal site relies on them |
| Domain | `futsal.<...>.vynogradskyi.com` is a placeholder (name TBD). CNAME `<sub>` to `<project>.web.app` at GoDaddy through the Firebase Hosting wizard, touching only that record. Certificate issuance can take up to 24 h. Verify with `dig +short <host> CNAME` and `curl --head https://<host>/`. Check `<project>.web.app` first; HTTPS is not ready just because the domain was added |
| Telegram domain | BotFather `/setdomain` for the production bot must be the final domain, so the domain must be live before login can work. The staging bot uses the `web.app` address or a staging domain |
| Auth | The new domain goes to platform Authentication > Authorized domains (add-only script as `todo:domains`); custom-token sign-in does not need it, but the shared client and any future Google flow do |
| Release order for a feature that spans both repos | 1) `platform`: Rules (with backup) and tests, 2) `platform-api` revision with `FUTSAL_API_ENABLED=false`, 3) futsal site, 4) flag on, 5) smoke with the owner's test accounts. A Hosting rollback does not roll back Firestore or Storage; each side has its own rollback note in its `deploy.md` |
| Docs and history | Procedure and rollback go into this repo's `sdlc/deploy.md`; one line per release into `sdlc/history.md` (project convention) |


## 10. Cost notes

Qualitative; current prices were not checked, and Blaze has no hard cap (the platform docs say so).

- Futsal Hosting: Spark, no cost.
- Auth: custom-token sign-in has no per-SMS cost; confirm in the console that custom tokens do not require an Identity Platform upgrade.
- Firestore reads dominate. Each Rules-checked request reads `access/{uid}` and the membership document (2 reads, each billed once per request). The three-level model adds nothing beyond that: Admin screens go through the API. Team documents are small.
- Cloud Run `platform-api`: login, invite accept, team admin screens and member management are low-volume. Cold start affects the first login; min-instances would be a standing cost and is not recommended for now.
- Secret Manager: new billed service for the bot token (tiny).
- Storage: none in MVP in the recommended inline form; roster, squad and sticker numbers in 7a.7. Team delete cascade: about one billed operation per document, negligible at this scale; a Cloud Tasks job would be a new service and is not recommended.
- Removed by the owner decision, so no longer a cost or abuse source: public projection reads, guest reads, App Check for a public path (App Check stays a general platform recommendation).
- Login is gated (no `access/{uid}` and no valid invite means no token is minted), so strangers cannot create Auth users or consume quota by logging in.
- GitHub Actions minutes: depends on the deploy mode answer.

## 11. Risks (changed by the new access model)

| # | Risk | Mitigation |
|---|---|---|
| P1 | The `custom` provider branch widens access to family data | Providers explicit per app; negative tests N14/N15; `u_` UID pattern and `futsal` claim |
| P2 | Admin reads tactics, drafts or comments through a generic helper (`allowed()`, `globalRole: admin`) or an over-broad `members` rule | Dedicated `futsalGate()`/`isAdmin()` used only on `teams` and `members`; futsal data rules never call `allowed()` or look at `globalRole`; tests N1-N4 |
| P3 | Admin assigns themself to a team and reads its tactics, defeating "no access to tactics" (Admin already reads member lists) | Not blocked technically (owner allows Admin + Team admin); visible on the team document (`teamAdmins` list), audited, and the team's members see the Team admin list. Owner accepted self-promotion by design (6.6, N48) |
| P4 | Cross-team leak by list queries, collection groups or guessed IDs | Membership check on every path, random IDs, 404 not 403 in the API, no collection-group rules, tests N5-N6 |
| P5 | An invitation link leaks or is forwarded to the wrong person | Single-use, 7 days, revocable, one per person, hash-only storage, neutral refusal, rate limits, the Team admin sees pending invitations and the member list (PM R4) |
| P6 | Hard team delete destroys data the Admin cannot see and cannot be undone; a partial failure could leave half-deleted data | `deleting` state closes the team first; idempotent resumable cascade; type-the-name confirmation; audit without content; Storage soft-delete retention noted; no backups unless the owner asks |
| P7 | Role changes by the API race (two Team admins) | One transaction, `members` doc and invite index re-read inside it, last Team admin guard |
| P8 | Manual bootstrap (development) is forgotten or done inconsistently before production; owner loses Telegram access | Revisit item recorded in 6.6; a second Admin by the same manual step; Admin power is recoverable from the Console or CLI session, not from the app |
| P9 | Telegram widget in the webview, replay, bot token leak | Section 5; short freshness window; Secret Manager; staging bot |
| P10 | Two repositories drift | Single source of truth in `platform`; futsal build pins a platform commit |
| P11 | Platform repo private, not visible to `gh`; default branch not `main`; checkouts detached | Proper clone and feature branch; confirm the GitHub account (PP-4) |
| P12 | Shared platform release affects family tools | Futsal API flag off by default, additive Rules only, backup rulesets, revision rollback |
| P13 | Per-tab session persistence logs users out in the webview | Configurable persistence for this app, decided by owner |
| P14 | Removing Admin-only public sharing means shared links work only for members (PM F1) | Expected; the "not available" page is uniform for non-members, drafts and missing tactics |
| P15 | Photos of people and minors, EXIF, unmoderated stickers, 7-day retention of deleted Storage objects | Section 7a.8 (S1-S9): inline face-size images, canvas re-encode, team-only read, no Admin access, retention wording in the privacy notice |

## 12. Minimal recommended set and implementation sequence

Cut to what the aligned model needs. Dropped: public projection, App Check for it, guest read paths, personal teams, reusable invite link, Coach/Owner roles, bot deep-link login as a default (only if the widget spike fails in the Telegram webview), OIDC research, Storage for images, stored GIFs, analytics, Admin-management UI.

Minimal set:
1. In `platform`: `futsal` appId; one identity branch (`custom` provider, `futsal` claim, opaque `u_` UID) in `policy.ts`, `firestore.rules`, `storage.rules`; `futsalGate()`/`isAdmin()`/`isTeamAdmin()`; collections in 6.3.
2. `POST /v1/futsal/auth/telegram`: verifier, `telegramIndex`, custom token; 403 `invitation_required` for strangers (no account created).
3. API: Admin creates, renames and hard-deletes teams (cascade, 6.6); Admin creates team-admin invitations; Team admin creates, lists and revokes player invitations and removes players; anyone logged in accepts an invitation.
4. First Admin: manual two-document write during development (6.6); CLI before production.
5. Players save tactics (direct client writes under Rules or API, pending PP-3); comments with the author-or-team-admin delete rule.
6. Roster, squads and stickers as Firestore documents with inline 128x128 WebP images (7a); crop and resize on the client; no Storage, no Cloud Functions, no CORS change.
7. Client-only, no backend: guest board, built-in presets, GIF export, themes, local persistence (zero requests before login, M4).
8. Tests: 6.7 (N1 to N47) and 7a.9, isolation tests first.

Sequence
- Phase 0: owner answers section 13 (platform gates and OQ-D3 checks); proper `platform` clone on a feature branch.
- Phase 1 (this repo, no backend): guest board, renderer, recording, presets, local persistence, GIF spike with faces on a real phone and in the Telegram webview; Spark Hosting and `*.web.app`; domain in parallel.
- Phase 2 (`platform`, emulators only, separate PR, nothing released): appId and identity branch (N14 to N16), verifier with a synthetic bot token and fake clock, teams, members, invitations (N17 to N20, N35 to N40), roster and squads (N21 to N34), isolation matrix, manual Admin bootstrap on the emulator, delete cascade.
- Phase 3 (staging, owner-approved step by step): staging bot and test accounts; Secret Manager; IAM for custom-token signing; Authorized domains; Rules (with backup) and API revision with the flag off; futsal site; real-device smoke in the Telegram webview including join-by-invitation.
- Phase 4: production bot and domain in BotFather; first Admin by the chosen procedure; verify the Admin can create a team and read its member list and cannot read its tactics; first Team admin invitation.
- v1: tags, copy, custom presets, analytics (only with a decision), Telegram delivery of GIFs, Admin UI.

## 13. Gates and questions

### 13.1 Platform gates: still OPEN (not decided by the owner; each blocks the stated work)

| Gate | Question | Blocks |
|---|---|---|
| **PP-1** | Approve the shared-platform change: a third `appId`, Telegram login and the futsal API in `platform-api`, Rules, `telegramIndex`, plus the cost and permission items (Secret Manager for the bot token, IAM `serviceAccountTokenCreator` for custom-token signing, no min-instances). The change affects the family tools' Rules and API release | Any `platform` work beyond emulator tests |
| **Product name** (PM OQ-11) | Name, repository and subdomain; "tacticts" looks like a typo | Bot, domain, repository, GIF credit line |
| **PP-4 GitHub account** | Which account clones and branches the private `platform` repo (not visible to the current `gh` account) | Any `platform` branch or PR |
| **PP-5 Deploy mode** | Automatic on push to `main` (the brief) or manual `workflow_dispatch` like `asia-todo` since 11 Dec 2026 (Actions minutes) | futsal CI |
| **PP-3 Write path** | API-only like `todo`, or direct client writes under Rules for tactics, comments, roster, squads, stickers | Rules vs API scope |
| **PP-6 Telegram front end** | Login widget (default) with a bot deep-link fallback only if the real-device spike fails in the Telegram webview; OIDC unverified | Login UI |
| PP-2 | Guest read path: not needed (team-only visibility); formally open | nothing |
| OQ-D3 | Firestore PITR and backups unchecked (checks listed in 7a.5; the owner runs them or approves read-only commands) | the privacy-notice retention wording |
| N-12 (PM) | Does a person who rejoins get his old anonymised tactics back? Provisional: no | AC-S081-2, N44 rejoin step |
| Staging placement (inside PP-1) | Second Firebase project or a tagged no-traffic revision of the production API for the real-Telegram smoke (5.3) | staging setup |

### 13.2 OQ-D3 and privacy: what the owner must check or approve

Listed in 7a.5. In short: PITR on or off and retention; scheduled backups and retention; any scheduled export and bucket lifecycle. Either the owner runs them (read-only) and tells me the result, or explicitly approves me running those read-only commands with the existing owner session. Also still open from PM: OQ-9 legal check for photographing minors (release gate for the phase that ships photos).

### 13.3 Decided by the owner (applied in this document; no longer questions)

Three levels; several Team admins; several teams per user (cap 5, PM default); Admin sees team names and member lists only; hard team delete; manual first Admin during development; squad = 4 field players; Team admin only uploads photos and stickers; inline 128x128 WebP; single-use 7-day revocable invitations; comment deletion by author or Team admin; no analytics in MVP; no guest access to stored data (the local guest board stays, zero requests); Team admin appointed by the Admin with a one-time link.

### 13.4 Points raised earlier, now decided (PM decision 20 and the second alignment round)

12. Opaque UID instead of `tg:<numeric id>`: decided (PM I15, OQ-D6). Applied (5.1, 6.3, N43).
13. Orphaned tactics: decided (PM OQ-D4): a Team admin may delete, never edit, a former member's tactics. Applied (6.4 rules, N8, N41, N44, N50).
14. PM D2 wording: applied by the PM (C-09). 15. Last Team admin refused for everyone including the Admin: applied (C-27, N45).
16. Admin self-appointment: the invitation creator cannot accept his own link (PM OQ-D5, applied); and an Admin who is a Player of a team MAY promote himself, accepted by the owner (6.6, N48). A self-promoting Admin reads that team's shared tactics by design.
17. Analytics v1, presets client-side: consistent (PM H4, decision 22).
18. Returning member (QA N-12): not yet answered by the PM; provisional default is that old tactics stay anonymous and are not his again (N44). Still open until the PM confirms.

## 14. Files referenced

- Platform checkout: `/Users/vvinogradskiy/platform-release` (`AGENTS.md`, `README.md`, `docs/access.md`, `docs/integration.md`, `docs/deploy.md`, `docs/status.md`, `firestore.rules`, `storage.rules`, `firebase.json`, `.firebaserc`, `api/src/app.ts`, `api/src/shared/policy.ts`, `api/src/familyTree/auth.ts`, `src/client.ts`, `.github/workflows/`)
- Platform worktrees: `/Users/vvinogradskiy/Private/platform-wt/fix-30-upload-denied`, `/Users/vvinogradskiy/Private/platform-wt/storage-keep-softdelete`
- Precedent tool: `/Users/vvinogradskiy/Private/asia-release` (`sdlc/deploy.md`, `.kit/rules/platform.md`, `firebase.json`)
- This repo: `/Users/vvinogradskiy/Private/futsal-tacticts/docs/01-pm-requirements.md`, `02-design-draft.md`, `03-qa-review.md`
