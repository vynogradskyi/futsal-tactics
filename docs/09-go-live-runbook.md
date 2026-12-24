# Go-live runbook: login and teams in the existing platform project, isolated (phase 3)

Status 22.12.2026: written with the port (`docs/08-platform-port-plan.md`, section 18). **Nothing in this file has been run.** No resource was created, no secret exists, no IAM role was granted, nothing was deployed. Every step is an owner decision; a step marked **[Costs]** can raise a Google Cloud or Firebase bill and is done only after the owner says "go" for that step.

**Owner decision 22.12.2026 (supersedes the earlier "staging project first"):** there is no separate staging project. The first deploy and the first tests happen in the existing platform project `vynogradskyi-platform` (`P` below), under these mitigations, all of which are steps of this file:

1. The futsal API is its **own Cloud Run service** `futsal-api` with its own service account; `platform-api` is not redeployed and keeps its revision, variables and traffic.
2. Data only under `apps/futsal` and the closed futsal collections; Rules only for those paths. The Rules of the other apps stay unchanged: a diff guard (`npm run futsal:rules-diff`) and the whole platform test suite must be green before any Rules deploy.
3. Synthetic data only. A separate TEST Telegram bot first; one secret per bot.
4. Minimal IAM, granted to the futsal service account only.
5. **Accepted risk:** the test data lives in the production project, so it is also in its backups for up to 56 days (the owner accepted this).

Rules that hold for all steps:

