# Review 06 — Research Skill Tree

The competency map uses colored category roots and solid branch connectors. Dashed prerequisite connections are recommendations, never locks. Compact nodes and list rows use the shared named 0–4 proficiency indicator. Player XP levels, roadmap levels and confirmed skill proficiency remain independent. Search/filter/sort precede list pagination (10 by default; 10/20/50); filters reset pages, shrinking results clamp them, and opening/closing details retains list state. The tree is unpaginated; categories still collapse. Initial reads, planning events, returning to the page and safe window-focus synchronization replace the redundant Refresh button; failed reads retain Retry.

The compact, expandable drawer retains all four tabs. Confirm proficiency remains explicit and prominent. Evidence uses named compact actions and workspace-timezone date formatting. The newest-first assessment timeline names both previous and new proficiency, dates and explanations, treating increases and decreases neutrally. No history is rewritten.

Manage activities is an embedded disclosure with one sticky dirty-state/Cancel/Save links toolbar before its pickers. The task and goal pickers are reused, with a reusable searchable checkpoint picker. Selections and per-activity targets survive source/filter changes; general development remains separate. Stable task composites, checkpoint generation identities and level identities are preserved. Saving sends only associations with the captured skill version, then reads authoritative details/readiness. Failed or unconfirmed saves retain the draft. Cancel restores saved selections. Dismissal, tab changes, navigation and unload protect drafts; activity readiness never confirms proficiency.

Skill/category editors follow fixed modal headers/footers, scrolling bodies, inline field validation and required-marker conventions. Prerequisites use a searchable native disclosure with cycle checks still enforced by the backend. Supported icon/color values use shared visual pickers with a live category preview. Move controls change a local ordering draft; explicit Save persists the existing sort fields. Existing distinct ranks are reused to limit changes to moved records. Tied ranks require normalization within the affected category/order scope. Neighbor updates retain their individual version checks; the existing API has no atomic reorder command. A partially completed ordering save stops, retains the draft and requires explicit inspection/discard/review; it never retries or compensates automatically.

The notification defect came from the shared host treating an open drawer as a modal and inserting itself as a static banner. The single host now remains a floating popover. Real modals temporarily own it only for focus/inert compatibility; it stays outside content flow and avoids header/footer controls. Contextual errors remain in their editors.

## Contract limitation

The existing backend offers archive operations but **no skill/category restoration endpoint**. Archived records retain their read-only history; this review does not invent unsupported Restore buttons or change lifecycle rules. No backend code, persistence model or migration changed.

## Verification

Use the existing ownership-verified `phd_quest_ux_demo` on localhost:4200/3000. The focused browser workflow uses normal synthetic authentication, creates its own named records, checks save/reload persistence and archives only those fixtures. Original research records are compared through backup export before/after; test evidence, assessments and archived fixture history are retained in the demo. Screenshots and machine-readable results remain ignored in `.artifacts/feature-3.13/review-06/`.

No personal/production data, recovery artifacts or deployment configuration are modified. No push or deployment. Manual acceptance is pending.

### Final results — 6 December 2026

- Frontend production build, configured lint, changed-file formatting and whitespace checks: PASS. Backend is unchanged; no backend build or regression rerun was needed.
- Focused real synthetic browser workflow: 9/9 scenario groups passed, including saved associations/targets/readiness, metadata/ordering, cycle rejection, retained failure drafts, evidence CRUD, assessment history and preservation of every pre-existing backup record. The test archives its own newly-created records and retains their history; it does not reset the demo.
- Existing Review 03/04 notification regressions: 4/4 passed (1280×600 and 390×844, dark/light). Long error notifications remain scrollable without blocking X or footer actions. Roadmap success feedback is one floating global toast in desktop and modal mobile modes.
- Additional read-only checks: category collapse/keyboard, all list page-size choices, proficiency filtering/sorting, drawer keyboard navigation and 200% text scaling passed. Tree/drawer layouts were checked at 1440×900, 1280×600 and 390×844 in both themes; no browser runtime errors occurred.
- Screenshots: `map-final-*`, `list-*`, `activities-*`, `history-*`, `skill-editor-*` and `global-roadmap-toast-*` under the ignored review evidence directory above. Final map/list captures wait for theme/view transitions to settle.
- The normal demo login throttle was allowed to expire during verification; no counters or authentication safeguards were changed.

The existing API's missing restoration operation and per-record (rather than atomic bulk) ordering remain the contract limitations described above. localhost:4200 remains the isolated demonstration environment for manual acceptance.
