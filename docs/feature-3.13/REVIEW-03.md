# Review 03 — Weekly planning

Scope: frontend UX only, canonical local 4200/3000 runtime and existing synthetic UX workspace.
Reviews 01–02 remain in place. No backend contracts, research records, dependencies or production
configuration change. No push or deployment.

## Changes

- Simplified heading/actions, combined saved-week/date/previous/next/Today toolbar, contextual
  plan menu and compact summary. Global XP/level/streak duplicates, standalone capacity and
  duplicate deliverables sections are removed. Potential XP, capacity and remaining allocation
  remain accessible. Day indicators use authoritative task statuses, including optional tasks.
- Compact task/weekly-goal cards preserve tag styling, status, descriptions, deliverables,
  goal associations, timer and completion behavior. Notes are collapsible.
- Shared opt-in modal frame keeps a top-right X, named header and right-aligned footer visible;
  only the body scrolls. Planning, goal details and import use it. Forms retain native validation,
  suggested/custom XP, duration shortcuts, busy and unsaved-change protection.
- Import uses Select file → Review & resolve → Confirm. One native file selector, compact
  totals and collapsible settings/resolution/workload/daily previews replace duplicated controls
  and nested workload scrolling. Conflicts stay prominent; changed drafts require fresh review.
- Edit goal keeps all metadata and activity management. Link activities shows read-only context
  and the same reusable activity picker, without metadata inputs. Existing references survive
  week changes and filters; scope filters do not discard selections. Both Goals and weekly
  entry points reuse the interfaces. Goal details exposes both actions.
- The existing planning API is safe for link-only UX: send the saved title (required by the DTO)
  and selected references, together with the saved goal version. Omit all unrelated metadata,
  including normalized null fields which could otherwise appear as period changes. Concurrent changes
  are rejected; explicit preview/confirm and goal-period resolution remain required. No direct
  goal PATCH, automatic validation or backend change is introduced.
- Sidebar typography was compared with local `production:src/app/core/layout/shell.scss`:
  12px / weight 500. The current 14px item text returns to 0.75rem / 500; approved grouping,
  height-aware spacing and boundary-centered collapse control remain.

## Verification

Focused browser checks use the existing synthetic login, real read-only previews, blocked
research writes and browser-only confirmation/stale/import-conflict fixtures. They do not
persist planning changes. A research export fingerprint comparison verifies preservation.
Screenshots and machine-readable results stay ignored under
`.artifacts/feature-3.13/review-03/`.

Commands (use the documented Node 24 runtime):

```powershell
node test/design-system/weekly-planning.browser.cjs
node --test --test-name-pattern='^(goal|link-only|planning|task rewards|objective commands)' test/stage3/state.test.cjs
npm run build
```

Targeted ESLint and Prettier cover changed source/templates and check scripts. No previous
full authentication/provider or backend suites are repeated. Browser confirmation fixtures
verify request separation and stale handling; they are not a new end-to-end database commit test.
Manual visual acceptance, full screen-reader review and Firefox/Safari remain unexecuted.

| Check                                                                                  | Result                                                                     |
| -------------------------------------------------------------------------------------- | -------------------------------------------------------------------------- |
| Frontend production build                                                              | PASS — 315.95 kB initial bundle, within existing budgets                   |
| Changed TypeScript/templates/browser script lint and formatting                        | PASS — no warnings                                                         |
| Targeted planning/goal logic regressions                                               | PASS — 7 tests                                                             |
| Focused Chrome 158 browser cases                                                       | PASS — 16 cases; no browser errors                                         |
| Dark/light responsive page and task modals                                             | PASS — 1440×900, 1280×600, 390×844                                         |
| Goal linking/import scrolling and footer visibility                                    | PASS — desktop/laptop and mobile spot checks                               |
| Goal selections across weeks/filters, metadata omission/preservation, eligible periods | PASS                                                                       |
| Duration/custom XP, unsaved drafts, new-plan drafts, preview and stale handling        | PASS                                                                       |
| Import conflicts, explicit identity resolution, stage gating and review invalidation   | PASS — real read-only previews with browser conflict/confirmation fixtures |
| Synthetic research export fingerprint                                                  | Unchanged before/after; no research writes attempted                       |
| Backend, real research, production and recovery artifacts                              | Unchanged                                                                  |