- No secret is typed into a file, a chat, Git or a synced shell history. The bot token goes into Secret Manager from a terminal prompt (step 4) and nowhere else. No service account key file is ever created.
- Who does it: **[owner]** = needs the owner's Telegram or Google account, or a payment decision. **[devops]** = can be executed by the devops agent with the owner's `firebase login` / `gcloud` session on the owner's machine, one command at a time, each reported back.
- Code to release: the platform branch `feat/futsal-app` (after the owner's review and merge decision) and this repository's branch `feat/phase-3-platform-port`. `docs/futsal.md` in the platform repository is the technical twin of this file.

Placeholders: `P` = `vynogradskyi-platform`, `REGION` = `europe-west1`, `SITE_HOST` = the host of the test site (a Hosting preview channel or the future `futsal-tactics.vynogradskyi.com`), `API` = the Cloud Run URL of the new `futsal-api` service, `SA` = `futsal-api@P.iam.gserviceaccount.com`, `SECRET` = `futsal-bot-token-test`.

## 0. Answers the owner still owes

| Item | State | Needed before |
|---|---|---|
| PP-1, PP-3, PP-4, PP-6 | approved 22.12.2026 (PP-1 as revised above) | done |
| PP-5 (deploy mode: manual or a workflow) | open | the production bot and a permanent release; not the test round |
| OQ-D3 (backups or point-in-time recovery) | devops checks it read-only, in parallel | any real (non-test) data |
| OQ-9 (legal check, photos) | open | phase 4 (photos) |
| OQ-11 (product name) | open | a public bot name; the test bot uses a working name |
| Idempotency key on Save and createTeam (`docs/08` 17.9 item 10, STORY-141) | built in code 24.12.2026 (optional `requestId`, 24 h window, owner default of ruling 6); the owner still confirms the 24 hours. **Deploy order below.** | real users |

## 1. Prepare the project [devops, owner approves each **[Costs]** item]

No new project and no billing change: `P` already runs on Blaze with `platform-api`.

1. [devops] Confirm the tools target the right project and nothing else: `gcloud config get-value project` is `P`; read the current `platform-api` service YAML into the ignored `backups/` (rollback copy); note its revision name.
2. [devops] Enable only what is missing: `secretmanager.googleapis.com`, `iamcredentials.googleapis.com` (Cloud Run, Cloud Build, Artifact Registry and Firestore are already on). Enabling an API is free; its use is in section 10.
3. [devops] Add a Firebase **web app** for the futsal client (`firebase apps:create web futsal-board --project P`) and keep its config (`apiKey`, `authDomain`, `projectId`, `appId`) in the owner's git-ignored `.env` only (step 7.2). The Auth service is already enabled; no sign-in provider needs switching on (custom tokens need none).
4. [devops] Confirm a budget alert exists on the billing account of `P`; if not, the owner adds a low one.
5. [devops] Create the service account for the new service: `gcloud iam service-accounts create futsal-api --project P`. It gets **no role yet**; roles are granted in steps 4 and 5.
6. [devops] **Regression baseline** (do before touching Rules): in the platform checkout run `npm run check`, `npm run test:rules`, `npm run api:test` and note the counts. Save the ACTIVE Firestore ruleset (and the Storage ruleset) into `backups/` (the Firebase console, or the Rules API through `npx firebase`), and run
   `npm run futsal:rules-diff -- backups/<saved firestore ruleset>` and `npm run futsal:rules-diff -- backups/<saved storage ruleset> storage.rules`.
   Both must print `OK: only futsal lines differ`. Any other line is a stop: report it to the owner, do not deploy.

## 2. TEST Telegram bot [owner]

Only the owner can do this; it needs the owner's Telegram account.

1. In Telegram open `@BotFather`, send `/newbot`. Name: a test name such as "Futsal Board Test" (the product name OQ-11 is open; a working name is fine). Username: must end in `bot`, for example `futsal_board_test_bot`. Write down only the username (not secret). BotFather answers with the bot token: **do not paste it anywhere except step 4.**
2. Send `/setdomain`, choose the bot, enter `SITE_HOST` (host only, no `https://`, no path). The widget refuses to log in on any other host. If the host changes later (a custom domain), repeat this.
3. The test bot is only for this round and for synthetic accounts. A later production bot is a second bot with its own secret: one bot, one secret, so a test-token leak never touches real users.
4. If the token is ever shown in a chat or screen share, send `/revoke` to BotFather for that bot and store the new token (step 4 again).

Check: opening `https://t.me/<username>` shows the bot. The domain is shown by `/mybots` then Bot Settings then Domain.

## 3. Rules first, then the new service with the flag OFF **[Costs]** [devops, owner approves each]

Work in the platform checkout, on the commit that is to be released.

1. [devops] Run the full set from `docs/futsal.md` on the exact commit to release: `npm run check`, `npm run test:rules`, `npm run api:test`, `npm run test:futsal`, `npm run test:futsal-auth`, `npm run test:futsal-admin` (Java 21 for the emulators). The counts of the family tree and todo suites must equal the baseline of step 1.6 and be green.
2. [devops] Re-run the Rules diff guard of step 1.6 against the saved ACTIVE ruleset immediately before the deploy (it may have moved since).
3. [devops, owner's "go"] `npx firebase deploy --only firestore:rules --project P`. This replaces the project's single ruleset; the guard proved that only futsal lines are added. Storage rules only if the guard shows futsal lines only (the change there is the schema list). No index deploy is needed (no composite index; `docs/08` 17.3 and section 18.3 item 6). After the deploy, re-run a read check of the other apps through their own smoke commands (`npm run healthcheck` or the platform's documented check) and note the result.
4. [owner, **Costs**] Create the secret (step 4) and grant the IAM roles (step 5) to the futsal service account.
5. [devops, **Costs**] Create the NEW service from the `api` source with the futsal service account and the flag off: `gcloud run deploy futsal-api --source api --region REGION --project P --service-account SA --allow-unauthenticated` plus the same memory and `maxScale` settings as `platform-api`, **no min instances**, and none of the family tree, todo or `ALLOWED_ORIGINS` variables (so those apps stay off in this service). `--allow-unauthenticated` is how `platform-api` is exposed; every futsal route checks a Firebase ID token itself. `platform-api` is NOT redeployed. (The alternative, a `--no-traffic --tag futsal-test` revision of `platform-api`, shares its service account and so gives up the minimal-IAM mitigation; use it only if the owner prefers it.)

Check: `GET API/health` is ok; `GET API/v1/futsal/session` answers **404** (flag off); `platform-api` still serves the same revision (compare with step 1.1) and its own checks answer as before.

## 4. Secret for the bot token **[Costs]** [owner]

One secret per environment, created by the owner so the token never passes through an agent:

```sh
# in the owner's terminal; the token is typed or pasted at the prompt, never as an argument
read -rs FUTSAL_TOKEN_INPUT && printf '%s' "$FUTSAL_TOKEN_INPUT" | gcloud secrets create SECRET --project P --replication-policy=automatic --data-file=- ; unset FUTSAL_TOKEN_INPUT
```

- Use `printf` with no trailing newline (the config check rejects a token with whitespace).
- The futsal service account reads it: `gcloud secrets add-iam-policy-binding SECRET --project P --member=serviceAccount:SA --role=roles/secretmanager.secretAccessor` (on the secret, not on the project; `platform-api` gets nothing).
- Never `echo` the token, never put it in `--set-env-vars`, never store it in a `.env` file.

Check: `gcloud secrets versions list SECRET --project P` shows version 1 enabled. (Do not run `access`, that prints the token.)

## 5. IAM for the futsal service account **[Costs]** [owner approves, devops runs]

The only roles `SA` gets, nothing for any other account. `createCustomToken` signs through IAM `signBlob`, so `SA` may sign as itself; it also needs Firestore access:

```sh
gcloud iam service-accounts add-iam-policy-binding SA --project P --member=serviceAccount:SA --role=roles/iam.serviceAccountTokenCreator
gcloud projects add-iam-policy-binding P --member=serviceAccount:SA --role=roles/datastore.user
```

The first is on the service account resource, the second is project level (Firestore has no narrower scope; the other apps' data is protected by their Rules for clients, and the futsal code only touches its own paths: this is why the port is tested as a unit and the isolation suite runs first). No key file is created, no Storage, no Cloud Run admin role. Without this role the first login answers 503 and the log shows a permission error for `iam.serviceAccounts.signBlob`.

## 6. Switch the API on in the new service [devops]

1. Update `futsal-api` (a new revision; the flag-off revision stays the rollback). `platform-api` is not touched:
   - `FUTSAL_API_ENABLED=true`
   - `FUTSAL_ORIGINS=https://SITE_HOST` (exact origins, comma separated, no path or trailing slash; `http://localhost` is not allowed; local development uses the emulator)
   - `TRUSTED_PROXY_HOPS` (see "Limits" in the platform `docs/futsal.md`; verify the real client address below). Do not copy it blindly from `platform-api`: this service is reached directly, not through Hosting
   - the secret: `--set-secrets FUTSAL_BOT_TOKEN=SECRET:latest`
2. A malformed token or an invalid origin list disables only futsal (the log names the variable, never the value).

Checks, in this order, recording the result of each:

1. `GET API/v1/futsal/session` without a token: **403** `{"code":"forbidden"}`.
2. A CORS preflight from `https://SITE_HOST` to `/v1/futsal/session` answers with that exact origin and the methods and headers of the platform `docs/futsal.md`; an origin not in the list gets no CORS header.
3. Client address: two requests from two networks appear with different addresses in the log (so the per-address limit works on the real client, not on the load balancer). If they are equal, correct `TRUSTED_PROXY_HOPS` before continuing.
4. The log has no WARNING or ERROR about futsal configuration.

## 7. First Admin, client build and first real login

### 7.1 The first Admin [owner]

Only the owner knows their Telegram numeric id (Telegram shows it with `@userinfobot`). It is typed only in the owner's terminal. In the platform checkout, with the owner's existing Firebase CLI session (`npx firebase login`; the command reuses it in memory, no key file, no `gcloud` credentials):

```sh
npm run futsal:admin -- grant --project P --allow-project P --telegram-id <id> --display-name <name>            # dry run, prints what would be written
npm run futsal:admin -- grant --project P --allow-project P --telegram-id <id> --display-name <name> --apply
```

It writes four documents in one transaction and is idempotent. The command never prints the id back.

### 7.2 The client build [owner supplies the config, devops builds]

In this repository, in the git-ignored `.env` (never committed):

```
VITE_PHASE2=real
VITE_FIREBASE_API_KEY=...        # the web app of step 1.3
VITE_FIREBASE_AUTH_DOMAIN=P.firebaseapp.com
VITE_FIREBASE_PROJECT_ID=P
VITE_FIREBASE_APP_ID=...
VITE_API_BASE=API/v1/futsal   # https, including /v1/futsal, no trailing slash
VITE_TELEGRAM_REAL=1
VITE_TELEGRAM_BOT_ID=<numeric bot id: the part of the bot token before the colon; never the token>
```

Then `npm run build:real`. The guest build (`VITE_PHASE2` off) stays the production hosting build.

**Release order for the idempotency key (STORY-141): the SERVER first, the client after.** The new client sends an optional body field `requestId` on `POST /teams` and `POST /teams/:teamId/tactics`; a server that does not know it refuses the request as `invalid` (strict request schemas), so every Save and every team creation from the new client would fail against an old `futsal-api`. The other way round is safe: the already deployed client sends no key, and the new server treats a call without a key exactly as before. So: (1) deploy the new `futsal-api` revision (the new server code is `backend/src` of the commit; no new index, no Rules change, no migration; the idempotency records live under `users/{uid}/idem`, closed by the existing deny-all); (2) check that Save and createTeam still work with the live client (no key); (3) only then build and deploy the new client. A rollback of the server while the new client is live breaks Save and createTeam until the client is rolled back too: roll back in the reverse order (client first, then server).

**Release order for tags and comment edit (STORY-062, 066): the SERVER first, the client after.** The new server has the route `PATCH .../comments/:commentId`. It omits `version` from a comment answer until the comment is edited (absent means 1) and adds `editedAt` only after an edit, so the answer of `comments.add` still parses with the live client's strict schema (see the rule below). Tags: the server refuses tags that break the new rules (5 tags of 1 to 20 code points and at most 24 UTF-16 units, letters, digits, space, - _ /); the live client sends no tags, so it is not affected. No new index, no Rules change, no migration job. A server rollback needs the client rolled back first (the new client calls the new route). The window is gone: the server and the client can be deployed apart.

**Release order for account deletion (STORY-043, 080, 081): the SERVER first, the client after.** The new server has the route `DELETE /account` (and the read route `profile.privacy` and `profile.acknowledgePrivacy`); the live client never calls them, so nothing breaks in between. The platform hook `eraseAuthUser` (it removes the person's sign-in after the data is gone; Admin SDK `deleteUser`, "user not found" is success) and the sweep command `futsal:auth-sweep` (Auth users without an access document, an orphan left when the hook failed; the failure is swallowed on purpose so the data deletion is never undone) are BUILT on the platform branch `feat/futsal-completion` (`docs/08` 18.6), not deployed. The futsal service account still needs the Auth permission to delete users (owner and devops IAM decision).

**Account deletion, review additions (24.12.2026).** (1) The access record stays ENABLED until the last step of the deletion, so the platform's token gate lets a retry through; the last transaction deletes it. (2) Sweep for devops: a failing `eraseAuthUser` is reported only as the event `erase_auth_user_failed` (inject `logEvent`; no id in it). Remove Auth users that have no access document with `futsal:auth-sweep` (dry run by default, `--apply` to delete, counts only, no ids); run it after any such event and periodically. (3) New error code `account_deleting` (HTTP 409): the old client reads it by its status as `invalid`. (4) A missing (deleted) account now answers `revoked`, where it answered `forbidden` before. What the OLD client (main) does: its session check (`session.get`, at start and after a guard) signs the person out only on `forbidden`; on `revoked` it keeps the session and its screens show the "no longer available" text (`err.gone`) when a call fails. So only a person who deleted his account on another device while still holding a tab of the old client no longer gets the silent sign-out; he sees failing pages until he reloads and logs in (a login without an invitation is refused). The new client treats `forbidden` and `revoked` alike (the expiry banner). Not a data risk; to confirm that the old client may keep this until the new one is live. (5) Login of an account being deleted issues no session and answers `account_deleting`. (6) Only the opaque id may remain after a deletion, in tombstones of teams left earlier, invitation `createdBy`/`usedBy` and audit records (rulings, `sdlc/rules.md`).

**Privacy notice (STORY-079): server first, then the client.** The client calls `GET` and `POST /profile/privacy` (new routes; the live client never calls them). `firebase.json` has a new Hosting rewrite for `/privacy`: it needs a Hosting deploy together with the client, or the address 404s on a fresh load. Not done.

**Live-compatibility rule (every server answer must be parseable by the client that is live).** The live client validates every answer with a strict schema (`z.strictObject`), so a NEW field in an answer of a route it already calls makes it read the answer as malformed although the call worked. Therefore: (a) a new field in an old answer is optional and OMITTED unless it carries information the live client cannot misread (omit a default such as `version` 1); (b) the new client reads a missing field as its default; (c) only a NEW route may return a new shape; (d) `tests/support/liveContract.ts` is a frozen copy of the live response schemas (from `main`, commit in its header) and `makeApi().call` parses every answer of every backend suite (memory and emulator) with it, so a violation fails the suite that produced it; (e) when a new client goes live, re-freeze that file from the new `main` (and bump the commit in its header). Exempt on purpose: a list that contains an EDITED comment (new data that only the new client creates; the live client reads comments through Firestore, whose projection picks explicit fields).

**Server revision notes (STORY-140 counters and long calls).**
- The per-team counters (`meta/counters`) and `commentCount` are kept only by the NEW revision; an older revision does not update them. So when a new `futsal-api` revision is rolled out, the previous revision must be at 0% traffic BEFORE the first save on the new revision (route 100% to the new one at once, or deploy with `--no-traffic` and switch; no gradual split). A rollback of the server resets nothing, but while the older revision serves, counters can drift; the new code heals them (at the cap a save or comment recounts from the data and writes the corrected number), so no migration or manual repair is needed.
- `deadlineMs` is 25 s (`backend/src/config.ts`): a long call (team delete) stops after that with a retryable 503. The Cloud Run request timeout of `futsal-api` must be at least 60 s (the default of 300 s is fine; do not lower it below 60 s), and a Hosting rewrite to Cloud Run cuts a request at 60 s, so the deadline must stay well below 60 s.

### 7.3 Hosting for the test site **[Costs]** (small) [devops]

1. A **separate Hosting site or a preview channel** of `P` whose host is `SITE_HOST` (never the existing sites' live channels). The BotFather domain (step 2) must be exactly this host.
2. `firebase.json` for the real build needs three changes versus the current file (the current CSP is `default-src 'none'; ... connect-src 'self'`, which blocks the widget and the API). The owner reviews and accepts them (`docs/08` 13.5, 17.9 item 6):
   - SPA rewrite: `** -> /index.html` (the app has client routes such as `/teams/...`);
   - `connect-src 'self' API https://firestore.googleapis.com https://identitytoolkit.googleapis.com https://securetoken.googleapis.com`;
   - `script-src 'self' https://telegram.org` (the script, loaded by a plain script tag; no `unsafe-eval`, because the app calls `Telegram.Login.auth` itself instead of the `data-onauth` widget, which the script `eval`s) and `https://oauth.telegram.org` in `connect-src` (after the pop-up closes the script asks `oauth.telegram.org/auth/get` by XHR). No `frame-src`: the pop-up is a window, and the script creates an iframe only for the widget button, which is not used.
3. Keep this as a **separate config** (for example `firebase.futsal-test.json` or a hosting target) so the file of the live guest site does not change.
4. The Hosting deploy of the test site is a separate "go" in the chat (AGENTS.md: deploy is manual and asks first); the live guest site is not redeployed.

### 7.4 First login and test checks [owner + devops]

From a phone and a desktop browser on `https://SITE_HOST`:

1. Log in with Telegram (pop-up). Expect: signed in, the session shows the account, no Telegram id anywhere in the interface or in the answers.
2. Create a team, an invitation, accept it from a second Telegram account (a second Telegram account is needed; use a test account of the owner, synthetic names only), save a tactic as a draft and shared, comment, remove the member.
3. Run the list from `docs/08` 17.9 item 8: the console does not ask for a composite index; an open listener of a removed member is cut; a disabled account is refused (`futsal:admin disable`, then `enable`); a custom-token sign-in loads no iframe from `authDomain` (Network panel under the CSP above); the first answer of a one-member team and of an empty list arrives.
4. Check logs: no error with the bot token, no id, no payload in any log line.
5. Delete the team and confirm everything under it is gone (Firestore console, read only).

Record every result, with what was not checked, in the devops notes `docs/10-staging-notes.md` (the file belongs to the devops agent and is not edited from here). After all checks, re-run the regression baseline of step 1.6 (suites and the other apps' smoke checks) and note that nothing changed for `platform-api`.

## 8. Rollback

- API: unset `FUTSAL_API_ENABLED` on `futsal-api` (every futsal route is 404 again and no CORS header is sent) or delete the service (`gcloud run services delete futsal-api --region REGION --project P`); `platform-api` was never touched.
- Rules: release the ruleset saved in step 1.6 again (`npx firebase deploy --only firestore:rules` from a copy of that file). This also removes the futsal block; the futsal documents stay in Firestore and are inert.
- Secret and IAM: delete the secret versions and remove the three role bindings of step 5.
- Hosting: `firebase hosting:rollback` or the previous release in the console. It undoes neither Rules nor the API.
- A person: `futsal:admin disable` (revokes refresh tokens; Rules refuse on the next request, the API within 30 s).
- Data: team delete is hard and irreversible by design. Test data is synthetic; after the round the owner deletes the test teams and the test accounts (`futsal:admin disable`, then delete the futsal collections' test documents through the Firebase console). Copies of that data remain in the project backups for up to 56 days (accepted risk, section decision above).

## 9. Real users (not part of this round)

Only after the test round passes and the owner writes "go" separately: PP-5 decided; OQ-D3 answered (backup or point-in-time recovery); idempotency key confirmed (built, STORY-141; the server revision is deployed BEFORE the client that sends the key, see section 7.2); a second, production bot with its own secret; the production site host and CORS origin; the production Hosting build; the test accounts and teams removed. Photos and stickers (phase 4) additionally need OQ-9 and a Storage design.

## 10. Costs summary (nothing here is switched on)

| Item | Cost shape |
|---|---|
| The existing Blaze billing of `P` | pay as you go; check the budget alert (step 1.4) |
| A new Cloud Run service `futsal-api` | per request, no min instances, scales to zero |
| Cloud Run `platform-api` requests | every login, write, `/session` read and invitation poll (visible screens only); no min instances |
| Firestore reads (idempotency, STORY-141) | one extra Firestore query (and a batched delete when records are expired) per keyed Save and per createTeam, for the lazy pruning of the user's expired idempotency records |
| Firestore reads | the Rules gate reads up to four documents per client read; listeners read each changed document; lists read full documents |
| Secret Manager | one secret, one version, a few accesses per cold start |
| IAM `signBlob` | one call per login |
| Hosting | static files and transfer |
| Backups or PITR (OQ-D3) | a standing cost if enabled; the owner decides after the devops check |
