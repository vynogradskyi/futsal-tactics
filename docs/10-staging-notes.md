# Staging notes (phase 3): first deploy in the platform project

Status: 22.12.2026, revised after the owner's decision: **no separate staging project; the first deploy and tests happen in the existing platform project**. Author: devops. Nothing in this document has been executed except read-only checks (section 1 and 2). No API, secret, IAM binding, service or deployment was created.
Sources: `docs/04-platform-integration.md` (sections 5.3, 7a.5, 13), `docs/07-deploy-plan.md`, `docs/08-platform-port-plan.md`, `.kit/rules/platform.md`.
Placeholders: `$PLATFORM_PROJECT_ID` (the shared platform project from docs/04), `$STAGING_DOMAIN` (the `web.app` address of the futsal Hosting site), `$FUTSAL_SA` (the new futsal API service account).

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
- There is **no staging project**, and the owner decided not to create one.
- Platform project today: one Cloud Run service `platform-api` (`europe-west1`, max 1 instance) running as its own dedicated service account `platform-api@...` (plus the default compute and Firebase Admin accounts). **Secret Manager API is not enabled** in the platform project (the read-only list failed with API-not-enabled), so enabling it is a new billed service and an owner step.
- Past practice in `platform` (its `docs/deploy.md`): API releases use `gcloud run deploy ... --source api`, the earlier release already used `--no-traffic --tag <name>` followed by promotion, and `platform-api` already holds `roles/iam.serviceAccountTokenCreator` on itself.
- The futsal Hosting project must stay on Spark (docs/04, `.kit/rules/platform.md`), so it cannot host Cloud Run or Secret Manager.

## 3. Chosen approach: first deploy in the platform project, isolated by construction

Owner decision 22.12.2026: no second project. The earlier option of a separate staging project is dropped (it would have been the cleanest isolation; the owner accepted the trade-off, see section 8). The isolation is therefore built from the mitigations below. Each is a condition for the first deploy, not a suggestion.

### 3.1 A separate Cloud Run service for futsal, tested through a no-traffic tag

- Create a **new Cloud Run service `futsal-api`** (name indicative) instead of a new revision of `platform-api`. Reason: the existing service, its revisions, its environment variables, flags, CORS list and service account stay byte-for-byte untouched, and a futsal mistake cannot break the family tools or roll their traffic. This is what the platform allows: the platform has a single service today, nothing forbids a second one in the same region, and the code of the futsal routes is merged into the platform `api/` source (docs/08 section 2), so the same source is deployed twice with different environment (`platform-api` keeps the futsal flag off, `futsal-api` serves only `/v1/futsal/*` and `/health`). If the developer's port keeps futsal routes inside `platform-api`, fall back to a tagged revision: `gcloud run deploy platform-api ... --no-traffic --tag futsal-test` (the platform's own earlier releases used `--no-traffic --tag`), keeping every existing variable and the service account. The separate service is preferred and the decision between the two is confirmed with the developer before step 7.1.
- First deploy of `futsal-api` with `--no-traffic` is not possible for a brand-new service, so deploy it with the futsal flag **off**, `--min-instances=0`, `--max-instances=1`, no public CORS origins except the test origin, and test through its tag URL (`--tag futsal-test`); production users do not know the address and the UI is not switched to it.
- The production futsal UI (the guest board) keeps `VITE_PHASE2=off`; the test build points at the tag URL only from a local or preview origin.

### 3.2 Everything futsal lives under `apps/futsal`; existing apps are not changed

- Data: only `apps/futsal/**` (teams, members, tactics, comments, `telegramIndex`) plus the new `access/u_*` documents with `apps.futsal` for the test accounts. No new top-level collections.
- Rules: `firestore.rules` is one file for the whole project, and a deploy replaces all of it, so **the existing-app rules are protected by a diff-check**: take the live ruleset before (export it with the Firebase CLI or console and keep it in the release note), apply only the added `apps/futsal` block, and confirm that `git diff` of the platform rules shows additions inside that path only (no changed line for `familyTree`, `todo`, `access`). Same for indexes (`firestore.indexes.json`: additions only) and Storage rules (no change).
- Tests: run the **whole** platform emulator suite (Rules, API, existing apps) before and after the change on the same base; the number of existing tests and their results must be identical before and after, plus the new futsal tests. A single changed result for an existing app stops the release.
- Negative tests already planned (docs/04 5.2): a futsal custom token cannot touch `familyTree`/`todo` paths or API; a Google or password account cannot touch futsal.
- IAM scope limit to know and accept: Admin SDK access ignores Rules. The `futsal-api` service account needs a Firestore role (for example `roles/datastore.user`), which is project-wide and cannot be limited to a path without an IAM condition. Protection is code and tests (the API only ever builds `apps/futsal` paths, and a test scans for any other path), and keeping family routes out of the futsal service entirely.

