# Review 07 — Supervision

The module, breadcrumbs, Help navigation and dashboard summary use **Supervision**. Compact icon/value/label statistics precede shared section tabs. The primary action follows the section: Schedule meeting, Add action or Add supervisor. Initial/return reads, planning events, mutation refreshes and safe window-focus synchronization replace Refresh meetings; failures retain explicit Retry controls.

Meeting cards use date indicators, human-readable local timestamps, supervisor names and separate lifecycle/archive labels. Search matches titles and supervisors. Meeting history and meeting actions filter/sort the full response before pagination (10 default, 10/20/50). Search, filter, section and page state are carried in the URL; card links, the detail Back link and breadcrumb preserve it. Supporting options use existing scoped reads, without requests per card.

## Status and archive semantics

- Upcoming means future, scheduled, unarchived meetings. History includes past meetings, completed/cancelled meetings and archived meetings, including archived future appointments.
- Meeting **All** includes all lifecycle/archive states within the selected temporal view. Scheduled/Completed/Cancelled exclude archived records; Archived selects archival state independently of lifecycle status. Selecting Completed, Cancelled or Archived opens History. Viewing/filtering never changes a stored status.
- Meeting-action chips use supported manual states, plus the existing Open grouping. The advanced Filters disclosure retains phase, due-state/date, meeting and separate Active/Archived/All meeting scopes. The collapsed header identifies that archive scope.
- Supervisor chips retain Active/Archived/All. Archived profiles remain visible in historical meetings and cannot be newly selected; existing archived supervisor associations can be retained during metadata editing. Archived meetings remain read-only.

## Focused editing and preservation

The dedicated detail page uses the meeting title and Notes/Actions/Connections tabs. The primary manual completion action stays visible; secondary meeting actions use the shared menu. No Schedule/Refresh controls are duplicated here.

Edit meeting sends only metadata: title, local date/time, nullable planned minutes, type, location and supervisor IDs. The shared Hours/Minutes input uses the existing 1–1440-minute contract; optional duration remains optional. Each note action opens the same parameterized editor with only its advertised field and sends `{notes: {section: value}}`. The existing backend merges that section with persisted sibling notes inside its guarded transaction. All edits retain captured `If-Match` versions. Stale saves retain the draft; explicit cancellation refreshes the authoritative meeting rather than retrying a mutation.

Preparation/follow-up creation uses one action form with contextual titles and preset, hidden phase. Generic creation and existing-action editing retain applicable phase choices. Task linking reuses the searchable, collapsible picker. Direct completion sends only manual action status; task progress and XP remain independent. Edit/remove controls are compact, and removal/archive confirmations name their actual operation.

Connections use an embedded disclosure with sticky Unsaved changes/Save links/Cancel controls above shared goal/checkpoint pickers and document links. Drafts survive failed saves, collapsed sections and declined dismissal. Cancel restores persisted selections; successful PATCH plus authoritative detail read clears dirty state. Updates send only connection/document fields. Stable level IDs, legacy aliases and checkpoint UUIDs are preserved. Missing or identity-less/replaced historical checkpoints are retained separately and require explicit removal/save before relinking; current titles/numbers never guess their meaning. External archival keeps a dirty draft available for review while refusing further edits.

Supervisor cards use initials avatars, role labels, institution/contact details, optional collapsible notes and shared action menus. Forms use fixed headers/footers, named close controls, scrolling bodies, inline English validation and draft protection. Contextual Save toolbars and primary page headers can reserve priority over floating notifications through the shared Design System attributes; notifications remain one global popover.

## Scope and local acceptance

Frontend only: no API, persistence model, dependency, migration, deployment configuration or research initialization changes. Existing authorization, archived-record restrictions, transaction guards and manual status rules remain authoritative.

Verification uses the existing ownership-verified `phd_quest_ux_demo` on localhost:4200/3000. The real browser workflow creates only named, test-owned records and archives them after checking persistence; it never resets original demo history. Before/after backup comparisons verify every pre-existing record. A separate navigation check blocks all non-auth mutations. Screenshots and machine-readable evidence remain ignored under `.artifacts/feature-3.13/review-07/`.

Personal/production databases, accounts, recovery material and hosting remain untouched. No push or deployment. Manual acceptance is pending.

## Focused verification

- **PASS — frontend production build, configured lint and changed-file formatting.** Backend is unchanged; no backend build, provider retest or full regression suite was run.
- **PASS — 12 integrated workflow groups:** real save/reload of metadata, all four note sections, contextual actions and research connections; stale-update and failed-save draft preservation; search/filter/pagination return state; explicit removal; supervisor and meeting archival restrictions; manual completion independent of linked-task progress and XP.
- **PASS — 4 keyboard/navigation groups:** Arrow/Home/End tabs, keyboard status chips, Escape and declined dirty dismissal, breadcrumb return to the saved page. This separate check blocks non-auth mutations and compares original records.
- **PASS — 4 shared notification regressions:** dark/light at 1280×600 and 390×844; long errors preserve modal close and fixed footer access. Confirmation mutations are intercepted for this regression.
- Browser layouts cover 1440×900, 1280×600 and 390×844 in both themes, including list/detail/editor screenshots, no horizontal page overflow and fixed modal chrome. No browser errors were recorded.
- Before/after backup comparisons found every pre-existing demo record unchanged. Test-owned fixtures were archived after verification, retaining synthetic history. No personal or production data was used.

Run the guarded integrated check with `node test/design-system/supervision.browser.cjs`, and the read-only navigation check with `node test/design-system/supervision-accessibility.browser.cjs`, using the existing UX demo configuration and Node 24. Both refuse an unowned database. These are focused real-browser checks, not a repeat of authentication/provider regression suites.
