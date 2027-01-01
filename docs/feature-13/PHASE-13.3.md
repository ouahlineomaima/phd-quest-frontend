# Feature 13.3 — Smart Workload Planning UI

Owner accepted Phases 13.1–13.3, merged-import calculations and F13-D1–D8. Final manual acceptance: 8/8 passed. See RELEASE.md for publication and deployment prerequisites.

Accepted implementation; Phase 13.1–13.2 calculations/security evidence are preserved. Publication is authorized; production merge/deployment require separate approval.

## Integration

- Weekly Plan retains completion/XP and adds capacity, estimate, actual and personalized forecast values, usage bars and independent overload warnings. Backend classification distinguishes upcoming, ongoing and recorded weeks. Recommendations concern remaining capacity/work, never removing recorded time. Existing Manage workload controls and eligibility remain unchanged.
- Import consumes workloadAnalytics from the existing authoritative planning preview and merged plan, not file-only totals. No extra workload request. Summary remains visible when existing conflicts require attention. Capacity/resolution edits invalidate it until the existing Review action produces another authoritative preview. No new confirmation, automatic adjustment or blocker.
- Activity Workload follows existing sections. Last 3/6/12 weeks and 12 calendar months filter retained historical week rows only. Grouped estimated/actual bars have a keyboard-accessible values table and card-local scrolling. Missing weeks are never invented. Eligible users see deviation/interpretation, full-week planning budget and expandable paired counts/sums/factor, distinct from ordinary chart totals.
- Dashboard enhances only its existing workload widget, preserving seven daily groups, tooltips/table and links to the selected week and Activity Workload. Detailed statistics and recommendations remain in Activity/Weekly Plan.

## Display and recovery

Nearest-minute hours/minutes formatting; muted purple for estimates/forecasts, theme-aware blue for actual comparisons and amber overload. Forecasts below estimates and zero forecasts remain visible. Zero capacity produces no invalid percentage. Unavailable personalized values/containers are silently omitted; ordinary statistics and applicable estimated overload remain. No near-capacity, balanced-workload, insufficient-data or statistical-toast messages.

Genuine failures have contextual recovery; known task statistics remain. Pending reads cancel on week/filter replacement and teardown. Existing private-scope/shared-read/cooldown protections remain. No persistent cache, polling, background worker or dependency. Displayed weeks refresh on existing plan-version changes, not keystrokes; Dashboard follows its existing refresh and Activity reuses ActivityData revision recovery. Import reuses previews. Concurrent identical reads share ResearchApi.workload. Sequential deliberate reads remain fresh and subject to existing heavy_read limits; no policy increases.

## Compatibility and documentation

Activity needs a full-capacity budget while ongoing Weekly Plan needs remaining capacity. The additive backend estimatedPlanningBudgetMinutes field supplies the former using the accepted capacity/factor calculation; Angular never duplicates statistical formulas. Saved plan capacity wins; unsaved defaults follow Research Preferences. No persistence, indexes, environment, research/accounting data or JSON contract changes. Deploy backend first; older frontends ignore the additive field. No destructive migration/restore.

Help & Guide documents forecasts, paired accuracy, historical attribution and advisory budgets; Design System documents summaries/colors/null/zero/recovery. ChatGPT weekly prompts remain compatible: approved estimates/capacity are user inputs, with no new forecast, actual or capacity fields in JSON. No unnecessary prompt/schema changes.

## Verification and acceptance

Focused results are recorded below after execution. No real email, production access, commit, push or deployment. Existing synthetic data/accounts and historical evidence preserved. Feature 12, scheduling, carryover, weekly reviews, SSE and Web Push remain outside this phase.

2027-01-01: six focused frontend logic cases passed; one affected backend integration scenario passed (the test runner also reports its parent). Nine focused browser scenarios passed across preserved initial and continuation results. Coverage: silent omission, above/equal/below-estimate forecasts, independent overload, exact capacity, future/ongoing/historical weeks, partial actual time, zero capacity, merged import/proof reuse, chart/global independence, preserved Dashboard chart, contextual error/retry, no statistical toast, both themes and mobile without page overflow. No extra workload GET occurred during import review. Matching backend build, frontend build, scoped lint and format passed. A second frontend build was necessary after source review moved import analysis outside the conflict/success branches and added the Activity workload anchor; unchanged successful suites were not repeated.

