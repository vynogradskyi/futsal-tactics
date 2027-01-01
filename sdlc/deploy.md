# Deploy

Language: English. Written 2026-12-21 by devops from `docs/07-deploy-plan.md`, `docs/04-platform-integration.md`, `sdlc/project.md` ("Release") and the `asia-todo` precedent. The repository is PUBLIC: no secrets, no `.env` values and no tokens in this file. The Firebase project id is read from the local `.env` (`FIREBASE_PROJECT_ID`, not in Git) and is written below as `$FIREBASE_PROJECT_ID`. Anything not verified is marked **to confirm**.

## Addresses and configuration

| Parameter | Value |
|---|---|
| Repository | `https://github.com/vynogradskyi/futsal-tactics` (PUBLIC; HTTPS remote; local folder `futsal-tacticts` is a typo, not renamed) |
| Publish branch | `main` (fast-forward merge only) |
| Firebase project / Hosting site | separate Spark project, no billing account, no Analytics; id in `.env` (`FIREBASE_PROJECT_ID`); the default Hosting site has the same name |
| Control address | `https://<FIREBASE_PROJECT_ID>.web.app` (also `.firebaseapp.com`) |
| Custom domain | `futsal-tactics.vynogradskyi.com`. Added by the owner in GoDaddy (DNS) and in the Firebase Hosting wizard on 2026-12-21. Status (records correct, Connected, certificate issued) is **to confirm**: not verified by devops. DNS provider GoDaddy per the owner |
| Workflow | none. `.github/workflows/` does not exist: the unconfigured kit template was removed on 2026-12-21. No GitHub Actions runs before 1 January 2027 (owner decision, cost) |
| Publish folder | `public/` (`firebase.json`, `hosting.public`) |
| `.firebaserc` | does not exist; every command passes `--project "$FIREBASE_PROJECT_ID"`. Create it (or `firebase use`) only after the owner approves |
| Firebase CLI | 11.2.0 as installed locally (old; the `asia-todo` precedent pins 15.37.0). Works for the commands below; upgrade is **to confirm** (owner approves global installs) |
| Login | `firebase login` already done by the owner on his Mac with the Google account that owns the project. Devops never runs `firebase login` |
| Rewrites | none: an unknown path returns the real `404.html` with status 404 |

### Environments

| Environment | What | Address | State on 2026-12-21 |
|---|---|---|---|
| Local | `public/` built from the allow-list; no local server defined (`firebase emulators:start --only hosting` is a candidate, **to confirm**) | none | works |
| Preview channel `preview` | temporary Hosting channel, does not touch `live`, allowed on Spark | `https://<FIREBASE_PROJECT_ID>--preview-<hash>.web.app` (the exact URL is printed by the deploy command; hash not recorded here because it contains the project id) | deployed 2026-12-21, EXPIRES 2026-12-28 (`--expires 7d`); the owner opened it, the Firebase Auth "authorized domains" warning appeared (see notes for the real app) |
| Live | `live` channel of the default site | `https://<FIREBASE_PROJECT_ID>.web.app`, then the custom domain | 2026-12-22: the real app (phase 1 board) deployed by hand, see "Release 2026-12-22" |
| Emulators | Hosting emulator; Auth/Firestore emulators come with phase 2 in the `platform` repo | localhost | later, not set up |

Preview channel deploys, live deploys, DNS changes and `.firebaserc` each need the owner's "go" in the chat. Report the status of local, preview and live separately.

## Platform and tool delivery are separate

See `.kit/rules/platform.md`. Rules, ACL (`access/{uid}`), API and Authorized domains of `vynogradskyi-platform` are released from `vynogradskyi/platform`, not from this repository. This repository ships only the static site (Hosting config and `public/`). A Hosting rollback does not roll back anything in the platform. Today the site makes no backend calls (`connect-src 'none'`).

## Content policy for `public/`

`tools/build-public.mjs` builds `public/` from an explicit allow-list (no dependencies, no network). Hand-written and tracked: `public/index.html`, `public/404.html`, `public/robots.txt`. Generated (never edit): `public/prototype/index.html` (from `docs/design-prototype.html`), `public/probe/index.html` and `public/probe/probe.js` (from `tools/device-probe/`). The script fails on a missing file, a dotfile, an unexpected extension or any file outside the allow-list. Hosting has no authentication: the prototype and probe are approved as public with noindex; nothing private ever goes to `public/`.

