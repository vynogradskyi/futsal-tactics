# Staging notes (phase 3)

Status: 22.12.2026. Author: devops. Nothing in this document has been executed except the read-only checks in section 1. No project, API, secret, IAM binding or deployment was created.
Sources: `docs/04-platform-integration.md` (sections 5.3, 7a.5, 13), `docs/07-deploy-plan.md`, `docs/08-platform-port-plan.md`, `.kit/rules/platform.md`.
Placeholders: `$PLATFORM_PROJECT_ID` (the shared platform project from docs/04), `$STAGING_PROJECT_ID` (a new staging project, name chosen by the owner), `$STAGING_DOMAIN` (the staging site address), `$BILLING_ACCOUNT_ID`.

Owner decisions of 22.12.2026 ("approve all defaults") that this document relies on: PP-1 (shared platform changes, staging first), PP-3 (API-only writes), PP-4 (private `platform` repo under the `vynogradskyi` account), PP-6 (Telegram pop-up widget), OQ-D3 (run the read-only check).

## 1. OQ-D3: backup and point-in-time recovery of the platform Firestore

Checked 22.12.2026 with the owner's existing gcloud session, read-only commands only (`firestore databases list/describe`, `firestore backups schedules list`, `firestore backups list`). No document content was read.

| Item | Result |
|---|---|
| Database | `(default)`, Firestore Native, Standard edition, created 26.11.2026 |
| Location | `europe-west1` (single region) |
| Point-in-time recovery | **Enabled**; `versionRetentionPeriod` = 604800 s = **7 days** (earliest recoverable version moves forward continuously) |
| Scheduled backups | **One weekly schedule**, every **Sunday**, retention 4838400 s = **56 days (8 weeks)**; created 20.12.2026 |
| Existing backups | **0** (the first scheduled backup is expected on the first Sunday after creation, 27.12.2026; check again then) |
| Delete protection | Disabled (database can be deleted; not related to document deletes) |

What this means for the privacy promise and hard deletes:

1. Deleting a document (a team, a tactic, a photo or sticker stored inline) removes it from the live database at once. It stays recoverable from PITR for up to **7 days** (the owner or anyone with the right IAM role can restore a read-only clone from any minute in that window).
2. A weekly backup taken before the delete keeps the data for up to **56 days** after the backup was taken. Worst case a document deleted right after a Sunday backup remains in that backup for roughly 8 weeks.
3. So the honest user-facing wording is: "removed from the app immediately; copies in platform backups expire within 56 days at the latest (point-in-time copies within 7 days)". This replaces the placeholder in docs/04 7a.5 once the owner confirms the wording.
4. Backups and PITR are database-wide: they cannot exclude `apps/futsal/`. Options if 56 days is not acceptable (each is an owner decision, none applied): shorten the retention of the weekly schedule (for example 2 to 4 weeks); disable PITR (loses the 7-day safety net for every family tool; not recommended); keep as is and state the period in the notice. Recommendation: keep as is and publish the period; it is a protection for the other tools and the figures are modest.
5. Cost note ("Costs"): PITR and backup storage are billed per GB stored. The database is very small today, so the amount is expected to be cents. Not measured.
6. Not covered by this check (still open): Cloud Storage soft delete (docs/04 notes a 7-day policy on the bucket; futsal photos are inline in Firestore, so not applicable), any manual or scheduled export to a bucket (not listed by the commands above), and OQ-9 (legal check for photos of minors, a release gate for the photos phase).
7. Restoring a backup or clone must never be done over the live database without owner approval, because it would also bring back deleted futsal data (re-run the deletions after a restore).

Commands to repeat the check (read-only, owner or devops with the owner session):

```
gcloud firestore databases describe --database='(default)' --project $PLATFORM_PROJECT_ID \
  --format="yaml(locationId,pointInTimeRecoveryEnablement,versionRetentionPeriod,earliestVersionTime)"
gcloud firestore backups schedules list --database='(default)' --project $PLATFORM_PROJECT_ID
gcloud firestore backups list --project $PLATFORM_PROJECT_ID
```

OQ-D3 can be closed by the owner after reading the wording in item 3.

## 2. What exists today (read-only listing)

