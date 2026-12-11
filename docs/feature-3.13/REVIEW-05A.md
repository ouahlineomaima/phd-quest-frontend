# Review 05A — Roadmap modernization

Implemented locally on top of Review 04 (`dbffc68`). Awaiting manual acceptance; no push,
deployment or Review 05B implementation.

- Compact journey summary and Preparation Camp, with the gamified path, legend and readable
  completed/current/locked states preserved. Entire chapter buttons open the drawer directly.
- The shared lateral drawer pattern covers Preparation Camp and all research chapters. Overview
  provides metadata, expected outcomes, manual checkpoint progress and inline editing. Checkpoints
  have bordered disclosures, required/optional and validation states, derived progress, linked
  goals, embedded goal management, evidence and existing validation actions.
- Year titles edit inline through the reusable `InlineTitle` component: double-click with shared
  tooltip, Enter/Space, touch-accessible pencil, shared field validation, Enter/Save, Escape/Cancel,
  failure retention and focus return. Draft guards cover closing, chapter switching, importing,
  route departure and browser unload. No year-title modal or separate Edit year title button.
- Chapter metadata remains editable on all existing chapters. Only current-chapter checkpoints
  permit linking, evidence changes and validation, as before. Default task-side goal-picker
  behavior is unchanged; checkpoint context retains the roadmap's archived-goal policy.

No backend, schema, dependency, progression, ownership or authentication contract changes.
Existing endpoints are reused: `PATCH roadmap/years/:year`, `PATCH roadmap/:level`, checkpoint
PATCH and goal-link PATCH, and `POST roadmap/:level/complete`. These direct roadmap saves have
no planning preview contract. Manual validation, required checkpoints and explicit completion
confirmation remain authoritative. Evidence-only saves preserve the checkpoint's completed flag.

## Focused verification

The existing local UX-demo account and database are reused. Browser writes are intercepted
roadmap-response fixtures with valid synthetic workspace/session headers; other research writes
are blocked. Real research databases, production and recovery artifacts are neither accessed nor
modified. The complete persisted synthetic research export is identical before/after.

| Check                                                                                        | Result                                            |
| -------------------------------------------------------------------------------------------- | ------------------------------------------------- |
| Dark/light map, Overview and Checkpoints drawer                                              | PASS — 1440×900, 1280×600, 390×844                |
| Compact Preparation Camp, direct chapter entry, locked/completed restrictions                | PASS                                              |
| Year tooltip, double-click, keyboard/touch entry, required/server errors, save/cancel/escape | PASS                                              |
| Declined route departure retains year draft                                                  | PASS                                              |
| Chapter editing, hidden-tab error focus, expansion and dirty close                           | PASS                                              |
| Embedded goal selections, archived policy, filtering and evidence retention                  | PASS                                              |
| Evidence payload preserves validation; completion needs manual checkpoints and confirmation  | PASS                                              |
| Focused Chrome 158 browser cases                                                             | PASS — 12; no browser errors or unexpected writes |
| Targeted roadmap and existing goal/label logic checks                                        | PASS — 7 tests                                    |
| Persisted synthetic research export                                                          | Unchanged                                         |

The frontend production build passed at 319.82 kB initial bundle, within existing budgets.
Targeted ESLint and Prettier checks passed without warnings. One additional existing task-side
linking browser regression passed, confirming the shared picker's default behavior is preserved;
its persisted research export also remained unchanged. Both local endpoints return HTTP 200.

Run with the documented local Node 24 runtime:

```powershell
node test/design-system/roadmap.browser.cjs
node --test --test-name-pattern='^(roadmap|intent action|goal activity eligibility|link-only planning)' test/stage3/state.test.cjs
```

Ignored screenshots/evidence: `.artifacts/feature-3.13/review-05a/verification.json`,
`map-{1440,1280,390}-{dark,light}.png`, `overview-*` and `checkpoints-*`.
Design contracts are documented in [DESIGN-SYSTEM.md](DESIGN-SYSTEM.md).

Only this browser's own synthetic authentication session is created/revoked. These checks verify
frontend behavior and request contracts, not another persisted mutation or backend transaction
suite. Earlier accepted backend verification is reused. Manual visual acceptance, Firefox/Safari
and a full assistive-technology audit remain unexecuted.

Review 05B remains deferred: configurable years/levels, level creation/deletion, checkpoint CRUD,
future-level linking and reordering. The unchanged local runtime serves localhost:4200/3000.

## Final refinements

- The tooltip's focus flag previously kept it open after pointer leave, while focused scrolling
  repositioned it. Shared dismissal now clears interaction ownership/timers, responds to blur and
  double-click, and dismisses on outside scrolling. Inline-title editing explicitly hides its
  shared tooltip before replacing the trigger. Hoverable tooltip content, single ownership,
  Escape, accessible descriptions and keyboard focus remain supported.
- CSS Grid's default stretching distributed the full-height drawer's spare space into its
  introduction and collapsed checkpoint cards. Shared stacked modal bodies/tab panels now pack
  content at the start with natural card heights. Header/footer sizing and native scrolling stay
  unchanged; no card-height limits or overflow concealment are introduced.

Focused evidence is ignored under `.artifacts/feature-3.13/review-05a/refinements/`.
`roadmap.browser.cjs` checks text-to-card gaps and collapsed-card/summary heights in both themes
at 1440×900, 1280×600 and 390×844, plus the year tooltip lifecycle. The existing dashboard/sidebar
tooltip regression script covers rapid day handoff, hoverable content, keyboard/Escape,
description preservation, scrolling, viewport bounds and destruction. All research writes are
intercepted/blocked, and before/after persisted research exports must match.

Chapter/checkpoint functionality, creation/editing/deletion boundaries and future-level goal
linking remain unchanged. No Review 05B controls or placeholders are added.

Final refinement verification passed: 8 roadmap layout/year-tooltip browser cases and 15 shared
tooltip regressions, with a maximum of one visible tooltip, no browser errors, no research writes
and unchanged persisted research exports. Targeted ESLint, formatting and the production build
passed (319.92 kB initial bundle, within existing budgets). Both local services return HTTP 200.
Screenshots include `refinements/collapsed-1440-dark.png` and `collapsed-390-light.png`.
These are Chrome checks; no broad suites or provider tests were repeated.
