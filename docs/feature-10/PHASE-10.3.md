# Phase 10.3 — Competition Rewards & High Stakes

Final status (2027-01-01): owner accepted this phase as part of Feature 10. Historical pending/uncommitted notes below describe implementation-time status; see RELEASE.md for current publication authorization and deferred D29-D32.

Historical phase record: Phase 10.4 supersedes the optional new High Stakes configuration with mandatory-penalty v2 agreements; persisted v1 agreements remain unchanged. See PHASE-10.4.md and the backend RELEASE.md.

Local/uncommitted; awaiting owner acceptance. Backend policy/accounting contract and deployment
precautions: backend `docs/feature-10/PHASE-10.3.md`.

Classic defaults, configurable top-three Freezes and consent-protected High Stakes extend the
existing editor/drawer. Scoring and financial configuration lock at creator participation.
The drawer shows minimum performance, pre-join risk, actual rewards/penalties, pending obligations
and paginated participants/rankings. No fabricated legacy rewards.

D15–D18: prominent available inventory, semantic earned/used/forfeited/XP/pending history,
four equal single-line mobile header indicators and concise ordinary copy. Consequential
High Stakes warnings remain before explicit consent. Detailed rules live in Help & Guide.

D19: final-hook weekly-plan snapshots include newly granted/spent inventory and net XP.
Coalesced mutation invalidation and the existing scoped notification accounting version refresh
header/Rewards after command, worker or other-tab settlement without adding polling timers.
Victory presentation includes actual earned Freezes using existing durable claims/deduplication;
penalties remain non-celebratory. Previously accepted sound/motion/preferences behavior is reused.

Header XP is available net XP; player progression retains gross attained levels. Activity,
achievement eligibility, challenge tracking and competition scores continue using earned XP.
Operational debt/grants cannot be undone through research-only restore. Deploy compatible
backend/indexes first; do not downgrade debt-aware backend after financial writes.

Help & Guide and Design System updated. Targeted evidence/screenshots are kept privately under
backend `.artifacts/feature-10-3/`; final results follow verification. No production, live email,
publication, SSE or Web Push activation.

## Actual targeted results

- 8 financial integration cases passed: Classic thresholds/ties/legacy exclusion, High Stakes
  consent/withdrawal and XP fallback, void/tied-last cases, oldest-first future debt payment,
  restore/restart/isolation/progression, final-hook weekly response, concurrent grant/protection/
  penalty, and 60-member resumable settlement/global pagination.
- 2 policy units plus 7 prior Freeze integration cases and 2 streak/achievement units passed
  (19 unique backend leaf cases). One frontend refresh-coalescing unit passed.
- 7 focused browser groups passed: real weekly task completion immediately updated the header;
  external settlement updated it through existing notification polling; semantic Rewards in both
  themes; equal single-line mobile indicators/no overflow; Classic/High Stakes creation; explicit
  invitation consent with cancellation doing nothing; corrected checkbox layout in both themes/mobile.
- Backend build/declarations, final frontend build, scoped lint/formatting and diff whitespace
  checks passed. A final backend correction keeps global leaderboard summaries/ranks independent
  of participant page; only affected pagination/concurrency checks were rerun.
- Initial fixture issues (parallel synthetic email selection, future backup date, lock test clock)
  were corrected. The first browser pass passed four accounting/layout groups before a test tried
  to open another form behind the automatically opened drawer; only the remaining social flow
  was rerun. Screenshot review corrected generic form styles expanding risk checkboxes.

Private evidence: backend .artifacts/feature-10-3/verification-summary.json, browser results and
screenshots. No private fixture, log or credential is intended for publication. Acceptance runtime
http://127.0.0.1:4312 (backend http://127.0.0.1:53154) resumed against the original preserved database,
without reseeding. Owner acceptance remains required. No known implementation blocker.

Manual acceptance: inspect inventory/history and four mobile indicators; create Classic with
custom allocations; inspect/accept or cancel a High Stakes invitation and its risk; complete a
reward-earning weekly task and observe the immediate balance; inspect final rankings and any
pending penalty in Rewards. Financial thresholds require genuine qualifying synthetic activity;
unchanged sound/reduced-motion and history behavior reuse accepted evidence. Background settlement
uses the existing worker and only runs while the service is awake. Backend-first release/full
operational backup and forward-compatible rollback precautions remain mandatory.

## Owner acceptance correction ? competition list HTTP 500

The owner reported /api/competitions returning 500 during ordinary polling. Isolated
reproduction confirmed MongoDB error 5371602: $documentNumber requires exactly one
top-level sortBy element. The member-sampling window incorrectly sorted by both the
viewer-priority flag and member ID, failing even for empty lists. Earlier browser
checks covered form/consent interactions but did not assert background list HTTP status.

Correction: use a single deterministic composite key (viewer priority + stable member ID)
for sample numbering, retaining global ranking before the bounded 50-member sample.
No polling interval, financial rule or data is changed. A focused HTTP regression covers
all four empty list tabs, populated upcoming/active/history lists, 65-member viewer
inclusion/global rank and cross-account isolation. Results follow the targeted run.

Help & Guide impact: assessed; no instruction changes required because the correction
restores the documented competition list behavior. No frontend source changes.

Correction verified: focused HTTP regression passed, backend build and authenticated
declarations passed, scoped lint/format passed. The preserved acceptance runtime was
resumed and active/upcoming/invitations/history each returned HTTP 200 through port 4312. No research mutations, frontend build, polling changes or repeated reward suites
were needed. All changes remain local/uncommitted.
