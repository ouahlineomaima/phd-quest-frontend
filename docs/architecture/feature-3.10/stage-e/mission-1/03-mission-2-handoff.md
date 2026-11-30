# Mission 2 handoff

Mission 1 delivers the auth screens/foundation in `feat/auth-stage-e`, using native frontend 4300 and the existing isolated backend 3100. This handoff does not authorize Mission 2, Mission 3, Stage F, real-data adoption, deployment, merge or push. Stop for explicit Mission 1 acceptance.

## Research integration boundary

The isolated router deliberately never imports `core/layout/shell` or research pages. Replace the minimal `/app/...` transition only as part of approved Mission 2 integration. Keep public routes outside the research shell. Existing research URLs, stores and services still use their historical architecture and require scoped lifecycle adaptation before mounting them.

The current guard permits denied/error bootstrap states to display only that non-research transition. Before mounting private research components, require the exact `authenticated` state and direct denied/error states to an appropriate recovery view. Do not put the research shell under the transition's broader state allowance.

`AuthSession` provides readonly `state` and `generation`. Bind private stores/drafts/reference options, pending callbacks, previews and mutations to the account generation; cancel and clear them on logout, expiry and account/workspace transitions. Discard late responses before publishing. Implement the required cross-tab/BFCache lifecycle deliberately; it is not completed here. Do not store bearer credentials or replay queued mutations.

Bootstrap already resolves `/auth/me`, `/workspaces/current`, read-only research initialization and session CSRF. A 403 is not expired authentication. Existing accounts without eligible workspace access need explicit login under the Stage C policy; GET must never repair membership or infer real ownership. Use exact server-owned workspace identity, never a client selector.

## Initialization, timers and previews

Initialization status is available in authenticated state. `not_requested` can coexist with imported/custom data. `restored` protects intentional destination content, including empty restores. Add the approved first-login choice and empty-workspace behavior only in Mission 2; do not automatically POST initialization after login. Manual initialization remains the existing protected backend command.

Server timers survive logout, expiry, navigation and offline absence. Clear previous-user timer UI without pausing/stopping the server timer. After reauthentication read authoritative current state and elapsed time. One active timer slot per user, independent simultaneous users, exactly-once application/rewards and explicit versioned discard must retain Stage D behavior.

Preview digests remain opaque operation/user/workspace/session/payload/revision-bound proofs. Account changes and intervening mutations require new previews. Portable restore generates new root/checkpoint/session identities; invalidate old selections and refetch after restoration. Preserve conservative unverified identity-less checkpoint links and historical task composites/receipts.

## Later work and gates

Dedicated account management, session listing/revocation UI and identity-linking management are outside Mission 1. Reuse existing backend contracts when those approved missions begin. Never auto-merge accounts by email.

Local browser tests exercise a real proxy, owned MongoDB, SMTP/Mailpit and the existing signed mock OIDC infrastructure. Live Google/Resend and production proxy/domain/cookie validation remain Mission 3/external gates. Validate real-provider popup/COOP behavior then. Current basic keyboard/layout evidence is not full screen-reader certification.

Original backend/frontend containers were already stopped on arrival and remain stopped; their canonical sources are unchanged. The original backend's legacy startup writes make its recovery a separate explicit action under the real-data preservation constraint. Existing MongoDB/Mailpit/auth services were reused; no new persistent database or additional service was provisioned. Real-data owner designation and exact migration/index/recovery execution remain Stage F.
