# Feature 7 - implementation and owner acceptance

**Accepted locally, 29 December 2026.** The owner accepted all Feature 7 corrections, including **7/7 final planning interaction checks**. Publication to main and preparation of production PRs are authorized. PR merge, production deployment and production configuration/data changes remain prohibited until separate owner approval.

**F7-D8 accepted by the owner, 29 December 2026.** All Feature 7 changes, including the Focus toast correction, are accepted for final publication through frontend PR #10. Backend documentation PR #8 remains application-code unchanged. No additional publication approval is required; the owner will merge and deploy manually.

## Released behavior

| Area                 | Accepted result                                                                                                                                                                                                                                                                                                                                                            |
| -------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Shared Select        | Home/End edit searchable text; option navigation, Escape and focus return remain.                                                                                                                                                                                                                                                                                          |
| Focus recovery       | Synchronization failures offer read-only Retry. Legacy recovery clearing is separate and cannot clear server state or synchronization failures.                                                                                                                                                                                                                            |
| Error feedback       | Supervision and planning dialogs retain contextual alerts/recovery without identical global toasts. Global errors remain where no contextual surface exists.                                                                                                                                                                                                               |
| Goal actions         | Standalone validation and reopening open a compact action-specific confirmation with the goal, Cancel and explicit action. Opening/cancelling sends no planning request. This supersedes the intermediate automatic-validation implementation.                                                                                                                             |
| Planning saves       | Ordinary goal/task creation and editing, rescheduling, weekly-plan creation/editing and explicitly selected Manage workload edits save from the form action. Internal proofs pass directly to the commit method, never into visible review/projection state.                                                                                                               |
| Decisions and safety | Real blockers, supplementary workload adjustments, promotions and consequential period/scope changes retain contextual decisions. Import previews, destructive confirmations and separate level completion remain. Proof/revision, eligibility, concurrency, account isolation and duplicate guards remain authoritative. No automatic retry of stale or uncertain writes. |
| Success feedback     | Concise action-specific messages use the existing celebration/readiness barrier; no redundant ordinary success before a celebration.                                                                                                                                                                                                                                       |
| Retained drafts      | Skill activities, supervision connections and checkpoint disclosures collapse without a dialog while retaining drafts and dirty indicators. Genuine discard/navigation guards remain.                                                                                                                                                                                      |
| Responsive shared UI | Toast close targets are 44px on mobile/coarse pointers and 32px on desktop. Shared empty-state captions use the existing token; direct grid children span and center across all columns.                                                                                                                                                                                   |

## Accepted verification evidence

No accepted suites or builds were repeated for publication. Historical evidence remains local and ignored in backend `.artifacts/feature-7-implementation/`.

- Initial pass: 13 selected regressions, 10 browser scenarios, scoped quality and frontend production build passed. This covered keyboard behavior, Focus clocks/retry, retained drafts, contextual Supervision errors and toast lifecycle/geometry. Owner D3 manual testing was skipped; existing automated/browser evidence remains the basis for that finding.
- D4-D7 correction pass: 11 selected regression/feedback cases and nine browser scenarios passed. Real synthetic goal creation/editing/validation persisted; conflict, stale and uncertain responses remained contextual, with no automatic retries. Empty-state widths matched the grid with zero center error at desktop/mobile sizes in both themes. Earlier standalone automatic-validation behavior is superseded by the final interaction model.
- Final interaction pass: eight affected unit cases passed, including private-proof separation for task/plan editing, creation, rescheduling and workload, cancellation, stale/uncertain writes and consequential decisions. Scoped lint/format and final frontend build passed.
- Final browser evidence: real synthetic goal creation/editing, explicit validation/reopening, opening/cancellation without mutation, mobile confirmation, task creation and weekly-plan creation passed. MutationObserver inspected inserted nodes, including detached transient nodes: **zero review-node insertions** during ordinary saves. Each confirmed action issued one authoritative preview and one digest/revision-bound confirm.
- **Owner final manual acceptance: 7/7 passed**, including the remaining planning interactions. This supplements the representative automated browser coverage; it does not claim additional automated runs.

Browser coverage boundary: additional live task/plan editing, rescheduling and workload mutations were covered by targeted unit tests and final owner acceptance rather than another automated browser campaign. Drawer/weekly-plan goal actions share the same editor; representative card/mobile interactions were browser-tested. No production research tests, external email sends, fixture resets or destructive cleanup occurred.

Local evidence includes `verification-summary.json`, the `corrections-*.json` reports, `planning-interactions-results.json`, `planning-forms-results.json` and screenshots. Private configuration, accounts, synthetic datasets, logs and screenshots are excluded from Git. Historical experimental files/branches and all recovery artifacts are preserved.

## Documentation and compatibility

Help & Guide impact: updated direct planning saves, compact goal confirmations, conflict/uncertainty recovery, retained-draft collapse, Focus recovery and searchable-dropdown keyboard instructions. Design System documents internal proofs versus visible decisions, confirmation criteria, one error surface, action-specific success, draft retention, mobile targets and centered grid empty states.

Frontend changes only; no backend application, API, dependency, database schema or backup-format changes. No migration or backend deployment is required for Feature 7. The compatible deployed backend remains authoritative. SSE stays disabled and Web Push hidden/disabled. Feature 8/9 and broader redesign remain excluded. Duplicate-task/legacy-objective and import review flows are unchanged.

