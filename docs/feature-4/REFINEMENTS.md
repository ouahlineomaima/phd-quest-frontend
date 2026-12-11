# Feature 4 — final refinements

All fourteen corrections are implemented and now user approved. All 43 original checks (including friend-code sending) and 22 final manual checks passed. [FINAL-ACCEPTANCE.md](FINAL-ACCEPTANCE.md) is the current closure record; the implementation details below retain the refinement-stage evidence. Publication and production operations remain deferred.

| Correction | Implementation                                                                                                                                                                   |
| ---------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| F4-01      | Quick create → theme → separator → notification bell → account                                                                                                                   |
| F4-02/03   | One direct request command for email/code, authoritative validation, compact form, toast-only operation feedback, retained input and duplicate-submit guard                      |
| F4-04      | Auth/social shared branded HTML shell, escaped sender/competition details, text alternative and authenticated review CTA; durable email outbox retained                          |
| F4-05/06   | Atomic, idempotent named cancellation notification, no extra mail; richer named friend/competition notifications, legacy titles retained                                         |
| F4-07      | Profile footnote removed; coverage/privacy definitions remain in Help                                                                                                            |
| F4-08      | Silent query snapshots, equality-preserving updates, stable row IDs, epoch guards, visible-only non-overlapping refresh scheduling; background transient failures retain content |
| F4-09      | Direct create; edit-rule confirmation retained; saved competition and successful invitations survive partial failure; inspect before sending remaining invitations               |
| F4-10/11   | Single top action group, server permissions/versions, Leave competition wording and explicit research/history/cancellation consequences                                          |
| F4-12      | Details through accessible action menu or optional double click; redundant card button removed                                                                                   |
| F4-13      | Server rank/ranked count, units, remaining time, leader comparison/gap, zero/tie/ineligible states; no challenge completion percentage                                           |
| F4-14      | Immediate post-research guarded result check, durable finalized victory metadata, account-owned transactional claims, shared/multiple queued actionable trophy toasts            |

## Refresh cause and reusable contract

The old notification poll incremented a stamp every time. Page effects treated that stamp as initial loading: Friends removed its entire result subtree, profile reads cleared their record, and notification lists cleared their action contexts. Fresh response objects also caused avoidable updates. The transport interval itself was not the visual defect.

`RefreshSnapshot` separates query identity from refresh triggers. `setChanged` retains equal data references (ignoring the informational leaderboard asOf clock), and Angular lists track persisted IDs. Existing content remains present during transport ticks and transient failures. Query changes may show initial loading. Access revocation still clears protected profiles/drawers. Scope destruction cancels subscriptions and clears private state. A synchronous mutation epoch invalidates older reads; effect cleanup cancels superseded requests. Notification state is transport scheduling; feature components consume invalidations independently, leaving room for a later event transport. No SSE/WebSocket/infrastructure is added.

## Authoritative celebration contract

The shell requests a server-time boundary at initialization. Successful research commands invalidate social state immediately. A CSRF-protected claim command settles only the current user's bounded pending target achievements through existing fenced finalization, then atomically claims up to twenty new owned victory notifications. Both notification creation time and original target-achievement time must be on/after the boundary. Already-finalized historical wins and pre-login delayed achievements do not replay. Later finalization within the same live scope is eligible. Permanent notifications are separate from transient celebration claims.

Claims serialize across tabs and persist `celebratedAt`; the global achievement queue provides trophy treatment, multiple-win sequencing and View competition links. There is no client-side scoring/winner inference, automatic research retry or bonus XP. If a claim commits but its response is lost or the browser closes, the celebration may be missed rather than replayed; the durable completion notification/result remains available. New-reader rollback restrictions already documented for Feature 4 remain; no backfill or new collection is required.

## Leaving rules

Unchanged backend semantics: only an accepted participant may leave an unfinished competition. Scheduled creator departure cancels for everyone. Active creator departure preserves the competition if two accepted participants remain; otherwise it cancels. Pending target achievement settlement blocks leaving. Previous research and final participation records remain; departed participants receive no future scoring and have no eligible rank/win. Internal `/withdraw` API names remain compatible.

## Help & Guide impact

Updated social help covers direct requests/toasts, silent refresh, creation/partial invitations, top actions, leaving versus cancelling, comparative scores, victory deduplication and delivery limitations. Design System conventions and Feature 6 backlog are updated in this cycle. Weekly-plan/AI prompt JSON and research business rules are unchanged.

Verification and local fixture results are recorded in backend `docs/feature-4/REFINEMENT-VERIFICATION.md`. Representative screenshots remain ignored under `.artifacts/feature-4/screenshots/`. No external mail or live provider tests are authorized.
