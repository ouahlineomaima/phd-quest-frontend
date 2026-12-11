# Feature 4 — Friends & Competitions: closed locally

Final release closure: B4 and B5 are owner approved, including all 9 final manual checks and Privacy/Terms wording. See [RELEASE-CLOSURE.md](RELEASE-CLOSURE.md) for current status, the fresh production-backup blocker and exact release/rollback instructions. Original runtime and release-prerequisite notes below are historical; no production release has occurred.

**11 December 2026: PASS — user validated all 43 original checks, all 14 refinements and all 22 final manual checks.** Friend-code sending is confirmed; no blocking issue remains. This record supersedes earlier pending manual-acceptance statements. Do not sum these overlapping check groups as distinct automated cases.

Accepted scope: Social navigation, direct email/code requests, researcher privacy, five-metric/three-period leaderboards, target races/score challenges, invitations/rule renewal/leave/cancel, immutable server results, named persistent notifications, branded local emails, silent background refresh, authoritative queued victory celebrations and unchanged research/security behavior. All F4-01 through F4-14 are user approved; the detailed matrix is in the sibling backend `docs/feature-4/FINAL-ACCEPTANCE.md`.

The user explicitly accepts other users' notifications arriving on the next visible thirty-second poll. [Feature 6 event-driven delivery](FEATURE-6-BACKLOG.md) remains deferred; evaluate SSE/WebSockets, reconnect, missed events, auth, hosting and resources then. No new function/redesign is introduced during closure.

## Verification and documentation

Reuse the unchanged accepted implementation evidence:22 frontend regressions (social/private scope/achievement queue),9 backend integration/refinement results,29 earlier social results, 61 affected existing research/auth/Focus/resource results, real multi-account browser workflows and local Mailpit renders. Both production builds, affected lint/format/whitespace and secret scans passed. No expensive browser/build/provider replay is required for documentation-only closure. Fresh inexpensive closure checks are recorded in the backend acceptance report.

The accepted interface follows the [Design System](../feature-3.13/DESIGN-SYSTEM.md); [implementation](IMPLEMENTATION.md) and [refinements](REFINEMENTS.md) document the scoped state architecture, refresh cause/fix, lifecycle/claims and limitations. Mandatory Help & Guide impact assessment is retained in AGENTS.md; existing in-app social guidance is current and no additional user-facing content is needed for this closure. Authentication guards, original routes, research functionality, JSON contracts and provider/production configuration remain unchanged.

## Local runtime and Git policy

The normal UX-demo environment is restored: canonical frontend `http://localhost:4200`, backend 3000, existing `phd_quest_ux_demo` configuration/data. Sign in with existing UX-demo credentials; acceptance sessions are not reused across databases. The original research/control digest is unchanged.

The six-account acceptance database and all latest activity/private credentials/artifacts are retained. From the backend repository with Node 24, `node scripts/social-acceptance/cli.cjs use` reactivates it; `normal` returns to the regular demo. Do not seed/reset to switch environments. The detailed local guide and current credentials remain ignored under backend `.artifacts/social-acceptance/`.

The user authorizes separate local frontend/backend Feature 4 commits after checks. Both repositories stay on main and clean after committing only Feature 4 changes/docs. Future changes remain uncommitted by default until explicit approval. No push, production PR, merge, deployment, new provider configuration or production data operation is authorized by closure.

## Release handoff

The sibling backend `docs/feature-4/RELEASE-PLAN.md` is the production runbook: entire outgoing history (including locally accepted Features 3.13–3.15), fresh encrypted operational backup/isolated restore proof, database identity/additive collections/indexes, backward-compatible backend-first deployment, verified-domain email and a small exact-email beta allowlist. Old backend rollback can fail even after empty additive collections are created; never delete new fields/collections or overwrite later research to force rollback. Research JSON is not full social/account disaster recovery. Production preflight, real delivery, rollout and production acceptance remain unexecuted, requiring separate approval.

Known limits: retained historical coverage, fixed creator timezone/conservative invitation bounds, sleeping-host/polling delays, and at-most-once celebration claims (lost responses can miss a toast; permanent results remain). Prior local-only recovery and Docker/Mailpit exceptions are retained without off-host or exact historical email preservation claims. No unresolved local blocker remains.

**Feature 4 is officially closed locally and ready for a separately authorized production release.**
