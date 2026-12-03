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
repeated. Existing top-right error toasts may cover the header's close area; fixed Cancel and
Escape remain available. The approved toast behavior is unchanged by this review.

Review 03 is ready for manual acceptance at `http://localhost:4200/app/weekly-plan`.
No next review is started.
