# Feature 4.1 Phase A — frontend hotfix

Phase A is deployed and accepted: **25/25 local and 13/13 production manual checks passed**, user validated, including C3, with no outstanding blockers. Frontend hotfix `cb37eb74440c1c09a45bd749d08a708f599adae0` is contained in production merge `236cfbfdb6c9ce9e1cc4458a310c936b3278a182`; backend hotfix `e7afa9bd936c17d870e0d3d49892d5b457d235da` is contained in production merge `f13bc71b1829e51edc0e7205b0cc5f1b7f563d31`. This records user production acceptance and inspected Git ancestry, not a new live verification.

The remaining implementation/release text is the retained Phase A record. Phase B1 integrates its approved commits into unreleased main without committing; [PHASE-B1.md](PHASE-B1.md) records conflict resolutions and pending verification. No B1 tests, builds, lint or browser scenarios ran. Further commits, publication and deployment require approval. Focus current-state requests on repeated tab returns are an accepted deferred observation; further optimization waits until after Feature 4 publication.

## Behavior

- `AuthSession`: one equivalent token read/probe per generation; coherent authoritative bootstrap; stale-response cancellation; cached session CSRF reused for mutations.
- `AuthLifecycle`: 75ms lifecycle-event coalescing, bounded broadcast-ID deduplication and visible five-minute identity checks. Return/reconnection events reuse successful identity confirmation for 60 seconds instead of bypassing freshness; explicit account changes invalidate context immediately. Every API request still uses server-side session/permission validation.
- `SyncRecovery`: reusable scoped admission, Retry-After/body cooldowns, cross-tab non-secret cooldown hints and bounded network/5xx backoff. It never retries a research mutation. Context changes clear private pending work; IP deadlines remain applicable.
- `FocusTimer` / `visibleSyncLeader`: local display ticks, one visible browser-profile leader per account/workspace; running reads every 15s, paused every 60s, idle every 120s. Hidden periodic requests stop, but timers never automatically pause. Followers refresh initially, on return and on authoritative changes. Unsupported coordination falls back to bounded per-tab intervals.
- Temporary bootstrap failures recover through read-only checks; 429 is not interpreted as session expiry. Help & Guide explains waiting, server-recorded timers and inspecting ambiguous saves.
- Shared ResearchApi and gamification GETs coalesce, wait through scoped cooldowns and hidden-tab periods, and resume with bounded backoff. Authorization errors are never retried; private context changes cancel pending reads. Mutations do not enter this path. Silent endpoint error presentation still enforces private 401/permission failures.

## Focused verification

PASS: 41 frontend authentication/recovery/isolation checks, production build, scoped lint, and controlled-browser core/supplemental workflows. The representative hour made 96 requests with zero unexpected 429s; hidden intervals made none. Two same-account tabs made 7 recurring requests/10min; remote timer discovery reached both tabs in 120 simulated seconds. Separate local cadence replay measured 25→3 HTTP requests and 210→25 database commands/5min. One initial dashboard response completed at the start of the hourly measurement and is identified separately in the backend report.

Real browser revocation, expiration, account switching, sign-out, scoped cooldown and network/503 recovery passed. A focused regression also verifies recovery on return when bootstrap cooldown expired while hidden. Normal bootstrap keeps authoritative identity confirmation and one CSRF read; session/token lifetimes are unchanged. Live providers and production capacity tests were not rerun. Final manual acceptance is PASS — 25/25, user validated.

The C3 follow-up reproduced account identity exhaustion during successive tab returns followed by a limited reload. The narrow correction replaces the 1.5-second probe guard with 60-second successful-confirmation freshness; failed probes do not renew freshness, and cooldown recovery, explicit account changes and authoritative reload checks remain protected. The backend report records the before/after evidence. Existing runtime counters and paused acceptance data were inspected without reset. Help & Guide documents this behavior.

C3 follow-up PASS: all 36 affected authentication/recovery checks, targeted lint/format/whitespace and the controlled two-tab browser sequence. Forty returns now produce 2 CSRF requests instead of 23; account identity count is 10 instead of 31 before reload. Paused reload and explicit resume preserve measured time. Intentional background identity exhaustion preserves the authenticated shell, suppresses cooldown requests and recovers after expiry. Previous unaffected production-build and research-scope evidence is reused; no broad suite or backend build was repeated. The user has accepted the C3 correction as part of the final 25/25 checks.

Closure uses existing evidence exclusively. No tests, builds, lint, automated verification suites or browser acceptance scenarios were rerun. Final diff review found no blocking issue, unrelated feature, dependency/hosting change, secret, generated artifact or private evidence in the intended commit. The acceptance runtime/configuration, data and recovery artifacts are retained without restart.

## Acceptance

Isolated frontend: http://localhost:4301; backend: http://127.0.0.1:3101. Launch backend with `node scripts/auth-hotfix/cli.cjs start` in the backend repository. Its restricted ignored `.artifacts/auth-hotfix/ACCEPTANCE.private.md` contains synthetic login instructions. No real provider configuration is loaded.

Frontend child process: set `PHDQ_AUTH_PROXY_TARGET=http://127.0.0.1:3101`, then `ng serve --host localhost --port 4301 --proxy-config proxy.auth.cjs`. Normal 4200/3000 configuration is retained; its managed writers are stopped while their repositories serve the hotfix branch.

Check login/reload, Focus start/pause/resume/stop, hidden/visible transitions, two tabs, task-time review and second-account isolation. Browser regression tests use an additional disposable owned database, not these reusable acceptance fixtures or personal data.

The backend `docs/feature-4.1/PHASE-A.md` contains the full policy matrix, measured verification, security assessment, deployment order, rollback precautions and main/Phase B integration plan. Deploy backend before frontend after approval; no database migration is required. Preserve main's profile, roadmap, break lifecycle and social behavior during future cherry-picking. Do not release Feature 4 before Phase B.

Publication and deployment remain gated. Reconfirm production ancestry, retain existing production configuration and deploy backend first, then frontend promptly. Existing frontend API contracts remain supported, but old tabs need reload to adopt reduced polling. No migration or counter reset is required. A frontend-first code rollback followed by backend rollback remains possible; the old backend reinstates shared-budget starvation. Do not restore a database or erase subsequent activity. The backend report includes a documentation-only production smoke checklist; none of those production checks is marked executed or passed here.
