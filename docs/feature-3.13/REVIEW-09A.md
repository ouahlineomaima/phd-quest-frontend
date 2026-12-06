# Review 09A — Research Focus

Focus uses a large shared circular dial in idle/active states, native Countdown/Stopwatch radio segments, 15/25/50-minute presets and a Custom Hours/Minutes editor. The existing weekly task picker supports a single optional selection, defaulting to Independent research. Search/week changes retain the selected composite task identity; existing goal/action/skill multi-selection remains unchanged.

Pause, Resume and Stop keep the existing commands. Discard is a secondary menu action with confirmation. The global header now labels/displays the same countdown remaining or stopwatch elapsed value as Focus, with elapsed time retained in the countdown context. Countdown targets never stop a session automatically. Breaks retain only the existing standalone 5/15-minute behavior; running/paused Focus breaks are deferred to 09B.

The four measured summary metrics are compact and use readable durations. History synchronizes after saved/discarded sessions, explicit correction/application, planning changes and a coalesced return/online/visibility read; no new polling. Rows distinguish measured/effective/applied time, saved/applied/discarded status and independent/unavailable linked sessions. Search is explicitly by saved task title, with status and session-source filters.

The existing `Pagination` now supplies numbered pages, result ranges and 10/20/50 sizes to all three approved consumers: Focus, Skill Tree and Supervision. Existing Skill Tree/Supervision parent filtering, state and layouts are preserved. Focus uses additive server-side read filters so filtering precedes pagination; clamping handles empty/shortened results. Review edits retain the page.

Session review uses the shared modal, Hours/Minutes inputs and fixed footer. Opening an action reads the existing application preview; Save only/Save correction and Apply time keep existing version, task-time and explicit confirmation contracts. Cancel/Escape/navigation protect drafts and never discard saved history or pause a timer. Stale or uncertain saves expose Inspect latest record; inspection retains the duration draft, refreshes authoritative version/task time and requires another explicit save. Manual task completion after time application remains optional and uses the existing completion endpoint.

## API and safety

`GET /api/focus-sessions` accepts optional `search` (literal task-title substring, max 160 characters), `status` (all/saved/applied/discarded) and `source` (all/independent/linked). Defaults remain backwards-compatible except the requested default size of ten. The same scoped predicate counts and selects records in the existing read snapshot, excluding breaks and unfinished sessions before paging. Sort order is unchanged; an out-of-range page is clamped. No new indexes or dependencies.

Lifecycle commands, clock calculations, persistence schema, ownership checks, If-Match checks, exactly-once application and backup format are unchanged. Personal/production data, local research databases and recovery artifacts are untouched. Only the managed UX demo backend is restarted to expose the new read filters. No push, deployment or 09B implementation.

Focused verification separates actual backend behavior in ownership-reserved synthetic databases from UX demo browser fixture interactions. Browser research writes are intercepted and the original persisted demo backup is compared unchanged. Screenshots/evidence stay ignored under `.artifacts/feature-3.13/review-09a/`. Manual acceptance is pending on localhost:4200/3000.

## Verification results

- **PASS — 29 frontend checks:** shared pager bounds/ranges/sizes, single/multiple task selection, duration formatting and correction validation, conflict recovery and draft cancellation; existing manual timer, cross-tab, offline/sleep, command-race and optional task-completion regressions. No navigation, visibility, closure or teardown event emits a timer mutation.
- **PASS — 11 backend checks:** ten existing manual-clock cases plus one focused authenticated history/application integration check. Covers real scoped query filtering before paging, literal search, invalid inputs, 10/20/50 sizes, page clamping, unchanged backup records on reads, immutable measured duration/statistics, concurrent exactly-once application and unchanged XP/streak history.
- **PASS — 7 browser groups:** presets/modes, picker search/week persistence, navigation and two-tab pause/resume, global timer semantics, confirmed discard, standalone breaks, review/inspection/correction/application, filter/pagination behavior and shared Skill Tree/Supervision pager smoke checks. Research writes use scoped synthetic responses; real backend persistence/application is verified separately above.
- **PASS — dark/light at 1440×900, 1280×600 and 390×844**, including idle/active, compact history and fixed modal chrome. A screenshot-only pass refreshed representative scroll positions without rerunning the workflow. Every pre-existing demo backup record remained identical, with no browser errors.
- **PASS — frontend production build, authenticated backend build, configured lint and changed-file formatting in both repositories.** No new dependencies, broad regression suites or live provider tests.

Limitations: search matches saved task titles; independent sessions have a dedicated source filter. Breaks during running/paused Focus remain explicitly deferred to Review 09B. No personal/production research, account or recovery changes; no migration, push or deployment.
