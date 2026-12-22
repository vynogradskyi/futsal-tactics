# Go-live runbook: login and teams on a STAGING placement (phase 3)

Status 22.12.2026: written with the port (`docs/08-platform-port-plan.md`, section 18). **Nothing in this file has been run.** No project was created, no secret exists, no IAM role was granted, nothing was deployed. Every step below is an owner decision; a step marked **[Costs]** can raise a Google Cloud or Firebase bill and is done only after the owner says "go" for that step.

Rules that hold for all steps:

- STAGING first, in a Firebase project that is not `vynogradskyi-platform`. Production gets nothing until section 8 (production) is approved separately.
- No secret is typed into a file, a chat, Git or a shell history that is synced. The bot token is read into Secret Manager from the terminal prompt (step 4) and nowhere else.
- No service account key file is ever created.
- Who does it: **[owner]** = needs the owner's Telegram or Google account, or a payment decision. **[devops]** = can be executed by the devops agent with the owner's `gcloud`/`firebase` login on the owner's machine, one command at a time, each reported back.
- Code to release: the platform branch `feat/futsal-app` (after its review and merge decision by the owner) and this repository's branch `feat/phase-3-platform-port`. `docs/futsal.md` in the platform repository is the technical twin of this file.

Placeholders used below: `STG` = the staging Firebase/GCP project id, `REGION` = `europe-west1` (the platform's region), `STG_HOST` = the staging site host (for example the Firebase Hosting default `STG.web.app` or a staging domain), `STG_API` = the Cloud Run URL of `platform-api` in `STG`, `SA` = `platform-api@STG.iam.gserviceaccount.com`.

## 0. Before anything: answers the owner still owes

| Item | State | Needed before |
|---|---|---|
| PP-1, PP-3, PP-4, PP-6 | approved 22.12.2026 | done |
| PP-5 (deploy mode: manual `firebase deploy` or a workflow) | open | production, not staging |
| OQ-D3 (does the platform have backups or point-in-time recovery) | devops checks it read-only, in parallel | any real data; before production |
| OQ-9 (legal check for photographing people) | open | phase 4 (photos), not this phase |
| OQ-11 (product name) | open | the bot display name and the site host are chosen with a working name now; they can change later |
| Idempotency key on Save and createTeam (`docs/08` 17.9 item 10) | open, owner decision | production (staging may run without) |

## 1. Create the staging project **[Costs]** [owner, devops helps]

1. [owner] Decide the project id `STG` (a new id, never `vynogradskyi-platform`) and accept that the Blaze plan is required for Cloud Run, Secret Manager and signing. A staging project with no traffic costs close to nothing, but it is a billing account link: the owner's explicit "go".
2. [owner] Create the project in the Firebase console (or `firebase projects:create STG`) and link the billing account.
3. [devops] Enable the services: Firestore (native mode, region `REGION`, production mode), Authentication (enable it; no sign-in provider needs switching on, custom tokens work without one), Cloud Run, Cloud Build, Artifact Registry, Secret Manager, IAM Credentials.
4. [devops] Create the Cloud Run service account the platform uses (`platform-api`), as in the platform's existing setup; copy the settings the production service uses (memory 1 Gi, no min instances, `maxScale` as production). Do NOT set min instances (a standing cost).
5. [devops] Add a Firebase **web app** to `STG` and keep its config values (`apiKey`, `authDomain`, `projectId`, `appId`) in the owner's git-ignored `.env` only (step 7). The `apiKey` of a web app is not a secret in the cryptographic sense but is kept out of Git here by project rule.
6. [devops] Set a budget alert on the staging billing account (a low number, for example 10 USD) so a mistake is visible.

Check: `gcloud projects describe STG` works; `firebase use STG` selects it; `vynogradskyi-platform` is not selected anywhere in the shell used from now on (`gcloud config get-value project`, `.firebaserc`).

## 2. Telegram bot for staging [owner]

Only the owner can do this; it needs the owner's Telegram account.

1. In Telegram open `@BotFather`, send `/newbot`. Name: a staging name such as "Futsal Board Staging" (the product name OQ-11 is open; a working name is fine). Username: must end in `bot`, for example `futsal_board_staging_bot`. Write down only the username (not secret). BotFather answers with the bot token: **do not paste it anywhere except step 4.**
2. Send `/setdomain`, choose the bot, enter `STG_HOST` (host only, no `https://`, no path). The widget refuses to log in on any other host. If the host changes later (a custom domain), repeat this.
3. Do not use the production bot for staging. One bot per environment, one secret per environment: a staging token leak must not touch production users.
4. If the token is ever shown in a chat or screen share, send `/revoke` to BotFather for that bot and store the new token (step 4 again).

Check: opening `https://t.me/<username>` shows the bot. The domain is shown by `/mybots` then Bot Settings then Domain.

## 3. Platform code on staging: Rules first, API with the flag OFF **[Costs]** [devops, owner approves each]

Work in the platform checkout, on the commit that is to be released.

1. [devops] Run the full set from `docs/futsal.md` "Release order" step 1: `npm run check`, `npm run test:rules`, `npm run api:test`, `npm run test:futsal`, `npm run test:futsal-auth`, `npm run test:futsal-admin` (Java 21 for the emulators). All must pass on that exact commit.
2. [devops] Save the active Firestore ruleset of `STG` into the git-ignored `backups/` (the project is new, so it is probably the default; still save it) and diff it against the repository `firestore.rules`.
3. [devops] `npx firebase deploy --only firestore:rules --project STG`. Storage rules are deployed only if the staging project already uses Storage. No index deploy is needed (no composite index; `docs/08` 17.3 and section 18.3 item 6).
4. [owner, **Costs**] Create the secret for the token (step 4 below), grant IAM (step 5 below).
5. [devops] Deploy `platform-api` to `STG` with `FUTSAL_API_ENABLED` **unset** (flag off), the same way earlier releases did (`gcloud run deploy platform-api --source api --region REGION --project STG`, keeping the service account). Keep the other platform variables the same as in the platform's staging setup.

Check: `GET STG_API/health` is ok; `GET STG_API/v1/futsal/session` answers **404** (flag off); the platform's other tools answer as before.

## 4. Secret for the bot token **[Costs]** [owner]

One secret per environment, created by the owner so the token never passes through an agent:

```sh
# in the owner's terminal; the token is typed or pasted at the prompt, never as an argument
read -rs FUTSAL_TOKEN_INPUT && printf '%s' "$FUTSAL_TOKEN_INPUT" | gcloud secrets create futsal-bot-token-staging --project STG --replication-policy=automatic --data-file=- ; unset FUTSAL_TOKEN_INPUT
```

- Use `printf` with no trailing newline (the config check rejects a token with whitespace).
- The service account reads it: `gcloud secrets add-iam-policy-binding futsal-bot-token-staging --project STG --member=serviceAccount:SA --role=roles/secretmanager.secretAccessor` (grant on the secret, not on the project).
- Never `echo` the token, never put it in `--set-env-vars`, never store it in a `.env` file.

Check: `gcloud secrets versions list futsal-bot-token-staging --project STG` shows version 1 enabled. (Do not run `access`, that prints the token.)

## 5. IAM for signing custom tokens **[Costs]** [owner approves, devops runs]

`createCustomToken` signs through IAM `signBlob`; the API's service account must be allowed to sign as itself:

```sh
gcloud iam service-accounts add-iam-policy-binding SA --project STG --member=serviceAccount:SA --role=roles/iam.serviceAccountTokenCreator
```

(On the service account resource, not the project.) No key file is created. Without this role the first login answers 503 and the log shows a permission error for `iam.serviceAccounts.signBlob`.

## 6. Switch the API on in staging [devops]

1. Set the variables on a **new revision** (the flag turns on there, the revision before it stays the rollback):
   - `FUTSAL_API_ENABLED=true`
   - `FUTSAL_ORIGINS=https://STG_HOST` (exact origins, comma separated, no path or trailing slash; `http://localhost` is not allowed; local development uses the emulator)
   - `TRUSTED_PROXY_HOPS` as the platform's other APIs use it (see the "Limits" part of the platform `docs/futsal.md`; verify the real client address below)
   - the secret: `--set-secrets FUTSAL_BOT_TOKEN=futsal-bot-token-staging:latest`
2. A malformed token or an invalid origin list disables only futsal (the log names the variable, never the value).

Checks, in this order, recording the result of each:

1. `GET STG_API/v1/futsal/session` without a token: **403** `{"code":"forbidden"}`.
2. A CORS preflight from `https://STG_HOST` to `/v1/futsal/session` answers with that exact origin and the methods and headers of the platform `docs/futsal.md`; an origin not in the list gets no CORS header.
3. Client address: two requests from two networks appear with different addresses in the log (so the per-address limit works on the real client, not on the load balancer). If they are equal, correct `TRUSTED_PROXY_HOPS` before continuing.
4. The log has no WARNING or ERROR about futsal configuration.

## 7. First Admin, client build and first real login

### 7.1 The first Admin [owner]

Only the owner knows their Telegram numeric id (Telegram shows it with `@userinfobot`, or the owner reads it from the login payload). It is typed only in the owner's terminal. In the platform checkout, authenticated with the owner's Google account (`gcloud auth application-default login`, no key file):

```sh
npm run futsal:admin -- grant --project STG --allow-project STG --telegram-id <id> --display-name <name>            # dry run, prints what would be written
npm run futsal:admin -- grant --project STG --allow-project STG --telegram-id <id> --display-name <name> --apply
```

It writes four documents in one transaction and is idempotent. The command never prints the id back.

### 7.2 The client build [owner supplies the config, devops builds]

In this repository, in the git-ignored `.env` (never committed):

```
VITE_PHASE2=real
VITE_FIREBASE_API_KEY=...        # the web app of STG, step 1.5
VITE_FIREBASE_AUTH_DOMAIN=STG.firebaseapp.com
VITE_FIREBASE_PROJECT_ID=STG
VITE_FIREBASE_APP_ID=...
VITE_API_BASE=STG_API/v1/futsal   # https, including /v1/futsal, no trailing slash
VITE_TELEGRAM_REAL=1
VITE_TELEGRAM_BOT_NAME=<bot username from step 2, without @>
```

Then `npm run build:real`. The guest build (`VITE_PHASE2` off) stays the production hosting build.

### 7.3 Hosting for the staging site **[Costs]** (small) [devops]

1. A Hosting site (or preview channel) in `STG` whose host is `STG_HOST`. The BotFather domain (step 2) must be exactly this host.
2. `firebase.json` for the real build needs three changes versus the current file (the current CSP is `default-src 'none'; ... connect-src 'self'`, which blocks the widget and the API). The owner reviews and accepts them (`docs/08` 13.5, 17.9 item 6):
   - SPA rewrite: `** -> /index.html` (the app has client routes such as `/teams/...`);
   - `connect-src 'self' STG_API https://firestore.googleapis.com https://identitytoolkit.googleapis.com https://securetoken.googleapis.com`;
   - `script-src 'self' https://telegram.org` and `frame-src https://oauth.telegram.org` for the pop-up widget script. The widget opens a pop-up window; whether the iframe fallback of the script needs more is checked in the browser console under this CSP, and only what the console reports is added.
3. Keep this as a **separate staging config** (for example `firebase.staging.json` or a hosting target) so the production file does not change.
4. `npx firebase deploy --only hosting --project STG` is a separate "go" in the chat (AGENTS.md: deploy is manual and asks first).

### 7.4 First login and staging checks [owner + devops]

From a phone and a desktop browser on `https://STG_HOST`:

1. Log in with Telegram (pop-up). Expect: signed in, the session shows the account, no Telegram id anywhere in the interface or in the answers.
2. Create a team, an invitation, accept it from a second Telegram account (a second real account is needed; use a test account of the owner), save a tactic as a draft and shared, comment, remove the member.
3. Run the list from `docs/08` 17.9 item 8: the console does not ask for a composite index; an open listener of a removed member is cut; a disabled account is refused (`futsal:admin disable`, then `enable`); a custom-token sign-in loads no iframe from `authDomain` (Network panel under the CSP above); the first answer of a one-member team and of an empty list arrives.
4. Check logs: no error with the bot token, no id, no payload in any log line.
5. Delete the team and confirm everything under it is gone (Firestore console, read only).

Record every result, with what was not checked, in `docs/10-staging-notes.md` (that file belongs to the devops agent; this file only points to it).

## 8. Rollback

- API: send traffic back to the previous revision (`gcloud run services update-traffic platform-api --region REGION --project STG --to-revisions <previous>=100`), or unset `FUTSAL_API_ENABLED` (every futsal route is 404 again and no CORS header is sent).
- Rules: release the ruleset saved in step 3.2.
- Hosting: `firebase hosting:rollback` or the previous release in the console. It undoes neither Rules nor the API.
- A person: `futsal:admin disable` (revokes refresh tokens; Rules refuse on the next request, the API within 30 s).
- Data: team delete is hard and irreversible by design; staging data is synthetic or the owner's own test data.

## 9. Production (not part of this phase)

Only after staging passes and the owner writes "go" for production, separately:
PP-5 decided; OQ-D3 answered (backup or PITR); idempotency-key decision made (`docs/08` 17.9 item 10); a production bot and `futsal-bot-token` secret; the same sequence 3 to 7 on `vynogradskyi-platform` with the production ruleset diff showing only the futsal block, the `futsal` entries of `validAccess` and comments; production CORS origin; the production Hosting build. Photos and stickers (phase 4) additionally need OQ-9 and a Storage design.

## 10. Costs summary (nothing here is switched on)

| Item | Cost shape |
|---|---|
| Blaze billing on the staging project | pay as you go; a budget alert is set in step 1.6 |
| Cloud Run `platform-api` requests | every login, write, `/session` read and invitation poll (visible screens only); no min instances |
| Firestore reads | the Rules gate reads up to four documents per client read; listeners read each changed document; lists read full documents |
| Secret Manager | one secret, one version, a few accesses per cold start |
| IAM `signBlob` | one call per login |
| Hosting | static files and transfer |
| Backups or PITR (OQ-D3) | a standing cost if enabled; the owner decides after the devops check |
