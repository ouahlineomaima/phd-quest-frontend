# Mission 1 verification

2026-11-30. Frontend baseline `f6c800c`, approved branch/worktree `feat/auth-stage-e` / `phd-quest-frontend-auth-stage-e`. Backend baseline `6179496`, existing `feat/auth-stage-b` worktree. No later mission, real-data migration, deployment, merge or push is performed.

## Reproduction and exact results

Use Node 24 and the existing lockfile. Browser verification requires the existing replica set and Mailpit, an explicit seed `AUTH_TEST_MONGODB_URI=mongodb://127.0.0.1:27017/phd_quest_auth_test?replicaSet=rs0&directConnection=true`, and **unused port 4300**. Stop only your own native auth dev server before running it. The test refuses an occupied port, owns its temporary Angular/API processes and UUID database, and closes those resources afterward. It never targets persistent auth-dev for account mutations.

```text
npm run build
npm run lint
npm run format:check
npm test
npm run test:auth:browser
```

| Final set                                                            | Individual cases passed | Parent groups passed | Total entries passed | Failures / skips / cancellations / todos |
| -------------------------------------------------------------------- | ----------------------: | -------------------: | -------------------: | ---------------------------------------- |
| Frontend unit/regression: 18 auth + 50 retained cases                |                      68 |                    0 |                   68 | 0 / 0 / 0 / 0                            |
| Native Angular/browser + owned actual API                            |                      15 |                    1 |                   16 | 0 / 0 / 0 / 0                            |
| Targeted existing backend auth unit suite, including new origin case |                      17 |                    0 |                   17 | 0 / 0 / 0 / 0                            |
| Unique combined totals                                               |                     100 |                    1 |                  101 | 0 / 0 / 0 / 0                            |

Frontend unit execution took 4.142 seconds; final browser execution took 48.253 seconds; backend unit execution took 3.109 seconds. Browser child assertions additionally cover actual resend delivery/supersession, known/unknown recovery equivalence, used/invalid/expired verification and reset links, and no token consumption on GET. They are not counted as extra Node test cases.

Production build, scoped lint with zero warnings, complete repository formatting and `git diff --check` pass. The production bundle contains the auth screens/transition, with no research shell chunks. Targeted backend checks cover exact localhost:4300, callback origin, wildcard/foreign redirect rejection, local/HTTPS cookies and production refusal. Backend application code/image is unchanged; the complete Stage D regression was not unnecessarily repeated.

Earlier diagnostics failed the browser fixture's abbreviated request-header inspection, keyboard startup readiness and immediate pre-render password-type assertion. The fixture now reads complete headers and waits for actual rendered state. Complete browser reruns pass; previous runs are excluded from unique totals. The first offline dependency restore lacked cached locked packages; normal locked `npm ci --ignore-scripts --no-audit --no-fund` then succeeded without dependency or lockfile changes.

## Acceptance matrix

| Criterion | Result                | Concrete evidence                                                                                                                                                                                                                                                           |
| --------- | --------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| E-M1-01   | PASS                  | Clean canonical frontend at `f6c800c`, registered worktrees/branches checked; only approved frontend worktree/branch created. Existing backend branch at `6179496` reused.                                                                                                  |
| E-M1-02   | PASS                  | Native localhost:4300 development server uses the local auth proxy to backend 3100. Final health and anonymous `/auth/me` checks verify normal runtime; browser mutations separately use the same proxy with an owned actual API/database.                                  |
| E-M1-03   | PASS                  | Browser login sets HttpOnly, Path=/, SameSite=Lax session cookie; JS cannot read it. Real proxy preserves Origin; 127.0.0.1 alias and missing-CSRF mutations reject. Flow/session CSRF and JSON headers are observed; no credentials in storage.                            |
| E-M1-04   | PASS                  | Signals distinguish all requested states. Unit and actual HTTP logs verify me → workspace → read-only initialization; CSRF fetch follows. Simultaneous bootstrap coalesces; network errors remain recoverable.                                                              |
| E-M1-05   | PASS                  | Protected legacy and `/app` navigation reaches login; authenticated/public-only and safe-return unit cases pass. External/encoded/control/dot destinations reject. Denied/error states expose only the non-research transition.                                             |
| E-M1-06   | PASS                  | Native browser signs in with exact leading/trailing spaces and Unicode, reads session/workspace and logs out with cookie removal. Unit ambiguous-logout case does not replay or claim success.                                                                              |
| E-M1-07   | PASS                  | Actual registration and SMTP/Mailpit delivery; resend creates a fresh token; explicit verification succeeds without automatic authentication. Page GET leaves tokens unconsumed; invalid/used/expired cases reject safely.                                                  |
| E-M1-08   | PASS                  | Known/unknown recovery feedback is identical with no unknown-account email. Explicit reset succeeds without a session; new-password login works. Reused, invalid and expired reset links reject.                                                                            |
| E-M1-09   | PASS, mocked provider | Browser popup uses backend-managed OIDC with actual PKCE/code/JWT/JWKS validation from the existing mock. Cancellation and collision fail safely, with no merge or provider token storage. Live Google is deferred.                                                         |
| E-M1-10   | PASS                  | Local credential/token failures remain local; 401, workspace-coded 403, CSRF errors, 429 and network/server errors are distinguished. Generation cancellation rejects stale flow/bootstrap/results and late interceptor errors; no mutation replay.                         |
| E-M1-11   | PASS                  | Existing branding/fonts/tokens, split layout, inline SVG, dark default and light theme; 16 committed screenshots cover six desktop screens in both themes and login/register in both mobile themes.                                                                         |
| E-M1-12   | PASS, basic coverage  | Browser checks at 1440/390 widths, six pages per theme, no horizontal overflow, labeled inputs, skip-link/keyboard/theme/password controls and visible focus. Screenshots inspected visually; reduced-motion preference exercised.                                          |
| E-M1-13   | PASS                  | Router never imports research shell/pages. Network audit permits only auth, workspace and GET initialization. All 13 research/control/activity collections remain empty in the owned scenario after every auth workflow.                                                    |
| E-M1-14   | PASS                  | 101 final entries pass with zero failures/skips; frontend production build, lint, formatting, existing regressions and targeted backend configuration/security units pass.                                                                                                  |
| E-M1-15   | PASS                  | Fresh read-only real/auth-dev fingerprints, counts/indexes/revision compare unchanged. Existing accounts are neither used nor reset. Both canonical source checkouts remain clean. Original app containers remain stopped as found.                                         |
| E-M1-16   | PASS                  | Only approved branch/worktree and native frontend added. Existing auth/Mongo/Mailpit services reused; no additional persistent database, image build or service. Auth service environment replacement is disclosed below. No later mission/migration/deployment/merge/push. |

