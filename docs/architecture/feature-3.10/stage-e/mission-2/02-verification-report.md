# Mission 2 verification

2026-11-30. **READY FOR MISSION 3 WITH EXTERNAL VALIDATION PENDING.** Mission 2 awaits explicit acceptance; this recommendation does not authorize later work.

## Final results

| Final set                                                                      | Individual cases | Parent groups | Entries passed | Failed / skipped / cancelled / todo |
| ------------------------------------------------------------------------------ | ---------------: | ------------: | -------------: | ----------------------------------- |
| Frontend: 22 auth, 9 private-scope, 50 retained regressions                    |               81 |             0 |             81 | 0 / 0 / 0 / 0                       |
| Focused backend authentication, empty/default intent, activity and portability |               67 |             7 |             74 | 0 / 0 / 0 / 0                       |
| Native Angular + owned actual API + SMTP + signed mock OIDC browser workflows  |               31 |             1 |             32 | 0 / 0 / 0 / 0                       |
| Unique combined final set                                                      |          **179** |         **8** |        **187** | **0 / 0 / 0 / 0**                   |

Final frontend unit duration: 6.622 seconds. Backend duration: 67.317 seconds. Final browser duration: 153.468 seconds. Assertions within a child case are not counted as additional cases. The final browser run includes the remounted breadcrumb correction and private draft/notification assertions. The subsequent connection-status wording change was production-built; it adds no behavior or API change.

Frontend production build, existing scoped lint with zero warnings, full repository formatting and diff checks pass. Backend auth TypeScript build, normal Nest build, existing scoped lint with zero warnings, full repository formatting and diff checks pass. The isolated Docker image also builds successfully. Final frontend build after the connection-label correction took 9.346 seconds. Resource-intensive test/build sets were run sequentially.

Use Node 24 and installed locked dependencies:

```text
# Frontend worktree
npm run build
npm run lint
npm run format:check
npm test
npm run test:auth:browser

# Backend worktree
npm run build:auth
npm run build
npm run lint
npm run format:check
node --test --test-concurrency=1 test/research-isolation/empty-intent.test.cjs test/research-isolation/initialization.test.cjs test/auth/unit.test.cjs test/auth/integration.test.cjs test/research-isolation/portability.test.cjs test/research-isolation/activity.test.cjs
```

Database tests require the existing replica set and `AUTH_TEST_MONGODB_URI=mongodb://127.0.0.1:27017/phd_quest_auth_test?replicaSet=rs0&directConnection=true`. The browser test requires existing Mailpit and free port 4300. It refuses an occupied port, owns its Angular/API processes and UUID database, and closes/drops only those owned resources. Stop only your own native auth frontend before running it. On this Windows host the test needs permission to terminate its own child process tree. Synthetic clocks and Mongoose timestamps are aligned in the owned process; elapsed recovery advances from a past instant without future-dating backups. No persistent auth-dev account is used for mutation tests.

## Acceptance evidence