The relevant prior Feature 6 production-closure documentation is retained in both repositories, distinguishing owner-confirmed production acceptance from local verification and unconfirmed provider details. Its operational procedures are reference material, not deployment instructions for this PR preparation.

## Release gate

Prepare main-to-production PRs only. Frontend PR contains accepted Feature 7 source, tests, Help/Design System and closure documentation. Backend PR, if opened, is documentation-only for the already accepted Feature 6 closure. No production branch push, PR merge, deployment, database access or configuration change is authorized here.

Acceptance environment remains http://127.0.0.1:4312 with backend http://127.0.0.1:53154. Use the existing ignored synthetic login guide; do not copy credentials into tracked documentation. Current manual acceptance is complete; no additional acceptance run is required for publication.

## Focus task-time success toast regression

Confirmed against the published Feature 7 candidate in the retained isolated auth-test environment. After a real synthetic stopwatch was stopped and its corrected duration applied to the dedicated synthetic task, dismissing the success toast republished it immediately. It persisted through three tab-return cycles and beyond the ordinary expiry interval. Evidence recorded two toast IDs for one action, one apply-time request and exactly one minute added. This is repeated feedback publication, not repeated time application.

Root cause: the Focus constructor effect read the retained success message and called ToastService.show inside its reactive tracking context. That method reads the toast items signal, unintentionally making the Focus effect depend on the toast collection. Dismissal/expiry/other collection changes reran the effect while the old success message remained set, re-enqueuing the completed action. Tab-return reconciliation exposed this dependency; no additional mutation or notification-server publication was required.

Correction: remove the reactive feedback effect and publish directly in the existing confirmed Focus action callbacks. Other Focus success wording remains unchanged; only the application message becomes **Focus duration added to task.** Shared expiry, dismissal, celebration/readiness priority and all server commands/version/accounting logic are unchanged.

Verification: six affected unit cases passed, including successful feedback once per committed action, a later legitimate same-copy success, failed-application conflict protection, correction without application, toast expiry, navigation clearing and reparented pause release. Scoped ESLint/Prettier and one frontend production build passed. The affected Focus regression file is registered in the standard unit selection.

Corrected browser evidence: one publication after application; zero after manual dismissal, three tab-return cycles and navigation away/back. A subsequent independently confirmed application published normally and expired naturally after the existing six-second lifetime (observed after 6.8 seconds). Each session had exactly one apply request and exactly +1 minute in authoritative task-time reads. No extra time was applied by dismissal, expiry, navigation or synchronization. Existing backend exactly-once, task-state, XP and streak evidence is reused; no backend/accounting changes were made. Dedicated synthetic sessions/history were retained, and the task was kept open; no production data was accessed.

Ignored evidence: backend `.artifacts/feature-7-implementation/focus-toast-before.json`, `focus-toast-after.json`, `focus-toast-expiry.json` and the bounded runner. Initial runner setup was corrected for the trusted-origin/auth header and the existing one-second Focus read throttle; the same owned active session was resumed rather than replaced.

Help & Guide impact: assessed; no workflow or instruction changed, so no in-app guide edit is needed. This report records the lifecycle correction and exact copy. No general toast-copy audit was performed. The owner accepted F7-D8 and authorized final commit/push and PR preparation. This acceptance reuses the successful evidence above; no additional local test campaign or build is required. PR merge and deployment remain owner-only.

## Final manual release instructions

Final publication CI identified two older integrated Focus-completion fixtures that still asserted the retained message signal and did not provide the new direct toast publisher. The fixtures now capture and assert the published success message/tone while retaining linked-week, recorded-time, XP, double-click and completion-state assertions. Only those two failed cases and the edited test's lint/format were rerun locally. No application change, new build or acceptance campaign was needed for this CI-only correction.

All approved Feature 7 changes and F7-D8 are accepted. Publish only the reviewed tracked source/tests/documentation; excluded private artifacts and unrelated experiments remain local. The backend release remains documentation-only: no empty application commit, backend deployment or migration is needed.

Owner order: optionally merge backend documentation PR #8 first (leave Render running unchanged), then merge frontend PR #10 and manually deploy the resulting production revision to the existing Cloudflare Pages project. No environment variable, dependency, API, schema, database or backup-format change is required. Retain current secrets/settings, backend revision and production origin. SSE and Web Push remain disabled. A frontend rollback can restore the prior deployed frontend without a database rollback; do not downgrade the Feature 6 email-sending backend.

Short smoke checklist (owner-operated, no fabricated research activity):

1. Existing-account login and read-only navigation/Goals/Weekly plan/Focus history load correctly.
2. Open a goal validation/reopening confirmation, then cancel: compact question, unchanged goal state. Check representative mobile navigation and empty-state alignment.
3. On the next legitimate Focus-to-task application, confirm the concise success message, exactly one time increment, definitive dismissal and expiry across tab return/navigation. Never repeat application just to reproduce feedback.

No assistant PR merge, production branch push, deployment command, service/configuration change or production data access is authorized or performed by this publication step. Existing provider auto-deploy settings must remain unchanged; the owner controls release timing.