## Deploy procedure (manual, from the owner's machine)

Prepare the shell without printing values: `cd /Users/vvinogradskiy/Private/futsal-tacticts && set -a; . ./.env; set +a`.

1. Gate check (see "Release gate" below).
2. Build and check: `node --check tools/build-public.mjs && node --check tools/device-probe/probe.js && node tools/build-public.mjs`. It must list the six files and print no `BUILD FAILED`.
3. Local sanity of headers config: `grep -c Content-Security-Policy firebase.json` (expect 1); no `rewrites` key in `firebase.json`.
4. Preview deploy (owner "go" required): `firebase hosting:channel:deploy preview --project "$FIREBASE_PROJECT_ID" --expires 7d`. The command prints the preview URL; keep it in the task, not in Git. A repeat deploy to the same channel name replaces its content and keeps the channel.
5. Smoke on the preview URL (`$URL`, without trailing slash), see "Post-deploy smoke checks".
6. Live deploy (separate owner "go"): `firebase deploy --only hosting --project "$FIREBASE_PROJECT_ID"`. Then smoke on `https://$FIREBASE_PROJECT_ID.web.app`. Pushing to Git is not a deploy.
7. Custom domain (owner works in the console and at GoDaddy; devops never guesses record values):
   - Hosting, Add custom domain `futsal-tactics.vynogradskyi.com`; the wizard shows the exact records (TXT for verification, CNAME to `<FIREBASE_PROJECT_ID>.web.app`, or A/AAAA). Only the records for host `futsal-tactics` are added; the apex, `www`, `todo` and all other records stay untouched. CAA records on `vynogradskyi.com`, if any, must allow the certificate authority named by Firebase (**to confirm**; owner checks GoDaddy).
   - Read-only verification by devops: `dig +short futsal-tactics.vynogradskyi.com CNAME`, `dig +short futsal-tactics.vynogradskyi.com TXT`, `curl -sI https://futsal-tactics.vynogradskyi.com/`, and the wizard status (Needs setup, Pending, Connected; the certificate normally takes minutes to hours, up to about 24 h).
   - "Domain added" does not mean "HTTPS works": call it ready only when `https://futsal-tactics.vynogradskyi.com/` returns 200 with a valid certificate, `http://` redirects to `https://`, and the smoke list passes on that host.
8. Record: add one line (date, what, up to 100 characters) to `sdlc/history.md` after each live release; update this file if the procedure changed.

### Post-deploy smoke checks (preview, then `web.app`, then the custom domain)

Headers expected on every path (from `firebase.json`): `x-robots-tag: noindex, nofollow, noarchive`, `x-content-type-options: nosniff`, `referrer-policy: no-referrer`, `x-frame-options: DENY`, `permissions-policy` (geolocation, microphone, camera, payment off), `cache-control: no-cache`, `content-security-policy` with `default-src 'none'`, `connect-src 'none'`, `worker-src 'self' blob:`. Check there are no duplicate headers.

```
URL=<preview, web.app or custom domain, no trailing slash>
for p in / /prototype/ /probe/ /probe/probe.js /robots.txt; do
  echo "== $p"; curl -sI "$URL$p" | grep -iE '^(HTTP|x-robots-tag|content-security-policy|cache-control|x-frame-options|referrer-policy|x-content-type-options|permissions-policy)'
done
curl -sI "$URL/probe"  | grep -iE '^(HTTP|location)'     # expect 301 or 302 to /probe/
curl -sI "$URL/nope/"  | grep -iE '^(HTTP|x-robots-tag)' # expect 404 and x-robots-tag
curl -s  "$URL/" | grep -ciE 'analytics|gtag|googletagmanager'  # expect 0
```