## Visual evidence

All screenshots contain empty synthetic/public forms, with no real user records or action tokens. Screenshots are at 1440px desktop and 390px mobile widths. Six screens are also checked at mobile widths even where only desktop screenshots are retained.

| Screen       | Dark desktop                               | Light desktop                                | Mobile dark / light                                                                     |
| ------------ | ------------------------------------------ | -------------------------------------------- | --------------------------------------------------------------------------------------- |
| Welcome      | [Dark](screenshots/welcome-dark-1440.png)  | [Light](screenshots/welcome-light-1440.png)  | Layout checked                                                                          |
| Login        | [Dark](screenshots/login-dark-1440.png)    | [Light](screenshots/login-light-1440.png)    | [Dark](screenshots/login-dark-390.png) / [Light](screenshots/login-light-390.png)       |
| Register     | [Dark](screenshots/register-dark-1440.png) | [Light](screenshots/register-light-1440.png) | [Dark](screenshots/register-dark-390.png) / [Light](screenshots/register-light-390.png) |
| Verification | [Dark](screenshots/verify-dark-1440.png)   | [Light](screenshots/verify-light-1440.png)   | Layout checked                                                                          |
| Recovery     | [Dark](screenshots/forgot-dark-1440.png)   | [Light](screenshots/forgot-light-1440.png)   | Layout checked                                                                          |
| Reset        | [Dark](screenshots/reset-dark-1440.png)    | [Light](screenshots/reset-light-1440.png)    | Layout checked                                                                          |

![Desktop dark login](screenshots/login-dark-1440.png)

## Preservation and service boundaries

All five original PhD Quest containers were already stopped before the baseline attempt. Existing MongoDB and Mailpit were started; the same isolated auth service was recreated from its existing image to apply exact localhost:4300 environment configuration. No additional Docker service/container or persistent database was provisioned, and no image was rebuilt. The original frontend/backend remain stopped as found. Their recovery was not attempted because original backend startup executes legacy real-data write hooks. Their availability is therefore **not** claimed as a passing runtime check; their source and stored data are preserved.

Fresh real baseline: `2026-11-30T12:37:45.046Z`: **13 collections, 141 records, 30 indexes, revision 463**; final observation `13:13:03.143Z` matches all 13 collection fingerprints, counts, complete index definitions, ownership metadata and revision exactly. Fresh auth-dev baseline: `12:37:46.088Z`: **21 collections, five records, 54 indexes**; final observation `13:13:03.982Z` matches all 21 fingerprints/counts/index definitions/ownership metadata exactly, with zero additional collections. These supersede historical Stage D values. Snapshot helpers read sorted records in a snapshot transaction and retain only SHA-256/count/index metadata in OS temporary files; private records are never copied into fixtures or commits. Administrative namespace inspection finds **zero remaining owned auth-test databases**.

Normal native runtime is left running on localhost:4300 using backend 3100. HTTP checks return 200 for frontend root, proxied auth health and direct auth health; anonymous proxied `/auth/me` returns 401. Direct API preflight allows exactly `http://localhost:4300`; the 127.0.0.1 alias gets no allow-origin header. A forged-origin POST through the normal frontend proxy returns 403 before any flow/rate write. MongoDB, Mailpit and the existing isolated auth service are healthy. No valid persistent auth mutation is used for these checks.

All account mutations run in proven owned `phd_quest_auth_test_<UUID>` databases. No persistent auth-dev account/identity/membership/research record is registered, reset or adopted. Mailpit intentionally retains only this verification's additional synthetic messages, with UUID recipients prefixed `e-m1-` / `e-m1-expired-`; no existing mail is deleted or changed. No test password, token, cookie, provider response or database export is committed. Only public blank-form screenshots are retained.

## Readiness and unexecuted checks

Local commits: frontend `310f231` (auth foundation/screens and regression tests), `0c816fb` (keep both default/start:auth on isolated 4300); backend `b60ad59` (exact frontend origin configuration and targeted regression). A separate frontend documentation/screenshots commit follows. All work remains local on the approved branches; canonical backend/frontend remain clean at `99bc64d` / `f6c800c`.

**READY FOR MISSION 2 WITH EXTERNAL VALIDATION PENDING.** All 16 bounded Mission 1 criteria pass. Live Google and real Resend are deferred to Mission 3 and are not counted as verified. Production domains/proxies/cookies, real-provider popup/COOP behavior, manual screen-reader/full accessibility acceptance and later account/research/cross-tab integration remain unexecuted. Basic browser keyboard/layout checks do not replace them. Production startup remains refused, and real-data ownership/index migration remains Stage F.

See the [Mission 2 handoff](03-mission-2-handoff.md). Stop for explicit Mission 1 acceptance.
