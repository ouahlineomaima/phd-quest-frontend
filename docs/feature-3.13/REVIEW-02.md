# Review 02 — Dashboard redesign

The dashboard is now an actionable research overview: date/refresh, three weekly/outcome metrics,
Today's focus + next supervision, workload + roadmap, goals + skills, activity + achievements.
XP, streak, player level and their standalone progress no longer repeat the global header.
Review 01 shell components/styles are preserved.

## Implementation

- Today shows task completion, estimated/recorded minutes, available weekly-goal/outcome context
  and plan navigation. The next meeting includes its real date/time, workspace timezone and
  preparation/follow-up/overdue counts, with an explicit no-meeting state. Action counts remain
  totals across meetings, clearly labeled rather than attributed only to the next meeting.
- Workload compares planned/recorded task time on a shared proportional scale, including time
  exceeding estimates. Sunday–Saturday, today's highlight and the API baseline are retained.
  A values table provides keyboard-readable numbers. Recorded workload keeps the existing
  task-recorded-time semantics; standalone focus time is not silently added to it.
- The compact roadmap ring measures overall completed chapters; the separate progress bar
  measures current-chapter validated checkpoints. Preparation Camp is a pre-PhD chapter outside
  the research years. An uninitialized roadmap is not described as a completed journey.
- Three active goals show scope colors, actual deadlines where present, linked progress and
  validation readiness. Manual goals stay manual. Skills use a segmented active-skill distribution
  and legend with unchanged proficiency definitions and archived exclusions.
- Five recent task-completion events retain actual historical timestamps. Three recent unlocked
  achievements use their actual titles/icons/unlock times, with a total unlock count/progress.
- Existing shared components gain opt-in compact density, and English formatting is reusable.
  Defaults for unreviewed screens are preserved; no backend, data-contract or schema changes.

## Existing data and limitations

The existing dashboard response already contains skill and meeting summaries. Consuming those
fields removes two redundant summary requests. The existing API limits the active-goal preview
to five records; the dashboard selects three and links to the full Goals page. Weekly context
uses available preview goals and current-plan outcome references.

Activity events contain references, not historical task titles. The frontend performs one read
per distinct plan needed for the first five events/current-plan context (at most six, commonly
one), then resolves tasks by **plan ID and task ID together**. Titles reflect the current saved
task reference, not an invented historical title snapshot. Missing/deleted/unavailable references
keep the completion event and timestamp visible and allow retry. No tracking subsystem is added.

## Focused verification

```powershell
node --test test/design-system/dashboard.test.cjs
node test/design-system/dashboard.browser.cjs
npm run build
```

The browser check uses only the existing local synthetic account, blocks research writes and
external requests, and compares the research export before/after. Empty/loading/error, missing
references, Preparation Camp and recorded-time-over-plan scenarios are browser response fixtures,
not persisted database changes. No previous full auth/provider or application suites are repeated.

Representative screenshots and machine-readable evidence stay ignored under
`.artifacts/feature-3.13/review-02/`: desktop/laptop/mobile top/bottom views in both themes,
plus empty/loading states. `before.png` records the previous dashboard. Manual screenshot
acceptance and broader assistive-technology review remain pending.

| Final check                                                                  | Result                                                                                                |
| ---------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------- |
| Frontend production build                                                    | PASS — 314.39 kB initial bundle, within existing budgets                                              |
| Targeted TypeScript/template/test-script lint                                | PASS — no warnings                                                                                    |
| Workload, skill distribution and English/timezone formatting regressions     | PASS — 3 tests                                                                                        |
| Populated Chrome layout/theme cases                                          | PASS — 14 combinations: 1440×900, 1366×650, 1280×600, 1024×768, 768×900, 390×844, 320×740; dark/light |
| Data values, widget order, manual-vs-derived progress and daily chart        | PASS                                                                                                  |
| Empty, initial/refresh loading, initial/refresh error and missing references | PASS — browser-only fixtures                                                                          |
| Preparation Camp and recorded-time-above-plan cases                          | PASS — browser-only fixtures                                                                          |
| Navigation / desktop 200% text spot check                                    | PASS                                                                                                  |
| Reference request batching                                                   | PASS — one distinct plan read for the populated demonstration case; no duplicate summary calls        |
| Browser errors / research fingerprint                                        | None / unchanged                                                                                      |
| Backend / production / recovery artifacts                                    | Unchanged                                                                                             |

The 14 layout cases and state fixtures are focused dashboard checks. Review 01 shell source
is unchanged; no full authentication/provider regression suites were rerun. Firefox/Safari,
full screen-reader review and manual visual acceptance remain unexecuted. The browser uses
only its own synthetic login/logout sessions; it neither impersonates a real user nor writes
research data.

Feature 3.14, heatmaps, backend/production changes, migrations, push and deployment are excluded.

## Final shared-tooltip correction

The user accepted the dashboard redesign, with the workload tooltip defect as the remaining
correction. Reproduction in Chrome left seven manual tooltip popovers open after rapidly
crossing the seven days and leaving the chart. The shared directive reused one timer slot
for opening and closing: leaving overwrote the pending open handle, so a delayed callback
could reopen a tooltip after its trigger was abandoned. Independent directive instances
also had no shared ownership.

The correction lives in `shared/components/tooltip.ts`, with no dashboard-specific workaround.
Separate cancellable timers, generation/interaction checks and a single pending/visible owner
prevent stale opens and overlapping popovers. Visible handoff is immediate. Hoverable content,
focus, Escape and existing sidebar controls remain supported. Tall targets use vertical
placement to avoid covering neighboring days; viewport bounds, nested scrolling and existing
accessible descriptions are respected. Shared tooltip CSS bounds tall content as well as width.
The Design System documents the resulting shared contract.

`node test/design-system/tooltip.browser.cjs` passed **15 focused cases** in installed Chrome
158: dark/light cold rapid sweeps, immediate forward/reverse seven-day handoff, hoverable
content, Escape, visible/pending pointer dismissal on scroll, sidebar keyboard handoff and
description preservation, keyboard daily values, mobile positioning, and pending cancellation
on route destruction. A frame monitor observed at most **one** visible tooltip. Desktop
1366×650 and mobile 390×844 positioning stayed within the viewport; both theme screenshots
are retained under ignored `.artifacts/feature-3.13/review-02/tooltip-fix/`.

Browser errors and blocked research writes: none. The synthetic research export fingerprint
was unchanged before/after; only this browser's synthetic authentication session was used
and revoked. No backend, real research, production or recovery changes were made. Previous
full suites were not repeated. Manual acceptance of this final correction remains pending;
the other dashboard improvements remain accepted.

Targeted directive/browser-script ESLint passed without warnings; changed files passed formatting
and whitespace checks. One frontend production build passed with a 314.44 kB initial bundle,
within existing budgets. No backend builds or previous full regression suites were run.
