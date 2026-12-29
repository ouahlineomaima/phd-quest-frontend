# Feature 6 — event-driven social notifications

**29 December 2026 - CLOSED:** owner confirms Feature 6 production deployment and feasible non-destructive smoke acceptance. Local synthetic acceptance remains primary evidence for state-changing scenarios. See [final closure and verification limits](../feature-6/RELEASE-CLOSURE.md). Web Push is deferred/hidden; SSE investigation is suspended indefinitely. All transport proposals below are historical, not active implementation or experiment instructions.

**Superseding owner direction - 27 December 2026:** suspend SSE investigation indefinitely. Preserve its disabled foundation/evidence; direct SSE remains UNVERIFIED, not a measured cancellation failure. Propose the notification center/preferences, readiness and celebrations, reminders, desktop/email/Web Push using existing bounded polling, cross-tab coordination and durable notifications/outbox. The [backend continuation plan](../../../phd-quest-backend/docs/feature-6/POLLING-CONTINUATION-PLAN.md) awaits approval. The original transport-evaluation backlog below is historical, not an instruction for another experiment. No application behavior or Help & Guide claim changed.

Priority: Feature 4.2 — Registration Security & Abuse Protection comes immediately after Feature 4 deployment and before this backlog. See ../feature-4.2/REGISTRATION-SECURITY.md.

Polling is an interim transport. Evaluate and implement an event-driven mechanism, comparing SSE and WebSockets for the actual Cloudflare/Render hosting constraints, connection limits, free-tier sleeping/restarts and resource consumption.

Require authenticated account-scoped subscriptions, authorization/revocation, cross-account cleanup, reconnect/backoff, missed-event recovery via durable cursor/replay, duplicate suppression and ordering. Preserve authoritative HTTP reads, durable notifications, transaction-bound scoring/results and idempotent claims. Plan a safe fallback and measure both server load and client/network consumption. Keep transport scheduling decoupled from feature state; do not make transient connections part of research correctness.

Deferred: no SSE, WebSockets, Redis or new infrastructure is implemented by Feature 4.
