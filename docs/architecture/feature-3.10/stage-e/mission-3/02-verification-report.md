# Mission 3 verification

2026-11-30. **Automated verification complete; ready for local credential entry.** Live activation and manual validation remain pending. The user's final clarification requires confirmation before rebuilding/recreating the isolated backend. READY FOR MANUAL VALIDATION has not yet been reached. **Strict preservation E-M3-15 fails because of external Docker-recovery differences disclosed below.** Stage E acceptance and Stage F are not authorized by this report.

## Final automated results

| Final set                                                          | Individual cases | Parent groups | Passed entries | Failed / skipped / cancelled / todo |
| ------------------------------------------------------------------ | ---------------: | ------------: | -------------: | ----------------------------------- |
| Frontend auth, private-scope and retained unit regressions         |               82 |             0 |             82 | 0 / 0 / 0 / 0                       |
| Backend auth, provider, workspace and research regressions         |              130 |            12 |            142 | 0 / 0 / 0 / 0                       |
| Actual Angular / API / SMTP / signed mock OIDC / browser workflows |               43 |             1 |             44 | 0 / 0 / 0 / 0                       |
| Unique combined final set                                          |          **255** |        **13** |        **268** | **0 / 0 / 0 / 0**                   |

Frontend unit duration: 6.256 seconds. Backend: 97.192 seconds. Browser process: 383.358 seconds (381.226-second parent). Assertions, loop iterations and diagnostic repetitions are not additional cases.

Both production builds, auth TypeScript build, existing scoped ESLint with zero warnings, repository-wide formatting and diff checks pass. Angular production generation took 32.715 seconds. Heavy builds/tests ran sequentially. No new dependency or infrastructure was installed. Docker image rebuild/application remains unexecuted pending local credential entry and explicit activation authorization.

The final browser run includes all eleven new editor scenarios plus installed Chrome smoke. It covers manual plan metadata, goal creation/editing/validation/reopening, optional task descriptions, duplicate/delete/reschedule, linked progress, focus duration/application/completion and exactly-once XP, roadmap year/title/checkpoint/progression, skill category/skill/proficiency/activity/evidence editors, conflicting drafts, supervisor/meeting/notes/action/archive workflows, weekly and roadmap imports, complete graph restore/remapping and user-B isolation. Goal creation succeeds with the header calendar response deliberately delayed. The original empty-date regression failed before the source fix and passes afterward.

Retained coverage verifies email registration/verification/resend/recovery/reset, actual signed mock OIDC code/PKCE/JWT/JWKS flows, explicit linking and collision refusal, session/recent-auth/revocation controls, CSRF/workspace permissions, default/restore/persistent empty intent, concurrent authority races, signed preview invalidation, delayed private responses, stale retained mutation services, cross-tab changes, actual BFCache admission/return, timer continuity/discard and exactly-once rewards. This closes Mission 2's main research-editor coverage gap; it is not an exhaustive test of every possible input combination.

Provider tests inject fake HTTP and keys, test explicit selection/recipient rejection/failure handling, retain Mailpit defaults and test/production restrictions, and verify Compose precedence. No real Google credentials or live Resend calls are used. The harness never reads `.env.auth`, refuses live options, and scrubs provider variables from its Angular child. Each browser case resets limiter fixtures only inside the proven owned auth-test database; production limits and backend limiter tests remain unchanged. The test frontend uses CI cache isolation and two workers, retaining native frontend 4300.

## Acceptance matrix

