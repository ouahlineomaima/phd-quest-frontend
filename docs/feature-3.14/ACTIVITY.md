# Feature 3.14 — Activity frontend and integration

Local implementation on `main`; no production release, backend changes or migrations.
Uses the exact [backend contract](../../../phd-quest-backend/docs/feature-3.14/ACTIVITY-API.md).

Activity is in the sidebar's Progress group at `/app/activity`. Section order is statistics,
current Sunday–Saturday streak, yearly heatmap and independent monthly calendar with selected-day
details in the same card. Current/longest streak are lifetime; active days and consistency use the heatmap year.
Year/calendar controls never move one another; selecting any date changes only daily details.
The Dashboard reuses the same heatmap and private service for the rolling last 84 days, below
Today's focus. Both year dropdowns use the same fixed inclusive current-year ±20 window
(41 ascending options), independently selected; arrows stop at its boundaries.

The heatmap has five fixed levels for XP (0/1–5/6–15/16–30/31+), tasks
(0/1/2/3–4/5+) and Focus minutes (0/1–15/16–30/31–60/61+). Positive Focus minutes
round up for intensity only, so sub-minute work is visible; measured time remains unchanged.
Every metric arrives together. Switching metrics is local and changes the numeric legend.
Structured tooltips show a date heading and the exact selected metric only; missing/future
values remain explicit. Detailed definitions and coverage explanations live in Help & Guide.
Keyboard arrows navigate
days vertically/weeks horizontally, Home/End reach range edges and Enter/Space selects.
Cells fill available card width responsively, with bounded row heights for compact widgets.
Coarse-pointer cells remain at least 24px, with native horizontal scrolling and tap selection.

The selected day uses the authoritative detail endpoint, independently of server-filtered
event pagination (five by default, optional 10/20/50). Date/filter changes reset its page.
After a mutation, a now-invalid page is corrected with a bounded follow-up read.
Current task state is never used to fabricate history. Null periods remain unavailable;
solid zero means no retained dated record, stripes mean missing/before-history coverage,
dots mean future and an outline means selected. Earliest retained activity is explicitly
a fallback, not a known actual journey start. Existing streak, XP and measured-time rules
remain backend-owned; the frontend makes no research mutations.

`ActivityData` belongs to the authenticated shell's private providers. It shares identical
in-flight/completed reads in a bounded, in-memory 24-entry cache. Existing research-change
notifications (including cross-tab operations/restoration) cancel obsolete reads and coalesce
invalidation. View effects unsubscribe on selection changes; obsolete requests cannot restore
old selections. Auth generation changes cancel reads, clear caches and reject old-context
reuse. Shell destruction clears the service; nothing is saved in browser storage. Visibility,
focus/online staleness and the existing authoritative date boundary refresh reads without polling.

**Help & Guide impact: updated.** The searchable Activity & streak calendar topic covers
navigation, metrics, consistency, independent filters, thresholds, keyboard/touch controls,
daily pages, timezone and retained-history limits. AI Agent Toolkit JSON contracts are unchanged.
Reusable patterns are documented in the Design System.

## Verification and acceptance readiness

- PASS: seven focused Node tests for leap/year alignment, thresholds, fractional measured
  time, independent navigation, in-flight sharing, stale-read cancellation, change notification
  coalescing and authentication-generation cleanup.
- PASS: eight read-only browser groups covering the actual Dashboard 84-day range,
  independent selectors (including initial native-select values), metric switches without
  requests, keyboard/tooltip/Escape, real event filtering/default pages and independent totals,
  delayed selections, research-change synchronization, dark/light 1366px and 390px layouts.
- PASS: three additional focused browser checks for bounded synthetic overflow pages,
  24px coarse-pointer targets/native taps/page reset and unchanged demo research. The demo
  has too few retained events on one day to exercise a real second page. Overflow UI uses
  test-only API responses with real backend totals/ownership headers; genuine database
  pagination evidence is reused from backend Part 1 at `30e0d3b`, not rerun or misrepresented
  as another real-database second-page check here.
- PASS: final frontend production build, configured lint plus affected-file lint, formatting,
  whitespace and changed-file secret/private-artifact checks. The browser exposed an initial
  native select/option ordering issue; explicit option selection fixes it and the final build
  includes that correction. No backend build or regression suite was repeated.
- Stored synthetic research exports are identical before/after browser verification; all
  research mutation requests are blocked by the harness. Only normal synthetic account
  login/logout is allowed. Personal/production data, recovery artifacts and configuration
  remain untouched. No generated images or new dependencies are used.

Focused commands (Node 24, canonical repository; optional browser check requires the existing
owned UX-demo runtime/configuration):

```text
node --test test/activity/activity.test.cjs
node test/activity/activity.browser.cjs
npm run build
npm run lint
```

