# Research integration and private state

## Mount boundary

Bootstrap must complete identity → personal workspace → read-only initialization status → session CSRF. The user, session and workspace response metadata must agree with one another and the returned identities. Missing/mixed context fails closed. A denied workspace, network error or loading state never mounts research components. A 403 does not become expired authentication. GET never repairs ownership or membership.

The router's exact authenticated guard protects `/app` and every child. Legacy research paths redirect through it. `not_requested` redirects to setup except for account/setup themselves; persisted `empty`, `initialized` and `restored` do not repeatedly force onboarding. `ResearchGate` keys the shell by `AuthSession.generation`, so a completed rebootstrap creates a fresh private component/provider tree even when the URL stays the same.

## Scope and cancellation

`ResearchScope` captures generation, workspace and non-bearer session identity. Its scoped `HttpClient` checks before dispatch and publication, cancels on auth end/disposal, and rejects response context from another session/workspace. Retained old services cannot dispatch commands using a new account's cookie/CSRF. The root interceptor preserves same-origin cookies, session CSRF and mutation headers; it never retries a write.

Shell providers own ResearchApi, PlanningApi/PlanningEvents, WeeklyPlansApi, FocusApi/FocusTimer, GamificationState, HealthService and task-card expansion. Feature providers own skill/meeting facades and reference options. Disposal cancels requests and clears private records, options, selections, drafts, planning state, proofs, timer snapshots, passwords and feedback. Queued dialog/focus/position callbacks check their captured scope and DestroyRef before touching the DOM. Scoped notifications reject late publication and root toasts clear at every account boundary.

`AuthSession.begin` advances generation before canceling old work. A synchronous presentation subscriber hides the previous shell and closes its dialogs/popovers before Angular renders the new state. This also protects the brief interval before component destruction. No bearer credentials, research records or drafts are stored in browser storage; only theme preference persists. Legacy unowned local timer recovery is removed, never assigned to the authenticated user.

## Tabs, navigation and session recovery

BroadcastChannel (or a transient storage signal fallback) carries only event type and random event ID. `changing` immediately suspends private presentation; `changed` requires full ordered rebootstrap. Missing completion signals get a bounded recovery read. Research writes invalidate other tabs' previews; restores force generation changes and refetch. Focus/online/visibility plus periodic checks detect confirmed expiry and cookie changes. Temporary network failures do not claim successful logout or replay work.

Pagehide suspends/hides the authenticated presentation before a possible BFCache snapshot. A persisted pageshow requires full bootstrap before research returns. Tests cover both deliberately delayed persisted events and an actual browser BFCache hit, with Playwright's default cache-disable flag removed. The back navigation waits for document commit because cache restoration does not generate a new load event.

## Proofs, versions and restoration

Preview digests remain opaque server proofs. The scoped client remembers only proofs actually received for that generation and local revision. Any successful non-preview mutation or tab research signal clears them; editor/file changes invalidate their own preview as before. Confirm requests pass the exact server digest/revision and existing quoted versions. No client digest substitutes exist. Server operation/user/workspace/session/payload/revision binding remains authoritative.

Successful restore drops the entire private generation, obsolete root/checkpoint/session selections and versions before refetching. Portable v1 task composites, reward receipts, remapped roots/checkpoints and unverified identity-less checkpoint links keep Stage D semantics. Default/empty setup similarly refetches persisted initialization status. Running timers remain server-owned across authentication/navigation; only an explicit versioned action changes them.

The new response headers are trusted server response metadata, not incoming ownership selectors. Server authorization fences remain necessary even when the UI has canceled an in-flight request: canceling the browser response cannot undo an already committed transaction. Ambiguous mutations require an authoritative read and deliberate user retry.