Screenshots: `weekly-{1440,1280,390}-{dark,light}.png`, `tasks-{dark,light}.png`,
`task-{dark,light}.png`, `link-activities{,-mobile}.png`, `import-review{,-mobile}.png`.
Only the test browser's own synthetic login/logout session was created and revoked.
Persisted confirmation/replay, provider tests and broad earlier suites were intentionally not
repeated. The original top-right toast overlap is addressed by the shared notification flow
described in the final refinements below.

Review 03 is ready for manual acceptance at `http://localhost:4200/app/weekly-plan`.
No next review is started.

## Final refinements

All other Review 03 changes were manually approved by the user. This refinement keeps the
approved page/task-card/sidebar layouts and fixed modal header/footer actions.

- Date and estimated-duration inputs align at consistent heights. The date helper stays
  below its field. Other duration consumers retain their existing layout.
- Native shared disclosures replace text-link treatments in reviewed planning/goal/import
  modals. They retain mounted form controls, use full-width keyboard-accessible headers and
  far-right chevrons, and open/flag sections containing attempted invalid fields. Contributing
  goals shows its selected count when collapsed. Unresolved server conflicts stay prominent.
- Reusable Switch supplies binary draft options; Optional task and applying imported metadata
  use it. Multi-select goals/activities and explicit deletion acknowledgements retain checkboxes.
  No switch introduces automatic saving or changes review/confirmation semantics.
- The dashed upload area is restored with one native file input. The three import stages and
  all merge safeguards remain. First/subsequent labels are Review file / Review file again.
- One centralized notification host reserves bounded space between modal header and body;
  long/stacked errors cannot obscure the X or footer. Outside modals it remains top-right.

Refinement browser evidence and screenshots are ignored under
`.artifacts/feature-3.13/review-03/refinements/`. Checks use the existing synthetic account,
real read-only previews and browser-only error/confirmation fixtures, block research writes,
and compare the complete research export before/after. Native hidden-field validation uses a
temporary browser-only constraint fixture. No backend, real data or deployment changes occur.

| Final refinement check                                          | Result                                                                                                               |
| --------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------- |
| Dark/light task editor at 1440×900, 1280×600 and 390×844        | PASS — 6 cases, including alignment, keyboard switches, goal-checkbox retention and disclosure state                 |
| Dark/light import at laptop/mobile sizes                        | PASS — 4 cases, including full-area file selection, first/subsequent review labels, chevrons and switch invalidation |
| Dark/light long/stacked notifications at laptop/mobile sizes    | PASS — 4 cases; close and Cancel hit targets unobstructed; normal host restored after closing                        |
| 200% task-form text spot check                                  | PASS — inputs grow and modal body/footer remain usable                                                               |
| Targeted Switch, toast queue/expiry and XP behavior             | PASS — 5 logic tests                                                                                                 |
| Browser errors / attempted research writes / export fingerprint | None / none / unchanged                                                                                              |

The final frontend production build passed at 318.00 kB initial bundle, within existing budgets.
Targeted lint, formatting and whitespace checks passed without warnings.

The 14-case responsive report is `refinements/verification-responsive.json`; the additional
text-scaling spot check is `refinements/verification.json`. Screenshots use `task-*`, `file-*`
and `notifications-*` prefixes in the same ignored directory. No previous broad suites or
live provider tests were repeated. Chrome-only checks and browser confirmation/error fixtures
remain the verification boundary; manual acceptance and broader assistive-technology review
are pending for these final refinements. Earlier Review 03 changes remain manually approved.