### 3.3 Synthetic data, one named test team, a separate test bot

- Only synthetic data. One clearly named test team (name starts with `TEST-` and says "delete me"); four throwaway Telegram accounts (Admin, Team admin, two Players); no real people, no real photos.
- First tests use a **separate TEST bot** (own name, own token) with BotFather `/setdomain` set to the futsal Hosting `web.app` address (`$STAGING_DOMAIN`; no DNS, HTTPS at once). Switching to the real bot, with its own token and the final domain, happens only after the tests pass and the owner approves; the production API must not accept the test bot's payloads and the reverse (test N49).
- Test accounts appear in the shared Firebase Auth user list (opaque `u_` UIDs, provider `custom`). They are removed with the cleanup in section 7 step 9.
- **Deleting test data does not purge it at once**: deleted documents remain recoverable from point-in-time recovery for up to **7 days** and, if a weekly backup happens in between, from backups for up to **56 days** (section 1). Another reason to use synthetic data only.

### 3.4 Secrets and IAM: one secret per bot, one service account

- Enable Secret Manager in the platform project (**Costs**, owner step, new billed service, expected cents).
- One secret per bot: `futsal-bot-token-test` and later `futsal-bot-token-prod` (names indicative). Tokens are entered from standard input only; never in Git, Markdown, chat, shell history or logs.
- A new service account `$FUTSAL_SA` (for example `futsal-api@...`) runs `futsal-api` only. `roles/secretmanager.secretAccessor` is granted **on each futsal secret only, to `$FUTSAL_SA` only** (never project-wide, never to `platform-api@...` or the default compute account). `roles/iam.serviceAccountTokenCreator` (for `createCustomToken` via `signBlob`) is granted **on `$FUTSAL_SA` itself only**. No service account key is created or downloaded.
- `platform-api@...` gets nothing new. Check at the end: `gcloud projects get-iam-policy` and per-secret policies are listed in the release note, and the IAM diff is the two bindings above plus the Firestore role.

### 3.5 Rollback plan

| What | How | Note |
|---|---|---|
| Cloud Run `futsal-api` | send traffic back to the previous revision (`gcloud run services update-traffic futsal-api --to-revisions <prev>=100`), set the flag `FUTSAL_API_ENABLED=false`, or delete the service (nothing else depends on it) | `platform-api` is never changed, so its rollback is not needed |
| Rules and indexes | redeploy the previous release's ruleset from the saved export (before-state recorded in 3.2); additive indexes may stay | rules are one file: restore the whole previous file |
| Secret | disable the secret version (`gcloud secrets versions disable`) and revoke the test bot token in BotFather (`/revoke`) | the real bot is untouched until the switch |
| IAM | remove the bindings listed in 3.4 | |
| Data | delete the `TEST-` team through the API and delete test `apps/futsal` documents and test `access/u_*` documents and the test Auth users (owner session) | still in PITR/backups for up to 7/56 days; restoring a backup over the live database is forbidden without owner approval, it would also bring back deleted data |
| Cost | budget alert on the platform billing account (an alert, not a cap); `futsal-api` min instances 0, max 1 | alert amount chosen by the owner |

## 4. Cost table (what still applies)

Amounts are qualitative; prices were not checked, Blaze has no hard cap. Billing already exists (the platform project is on Blaze), so no billing link, no new project and no new bank account step.

