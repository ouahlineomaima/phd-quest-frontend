# Feature 4.1 B2/B3 — social synchronization

Final status: B4 verification and B5 manual acceptance are approved; see [CLOSURE.md](CLOSURE.md). The preparation/uncommitted/unverified statements below are historical stage records.

B4 update: essential consolidated verification passed; see [PHASE-B4.md](PHASE-B4.md). Source remains uncommitted and production unchanged. Preparation-only verification statements below are retained as historical stage evidence.

Status: implementation prepared on main, **uncommitted and unverified**, retaining approved B1. No tests, builds, lint, browser checks or workload simulations ran. Regression coverage was prepared only; no new PASS result is claimed.

## Changed behavior

- `social-sync.ts` adapts the existing Web Locks visibility leader and shared recovery. Each account/workspace/query has a 30-second visible leader poll, single-flight loads, 75ms trigger coalescing and at most one pending explicit refresh. Changed-data invalidations contain no DTOs or search text. Followers initially confirm their private data and subsequently refresh on meaningful invalidation/return/actions. Missing locks/channel use bounded visible per-tab polling.
- `social-data.ts` retains existing API/version ownership, adds private bounded context reuse, scoped action invalidation and mutation-epoch guards, and avoids rebroadcasting research events already transported by AuthLifecycle. Shared GETs retain scoped cooldown and network backoff; mutations are not automatically replayed.
- Internal read identities include the social mutation epoch/context revision, so a fresh post-action read cannot coalesce into an older request. Global notification refreshes queue behind an active victory claim instead of cancelling/replaying it, and stale page results are discarded.
- `notifications-state.ts` reads before claiming, skips empty victory POSTs, keeps existing data on transient failures and advances its stamp only on meaningful item/count/pagination changes. The full notification response is reused by the first all-history page.
- Friends, competitions, leaderboard queries and open drawers use their own visible query polls instead of notification-stamp cascades. Stable snapshots and local editor/query state remain intact. Competition remaining-time text receives its local update when a poll completes, without a separate API timer.
- Notification lists do not re-fetch contexts for unchanged row/version sets. Context cache expiry is checked when a context is requested, not by polling every entry. New semantic notification identities and explicit mutations invalidate reuse. Invitation actions explicitly read fresh authority before the existing version-checked command.

## Contract and compatibility

The existing notification GET adds optional strict ISO8601 `victorySince`; the response adds `victoryPending` only when requested. It detects unclaimed current-window wins and owned targets requiring guarded settlement, independently of pagination. All existing request/response fields and claim commands remain supported. Pending metadata is a hint, never an authorization decision.

The backend skips its guarded write path for an empty eligible claim and retains competition reconciliation, transactional batches, fences and durable celebration markers for real work. Existing command quotas return separate discovery/request/invitation cooldown scopes without changing limits or blocking unrelated research writes. Social commands check admission before sending, return a local wait error when blocked and require a new explicit user action after cooldown. The server worker/finalization cadence is unchanged.

Deploy the matching backend before this frontend: older backends may reject the new optional query. Roll back frontend before backend. No persistence/index migration or restore is needed. A lost claim response can still suppress a floating celebration after its durable claim committed, as before; the notification/history persists.

## Remaining behavior and limits

Global notification polling and each distinct visible social query remain at 30 seconds; hidden periodic polling stops. Different queries, browser profiles/devices and fallback tabs add independent bounded reads. Explicit actions and newly changed snapshots add immediate reads. Timeliness depends on server worker backlog, cold starts and recovery windows; it is not real-time transport.

**Focus current-state requests on repeated tab returns remain unchanged; further optimization is deferred until after Feature 4 publication.** No SSE, dependencies, visual redesign, new runtime or deployment was introduced. Accepted fixture data/configuration, databases and recovery artifacts are untouched. The stopped 4301 watcher and retained compiled Phase A backend were not restarted for this implementation.

## Prepared verification and Help impact

Prepared existing social tests for context reuse/revalidation, conditional/empty claims, unchanged snapshots, leader/follower visibility, coalesced triggers, cooldowns, foreign-account rejection, stale responses and no-channel fallback. Backend cases cover optional pending hints, invalid dates, empty-write fences, durable concurrency and social quota scope. Nothing was executed.

Next, after separate approval: one build per application and changed-scope lint/format; affected auth/recovery/social cases plus one persistent-break check in owned synthetic databases; one concise two-tab/account-isolation browser pass covering drafts, scroll, pagination/actions, a real victory and rate/network recovery. Reuse existing Phase A evidence; do not repeat its hour or unrelated provider suites. The backend companion `docs/feature-4.1/PHASE-B2-B3.md` contains exact semantics and the minimal consolidated plan.

Help & Guide impact: updated Troubleshooting with visible silent social synchronization and coordinated recovery. Existing page designs, prompts and JSON planning contracts remain unchanged. All changes are unstaged/uncommitted; no commit, push, PR or production operation is authorized.