Then by hand: desktop Chrome DevTools on `/prototype/` and `/probe/` (Console: no "Refused to ..." CSP messages; Network: no request leaves the origin; no cookies); on the iPad and the iPhone in Safari (not a private tab) both pages open, buttons respond, the prototype produces a GIF and shows the preview, the probe runs (HTTPS gives `isSecureContext: yes`) and its report is copied by the owner; on the custom domain, valid certificate. Emulation and real-device results are recorded separately. Not verifiable before a deploy and so **to confirm** on the first preview run: headers exactly as served by Hosting, the `/probe` redirect, the 404 page, the real GIF path under the CSP in WebKit.

## Release gate (all must hold before a live deploy; preview needs 1 and 2)

1. The owner said "go" for this specific step in this chat (preview, live, domain, `.firebaserc` and any CI key are approved separately).
2. `git status` clean and read against `.gitignore`; `git log origin/main..main` and `git log main..origin/main` both empty (local `main` equals `origin/main`, fast-forward only); `node tools/build-public.mjs` passed; no secret, `.env`, probe report with device identifiers or private data in `public/`.
3. CSP check: `firebase.json` CSP unchanged since the last verified run, or, if changed, re-verified with the header set in a browser (zero violations in Chrome DevTools, as done locally in `docs/07` section 13); no `rewrites`, noindex still on.
4. Device probe when the change touches the probe, the prototype, headers or CSP: a real run on the iPhone 17 Pro and the 10.5-inch iPad over HTTPS in Safari, results compared with `[HYP]` items in `docs/06`; recorded with device, OS and Safari version (QA agrees readiness).
5. Once the app exists (STORY-094): `npm run check`, `npm run test:e2e` and the device pass for the changed areas are green and recorded; the guest board makes no request outside its own origin. Commands marked "planned" in `sdlc/project.md` are not claimed as run until they exist.
6. The costs/plan/access/deletion check below does not apply, or the owner confirmed it.

## Rollback

Rollback restores static files only. It does not undo DNS, certificates or anything in `vynogradskyi-platform`.

- Bad release: Firebase console, Hosting, Release history, the previous release, Rollback (instant, no rebuild). CLI alternative: `firebase hosting:clone <FIREBASE_PROJECT_ID>:<channel-or-version> <FIREBASE_PROJECT_ID>:live` (source can be a preview channel or `site:VERSION` from the console). The CLI 11.2.0 syntax is **to confirm** on first use; the console path is the primary one.
- Keep a git tag (for example `release-YYYY-MM-DD`) or a copy of the previous `public/` after each live deploy, because Hosting keeps only a limited number of versions; a rebuild is then always possible.
- Remove a preview channel early: `firebase hosting:channel:delete preview --project "$FIREBASE_PROJECT_ID"` (deletes a resource: owner approval). Otherwise it expires on its own (current one: 2026-12-28).
- Take the site offline: console Hosting, disable the site (or `firebase hosting:disable`). Needs the owner's approval.
- Remove the domain: console Hosting, Custom domains, Remove, and delete the TXT/CNAME records for host `futsal-tactics` at GoDaddy. Never leave a DNS record pointing at a removed site (subdomain-takeover risk). If the certificate stays pending for more than 24 h: check CAA records, a conflicting A/AAAA/CNAME on the same host, or a proxy in front.

## Secrets and variables

- Nothing secret is in Git, and none is needed for the current manual deploy. The owner's existing `firebase login` on his Mac is the only credential used; no token is created, printed or pasted.
- `.env` (ignored by Git, `.env.*` ignored except `.env.example`) holds `FIREBASE_PROJECT_ID` and `FIREBASE_PROJECT_NAME`. Load with `set -a; . ./.env; set +a`; never echo values into chat, documents or logs.
- GitHub access: only through the personal account, `GH_TOKEN="$(gh auth token -u vynogradskyi)" gh ...`. Git over HTTPS uses the already configured credential helper. SSH access and `gh` rights are separate things; do not run `gh auth login/switch/refresh`.
- Future manual GitHub workflow (NOT created, NOT approved; owner decision PP-5 and not before 1 January 2027): `workflow_dispatch` only, branch `main` only, as in `asia-todo`. It would need: repository variable `FIREBASE_PROJECT_ID` (not a secret) and a repository secret holding a service-account JSON key (name proposal `FIREBASE_SERVICE_ACCOUNT`; service account with `roles/firebasehosting.admin` only, in the Hosting project, not in the platform). The key goes straight into the encrypted secret, never to disk in the repo, never printed. Creating the account, key and secret is an access-granting step needing explicit owner approval. Actions must be pinned by commit SHA.

