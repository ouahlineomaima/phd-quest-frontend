# Feature 6 — event-driven social notifications

Priority: Feature 4.2 — Registration Security & Abuse Protection comes immediately after Feature 4 deployment and before this backlog. See ../feature-4.2/REGISTRATION-SECURITY.md.

Polling is an interim transport. Evaluate and implement an event-driven mechanism, comparing SSE and WebSockets for the actual Cloudflare/Render hosting constraints, connection limits, free-tier sleeping/restarts and resource consumption.

Require authenticated account-scoped subscriptions, authorization/revocation, cross-account cleanup, reconnect/backoff, missed-event recovery via durable cursor/replay, duplicate suppression and ordering. Preserve authoritative HTTP reads, durable notifications, transaction-bound scoring/results and idempotent claims. Plan a safe fallback and measure both server load and client/network consumption. Keep transport scheduling decoupled from feature state; do not make transient connections part of research correctness.

Deferred: no SSE, WebSockets, Redis or new infrastructure is implemented by Feature 4.
