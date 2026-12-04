# Review 04 — Goals

Implemented locally for Feature 3.13. Earlier shell, dashboard and planning reviews remain
accepted; Review 04 awaits manual acceptance. No next review, push or deployment.

## Changes

- Compact Goals heading, scope tabs/search and single-selection status chips. Existing
  statuses remain authoritative; the completed status is presented as Validated. Scope badges
  use violet/cyan/gold, with green task progress separate from manual validation.
- One shared goal drawer supports View/Edit/Create from Goals, Weekly plan and Quick create.
  It follows the Skill Tree lateral/expanded/mobile pattern, retains view tabs and drafts,
  guards dirty close/cancel/goal switching and has independently scrolling content with fixed
  header and form footer. View offers Overview, actual Activities and existing Relationships.
- Comprehensive goal editing retains all metadata and links, with bordered optional sections
  and an existing-roadmap-level selector. Unavailable saved references remain preserved.
- Inline goal-activity editing and the task Link to goals modal reuse shared pickers. Selection survives
  search, filters and week changes. Task linking submits only goal IDs with existing task/plan
  identity and version; goal linking omits unrelated metadata. Backend preview, explicit scope
  promotion, stale handling and confirmation remain mandatory.
- Shared inline English field validation replaces native popovers in the reviewed planning
  editor. It supplies required markers, invalid styling, helper/error associations, server-field
  mapping, first-error focus and disclosure expansion without clearing drafts.
- Intent-based actions and explicit confirmation labels, destructive archive styling, named X controls without
  Close tooltips and the existing reserved notification lane extend to desktop goal drawers.

The incremental contracts are in [DESIGN-SYSTEM.md](DESIGN-SYSTEM.md). No backend contracts,
dependencies, business rules, research calculations or database schema changed.

## Focused verification

Checks use the existing isolated UX demo at localhost:4200/3000. Browser research writes are
blocked; planning previews use the real existing backend and confirmations are browser-only
fixtures carrying the current synthetic session/workspace response headers. Tests do not weaken
the production ownership guard or copy another user's session.

| Check                                                                                                                                                                           | Result                                                                                                                           |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| Frontend production build                                                                                                                                                       | PASS — 319.67 kB initial bundle, within existing budgets                                                                         |
| Changed TypeScript, templates and browser/logic scripts                                                                                                                         | PASS — targeted ESLint, zero warnings                                                                                            |
| Required/error wording, action labels, partial-link payload, metadata/identity preservation, eligibility, XP and rebase logic                                                   | PASS — 9 targeted tests                                                                                                          |
| Chrome 158 goal browser checks                                                                                                                                                  | PASS — 16 cases, no browser errors                                                                                               |
| Affected shared task/goal regression checks                                                                                                                                     | PASS — 6 cases: XP suggestions/custom values, stale confirmation/draft retention and dark/light laptop/mobile notification lanes |
| Dark/light drawer view/edit, tabs, expansion, drafts, scrolling and fixed controls                                                                                              | PASS — 1440×900, 1280×600 and 390×844                                                                                            |
| Goal create, server-field errors, dirty goal switching, cross-week activity selection, explicit promotion, validation/archive labels, task-only linking and Weekly/Quick create | PASS                                                                                                                             |
| Collapsed required initial goal expands, focuses invalid field and retains plan draft                                                                                           | PASS                                                                                                                             |
| Synthetic research export before/after                                                                                                                                          | Identical; no research writes attempted                                                                                          |

Screenshots and machine-readable evidence stay ignored under
`.artifacts/feature-3.13/review-04/`. Representative files: `overview-1280-dark.png`,
`overview-1440-light.png`, `overview-390-dark.png`, `edit-light.png`, `link-activities.png`
and `link-goals.png`. Use the documented local Node 24 runtime:

The complete goal run is `verification-full.json`; shared regressions are
`verification-shared.json`. `verification.json` records the final three-case screenshot refresh.

```powershell
node test/design-system/goals.browser.cjs
node --test --test-name-pattern='^(intent action|field validation|task relationship-only|goal previews|link-only planning|goal activity eligibility|planning XP|task rewards|planning rebase)' test/stage3/state.test.cjs
```