Browser harness corrections: read hidden analysis with textContent rather than visible innerText. Repeated full-page navigations exhausted the real synthetic account identity budget (31 requests in a five-minute window); the existing counter was inspected without reset. After natural expiration, only unfinished scenarios continued successfully. No authentication limit, application safeguard or production setting was changed. This is separate from statistical eligibility and was not an application defect.

Four new accounts and schema-validated, workspace-owned synthetic plan fixtures were added to the existing isolated acceptance database. They represent factors 2, 1 and 0.5 plus no eligible history, partial work, exact boundaries and empty zero-capacity plans. Overallocated fixtures represent valid retained/legacy planning states; ordinary guarded creation capacity rules were not bypassed in application code. Existing accounts/research were not reset. No real email or external provider.

Acceptance: http://127.0.0.1:4312; backend http://127.0.0.1:53154/api/health. Private credentials/scenario links: backend .artifacts/feature-13/ACCEPTANCE.private.md. Screenshots and browser-results.private.json remain ignored alongside fixtures. Runtime refreshed only after verifying the old synthetic process identity; original configuration/database and all other services preserved. Manual review should compare current/future/exact/zero plans, all chart filters, Dashboard, merged import then Cancel, and light/dark/mobile.

Limitations: nearest-minute presentation rounds fractional forecasts while capacity decisions remain authoritative/unrounded. Chart ranges have retained weekly rows only; historical edits/rescheduling/restores affect attribution. Sequential deliberate requests remain rate-limited and scan history; no load-test claim. Private fixture generation is one-shot and must not be repeated. No confirmed implementation blocker remains; owner completed final manual acceptance with 8/8 checks passed.

## F13-D1–D8 acceptance corrections

- Estimated/forecast usage use separate theme-aware purple tokens, shared across Weekly Plan, imports and Dashboard. Actual comparisons remain blue.
- Signed metric is Estimation deviation. Above/below wording and server values are unchanged.
- Activity chart has five readable duration ticks and subtle horizontal gridlines, month/day week-start labels, explicit date/year range and year labels at transitions. Dense ranges label every fourth retained week; card-local scrolling and the accessible table preserve every weekly value. No Scale label.
- Shared compact Select replaces four period buttons; all periods/default and server filter semantics remain unchanged.
- Redundant ongoing/upcoming/recorded week captions are removed only from workload analytics.
- Opt-in pointer-anchored shared tooltips follow interaction, clamp/flip inside the viewport, dismiss on scrolling/Escape/outside tap and retain keyboard descriptions. Default tooltips keep existing placement. Touch presentation waits for a completed tap rather than opening during pointer-down before native focus/scroll; pointer cancellation abandons pending presentation.
- Historical analysis includes a readable accessible fraction and dynamic numerical substitution in minutes. Concise eligibility replaces the long technical paragraph; detailed semantics remain in Help & Guide.
- Shared InlineMessage provides one themed amber advisory box/icon for related warnings and recommendations, without toast publication or a new dependency. Existing Notification is a toast bridge, so it is deliberately not used for contextual warnings.

Verification: four focused tests passed (axis/date formatting, pointer/viewport/keyboard anchor positioning, existing tooltip focus handoff and completed-touch sequencing). Seven browser groups passed across the preserved initial run and touch-only continuation: both themes, all four dropdown periods, 52-week/cross-year readability, axes/labels, mathematical definition, hover/keyboard/scroll/touch dismissal, shared warnings and responsive containment. Dense/cross-year chart rows were UI-only synthetic response fixtures; real paired totals/calibration were retained, no database data was changed. Initial touch failure and event trace are preserved separately. Six successful browser groups were not repeated after the targeted touch correction. Final frontend build and scoped lint/format passed; previous backend, forecasting/planning/import evidence was reused. No backend application changes or repeated statistical/API campaign.

Help & Guide terminology and Design System updated. Existing private acceptance guide has concise correction checks. Screenshots/results: backend .artifacts/feature-13/corrections/. Acceptance remains http://127.0.0.1:4312, with existing accounts/data intact. Paste JSON remains deferred. No new dependencies, persistence, infrastructure, production access, commit, push or deployment.