## Costs

- The Hosting project is on Spark with no billing account, and it stays that way. Do not attach billing and do not move it to Blaze. Spark has no overage: it stops serving over quota (figures such as 10 GB storage and about 360 MB/day transfer must be re-checked in the console, **to confirm**).
- Preview channels, `hosting:clone` and rollbacks cost nothing on Spark. GitHub Actions minutes are the owner's reason for no CI before 1 January 2027.
- Anything that could raise the bill or change a plan (Blaze, Cloud Run/Functions, Secret Manager, extra Hosting sites beyond quota, CI minutes, Storage) is reported to the owner first and needs confirmation before it is started.

## Release 2026-12-22: the real app

- Deployed by hand on the owner's explicit request: `npm run build && node tools/build-public.mjs`, then `firebase deploy --only hosting --project "$FIREBASE_PROJECT_ID"`. Hosting only; nothing that costs money.
- `public/` is now generated and git-ignored: `dist/` (app, service worker `sw.js`, `version.json`, hashed `assets/`) + `404.html` and `robots.txt` (still Disallow all and noindex headers, OQ-11 open) + `/prototype/` and `/probe/` (kept, own looser CSP). The old hand-written landing page is gone (the app is at `/`).
- `firebase.json` headers: app CSP `default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; font-src 'self'; img-src 'self' data: blob:; worker-src 'self' blob:; connect-src 'self'; manifest-src 'self'` (no inline script); `no-cache` everywhere except `/assets/**` (`public, max-age=31536000, immutable`); `/prototype/**` and `/probe/**` keep the static-page CSP. No rewrites.
- Verified before deploy: the Hosting emulator on a loopback port served `public/` with the real `firebase.json`; the e2e suite (88 tests, chromium and webkit: GIF export, offline reload through the service worker, update flow, zero foreign requests, no console errors) passed against it.
- Rollback: Firebase console, Hosting, Release history, "Rollback" on the previous release; or redeploy the previous commit (`git checkout <sha>`, build, deploy). Rollbacks are free on Spark.

## Release 2026-12-22 (second): Corner preset fix

- Commit 636bf87 (Corner preset taker behind the ball). Same procedure as above; deployed by hand on the owner's request, Hosting only, no cost. `version.json` changed from `c2afe8cfd161` to `68c4391d881e` and matches the local build.
- Local check: Hosting emulator on loopback 4173 (default port 5000 is taken on this Mac, so a temporary untracked config with an `emulators.hosting` port was used and deleted); Chromium smoke, offline, GIF and preset specs: 62 passed, zero CSP or console errors.
- Live check on the custom domain: `/`, `/sw.js`, `/version.json` 200 with the expected headers (noindex, nosniff, no-referrer, DENY, app CSP, `no-cache`), `/nope` 404, `http://` 301 to https, no analytics strings, smoke spec against the live domain passed.
- Rollback: console Hosting, Release history, previous release (version `c2afe8cfd161`), Rollback; or check out 5c1f9a2's successor `d62efa0`, build, deploy.

## Release 2026-12-22 (third): Out and Start attack preset overlap fix

- Commit edefda6 (Out taker and Start attack ball no longer overlap, DS 8.17). Same procedure; deployed by hand on the owner's request, Hosting only, no cost. `version.json` changed from `68c4391d881e` to `c4e18c6791f4` and matches the local build.
- Local check: Hosting emulator on loopback 4173 with a temporary untracked config (deleted); Chromium smoke, offline, GIF and preset specs: 64 passed, no CSP or console errors.
- Live check on the custom domain: `/`, `/sw.js`, `/version.json` 200 with the expected headers (noindex, nosniff, no-referrer, DENY, app CSP, `no-cache`), `/nope` 404, `http://` 301, no analytics strings, smoke spec against the live domain passed (temporary config with the live baseURL, deleted).
- Rollback: console Hosting, Release history, previous release (version `68c4391d881e`), Rollback; or check out `b94657a`, build, deploy.