| Criterion | Result                         | Concrete evidence                                                                                                                                                                                                                                                                                                                                                   |
| --------- | ------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| E-M2-01   | PASS                           | Actual email registration/SMTP/scanner-safe verification and direct Google signup without form credentials; existing Google identity returns the same account/workspace. Cancellation/collision reject safely.                                                                                                                                                      |
| E-M2-02   | PASS                           | Every research route mounts beneath the exact authenticated gate; legacy/protected navigation requires auth. Bootstrap metadata consistency tests reject mixed user/session/workspace and missing headers. Breadcrumbs are checked after remounts.                                                                                                                  |
| E-M2-03   | PASS                           | Browser visits dashboard, planning, goals, roadmap, skills, meetings, focus, achievements, settings and Help. Planning UI saves its signed command, task completion changes only A's XP, and retained server activity/portability tests exercise complete research graphs. This is focused integration coverage, not an exhaustive retest of every existing editor. |
| E-M2-04   | PASS                           | Browser confirms later default setup from persistent empty intent while retaining a custom goal. Actual concurrent Mongo tests verify idempotent defaults, preserved custom progress and transaction rollback.                                                                                                                                                      |
| E-M2-05   | PASS                           | Browser restores through setup's actual preview/confirmation, refetches new goal identities and retains `restored` intent. Empty/default commands cannot overwrite restore intent; empty v1 restores also covered server-side.                                                                                                                                      |
| E-M2-06   | PASS                           | Empty choice survives reload/logout/new authentication; two API instances see the same persisted intent. Concurrent commands create only intent, preserve custom records, reject unknown fields/CSRF/anonymous calls and roll back on failure or four authorization revocation races.                                                                               |
| E-M2-07   | PASS                           | Account page displays safe profile/workspace, current/other sessions and connected methods. Browser revokes another device, signs out all sessions and explicitly links Google.                                                                                                                                                                                     |
| E-M2-08   | PASS                           | Browser ages only its owned session proof, sees sensitive revocation denied, reauthenticates with the exact password and explicitly retries. Actual mock OIDC/PKCE/JWT tests retain collision and initiating-session linkage protections.                                                                                                                           |
| E-M2-09   | PASS                           | Delayed A response released after B login never publishes. A's edited draft/dialog, reference service and notification state clear; retained A HTTP writes and late private toast callbacks reject. Nine scoped-provider cases also cover cancellation, disposed APIs and opaque proof invalidation.                                                                |
| E-M2-10   | PASS                           | Actual shared-cookie tabs clear on logout and settle to B without A records. Persisted lifecycle events hide immediately; a real Edge BFCache hit returns with `pageshow.persisted === true` and revalidates before private presentation.                                                                                                                           |
| E-M2-11   | PASS                           | Independent A/B timers run together. A survives navigation, logout, a two-minute authoritative elapsed interval and explicit session expiry/relogin. Confirmed quoted-version discard retains history and rejects later application; retained backend cases verify exactly-once time and rewards.                                                                   |
| E-M2-12   | PASS                           | Real proxy preserves exact Origin/HttpOnly cookie/CSRF behavior; wrong origin and missing CSRF reject. Stale valid timer versions return 409. Backend workspace revisions and authorization fences remain tested. Network failure dispatches one attempt with no replay on reconnect.                                                                               |
| E-M2-13   | PASS                           | Browser invalidates its actual backup preview after an intervening scoped write, then restores through a fresh proof and discards obsolete IDs. Planning UI forwards the server proof; server portability cases verify operation/user/workspace/session/revision binding, root/checkpoint remapping and historical receipt/unverified-link preservation.            |
| E-M2-14   | PASS                           | Two independent authenticated browser contexts maintain separate goals, roadmap, XP and simultaneous timers. Same-context account switching and a delayed old response are also exercised.                                                                                                                                                                          |
| E-M2-15   | PASS, basic coverage           | 1440/390 widths in both themes, private and auth layout/overflow checks, labeled auth inputs, keyboard/skip link/theme/password controls and explicit keyboard cancellation. Thirty-eight synthetic screenshots retained and representative screenshots inspected. Full screen-reader certification is not claimed.                                                 |
| E-M2-16   | PASS                           | All 187 final entries and relevant builds/lint/format/diff checks pass. Unrelated Stage D suites were not repeated wholesale.                                                                                                                                                                                                                                       |
| E-M2-17   | PASS, TTL difference disclosed | Exact real research hashes/indexes/ownership/revision preserved; auth users/identities/sessions and all other non-rate collection hashes preserved. Only two transient rate buckets disappeared under the existing TTL policy. Canonical checkouts remain clean; no owned test DB remains.                                                                          |
| E-M2-18   | PASS                           | Same approved worktrees/branches and existing services only. Original app containers remain stopped. No new dependency, infrastructure, migration/owner designation, later mission, deployment, merge or push.                                                                                                                                                      |

## Preservation and runtime