- Firebase / GCP projects visible to the owner account: the shared platform project, three other tool projects (two Spark Hosting projects for other tools, one more), the futsal Hosting project (Spark; billing is **not** linked, confirmed), and one unrelated default project ("My First Project", not to be used).
- The platform project has billing enabled (Blaze); the owner has one open billing account.
- There is **no staging project** for the platform or for futsal. Nothing to reuse.
- The futsal Hosting project must stay on Spark (docs/04, `.kit/rules/platform.md`), so it cannot host Cloud Run or Secret Manager.

## 3. Staging options

### Option A: a separate new GCP/Firebase project (recommended)

A new project `$STAGING_PROJECT_ID` linked to the owner's existing billing account (Blaze), containing its own Firestore (`europe-west1`), Firebase Auth, Secret Manager, a Cloud Run service `platform-api` and (optional) its own Hosting site for the futsal UI. The platform code (Rules, indexes, API) is deployed there first with an explicit `--project $STAGING_PROJECT_ID`; production is not touched.

Pros: nothing goes to production first (the owner's rule); real data isolation (staging data is disposable, the project can be wiped or deleted whole); a separate Auth user pool, so test Telegram accounts never appear in the family directory; its own test-bot token, its own Authorized domains and CORS, so N49 (bot cross-rejection) is testable for real; the IAM change for custom-token signing (`serviceAccountTokenCreator`) and Secret Manager are proven on staging before production; a mistake in Rules cannot expose family data.
Cons: a new billed project (small, see section 4); one more place to keep in sync; a deploy-script parameter for the project id.

### Option B: an isolated namespace in the production project (tagged no-traffic Cloud Run revision, flag on, separate test team in the production database)

This is docs/04 5.3 option (b). Not recommended and not acceptable under "nothing to production first":

- Test data lives in the production Firestore, next to family data, and is covered by the production backup and PITR (section 1), so "wipe" never really removes it for 56 days.
- It needs the Secret Manager and IAM changes in production before they have been proven anywhere.
- The Rules for `apps/futsal/` are shared; a rules mistake is live immediately for every tool.
- The custom-token provider and Authorized domains are enabled on the production Auth, mixing test accounts into the production user pool.
- The only advantage is zero extra project cost, which is smaller than the risk.

### Recommendation

Option A. Emulators remain the place for all automated tests (no cloud credentials); the staging project is for the real Telegram smoke, the IAM and Secret Manager proof, the full first-deploy rehearsal and the owner's own acceptance. Production comes only after the staging checklist in section 7 passes and the owner approves (PP-5 deploy mode is still its own gate).

## 4. Cost table

All amounts are qualitative or order-of-magnitude estimates; current prices were **not** checked and Blaze has no hard cap. Staging traffic is a handful of test accounts, so everything is expected to sit inside the monthly free quotas, but confirm in the pricing pages before enabling.

| Item | "Costs"? | Expected for staging | Notes |
|---|---|---|---|
| Billing link on the new project (Blaze) | Costs | no fixed fee | required for Cloud Run, Secret Manager, Cloud Build, Artifact Registry. Set a budget alert (for example a low monthly amount) as a notification, not a cap |
| Cloud Run `platform-api` (min instances 0) | Costs | free tier covers a few test requests | keep `--min-instances=0`, `--max-instances` low (for example 2); cold start is fine for staging |
| Cloud Build and Artifact Registry (source deploy) | Costs | free build minutes; image storage a few hundred MB | delete old images after the smoke; storage beyond the free amount is cents per GB-month |
| Secret Manager | Costs | one secret, one active version, a few accesses: inside the free tier or a few cents | a new billed service; staging proves it before production |
| Firestore (`europe-west1`) | Costs | inside the free quota (new database in a new project has its own free tier) | PITR and backup schedule are optional on staging; leave them **off** to avoid storage charges |
| Firebase Authentication (custom tokens) | usually free | free for the number of test users | custom-token sign-in does not need Identity Platform upgrade; do not enable it (that would be a cost and a change) |
| Hosting (optional staging site) | none on Spark; Blaze project Hosting has free quota | free | alternatively test the UI from the local dev server against the staging API, no Hosting needed |
| Egress, logging | Costs | negligible | Cloud Logging free quota is enough |

Rough total: **zero to a few cents per month** for a short-lived staging; the owner should still see the first month's invoice. If the owner wants a hard stop, delete the project after the smoke (30-day recovery window) and recreate it for the next release.

## 5. Telegram bot staging approach

- A **separate test bot** created in BotFather for staging (own name and username, for example "Futsal Tactics Staging" and a username ending in `bot`, chosen by the owner). Its token is never reused for production (test N49: a payload signed by the staging bot must be rejected by the production verifier and the reverse).
- **One domain per bot** (BotFather `/setdomain`). The Login Widget requires an HTTPS domain; `localhost` does not work. Use the staging site address `$STAGING_DOMAIN`: either the `web.app` address of the staging Hosting site (no DNS work, HTTPS at once) or a staging subdomain under the owner's domain (DNS record and certificate wait, up to 24 h). The `web.app` address is recommended: no DNS, no certificate wait.
- Production bot and its `/setdomain` (the final production domain) are a later step and a different bot.
- The bot token lives only in **Secret Manager** of `$STAGING_PROJECT_ID` (secret name indicative: `futsal-bot-token-staging`), mounted into the staging Cloud Run revision with `--set-secrets`. It is never pasted into Git, Markdown, chat, an env file, shell history or logs. Enter it by reading from standard input (`gcloud secrets create ... --data-file=-` and paste, or a no-echo prompt); do not put it on a command line.
- Four throwaway Telegram accounts (Admin, Team admin, two Players; QA OQ-13), never real people. Their Telegram IDs and tokens are not written in the repository; the opaque `u_` ids are recorded only in a local, Git-excluded note.
- The pop-up widget (PP-6) must be checked in a real Telegram webview on a phone as well as in a desktop browser; the deep-link flow is the fallback (docs/04 5.2).
- Staging origins are in the staging API CORS list only; the production API must not list the staging origin, and the staging UI must not point at the production API (N49).

## 6. Owner manual checklist (in order)

The agent does not do these steps; each needs the owner. Steps marked "Costs" change billing.

1. **Confirm the plan**: Option A, project name and id. Suggested id style matches other tools (for example `<name>-staging`); the id is global and permanent, choose carefully. Decide the monthly budget alert amount.
2. **gcloud and firebase login** on the owner machine (interactive, browser): `gcloud auth login`, `gcloud auth application-default login` only if needed by local tools, `firebase login`. The agent uses the existing session and does not log in for the owner. Check with `gcloud auth list` and `firebase projects:list`.
3. **Create the project** (Console or CLI): `gcloud projects create $STAGING_PROJECT_ID --name="<display name>"`, then add Firebase to it (Console, "Add Firebase", do not enable Google Analytics).
4. **Link billing (Costs)**: `gcloud billing projects link $STAGING_PROJECT_ID --billing-account=$BILLING_ACCOUNT_ID` (list accounts with `gcloud billing accounts list`). Then create a budget alert in Billing > Budgets and alerts.
5. **Enable APIs (Costs)**: `gcloud services enable run.googleapis.com cloudbuild.googleapis.com artifactregistry.googleapis.com secretmanager.googleapis.com firestore.googleapis.com identitytoolkit.googleapis.com iamcredentials.googleapis.com --project $STAGING_PROJECT_ID`. The list is indicative; the developer's `platform` port will confirm the exact set.
6. **Firestore**: create the `(default)` database in `europe-west1`, Native mode, **production-mode** security rules (deny all until our Rules are deployed). Leave PITR and backup schedules off on staging.
7. **Authentication**: initialise Firebase Authentication in the console (no sign-in provider is needed for custom tokens); do not enable Identity Platform upgrade. Add `$STAGING_DOMAIN` to Authorized domains if the widget flow needs it.
8. **BotFather** (in Telegram, the owner's own account): `/newbot`, give the staging name and a username ending in `bot`; copy the token (it is shown once; you can regenerate it with `/revoke`). Then `/setdomain`, choose the bot, enter `$STAGING_DOMAIN` (the host name only, https is implied). The token must not leave the owner's clipboard except into step 9.
9. **Store the token in Secret Manager (Costs)**: `gcloud secrets create futsal-bot-token-staging --replication-policy=automatic --project $STAGING_PROJECT_ID`, then add the version from standard input (`gcloud secrets versions add futsal-bot-token-staging --data-file=- --project $STAGING_PROJECT_ID`, paste, Ctrl-D). Do not use `echo` with the token and do not use `--data-file=<path>` to a file in the repository.
10. **IAM, minimal (owner approval, docs/04 5.2)**: the Cloud Run service account of `platform-api` in staging gets `roles/secretmanager.secretAccessor` on that one secret only, and `roles/iam.serviceAccountTokenCreator` on itself (needed by `createCustomToken` through `signBlob`). No service account key is created or downloaded.
11. **Staging Hosting site** (optional, free): create a Hosting site in the staging project or test the UI locally against the staging API URL. Record the `web.app` address as `$STAGING_DOMAIN` and repeat BotFather `/setdomain` if it changed.
12. **Add the first Admin**: after the first deploy (section 7), the owner adds himself as the first futsal Admin with the owner-only CLI command of the `platform` repo (bootstrap, docs/04 6.x; the developer's port provides it): it creates `apps/futsal/telegramIndex/<id>` and `access/u_<id>` with `apps: { futsal: 'editor' }` for the owner's own throwaway Telegram account (not his main account's real id in any repository file). Run it with the owner session and `--project $STAGING_PROJECT_ID` explicitly; the command must refuse to run without an explicit project id.
13. **Confirm each later step** (flag on, production) separately; PP-5 (deploy mode) and OQ-9 stay open gates.

Estimated owner time: about 30 to 45 minutes for steps 1 to 11 (no DNS waiting if the `web.app` address is used).

## 7. First-deploy order on staging

Rules and API are released from the `platform` repository (never from the tool repository), always with an explicit `--project $STAGING_PROJECT_ID` and the flag off at first. The order mirrors docs/07 (release order) and docs/08 section 9.

1. Local: emulator suites in both repositories are green (`demo-platform`, `demo-futsal`); no cloud credentials involved.
2. Project ready: owner checklist steps 1 to 10 done; `gcloud config` points at no project by default for deploy commands (always pass `--project`).
3. Firestore Rules and indexes for `apps/futsal/` (additive; with `firebase deploy --only firestore:rules,firestore:indexes --project $STAGING_PROJECT_ID`). Export the current ruleset first (nothing to back up on a new staging; on production this step requires a ruleset backup).
4. `platform-api` revision with `FUTSAL_API_ENABLED=false`, the staging secret mounted, `--min-instances=0`, CORS = the staging origin only. Check `/health`.
5. Bootstrap the first Admin (checklist step 12).
6. Futsal UI built with `VITE_PHASE2=real` against the staging API and staging Firebase config, served from the local dev server or the staging Hosting site (never the production Hosting site `futsal-tactics-*`).
7. Flag on (`FUTSAL_API_ENABLED=true`), new revision.
8. Smoke with the four throwaway accounts in a real Telegram webview and a desktop browser: login, create team, invitation, join, save tactic, comment, remove member (revocation within 5 s), hard team delete, Admin blindness. Run N49 (cross-bot rejection) against a production-configured verifier locally, not against production.
9. Record results (code, emulators, staging separately), then clean up: delete test data or the whole project, delete old images in Artifact Registry, keep the secret only if the project stays.
10. Only after owner approval of the result: repeat for production in the order of docs/07 (Rules with backup, API revision with the flag off, site, flag on) with the production bot and its own `/setdomain`.

Rollback on staging: redeploy the previous Cloud Run revision (or set the flag off), restore the previous Rules ruleset; staging data is disposable, so the simplest rollback is wiping the database or deleting the project.

## 8. Blockers and open points

- Owner manual steps 1 to 11 (project, billing link, APIs, BotFather, secret) are the only blockers for the real-Telegram staging; nothing can be created by the agent.
- The developer's port in `platform-release` must supply the owner-only bootstrap command and the list of required APIs (section 6, steps 5 and 12), and the explicit-project guard.
- Still open and unchanged: PP-5 (deploy mode), OQ-9 (legal check, photos), the product name (OQ-11), the wording of the retention sentence (section 1, item 3).
