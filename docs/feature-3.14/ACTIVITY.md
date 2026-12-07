# Feature 3.14 — Activity frontend and integration

Local implementation on `main`; no production release, backend changes or migrations.
Uses the exact [backend contract](../../../phd-quest-backend/docs/feature-3.14/ACTIVITY-API.md).

Activity is in the sidebar's Progress group at `/app/activity`. Section order is statistics,
current Sunday–Saturday streak, yearly heatmap, independent monthly calendar and selected-day
details. Current/longest streak are lifetime; active days and consistency use the heatmap year.
Year/calendar controls never move one another; selecting any date changes only daily details.
The Dashboard reuses the same heatmap and private service for the rolling last 84 days.

The heatmap has five fixed levels for XP (0/1–5/6–15/16–30/31+), tasks
(0/1/2/3–4/5+) and Focus minutes (0/1–15/16–30/31–60/61+). Positive Focus minutes
round up for intensity only, so sub-minute work is visible; measured time remains unchanged.
Every metric arrives together. Switching metrics is local and changes the numeric legend.
Tooltips show all recorded metrics, date and streak eligibility. Keyboard arrows navigate
days vertically/weeks horizontally, Home/End reach range edges and Enter/Space selects.
Coarse-pointer cells are 24px, with horizontal scrolling and tap selection.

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
