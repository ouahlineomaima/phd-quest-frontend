# Phase 10.2 — Local acceptance

Final status (2027-01-01): owner accepted this phase as part of Feature 10. Historical pending/uncommitted notes below describe implementation-time status; see RELEASE.md for current publication authorization and deferred D29-D32.

Rewards is functional with a scoped balance, paginated acquisition/consumption history,
empty states and direct header snowflake navigation. Eligible completion cards/forms
show rewards on completion or earned; obsolete Preview/unavailable wording is removed.
The existing completion celebration includes earned Freezes without another toast.

D9–D14 align snowflakes with spacing tokens; pair manual Metric/Tracking mode and
Target/Unit; retain shared responsive form frames with scrollable bodies and visible
footers; recover known overlap and validation errors after edits without clearing
stale/uncertain mutation guards. Form epochs ignore outdated failure responses.
Both Dashboard and challenge cards show upcoming start countdowns using server timezone.
Protected calendar/week dates have accent snowflakes, a legend and accessible copy;
they remain excluded from actual metrics and consistency. No new polling is introduced.

Backend contract, lazy catch-up bounds, availability/eligibility rules, new operational
record kinds/indexes, research-only backup guarantees and backend-first deployment:
backend `docs/feature-10/PHASE-10.2.md`. No new configuration or data migration.
Older backends cannot provide this UI/protected streak calculation; retain operational
control data and prefer a forward fix after writes.

Help & Guide and Design System updated in this implementation cycle. Screenshots and
synthetic evidence remain private under backend `.artifacts/feature-10-2/`. Accepted
10.1 evidence is reused; final verification results follow after focused checks.
Changes remain local/uncommitted, with production, real email, SSE and Web Push untouched.

Actual results: 2 frontend unit results passed; focused browser mutations passed for
overlap recovery without reopening and both manual modes, alongside theme inventory/
history/header checks. The remaining layout follow-up passed calendar protection,
Dashboard countdown and mobile Rewards (278 requests, zero page errors), reusing
successful form checks after correcting a Dashboard loading assumption in the test.
DOM/footer geometry confirmed reachable submission and responsive paired fields.
Both builds/declarations, scoped lint and formatting passed; backend adds 8 reward
integration and 2 streak/achievement unit results, plus 7 affected 10.1 regression
results. Previously accepted celebration sound/motion/deduplication evidence is reused.

Current acceptance: `http://127.0.0.1:4312/app/challenges?tab=rewards`; original synthetic
database/accounts preserved. No known blocker. Manual acceptance: fix an overlap;
create both manual modes on mobile; inspect one completion celebration/reward;
use header Rewards and inspect paginated history/protected Activity dates in both
themes. Protection catch-up is bounded and later rewards cannot repair older missed
days. Phase 10.2 remains local pending owner acceptance.