| Item | "Costs"? | Expected | Notes |
|---|---|---|---|
| Secret Manager (new service in the platform project) | Costs | one or two secrets, few accesses: free tier or cents | needs enabling; the only newly billed service |
| New Cloud Run service `futsal-api` | Costs | free quota covers test traffic | min instances 0, max 1; later production traffic is the real cost driver, not tests |
| Cloud Build and Artifact Registry (source deploys) | Costs | free build minutes; image storage hundreds of MB | clean up old images; adds to the platform's existing image storage |
| Firestore reads, writes, storage in the shared database | Costs | inside the free quota today, tests add little | shared with family tools: the free tier is shared, not extra |
| PITR and backups storage | Costs | grows with the data, cents | already on; test data stays in them for 7/56 days |
| Firebase Auth custom tokens | usually free | free | do not enable the Identity Platform upgrade |
| Budget alert on the platform billing account | none | free | alert only |

Rough total: cents per month during tests. The owner should read the first invoice after the first deploy.

## 5. Telegram bot approach

- Phase T (first tests): a separate test bot, its token in Secret Manager `futsal-bot-token-test`, `/setdomain` = `$STAGING_DOMAIN` (the futsal Hosting `web.app` host). One domain per bot; `localhost` does not work with the widget.
- Phase P (after the tests and the owner's approval): the real bot, a new secret `futsal-bot-token-prod`, `/setdomain` = the final production domain (live and HTTPS first). The switch is a new revision with the other secret mounted, nothing else.
- The pop-up widget (PP-6) is checked in a real Telegram webview on a phone and in a desktop browser; the deep-link flow is the fallback (docs/04 5.2). The test bot must be revoked or deleted after phase P.

## 6. Owner manual checklist (in order)

Steps that cost money or change shared production are marked.

1. **Read and accept** section 8 (risks) and the rollback table. Choose the budget alert amount.
2. **Login**: `gcloud auth login` and `firebase login` on the owner machine (already active in the current session; check with `gcloud auth list` and `firebase projects:list`). The agent never logs in for the owner.
3. **Budget alert** on the platform billing account (Console, Billing, Budgets and alerts). Free, notification only.
4. **BotFather** (Telegram, the owner's account): `/newbot` for the TEST bot (name and username ending in `bot`); copy the token (shown once; `/revoke` regenerates it). Then `/setdomain`, choose the test bot, enter the futsal Hosting `web.app` host (`$STAGING_DOMAIN`).
5. **Enable Secret Manager** (Costs; shared production project): `gcloud services enable secretmanager.googleapis.com --project <platform project>`. The developer confirms any other API the futsal service needs (Cloud Run, Cloud Build, Artifact Registry are already used by `platform-api`).
6. **Create the secret** (Costs): `gcloud secrets create futsal-bot-token-test --replication-policy=automatic`, then `gcloud secrets versions add futsal-bot-token-test --data-file=-` and paste the token, Ctrl-D. Never `echo` the token, never a file in the repository.
7. **Create the service account** `$FUTSAL_SA` (shared production IAM): `gcloud iam service-accounts create futsal-api`.
8. **IAM bindings** (shared production IAM, owner approval): `secretAccessor` on that one secret for `$FUTSAL_SA`; `serviceAccountTokenCreator` on `$FUTSAL_SA` for itself; a Firestore role for `$FUTSAL_SA` as agreed with the developer (scope caveat in 3.2). No keys.
9. **Authorized domains**: add `$STAGING_DOMAIN` to the Firebase Auth Authorized domains of the platform project if the widget flow requires it (shared Auth settings; a later removal is in the rollback).
10. **Approve the Rules and API deploy** (section 7) after the diff-check and the whole-suite result are reported to you.
11. **Add yourself as the first Admin** with the owner-only bootstrap command of the `platform` repo (from the developer's port), using a throwaway Telegram account, with the explicit platform project id; it creates `apps/futsal/telegramIndex/<id>` and `access/u_<id>` with `apps: { futsal: 'editor' }`. No real Telegram ID in any repository file.
12. **Run the tests** with the four throwaway accounts; then approve or reject the switch to the real bot (new secret `futsal-bot-token-prod`, `/setdomain` of the final domain, new revision).
13. **Clean up**: remove the test team, test documents, test Auth users, revoke the test bot, disable the test secret.

Estimated owner time: 30 to 45 minutes for steps 1 to 9; no new project and no billing link.

## 7. First-deploy order (platform project)

Rules and API come from the `platform` repository, always with an explicit `--project vynogradskyi-platform` equivalent (the platform project id) and the futsal flag off first.

1. Local: both repositories' emulator suites green (`demo-platform`, `demo-futsal`), and the whole platform suite green before the change (baseline saved).
2. Diff-check: live Rules and indexes exported; the planned change is additions inside `apps/futsal` only.
3. Owner steps 4 to 9 of section 6 done.
4. Deploy additive Firestore Rules and indexes (`firebase deploy --only firestore:rules,firestore:indexes` with the explicit project). Re-run the whole platform suite and the production negative checks (existing apps unchanged).
5. Deploy `futsal-api` with `--no-traffic`-style isolation (new service flag off, or a tagged revision as in 3.1), `$FUTSAL_SA`, the test secret mounted, CORS = the test origin only. Check `/health` on the tag URL; check that `platform-api` revision, variables and traffic are unchanged (`gcloud run services describe platform-api` before and after).
6. Bootstrap the first Admin (owner step 11).
7. Test UI build (`VITE_PHASE2=real`) pointed at the tag URL from a local or preview origin; the production futsal Hosting site stays `off`.
8. Flag on for the futsal service only; smoke with the four throwaway accounts in a real Telegram webview and a desktop browser: login, team, invitation, join, save tactic, comment, remove member (5 s), hard team delete, Admin blindness; N49 locally against a production-configured verifier.
9. Record results (code, emulators, production-project tests separately) in `sdlc/deploy.md` and `sdlc/history.md`; clean up (rollback table, Data row).
10. Only after owner approval: the switch to the real bot and the public UI (PP-5 gate).

## 8. Risks accepted by the owner (decision 22.12.2026: no separate staging project)

- Shared production is touched: one Firestore, one Auth user pool, one IAM policy, one `firestore.rules` file that every family tool depends on. A mistake in a Rules deploy can break all tools at once. Mitigation: additive change, before/after diff, full test suite, saved previous ruleset, prompt rollback.
- Test data and test Telegram accounts live in the production database and Auth pool, and remain in PITR (7 days) and weekly backups (56 days) after deletion.
- The `futsal-api` service account has a project-wide Firestore role; Rules do not constrain Admin SDK access. Mitigated by code and tests only.
- Secret Manager becomes a newly enabled billed service in production; Cloud Run, Artifact Registry and Firestore usage are added to the shared bill (no hard cap on Blaze; budget alert only).
- Authorized domain list and Auth settings are shared and changed for the test origin.
- Not mitigated by this plan: no isolated place to rehearse the IAM and Secret Manager steps first, so the first time they run is on production. The owner accepts this and the order in section 7 is followed strictly.

Still open and unchanged: PP-5 (deploy mode), OQ-9 (legal check, photos), OQ-11 (product name), the retention wording of section 1 item 3, and the developer's confirmation of the separate service versus tagged revision (3.1), the owner-only bootstrap command and the exact API list.

## 9. Go-live execution log (23.12.2026, devops, owner "go" for runbook sections 1, 3, 5)

Status: **STOPPED at the Rules diff guard (step 3 of the go). Nothing deployed.** Project `vynogradskyi-platform`, region `europe-west1`, gcloud account is the owner's. No secret value was read; `gcloud secrets versions access` was never run. Evidence files are in the platform checkout's git-ignored `backups/futsal-golive-20261223/` (no secrets in them).

### 9.1 Baseline and rollback copies (done)

- Code: platform branch `feat/futsal-app`, commit `271e6e3585f2f6cd62a0badf4e9b79aa1da1fd93` (equal to `origin/feat/futsal-app`, clean tree).
- `platform-api` service YAML saved (`platform-api-before.yaml`). Latest ready revision and 100% traffic: `platform-api-00034-rij` (tag `selfcheck`); other tags (`candidate`, `asia-rc`, `s045`, `mediaids`, `calendar`, `caltoken`) point at older revisions. `GET /health` of `platform-api`: `{"ok":true,"revision":"platform-api-00034-rij"}`. Only one Cloud Run service exists in the region (`platform-api`).
- ACTIVE Firestore ruleset `7cc069b6-3b7c-436c-af58-fe9860a93816` (updated 15.12.2026), saved as `firestore-active.rules`, 170 lines, SHA-256 `45edf3dcbbd8...ca8fe4`. ACTIVE Storage ruleset `407167fa-58e8-48b9-a89c-d29ab885a35f`, saved as `storage-active.rules`, 103 lines, SHA-256 `8430224b61d3...1d35`.
- Project IAM policy saved before changes (`project-iam-before.json`).
- Baseline test counts on that commit (Java 21 from `openjdk@21`):

| Suite | Result |
|---|---|
| `npm run check` | 28 files, 340 passed, 2 skipped (342) |
| `npm run test:rules` (family tree, todo Storage, story photos Rules) | 110 passed |
| `npm run api:test` | 851 passed (43 files) + emulator 2 passed |
| `npm run test:futsal` | 104 (store and API over Firestore) + 38 (Rules) passed |
| `npm run test:futsal-auth` | 2 passed |
| `npm run test:futsal-admin` | 8 passed |

  Note: a first run of the emulator suites failed with "port taken" because another session (the asia worktree) was running its own emulator on the same default ports; it was not touched, and the suites were re-run once the ports were free (all green above). Parallel emulator runs on this machine collide.

### 9.2 APIs, service account, IAM (done, all reversible)

- `gcloud services list --enabled` already showed `secretmanager.googleapis.com` and `iamcredentials.googleapis.com` (plus run, cloudbuild, artifactregistry, firestore, firebaserules, billingbudgets). Nothing had to be enabled.
- Created service account `futsal-api@vynogradskyi-platform.iam.gserviceaccount.com`. No key.
- Granted exactly three bindings: `roles/iam.serviceAccountTokenCreator` on that service account itself; `roles/datastore.user` on the project; `roles/secretmanager.secretAccessor` on the secret `futsal-bot-token-test` only (version 1 enabled; verified with `versions list`, no access).
- Project policy diff before and after: one added member line (the new service account under `roles/datastore.user`). `platform-api@...` and the default compute account received nothing.

### 9.3 Rules diff guard: NOT OK, stop

`npm run futsal:rules-diff -- backups/futsal-golive-20261223/firestore-active.rules` printed `NOT OK: 102 non-futsal line(s) differ` (exit 1). The storage guard (`... storage-active.rules storage.rules`) printed `NOT OK: 31 non-futsal line(s) differ`. The extra lines are the **todo (Asia) rules** that exist on the branch base `codex/platform-foundation` but are not in the live ruleset (goals, stages, dutyChecks, savingsMonths, schoolSchedules, `apps/todo/admins`, `calendarBindings`, `nestedMediaReadable`, todo media paths and similar). So the branch's `firestore.rules` is the whole todo-inclusive file plus the futsal block; deploying it would also publish the unreleased todo rules, which the runbook forbids. Per the owner's instruction: no Rules deploy, no `futsal-api` deploy, nothing past this point. The full guard outputs are in `guard-firestore.txt` and `guard-storage.txt`.

Possible ways forward (owner and developer decision, not taken): (a) build a release branch from the live release line (as the earlier `release/story-034`) plus only the futsal block, then re-run the guard; (b) release the todo Rules deliberately, which is a separate decision for the todo work and its tests; (c) developer produces a rules file = live ruleset + futsal block only.

### 9.4 Not done (by the stop, or outside the authorization)

Rules deploy; `futsal-api` Cloud Run service; Firebase web app (the client config is needed only for the client build, runbook 7.2, so it was not created at this stage); flag, `FUTSAL_ORIGINS`, secret attachment; test Hosting site; first Admin.

### 9.5 Budget alert (read-only)

Billing account of the project: `billingAccounts/01E23F-88B553-E75DA6`, billing enabled. One budget exists: "Firebase Project vynogradskyi-platform", 30 PLN, alert thresholds 50%, 90%, 100% (notification only, no cap). `billingbudgets` API is enabled, permission was sufficient.

### 9.6 Rollback of what this session created

```
P=vynogradskyi-platform; SA=futsal-api@$P.iam.gserviceaccount.com
gcloud secrets remove-iam-policy-binding futsal-bot-token-test --project $P --member=serviceAccount:$SA --role=roles/secretmanager.secretAccessor
gcloud projects remove-iam-policy-binding $P --member=serviceAccount:$SA --role=roles/datastore.user
gcloud iam service-accounts remove-iam-policy-binding $SA --project $P --member=serviceAccount:$SA --role=roles/iam.serviceAccountTokenCreator
gcloud iam service-accounts delete $SA --project $P
```

Rules rollback (not needed, nothing deployed): redeploy `firestore-active.rules` (ruleset `7cc069b6-...`).

### 9.7 Resumed 23.12.2026: Rules and futsal-api deployed, flag OFF

Release code: platform branch `release/futsal-go-live`, commit `538b2a4d982d2367fd8df15b076d9bb22ebc168d` (live line `f4500d3` plus 8 futsal commits, no todo code; clean tree, equal to origin). This replaces the todo-inclusive `feat/futsal-app` build of 9.1 to 9.3. `git diff --stat f4500d3 538b2a4` outside futsal files touches only wiring (`app.ts`, `server.ts`, `policy.ts`, `familyTree/auth.ts`, rules, package files, CI, deploy doc); no existing test file was modified.

1. **Guard, fresh ruleset.** The ACTIVE rulesets were fetched again right before deploy: Firestore `7cc069b6-...` and Storage `407167fa-...`, byte-identical to the saved copies (they had not moved). `futsal:rules-diff` printed `OK: only futsal lines differ` for both Firestore and Storage.
2. **Rules deploy.** `npx firebase deploy --only firestore:rules,storage --project vynogradskyi-platform` (indexes not deployed). New ACTIVE rulesets: Firestore `b8189c59-d595-4ee1-82ef-67786a7a99e6`, Storage `36a0334c-d481-4812-ae6e-e1208b76245e` (both released 23.12.2026 15:39 UTC). Rollback: redeploy `backups/futsal-golive-20261223/firestore-active.rules` and `storage-active.rules` (one `firebase deploy` from a temp config pointing at them).
3. **Tests after the deploy** (Java 21, emulators, on the release commit): `check` 247 passed, 2 skipped; `test:rules` 109; `api:test` 828 + 2 emulator; `test:futsal` 104 + 38; `test:futsal-auth` 2; `test:futsal-admin` 8; all green. These counts are lower than the 9.1 baseline (340 / 110 / 851) only because `feat/futsal-app` also carried the unreleased todo code; the live-line baseline (identical family and todo suites) was measured by the developer on `f4500d3`, not by devops. `platform-api` `/health` after the Rules deploy: revision `platform-api-00034-rij`.
4. **Cloud Run `futsal-api`** (new service): `gcloud run deploy futsal-api --source api --region europe-west1 --project vynogradskyi-platform --service-account futsal-api@... --allow-unauthenticated --min-instances 0 --max-instances 1 --memory 1Gi --cpu 1 --concurrency 20 --timeout 300 --cpu-boost`. Revision `futsal-api-00001-2bc`, 100% traffic, URL host `futsal-api-665326195787.europe-west1.run.app`. Service YAML saved (`futsal-api-after.yaml`): no environment variables at all, no secret, service account `futsal-api@...`, the same cpu, memory, concurrency and timeout as `platform-api`.
5. **Checks.** `GET /health` 200 `{"ok":true,"revision":"futsal-api-00001-2bc"}` (boots with no env of the other apps). `GET /v1/futsal/session` 404 `{"code":"not_found"}` (flag off). `GET /v1/family-tree/stories` 404 (family tree is off in this service). The only WARNING log lines are those 404 requests. `platform-api`: latest ready revision `platform-api-00034-rij`, 100% traffic, service YAML byte-identical to the saved before copy.
6. **Not done, as authorized:** no flag, no `FUTSAL_ORIGINS`, no secret attached to the service, no Hosting, no Admin, no Firebase web app (needed only for the client build).

Rollback of this session's additions, in reverse order: `gcloud run services delete futsal-api --region europe-west1 --project vynogradskyi-platform`; redeploy the saved Firestore and Storage rules; then the IAM commands of 9.6.

Next owner steps: (1) create the test Hosting site and send its host, then `/setdomain` for the test bot; (2) "go" to set `FUTSAL_ORIGINS=https://<host>`, attach `futsal-bot-token-test` and switch `FUTSAL_API_ENABLED=true` (new revision); (3) the first Admin via `npm run futsal:admin` with the owner's Telegram id; (4) the Firebase web app config and client build (runbook 7.2).