Fresh read-only snapshots compare sorted record SHA-256 hashes, counts, ownership-field counts and index definitions. Only aggregate metadata is reported; database records, credentials and backup files are not committed.

| Database             | Before UTC   | After UTC    | Result                                                                                                                                                                                     |
| -------------------- | ------------ | ------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `phd_quest`          | 14:11:02.256 | 18:11:51.766 | All 13 collection digests identical; 141 records, 30 indexes, revision 463; ownership fields identical.                                                                                    |
| `phd_quest_auth_dev` | 14:11:02.890 | 18:11:51.351 | Same 21 collections and 54 indexes. Twenty collection digests identical, including 1 user, 1 identity, 2 sessions and development marker. Records 7 → 5 solely because rate buckets 2 → 0. |

Strict total-record equality correctly flags the auth-dev rate difference; it is not claimed as an exact database match. The existing `auth_rate_expiry` TTL index remains unchanged. Buckets expire at window start plus twice the configured window (maximum two hours); over four hours elapsed between snapshots. Their absence is consistent with normal TTL expiry. No persistent rate records were deleted or recreated by this task. A bounded audit asserts equality for every other collection and every index/ownership count. No new collection or index was added. Owned UUID auth-test namespaces remaining: **0**.

The local isolated auth backend was rebuilt from backend commit `1077716` and only `auth-backend` was recreated with `--no-deps --no-build`; image `0ec3a2d9569805a83bfca1dc64755668ea383e51b63456bc36371f9b118a2d09`. It is healthy on 3100. Native Angular 4300 is restored with the existing exact-origin proxy; both `/` and proxied `/api/health` return HTTP 200. Health reports API reachability, not database health. Existing MongoDB and Mailpit remain healthy. Original frontend/backend remain stopped as found; no volume operation or legacy startup ran. Existing Mailpit messages were preserved; tests added only synthetic local messages.

Canonical backend `99bc64d` and frontend `f6c800c` stay unchanged. Implementation commits: backend **`1077716`**, frontend **`0eddd8b`**. The final frontend commit containing this report also records the small connection-label correction. Nothing was pushed.

## Visual evidence and limits

Thirty-eight screenshots: 16 retained auth views, 16 private setup/account/dashboard/skills views, 4 additional connected-method/session views and 2 actual first-login views. See [browser evidence](browser-evidence.json) for the complete inventory.

| View         | Dark                                                                                                     | Light                                                                                                      |
| ------------ | -------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------- |
| Registration | [Desktop](screenshots/register-dark-1440.png), [mobile](screenshots/register-dark-390.png)               | [Desktop](screenshots/register-light-1440.png), [mobile](screenshots/register-light-390.png)               |
| First login  | [Three choices](screenshots/first-login-dark-1440.png)                                                   | [Three choices](screenshots/first-login-light-1440.png)                                                    |
| Account      | [Desktop](screenshots/account-dark-1440.png), [methods/mobile](screenshots/account-methods-dark-390.png) | [Desktop](screenshots/account-light-1440.png), [methods/mobile](screenshots/account-methods-light-390.png) |
| Research     | [Dashboard](screenshots/dashboard-dark-1440.png), [skills](screenshots/skills-dark-1440.png)             | [Dashboard](screenshots/dashboard-light-1440.png), [skills](screenshots/skills-light-1440.png)             |

Earlier diagnostic iterations exposed fixture clock/locator/metadata-cancellation issues, an Angular injection fixture and initial breadcrumb synchronization; these are corrected. Their repeated cases are not added to the unique final counts. Final failed/skipped/cancelled/todo counts are zero; this does not imply every development attempt passed.

Unexecuted external checks: live Google and Resend, real-provider popup/COOP behavior, production domain/proxy/secure-cookie validation and full screen-reader/accessibility acceptance. Additional browser engines and a comprehensive retest of every retained editor are not claimed. Original-app runtime smoke and real-data migration were deliberately not executed. These limits do not authorize starting Mission 3 or Stage F.
