# Mission 3 handoff

**READY FOR MISSION 3 WITH EXTERNAL VALIDATION PENDING.** Stop here for explicit Mission 2 acceptance. This document does not authorize Mission 3, Stage F, real-data adoption, deployment, merge or push.

## Current integration

Frontend `feat/auth-stage-e` contains the authenticated research shell, account/session/linking page, explicit default/restore/empty setup, generation-scoped providers/requests/callbacks/proofs and cross-tab/BFCache lifecycle. Implementation commit: `0eddd8b`; the final frontend verification commit contains this handoff and the API-reachability wording correction.

Backend `feat/auth-stage-b` commit `1077716` adds `POST /api/research/initialization/empty`, safe connected-method names on `/auth/me`, and trusted user/session/workspace response headers. Frontend bootstrap and scoped publication require these coherent headers: keep the pair compatible. Headers never select ownership or replace server authorization fences. See the [state contract](01-research-integration-and-state-contract.md), [verification report](02-verification-report.md) and backend `docs/architecture/feature-3.10/stage-e/mission-2/00-backend-contract.md`.

Native frontend 4300 and existing isolated backend 3100 are running with the existing exact-origin proxy, MongoDB replica set and Mailpit. Original frontend/backend remain stopped. Canonical source checkouts and real research remain untouched; the legacy backend's startup writes still make recovery a separate explicitly approved action. No permanent migration account or historical ownership was designated.

## Preserve these contracts

- Exact authenticated/workspace-authorized bootstrap before mounting research; denied/error/loading states remain outside it. GET never repairs membership or initializes a journey.
- Persisted setup intent, not record counts. Empty intent creates no defaults/deletions, survives devices and allows deliberate compatible defaults later. Restore intent wins. Repeated guarded commands may advance revisions and invalidate previews.
- Generation changes cancel and clear private providers/drafts/options/dialogs/notifications/proofs before presentation. Retained old services cannot dispatch mutations with new credentials. Browser storage contains no bearer credentials or private research.
- Server-authoritative timers continue through logout, expiry, navigation and offline absence. Only explicit versioned controls change them; discard preserves history and blocks application. Duration/reward application remains exactly once.
- Quoted versions, independent workspace revisions and opaque operation/user/workspace/session/payload/revision-bound server proofs. Intervening mutations require a new preview; restore creates fresh research/checkpoint/session identities and refetches all private references. Keep historical task composites/receipts and conservative unverified checkpoint links.
- Explicit recent authentication and Google linking; matching email never merges accounts. Unsupported profile edits, password-change, unlink and deletion operations remain absent.

## External gates after approval

Configure and validate live Google/Resend only as approved Mission 3 work; do not request or commit credentials. Check actual provider popup/COOP behavior, eligible signup/existing login/collision/linking flows, email delivery and production proxy/domain/cookie settings. Production startup remains refused under the current configuration. Complete the intended accessibility acceptance, including screen readers and supported browser engines. The local mock provider is not live-provider certification.

The final local set passes 187 entries (179 individual cases, 8 parents) with zero failures/skips/cancellations/todos. Thirty-eight synthetic screenshots are retained. Actual BFCache admission/return, two-user/cross-tab isolation, delayed old responses, private drafts/toasts, persistent setup, session operations, elapsed timer recovery/discard and restore remapping are covered. The auth-dev preservation audit discloses two naturally expired transient rate-limit buckets; users, identities, sessions, real research and indexes match their baselines.

Browser reproduction needs free port 4300, existing Mailpit/replica set and the explicit auth-test seed. It owns only its temporary process tree and UUID database. Never substitute persistent auth-dev or real research for tests. Do not remove MongoDB volumes. Heavy test/build sets should remain sequential.

Real-data owner choice and exact migration/index/recovery execution remain Stage F decisions. No later mission begins automatically.