Only this test browser's synthetic login/logout session is created and revoked. Real local
research databases, production, recovery artifacts and backend files are untouched. The local
demo remains available at `http://localhost:4200/app/goals`.

## Limits and acceptance

Initial confirmation fixture checks established request separation and UI behavior; they were not a
persisted end-to-end transfer or research-mutation test. Previous accepted backend/planning
verification is reused. Firefox/Safari, a full screen-reader audit and manual visual acceptance
are unexecuted. No broad authentication, provider, migration or historical regression suites
were repeated. Review 05 remains unstarted.

## Final refinements

The remaining accepted refinements are implemented on top of `1d7a607`:

- Search uses the existing shared icon system, an accessible name and "Search goals..." placeholder.
  Status chips center with the input and wrap compactly. Shared cards lead with the title beside
  the goal icon, then scope badge and period/deadline information.
- All goal-side Link activities actions open editing inside the drawer's Activities tab.
  The shared picker, read-only context, fixed footer, dirty protections and previews remain.
  Cancel or successful confirmation returns to read-only Activities with keyboard focus on
  the selected tab. Metadata remains editable with links in the full form. Task-side linking
  remains a separate focused modal.
- Intent actions (Create goal/task, Save changes/links, Validate/Archive goal, Reschedule task)
  request a preview. The subsequent step requires an explicit Confirm action and offers Back
  to editing. Backend version/digest, scope promotion and stale-record safeguards are unchanged.
- Required markers sit immediately after label text with unchanged accessible names. Hours and
  Minutes captions are visible above inputs; dates align with them and retain their helper.

### Persistence and preservation

`test/design-system/goals-persistence.browser.cjs` verifies local UX-demo ownership read-only
before login and compares authenticated workspace response identity with that owned database.
It permits real confirmation writes only for the goal created by that run. It verifies actual
creation, cross-week linking, metadata editing and unlinking across page reloads, and separately
uses one browser-only stale-response fixture to check failure/draft behavior. Previewing is
verified to leave saved records unchanged. Four genuine confirmations succeed in the final run.

The export of every pre-existing synthetic research record is identical before/after (including
XP, streak activity, achievements, timers and history). New synthetic test goals are retained in
the demo, including examples from interrupted check development; no automatic cleanup, reseed or
restore was used. No real research database, backend configuration or recovery artifact is touched.

Evidence/screenshots are ignored under `.artifacts/feature-3.13/review-04/refinements/`.
The persistence run has `verification.json`; focused fixture regressions use
`regressions/verification.json`. Representative screenshots are
`goals-1280-dark.png`, `activities-1280-light.png`, `activities-390-dark.png` and
`task-fields.png`. Earlier Review 04 evidence remains historical; these results supersede
its fixture-only persistence boundary.

| Final refinement verification                                                                | Result                                                      |
| -------------------------------------------------------------------------------------------- | ----------------------------------------------------------- |
| Production build                                                                             | PASS — 319.73 kB initial bundle; within existing budgets    |
| Targeted ESLint and Prettier                                                                 | PASS — changed source, templates, scripts and documentation |
| Intent labels, field messages, partial-link payload, eligibility, XP and rebase logic        | PASS — 9 tests                                              |
| Real persistence and responsive browser checks                                               | PASS — 12 cases; 4 actual confirmations                     |
| Field-error, inline focus/selection, promotion, validation/archive and task-side regressions | PASS — 5 cases with intercepted confirmations               |
| Both themes and responsive drawer/toolbar/card layouts                                       | PASS — 1440×900, 1280×600, 390×844                          |
| Existing synthetic research export                                                           | Identical before/after; only test-created goals changed     |
| Browser errors / unexpected research writes                                                  | None / none                                                 |

Manual acceptance, Firefox/Safari and a full assistive-technology audit remain pending. No broad
backend/authentication/provider suites were repeated. The synthetic application remains available
at localhost:4200; no push, deployment or Review 05.