| Criterion | Result  | Evidence / remaining gate                                                                                                                                                                                    |
| --------- | ------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| E-M3-01   | PENDING | Correct common 4300 callback, example and safe status mechanism verified. Local Google credentials, activation and live callback remain pending.                                                             |
| E-M3-02   | PENDING | Explicit development Resend and exact single-recipient restriction pass mocked tests. Live activation/delivery is pending.                                                                                   |
| E-M3-03   | PASS    | Memory email, synthetic SMTP, signed mock OIDC, fake HTTP and harness live-option refusal; no automated live-provider use.                                                                                   |
| E-M3-04   | PENDING | Permanent account remains pending verification. User must request/receive/explicitly confirm verification after activation.                                                                                  |
| E-M3-05   | PENDING | Live Google linking/login and unchanged permanent identifiers require user authentication and consent. Mock coverage is not live evidence.                                                                   |
| E-M3-06   | PENDING | A separately authorized live Google signup identity has not been supplied. Permanent identity will not be unlinked/recreated.                                                                                |
| E-M3-07   | PENDING | User must verify real recovery delivery; permanent password reset remains unauthorized.                                                                                                                      |
| E-M3-08   | PASS    | Final auth, session, authorization and browser regressions pass.                                                                                                                                             |
| E-M3-09   | PASS    | Final actual authenticated editor/workflow scenarios pass across all retained research modules.                                                                                                              |
| E-M3-10   | PASS    | Two-user/delayed-response/cross-tab/actual BFCache checks, private-state disposal and authoritative timer continuity pass.                                                                                   |
| E-M3-11   | PASS    | Complete graph export/restore, fresh identities/refetch, signed imports/previews, stale versions and transaction races pass.                                                                                 |
| E-M3-12   | PENDING | Edge and Chrome, responsive layouts, keyboard/focus/landmarks and sampled contrast pass. Manual screen-reader acceptance and unavailable Firefox/WebKit remain unexecuted.                                   |
| E-M3-13   | PENDING | User visual and functional acceptance has not been reported.                                                                                                                                                 |
| E-M3-14   | PASS    | Both production builds, auth TypeScript build, scoped lint, repository formatting and diff checks pass.                                                                                                      |
| E-M3-15   | FAIL    | Research/account records and indexes are intact, but external Docker recovery changed legacy control revision and cleared the original Mailpit mailbox. Strict original-baseline preservation is not a PASS. |
| E-M3-16   | PASS    | Same worktrees/branches, no migration/owner designation/new infrastructure/dependency/deployment/merge/push. Originals auto-started externally and were returned to their previously stopped state.          |

## Preservation and Docker recovery

Read-only snapshots compare sorted record digests, counts, ownership fields and index definitions. Private records, raw snapshots, databases, backups, secrets and test logs stay outside Git. The sanitized [preservation evidence](preservation-evidence.json) retains the original failure and a separate post-recovery comparison; no baseline was rewritten to manufacture a PASS.

| Phase                                    | Real research                                            | Auth-dev                                   | Mailpit                                 |
| ---------------------------------------- | -------------------------------------------------------- | ------------------------------------------ | --------------------------------------- |
| Fresh baseline, 20:44 UTC                | 141 records / 13 collections / 30 indexes / revision 463 | 10 records / 21 collections / 54 indexes   | 53 original messages                    |
| Pre-crash comparison, 21:35 UTC          | Every digest/index/ownership count matched               | Every digest/index/ownership count matched | All originals present among 89 messages |
| User-confirmed recovery, 22:08 UTC       | Only `_application_control` digest changed; revision 465 | Every original digest/index matched        | Mailbox empty                           |
| Final resumed-test comparison, 22:16 UTC | Exactly matches recovery baseline, revision 465          | Exactly matches recovery baseline          | 6 newly delivered synthetic messages    |

Docker became unavailable during the prior attempt. After the user restored it, the original application containers had also auto-started. The agent stopped only those two containers immediately after discovery. The twelve research collections, all auth-dev account/identity/workspace records and all indexes still match the original baseline. Only the legacy control record changed, with revision 463 → 465. All 53 original Mailpit messages are missing after the recovery interval; there was no agent mailbox-deletion operation. No revision reset or message reconstruction was attempted. These differences require user review before Stage E acceptance.

The final resumed tests produced **zero persistent research/auth mutations**, zero index/ownership changes and zero transient-expiry differences against the recovery baseline. The permanent account remains pending verification, with its existing password identity and zero workspace memberships. No personal authentication, verification, reset, linking or journey choice was automated. Future deliberate user verification/linking/session/empty-intent changes must be accounted for separately.

At the final snapshot, owned auth-test namespaces remaining: **0**. Native frontend PID 25540 was retained. Existing MongoDB/Mailpit/isolated backend were healthy; originals were stopped. The isolated backend still uses the unchanged Mission 2 image `0ec3a2d9569805a83bfca1dc64755668ea383e51b63456bc36371f9b118a2d09`, restarted by Docker recovery at 22:07 UTC. No new image, provider configuration, volume operation or data migration was applied by the agent. Canonical backend `99bc64d` and frontend `f6c800c` remain clean and unchanged.

