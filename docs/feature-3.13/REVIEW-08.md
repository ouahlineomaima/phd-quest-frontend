# Review 08 — Achievements

The page uses **Achievements**, **Progress worth remembering**, shared All/Unlocked/Locked chips and newest-unlock-first ordering before locked records. The existing collection gradient, typography, progress bar and medal/card designs remain; the collection spacing is slightly tighter. Unlock dates use shared workspace-timezone formatting. No category selector or pagination.

## Automatic synchronization

Existing backend transactions already evaluate after planning confirmations/import, task completion/reopening, goal validation and roadmap checkpoint/level validation. These eligibility rules and permanent unlock writes are unchanged. `GET /api/achievements` now enriches locked records with optional, read-only `{current, target, unit, percentage}` from authoritative evidence and gamification in the same snapshot transaction. Backup records and persistence schemas are unchanged.

Task thresholds use distinct historical `weekId:taskId` activity sources (bounded at ten), including zero-XP tasks. The streak uses the longest qualifying streak, and XP uses the existing ledger total. Boolean milestones use the same saved-plan, goal-validation, research-checkpoint and completed-research-level evidence as existing evaluation. Reopening and roadmap replacement never revoke stored unlocks. Unknown achievement definitions have no fabricated progress.

One authenticated-shell `AchievementsState` loads an initial silent baseline, coalesces relevant successful write events and shares the resulting collection with the page. No automatic evaluation POST, polling, mutation replay or per-card requests. Previews, failures and unrelated notes/profile saves do not reconcile. Focus/online/visibility freshness reads are silent and bounded to once per minute; collection entry and explicit error Retry also read quietly. Failures retain confirmed cards. Account/workspace teardown cancels requests and clears notifications.

Only an existing locked code transitioning to a persisted unlocked state after a successful operation generates a dedicated global notice. Initial/historical loads, navigation, backup restoration and goal-history migration never announce existing records. Multiple notices queue sequentially with icon/name/description, polite announcements, hover/focus pause, responsive bounds and named dismissal. Other shared notifications retain the existing behavior and modal/toolbar protections.

## Verification and scope

Focused backend checks use ownership-reserved synthetic databases; browser checks use the existing ownership-verified UX demo and intercept every non-auth mutation. Real backend automatic-eligibility/persistence checks and browser notification/interaction checks are reported separately. The browser compares full pre/post demo backup data. No original demo, personal or production research is changed. No provider tests, migrations, new dependencies, new achievements or extra XP rewards.

Evidence and desktop/mobile screenshots are ignored under `.artifacts/feature-3.13/review-08/`. Localhost:4200/3000 remains the isolated UX demo. No push or deployment; manual acceptance is pending.

### Results

- **PASS — 3 backend checks:** all eight authoritative progress mappings; real planning/task automatic eligibility; zero-XP and duplicate/completion history; snapshot reads leave backup data unchanged; permanent dates and XP preserved, including concurrent evaluation. Separate owned test databases were released through the existing safety harness.
- **PASS — 7 frontend unit regressions:** coalescing, silent historical loads/restores, concurrent reads and immediate navigation, recovery/destruction, sequential achievement notices, existing generic-toast limits/deduplication and hover/focus expiry.
- **PASS — 5 real-browser groups:** chips/keyboard/search-free filtering, sorting/dates/progress; successful versus failed/preview/unrelated operations; queued notices and duplicate prevention; silent restore/navigation; dark/light at 1440×900, 1280×600 and 390×844. Browser mutations were intercepted; real backend mutation behavior is covered separately above. All pre-existing UX demo backup records matched exactly; no browser errors.
- **PASS — authenticated backend build, frontend production build, configured lint and changed-file formatting in both repositories.** No full regression or provider suites repeated.

The backend change is additive read-only progress, not an eligibility rewrite or persistence migration. Unknown definitions omit numeric progress. Notices intentionally require an already observed locked state; an unlock before the initial baseline is loaded stays silent to avoid announcing historical records.
