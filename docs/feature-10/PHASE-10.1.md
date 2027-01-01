# Feature 10.1 — Local frontend implementation

Final status (2027-01-01): owner accepted this phase as part of Feature 10. Historical pending/uncommitted notes below describe implementation-time status; see RELEASE.md for current publication authorization and deferred D29-D32.

Challenges is under Progress at `/app/challenges` with Active, Templates, History
and reserved Rewards. A single form supports all six templates and custom/manual
challenges, optional description/personal reward, metric/target and mandatory dates.
The form derives tier/next-threshold/prospective Freeze previews from the versioned
server policy. No actual Freeze balance/claim is shown. Activated eligible structural
fields are disabled; server If-Match and policy checks remain authoritative.

The visual pattern uses compact motivational icons, muted tier borders, large measured
counters, deadlines, shared progress bars/pagination, contextual error surfaces and
native shared modal structure. Explicit manual completion/cancellation is inert until
confirmed; pending/stale/uncertain requests cannot submit repeatedly. Draft navigation
is guarded and private callbacks cannot repopulate another account's view. Dashboard
adds one bounded widget read and reuses research-change events; no new poller.

F9-D1: expanded Preparation Camp management retains the summary title once; its eyebrow
says Level 0 and duplicate inner title/context is omitted. Progression behavior is unchanged.

Canonical server contract, authoritative metric sources, bounded catch-up, Focus period
limitations, additive collections/indexes, backup and downgrade precautions:
backend `docs/feature-10/PHASE-10.1.md`. Old research files remain valid; restored
challenge history is non-rewarding and unfinished rows are cancelled. No provider,
SSE/Web Push, migration/backfill or reward distribution is activated.

Help & Guide impact assessed and updated with a searchable Personal challenges topic;
Design System documents the new card, preview and widget. Targeted browser checks
and screenshots use isolated synthetic data; accepted unrelated evidence is reused.
All changes remain local/uncommitted pending owner acceptance. No production or email.

Actual verification: three functional browser groups passed (template preview and
cancel; explicit manual completion/history/rewards; activation locks/metadata save/
responsive themes), followed by the affected Dashboard/Camp layout check passing with
163 requests and zero page errors. Prior groups were reused rather than repeated.
Final frontend build and scoped quality checks passed. Backend results: 11 targeted
test results passed. Private screenshots/results: backend `.artifacts/feature-10-1/`.
Acceptance remains `http://127.0.0.1:4312/app/challenges`, preserving the existing
synthetic account and database. No reward, real email, Web Push or SSE was activated.

## Acceptance corrections D1–D8

Distinct Bronze/Silver/Gold medal colors and labels accompany muted tier borders;
metric icons sit beside counters. Snowflakes identify Freeze previews with a concise
unavailable status. Upcoming cards count down to their start, retaining date ranges.
The Dashboard widget now sits beside existing grid widgets after summary cards.
Shared neutral icon controls use readable text color and a transparent menu trigger.

Manual Simple completion hides numeric target/unit fields and meaningless progress
bars. Measurable progress requires a positive target and custom unit, offers a guarded
Update progress dialog and retains explicit completion once target is reached. Legacy
unitless rows retain their original stored history/target without invented units.
Both modes remain Personal. Server validation, If-Match, contextual errors, duplicate
submission prevention, cancellation and draft navigation guards remain authoritative.

Challenge completions use the existing milestone queue with a dedicated label/medal,
sound preferences, confetti and reduced-motion support. Ordinary success is held by
the existing committed-action gate and suppressed by the celebration. Silent history
synchronization does not publish milestones; durable presentation claims prevent replay.
Expanded Camp management now omits the entire inner header/close row while standalone
details preserve their close control. No change to progression or Phase 10.2 rewards.

Help & Guide and Design System impact assessed and updated. Final frontend build
passed; backend correction coverage adds 7 passing test results. Focused correction
browser evidence/screenshots are in backend `.artifacts/feature-10-1/corrections/`.
Previously accepted unrelated suites are reused. All changes stay local/uncommitted.

Focused browser coverage passed: manual modes and progress, inert confirmation/cancel,
manual and automatic celebrations, DOM observation without transient ordinary success,
durable claim/dismiss/reload/history deduplication, theme contrast, Dashboard placement,
Camp header removal and responsive dark/light mobile. The mobile-only follow-up used
163 requests with zero page errors and reused completed interaction checks after a
combined run exceeded its synthetic asset-request ceiling. Test-only timing/decimal
assumptions were corrected. Backend startup also needed the exact challenge collection
names added to its existing allowlist; no security boundary was weakened. No frontend
behavior changed after its successful build. See backend phase notes for final evidence.

Final scoped frontend/backend lint and formatting passed. The additional startup
regression passed (8 backend correction results total), and the preserved acceptance
runtime resumed successfully at `http://127.0.0.1:4312/app/challenges` with its existing
database and accounts. No new migration/configuration or unresolved blocker. Rewards
remain deferred; owner acceptance is required before Phase 10.2.