**Subsequent authorized activity:** after the final 22:16 UTC comparison, the user explicitly requested access to the original app on 4200 to save today's work and maintain their streak. The existing original backend 3000 and frontend 4200 were started without rebuilding and are healthy. They are intentionally left running. Their subsequent startup writes and manual user edits are authorized activity after the comparison, not an assertion that the original baseline remains frozen. Live-provider activation remains pending; no task completion or streak was fabricated by the agent.

## Visual evidence and limits

[Browser evidence](browser-evidence.json) inventories **70 synthetic screenshots**. Edge Chromium version: 158.0.4370.45; Chrome Chromium version: 158.0.8127.38. Both are Chromium-family browsers. Firefox and WebKit executables are unavailable; none were downloaded.

[Contrast evidence](contrast-evidence.json) records 32 route/theme/viewport samples: 1440 and 390 widths, dark/light, across dashboard/planning/goals/roadmap/skills/meetings/focus/achievements. Minimum sampled heading contrast is 14.77:1; minimum page-header description contrast is 5.80:1. These samples, keyboard focus and landmark checks are not a full WCAG audit or screen-reader certification. Desktop dashboard/skills and mobile connected-account/roadmap screenshots were inspected.

- [Mobile light roadmap](screenshots/editors-roadmap-light-390.png)
- [Desktop dark skills](screenshots/editors-skills-dark-1440.png)
- [Mobile connected accounts](screenshots/account-methods-light-390.png)

Earlier development iterations included corrected locator/label and async-completion fixtures, variable BFCache admission, synthetic rate-window exhaustion and startup failures during Docker unavailability. The editor-only diagnostic passed 14 cases plus one parent; an earlier combined diagnostic had 28 children plus one parent, with 26 entries passed and 3 failed. Those repetitions are excluded from final totals. All final browser entries pass; this does not imply every development attempt passed.

## Configuration checkpoint and commits

The ignored local file remains unchanged by the agent. Sanitized status reports file present/ignored, valid effective startup configuration, correct callback and no test issuer. Google credentials, explicit Resend selection, Resend key and allowed recipient are absent. `readyForActivation: false` / exit 1 is expected. No secret values were printed, read back or committed.

Enter credentials locally using [the configuration guide](01-live-provider-configuration.md), then confirm before backend activation/recreation. After approved activation, stop at READY FOR MANUAL VALIDATION and follow [the user acceptance guide](03-manual-acceptance-guide.md).

Local commits: backend **466f270** (guarded providers), **aff46a5** (external recovery disclosure), **a3fd84e** (authorized original-app access); frontend **9b9974b** (goal/calendar fix), **0540b8f** (complete browser suite and sanitized evidence). The documentation commit records this report. Nothing was pushed.

## Reproduction and remaining gates

Use Node 24 and existing locked dependencies. Build backend auth TypeScript first. The final backend command is:

```text
node --test --test-concurrency=1 test/auth/unit.test.cjs test/auth/providers.test.cjs test/auth/integration.test.cjs test/workspaces/unit.test.cjs test/workspaces/integration.test.cjs test/research-isolation/unit.test.cjs test/research-isolation/integration.test.cjs test/research-isolation/concurrency.test.cjs test/research-isolation/initialization.test.cjs test/research-isolation/empty-intent.test.cjs test/research-isolation/activity.test.cjs test/research-isolation/portability.test.cjs
```

Frontend: `npm test` and `npm run test:auth:browser`. Database/browser tests require `AUTH_TEST_MONGODB_URI=mongodb://127.0.0.1:27017/phd_quest_auth_test?replicaSet=rs0&directConnection=true`, existing Mailpit 1025/8025 and free port 4301. Only owned temporary processes and UUID databases are cleaned up. Never substitute persistent auth-dev, real research or an external API for the seed. The existing frontend 4300 stays running.

Unexecuted: live Google/Resend and real-provider popup/COOP behavior; permanent account verification/linking/login/recovery; separately authorized live Google signup; user visual/functional/keyboard/screen-reader acceptance; Firefox/WebKit; production domain/proxy/Secure-cookie checks (deployment deferred). Strict preservation differences remain for user review. No Stage F, real-data adoption, deployment, merge or push begins automatically.
