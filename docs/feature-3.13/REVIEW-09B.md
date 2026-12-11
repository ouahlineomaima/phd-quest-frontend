# Review 09B — Focus and break lifecycle

Implemented on the canonical frontend/backend with no new dependencies, collection, index migration or Focus state. Manual acceptance is pending at http://localhost:4200, using the isolated UX demo backend on port 3000.

## Behavior

- A running or paused Focus can start a five- or fifteen-minute break. Its identity, task, fractional milliseconds, countdown target and user-wide active reservation remain intact. Starting a break atomically freezes Focus; breaks never contribute research time.
- The embedded current/latest break supports pause, resume, manual ending and server-derived natural completion. Navigation, disconnection and browser closure never pause a running interval. Focus remains paused after every break until explicitly resumed.
- New standalone breaks end at their target. Legacy standalone breaks without the policy marker retain their manual behavior. Research countdowns still continue beyond their target until the user acts.
- The page and global timer show the same foreground break in cyan, while the parent Focus remains available for linked-task protections. The page shows its preserved activity/duration. Pause/Resume/Stop are named, keyboard-operable icon controls with shared tooltips; Discard remains secondary and unavailable during a nested break. Break controls precede statistics.

## Concurrency and recovery

Commands retain transactional ownership/write guards, the existing per-user active slot and If-Match. Embedded commands identify both session and break; replacement IDs reject stale commands. Reads project expiry without writing. Automatic reconciliation asks the server to finalize only a genuinely expired interval: browser clock changes cannot end breaks early. Ambiguous responses trigger authoritative reads, never blind creation/application retries.

The global completion toast uses an atomic persisted claim, shared across tabs and reloads. Delivery is best effort and at most once per claim: a lost response after committing the claim can suppress a toast. Only the current/latest embedded break is retained; this is not a separate break history.

## Backup compatibility

The updated reader accepts old V1/V2 files and strictly validates optional break metadata. Explicit restore freezes elapsed time at export, restores unfinished Focus/breaks paused, rotates edit versions and respects other-workspace active reservations. An already expired break restores completed. No time is accumulated while the backup is stored. Breaks remain excluded from research history, statistics, time application, XP and streak changes.

Backups containing new metadata require the updated reader. Downgrades must not strip break fields or restore such files with an older reader. No destructive backfill or production migration was performed.

## Focused verification

- Backend: 19 passing results (eight new integration subtests and their parent, plus ten existing manual-clock cases). Owned synthetic databases cover fractional timing, restart recovery, natural/manual completion, legacy behavior, concurrency/stale IDs, workspace isolation, exactly-once application, strict backup rejection, old V1/V2 restore and paused restoration.
- Frontend: six new lifecycle checks and 29 retained timer/design-system checks pass. Includes cross-tab notification claims, authoritative recovery after ambiguous creation, absence events and fast browser-clock safety.
- Browser: four passing workflow groups using real UX demo authentication/reads and intercepted timer writes. Covers keyboard controls, two tabs, reload/closure, manual/natural ending, standalone compatibility and both themes at 1440×900, 1280×600 and 390×844. No horizontal overflow; essential controls remain visible. Stored demo backup records match before/after exactly; no browser errors.
- Screenshots and local evidence are ignored under `.artifacts/feature-3.13/review-09b/`. Browser fixture checks are distinct from real backend persistence checks above. Physical power loss and a real screen-reader session are not claimed.
- Frontend production build and authenticated backend build pass. Configured frontend/backend lint and changed-file formatting pass; no full application regression suites or provider tests were repeated.

Personal/production research, recovery artifacts, XP rules and existing time-application receipts remain unchanged. No push or deployment.