## Release 2026-12-22 (fourth): ball sticks to a player (STORY-134)

- Commit 617602b (the ball sticks to a player and moves with them, docs/02 4.4.1). Same procedure; deployed by hand on the owner's request, Hosting only, no cost. `version.json` changed from `c4e18c6791f4` to `0a7bf1958435` and matches the local build.
- Local check: Hosting emulator on loopback 4199 with a temporary untracked config (deleted); smoke, offline, GIF, preset and possession specs in Chromium and WebKit: 137 passed, 1 skipped.
- Live check on the custom domain: `/`, `/sw.js`, `/version.json` 200, `/` with the expected headers (noindex, nosniff, no-referrer, DENY, app CSP, `no-cache`), `/nope` 404, `http://` 301, smoke and possession specs against the live domain: 12 passed.
- Not done: the manual pass on the iPhone and iPad (release gate 3) for the new ball gestures.
- Rollback: console Hosting, Release history, previous release (version `c4e18c6791f4`), Rollback; or check out `979dc20`, build, deploy.

## Release 2026-12-22 (fifth): Corner taker and Start defence preset overlap fix

- Commit 8887229 (Corner taker and Start defence pivots clear of the ball at 360 px, DS 8.17). Same procedure; deployed by hand on the owner's request, Hosting only, no cost. `version.json` changed from `0a7bf1958435` to `f2dad89985a9` and matches the local build.
- Local check: Hosting served on loopback 4211 with a temporary untracked config (the `emulators:only` command is not available in this CLI, `firebase serve --only hosting` was used; config deleted); smoke, offline, GIF, preset and possession specs in Chromium: 69 passed, no CSP or console errors.
- Live check on the custom domain: `/`, `/sw.js`, `/version.json` 200 with the expected headers (noindex, nosniff, no-referrer, DENY, app CSP, `no-cache`), `/nope` 404, `http://` 301, no analytics strings, smoke, preset and possession specs against the live domain: 38 passed (temporary config, deleted).
- Rollback: console Hosting, Release history, previous release (version `0a7bf1958435`), Rollback; or check out `df2cee0`, build, deploy.

## Release 2026-12-22 (sixth): main with phase 2 code behind the build flag, flag OFF

- Commit 9a6a72a. Deployed by hand on the owner's explicit request, Hosting only, no cost; no Firestore rules, indexes, functions, Auth or DNS touched. Build: plain `npm run build` with `VITE_PHASE2` unset in the shell and absent from `.env` (default `off`), then `node tools/build-public.mjs`. `version.json` changed from `f2dad89985a9` to `ad1f4fa4f984` and matches the local build.
- Bundle check: `tests/unit/offBuild.test.ts` passed (4 tests); the built `public/` (index, `sw.js`, assets) has zero hits for firebase, firestore, telegram, phase2, session/fake storage keys, googleapis and identitytoolkit; the only network call is the same-origin `fetch` in the service worker and the update check.
- Local check: `firebase serve --only hosting` on loopback 4311 with a temporary untracked Playwright config (deleted); smoke, offline, GIF, preset, possession, QA and persistence specs in Chromium and WebKit: 149 passed, 1 skipped (heap test, Chromium only); guest zero-request guard and no console or CSP errors passed.
- Live check on the custom domain: `/`, `/sw.js`, `/version.json` 200 with the expected headers, `/nope` 404, `http://` 301, no analytics or Firebase strings, smoke, possession and preset specs against the live domain: 38 passed (temporary config, deleted).
- Rollback: console Hosting, Release history, previous release (version `f2dad89985a9`), Rollback; or check out `8887229`, build with the flag unset, deploy.

## Not approved yet (do not start or decide)