Activity is available at **http://localhost:4200/app/activity** for manual acceptance with
the existing synthetic UX-demo account. No implementation blocker remains. Historical
coverage limits, the partial-event-density verification limitation above and physical-device /
assistive-technology checks remain explicit. No push, production PR, deployment or migration
is performed. Stop for manual acceptance; production remains unchanged.

## Manual acceptance refinements — 7 December 2026

The shared heatmap now fills its card using fluid columns and bounded row heights, while
minimum cell sizes preserve native overflow and 24px touch targets. Compact metric controls
leave the grid dominant. Tooltips use the shared optional structured-heading API: readable
date above the exact selected metric only, with concise unavailable/future values. Numeric
legends retain status indicators in both views; explanatory paragraphs and the selected-date
shortcut row are removed. Detailed semantics remain in the updated Help & Guide.

Both independent year selectors have exactly 41 options (current authoritative year −20
through +20). Year arrows and calendar month rollover stop at those bounds; future years
remain visible with explicit future cells. Daily totals/events now sit below a divider in
the calendar card, with a selected-date header and tighter typography. Filtering, server
pagination, first-completion/XP rules, private-state handling and date attribution are unchanged.
Dashboard consistency sits directly below Today's focus in a two-row column group, leaving
the adjacent column available to its existing cards. No API or backend changes are needed.

**Help & Guide impact: updated** for fixed-year navigation, selected-metric tooltips,
integrated details and Dashboard placement. The Design System records the fluid-grid,
structured-tooltip and compact-calendar patterns. Existing metric/coverage definitions and
JSON contracts are preserved.

Refinement evidence: eight focused Node results and six read-only browser groups pass.
Browser checks cover fixed options/boundaries, independence, future rendering, fluid sizing,
structured and plain tooltip dismissal, integrated details, Dashboard placement, dark/light
desktop/mobile layouts, touch targets and unchanged stored synthetic research. Existing
pagination evidence above is reused rather than rerunning backend tests. Physical devices,
screen readers and production verification remain unexecuted. Final frontend production build,
configured lint, changed-file formatting/whitespace and secret/private-artifact checks pass.
Local manual acceptance is pending;
no push, production PR, deployment or migration is performed.

### Final spacing correction

The Activity subtitle-to-statistics gap and the spacing before/after the calendar details
divider use the existing `--space-24` token. The former `--space-20` references were undefined,
so those gaps were not applied. Calendar and selected-day details remain in one card.

**Help & Guide impact: assessed; no content update needed.** This correction changes only
spacing, with no navigation, metric, historical coverage or workflow changes.

Verification: all three gaps measure 24px in dark/light modes at 1440×900, 1280×600 and
390×844. Both sections remain in one card, with no document overflow or research writes.
Frontend production build, configured lint and changed-file formatting pass.

### Profile navigation and metric alignment

Settings and Help & Guide move from the sidebar into the existing profile dropdown, before
Sign out, using the shared menu-item style and existing icons. Their routes, permissions and
title/breadcrumb metadata are retained. Sidebar styles, groups, dimensions and collapse
behavior are unchanged. Both Activity and Dashboard heatmap metric controls align right.

**Help & Guide impact: updated** in getting started, backup recovery, account navigation
and Activity instructions. The Design System records the profile-menu placement and metric
alignment. No backend behavior or data changes are involved.

The updated workflow in both repositories' AGENTS.md requires explicit approval before
staging/committing or publishing changes. Related refinements remain uncommitted for grouping;
no commit, push, PR, merge or deployment is performed for this refinement.

Verification: frontend production build, configured lint and changed-file formatting pass.
Five read-only browser groups cover profile menu order, keyboard/click routing, route titles,
sidebar groups/collapse, both right-aligned metric controls and dark/light layouts at 1440,
1280 and 390px. Stored synthetic research is unchanged. Sidebar styles and route definitions
have no changes. The frontend dev process was restarted to clear a stale incremental template;
the backend application was not changed or restarted. Changes remain unstaged and uncommitted.

## Feature 3.14 closure — user accepted

The user confirms manual acceptance of Feature 3.14, its final spacing/heatmap refinements
and the profile navigation changes. Feature 3.14 is **completed and closed locally**.
Accepted automated evidence above is reused; no regression suites or provider tests are
repeated for documentation closure. Production publication remains deferred. Physical-device,
screen-reader and live production checks were not executed and are not marked as passed.

The user explicitly authorizes local closure commits only. This approval includes the
accepted navigation and commit-approval guidelines in both repositories. It does not authorize
committing Feature 3.15, pushing, creating PRs, merging or deploying. Earlier uncommitted/pending
statements above describe their historical checkpoints; this section records final acceptance.
