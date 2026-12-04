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
- Focused Link activities and task Link to goals modals reuse shared pickers. Selection survives
  search, filters and week changes. Task linking submits only goal IDs with existing task/plan
  identity and version; goal linking omits unrelated metadata. Backend preview, explicit scope
  promotion, stale handling and confirmation remain mandatory.
- Shared inline English field validation replaces native popovers in the reviewed planning
  editor. It supplies required markers, invalid styling, helper/error associations, server-field
  mapping, first-error focus and disclosure expansion without clearing drafts.
- Context-specific Review/Confirm labels, destructive archive styling, named X controls without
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
node --test --test-name-pattern='^(review action|field validation|task relationship-only|goal previews|link-only planning|goal activity eligibility|planning XP|task rewards|planning rebase)' test/stage3/state.test.cjs
```

Only this test browser's synthetic login/logout session is created and revoked. Real local
research databases, production, recovery artifacts and backend files are untouched. The local
demo remains available at `http://localhost:4200/app/goals`.

## Limits and acceptance

Confirmation fixture checks establish request separation and UI behavior; they are not another
persisted end-to-end transfer or research-mutation test. Previous accepted backend/planning
verification is reused. Firefox/Safari, a full screen-reader audit and manual visual acceptance
are unexecuted. No broad authentication, provider, migration or historical regression suites
were repeated. Review 05 remains unstarted.