- PP-1: any change in the shared `vynogradskyi-platform` (appId `futsal`, Rules, ACL, API routes, Authentication Authorized domains, API CORS). These are tasks in `vynogradskyi/platform`.
- Secret Manager and any Telegram bot secret; creating or configuring a Telegram bot (BotFather `/setdomain` included); PP-6 (login front end).
- PP-5 for the real app: automatic deploy on push, CI service account and secret, and the deploy mode for the real app (manual is the working assumption).
- PP-3 (write path), PP-4 (GitHub account for the private `platform` repo), OQ-11 (product name; blocks repo name, bot name and a firm domain commitment), OQ-D3 (Firestore backups), OQ-9 (minors' photos).
- Also needing the owner's go each time: `.firebaserc`, a Firebase CLI upgrade, deleting a channel or a site, DNS changes.

## Notes for the future real app (phase 1 app and later)

- (Done 2026-12-22 for the phase 1 app, see "Release 2026-12-22".) For phase 2 revisit CSP (`default-src 'none'`, `connect-src 'none'` and `'unsafe-inline'` are for static pages only; do not copy them into the app), `connect-src 'self'` at least for `version.json` and the service worker, then the platform API origin and Google APIs for phase 2 (the precedent used `https://*.googleapis.com` and the `platform-api` Cloud Run host; ship report-only first), and `frame-src https://oauth.telegram.org` plus `script-src https://telegram.org` if the Telegram widget is used (PP-6), and a `Cross-Origin-Opener-Policy: same-origin-allow-popups` for popup login.
- Service worker: `Cache-Control: no-cache` for `sw.js`, `index.html` and `version.json`; long-lived `public, max-age=31536000, immutable` only for hashed `/assets/**`; the worker needs `worker-src 'self'`. Add an SPA rewrite to `index.html` only for the real app routes, and keep a real 404 for static paths.
- `tools/build-public.mjs` allow-list will include the Vite output (`dist`); the "unexpected file" checks stay.
- Telegram BotFather `/setdomain` allows one domain per bot: the production bot uses `futsal-tactics.vynogradskyi.com`; staging bots use the `web.app` address. Do not bind a test bot to the production domain by accident. The login widget needs the domain live over HTTPS first.
- Firebase Auth authorized domains: on 2026-12-21 the owner saw an auth sync warning on the preview-channel URL (the preview host is not in the authorized domains of the project it was opened against). Adding domains to Authorized domains of `vynogradskyi-platform` is a PP-1 change from the `platform` repo, add-only, owner-approved. Preview channel hosts are separate hostnames, so login can only be tested on `web.app` or the custom domain once they are authorized (**to confirm** which Auth project the warning came from and whether it matters while the site has no Firebase SDK).
- Telegram in-app browser and Add to Home Screen need real HTTPS; test them on the preview URL or live.

## Test login round, 2026-12-24 (backend on, real client deployed)

- Owner decision 2026-12-24: test the Telegram login on the live site with the test bot (no separate test site).
- Backend: a new revision `futsal-api-00002-t5x` of the separate `futsal-api` service, flag on, exact origin of the live site, bot token mounted from Secret Manager (a reference, not a value). Previous revision `futsal-api-00001-2bc` (flag off). `platform-api` unchanged (revision 00034 at 100%). Checks: no-token session 403, bad login payload 400, unknown origin gets no CORS header, preflight from the live origin exact.
- A Firebase web app for the futsal client was created in the platform project; its public config lives only in a git-ignored `.env.real` (build: `set -a; . ./.env.real; set +a; npm run build; node tools/build-public.mjs`).
- Client: the eval blocker was fixed in code (own button plus the Telegram pop-up API, no `unsafe-eval`). Real build (`VITE_PHASE2=real` from the git-ignored `.env.real`), Hosting only, version `6cf241f19b1b` (was `ad1f4fa4f984`). CSP additions: `script-src https://telegram.org`, `connect-src` the API host, Firestore, Firebase Auth and `https://oauth.telegram.org`; no frame-src; SPA rewrites for the account routes. Local: Hosting emulator, guest zero-request guard, phase 1 specs (Chromium, WebKit smoke) green. Live: `/`, `/sw.js`, `/version.json`, `/join`, `/login` 200, `/nope/` 404, headers as intended, guest guard green on the live domain.
- Hosting rollback: `firebase hosting:rollback` (previous release, version `ad1f4fa4f984`) or the previous release in the console.
- Backend rollback: `gcloud run services update-traffic futsal-api --to-revisions futsal-api-00001-2bc=100 --region europe-west1` (flag off again).

## Release 2026-12-25: phase 2 completion (owner: "deploy everything")

- Order done: rules check, IAM, `futsal-api` new revision, traffic switch, Hosting. Rules and indexes were NOT deployed: the live rulesets (saved to `/tmp`, outside Git) are byte-identical to the platform branch `feat/futsal-completion` (`f145348`), and `futsal:rules-diff` printed OK for Firestore and Storage.
- IAM: custom role `futsalAuthUserDelete` (project level; only `firebaseauth.users.delete` and `firebaseauth.users.get`) bound to the futsal service account. `roles/firebaseauth.admin` is not used. Existing roles of that account unchanged.
- `futsal-api`: revision `futsal-api-00004-rov` (deployed `--no-traffic`, tag `completion`), request timeout 300 s, `FUTSAL_API_ENABLED`, `FUTSAL_ORIGINS` and the `futsal-bot-token-test` secret reference kept. Smoke on the tagged URL: health 200, session without token 403, CORS exact origin and no header for a foreign origin, new routes answer 403 without a token, no ERROR logs. Then 100% at once; previous revision `futsal-api-00002-t5x` is at 0%. `platform-api` untouched (latest ready revision `platform-api-00034-rij`).
- Hosting: real build (`.env.real`), version `4443437b0789` (was `6cf241f19b1b`), includes the `/privacy` rewrite. `/privacy/` 200. `tests/e2e-real/guest.spec.ts` against the live domain: 3 passed. Local `dist/` and `public/` rebuilt as the guest off build (version `110fd7511cfd`).
- Not verified: Save and createTeam with a signed-in session (needs a Telegram login), the new routes with a real session (account delete, privacy, comment edit), `futsal:auth-sweep` against live.
- Rollback, reverse order: (1) client: `firebase hosting:rollback --project "$FIREBASE_PROJECT_ID"` (previous version); (2) server: `gcloud run services update-traffic futsal-api --to-revisions futsal-api-00002-t5x=100 --region europe-west1 --project vynogradskyi-platform` (counters may drift on the old revision; the new code heals them); (3) IAM: `gcloud projects remove-iam-policy-binding vynogradskyi-platform --member=serviceAccount:futsal-api@vynogradskyi-platform.iam.gserviceaccount.com --role=projects/vynogradskyi-platform/roles/futsalAuthUserDelete` (the role can then be deleted). After any `erase_auth_user_failed` log line run `npm run futsal:auth-sweep` in the platform checkout (dry run first, `--apply` after).

## Release 2026-12-25 (second): view switcher and menu close (STORY-143, BUG-002)

- Owner: "merge and deploy". Client-only Hosting deploy; no Cloud Run, IAM, Rules or Firestore change. Merged fast-forward into `main` (commit 1da629b after a rebase onto the owner's backlog commit 8809200), feature branch deleted locally and on origin.
- Real build (`.env.real`), `firebase deploy --only hosting`: version `b30a70769fad` (was `4443437b0789`). `version.json` matches on the custom domain and on `web.app`; `/`, `/privacy/`, `/join/` 200; the deployed bundle contains the "Enter the team" string; `tests/e2e-real/guest.spec.ts` against the live domain: 3 passed.
- Not verified: the switcher and the menu close with a signed-in session (needs a Telegram login); STORY-143 TC-12 (manual, VoiceOver and designer sign-off).
- Local `dist/` and `public/` rebuilt as the guest off build (version `f9e767b08687`).
- Rollback: `firebase hosting:rollback --project "$FIREBASE_PROJECT_ID"` (previous version `4443437b0789`).

## Release 2026-12-26: product rename (OQ-11)

- Owner: "merge and deploy". Client-only Hosting deploy; no Cloud Run, IAM, Rules or Firestore change. Commit 01da7e5 (product name is Futsal Tactics) merged fast-forward into `main` (main had not moved, no rebase), pushed; branch deleted locally (never on origin). Before the merge: `npm run check`, the smoke spec (Chromium, WebKit) and `npm run test:goldens` green.
- Real build (`.env.real`), `firebase deploy --only hosting`: version `32f63950756a` (was `b30a70769fad`). `version.json` matches on the custom domain and on `web.app`; `/`, `/privacy/`, `/join/` 200; the served `index.html` title is "Futsal Tactics"; `tests/e2e-real/guest.spec.ts` against the live domain: 3 passed.
- Not verified: anything with a signed-in session (needs a Telegram login).
- Local `dist/` and `public/` rebuilt as the guest off build (`VITE_PHASE2=off`).
- Rollback: `firebase hosting:rollback --project "$FIREBASE_PROJECT_ID"` (previous version `b30a70769fad`).

## Release 2026-12-31: side menu shell (STORY-150)

- Owner: "merge and deploy". Client-only Hosting deploy; no Cloud Run, IAM, Rules or Firestore change. Commit 27862d0 merged fast-forward into `main` (main had not moved, no rebase), pushed; branch deleted locally and on origin.
- Real build (`.env.real`), `firebase deploy --only hosting`: version `1310f03eac74` (was `32f63950756a`). `version.json` matches on the custom domain and on `web.app`; `/`, `/privacy/`, `/join/` 200; the deployed bundle contains the "Team Library" string; `tests/e2e-real/guest.spec.ts` (`playwright.real.config.ts`) against the live domain: 3 passed.
- Not verified: the menu with a signed-in session (needs a Telegram login); STORY-150 TC-12 (manual) and the designer sign-off.
- Local `dist/` and `public/` rebuilt as the guest off build (`VITE_PHASE2=off`, version `0c77f9ecdbf3`).
- Rollback: `firebase hosting:rollback --project "$FIREBASE_PROJECT_ID"` (previous version `32f63950756a`).

## Release 2027-01-01: EPIC-018 stack (STORY-151, 152, 153, 149)

- Owner: "merge and deploy". Client-only Hosting deploy; no Cloud Run, IAM, Rules, Firestore or Secret Manager change; no GitHub Actions run. The stacked branches (`feat/settings-shell`, `feat/view-controls`, `feat/settings-sheet-phone`, `feat/positions-panel`) were merged fast-forward into `main` (tip 86d0364; `main` had two local docs commits, 55e266f and ec3f249, which were the stack base, so no rebase), pushed with `git push origin main` (f62c588..86d0364). Feature branches are kept (local and on origin).
- Before the deploy, on the merged tip: `npm run check` green (guest entry 95.95 kB of 200, phase 2 chunks 114.25 kB of 150); `npm run test:e2e` (Chromium and WebKit, `--workers=3`): 841 passed, 3 skipped; `npm run test:e2e:p2`: 870 passed, 11 skipped, 1 failed: WebKit `qa-exploratory.spec.ts:259` (QA keyboard only: save a tactic, open it, comment). NEW flake: it fails intermittently in isolation too (2 of 6 runs on the old base ec3f249, before this stack), so it is not caused by these stories; record it with the known flakes. `npm run test:goldens` was not run (no change in `src/render`, `src/gif` or the tokens is claimed; not verified by devops).
- Real build (`.env.real`, `VITE_PHASE2=real`), `firebase deploy --only hosting`: version `7160a6c79b1e` (was `1310f03eac74`). `version.json` matches on the custom domain and on `web.app`; `/`, `/privacy/`, `/join/`, `/sw.js` 200, `/nope/` 404; the bundle contains "Positions". `tests/e2e-real/guest.spec.ts` (`playwright.real.config.ts`, with `EXPECT_BOT_ID` read from the git-ignored env) against the live domain: 3 passed. A separate Chromium probe of the live guest board: the Positions panel is open in the right slot, the only request origin is the site itself, no console errors.
- Not verified: the side-menu strip and the drawer (they exist for a signed-in person only, the guest has no menu, so they are not visible live without a Telegram login); the owner's device passes and the designer's sign-offs (TC-151-04, TC-153-10, STORY-152 and 149 checks).
- Local `dist/` and `public/` rebuilt as the guest off build (`VITE_PHASE2` unset, version `cd2e0f12250b`).
- Rollback: `firebase hosting:rollback --project "$FIREBASE_PROJECT_ID"` (previous version `1310f03eac74`).
