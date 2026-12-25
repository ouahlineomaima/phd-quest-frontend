# Enhanced Roadmap Level Management release

25 December 2026. Owner acceptance: all six final UX checks passed without feedback; prior functional and automated verification is accepted. Feature 6 remains paused at Phase 6.1.B. Only main publication and production PR preparation are approved; no PR merge or deployment is performed here.

## Accepted frontend behavior

Overview supports ordered expected outcomes. The normal Checkpoints tab offers Add checkpoint, compact edit/delete actions, native drag handles and accessible Move up/down alternatives. The first management action starts the existing shared structural draft; Save changes remains atomic and Cancel editing discards it. Controls do not toggle disclosures, validated deletion has a focusable explanatory tooltip, one deletion confirmation remains, and stale saves retain the draft.

Completed levels keep historical completion and journey position. Needs revalidation is a separate sticky condition with an explicit revalidation action; it never implies automatic progression or duplicate rewards. IDs, goal associations, manual validation and historical evidence remain authoritative on the backend.

Help & Guide, the roadmap AI prompt and the shared Design System describe these workflows and backup compatibility. Import JSON contracts, authentication, application configuration and dependencies are unchanged.

## Verification and release contents

Accepted evidence: frontend production build, affected lint/format checks, five initial browser groups and seven focused direct-action browser checks passed; dark desktop and light mobile were verified using separately owned synthetic fixtures. All six final UX checks are PASS, user validated. Accepted backend evidence covers 11 existing scenarios, 8 new integration scenarios, build and affected quality checks. Publication does not repeat these campaigns. GitHub Safe verification results are tracked on the production PRs and reported separately.

Publication CI identified one obsolete unit fixture: it omitted the structural-edit signal and still expected all completed-level validation/link commands to be blocked. The test now supplies that signal and asserts the accepted historical behavior while retaining future-validation protection, link-payload isolation and the structural-draft validation guard. Only this failed regression and the changed test's quality checks are rerun locally; application source, accepted behavior and security controls are unchanged.

Only accepted roadmap source, type extensions, Help & Guide, Design System, focused browser coverage and release documentation are published. Feasibility files, private guides, synthetic databases, screenshots, build outputs and recovery material are excluded. Main was fast-forwarded through the already-deployed production merge commit `3bba90e7aa3b85e045242015b6706de3d612a43b`, whose file tree matched the preceding main exactly; no history was rewritten.

## Deployment and recovery

Deploy the backend production PR first and verify readiness before merging/deploying this frontend PR. Keep the existing Render, Cloudflare, database and secret configuration. This frontend requires the backend's `edit-checkpoints` and `revalidate-level` commands.

There is no database migration, destructive backfill, index change or automatic initialization. Untouched existing completed levels must not unexpectedly require revalidation. Preserve current production data and recovery artifacts and obtain a fresh approved backup before a later deployment; no production access or backup action occurred during preparation. Existing limited backup and local-only recovery exceptions remain documented limitations.

After new revalidation/history metadata is written, older backends or backup readers may reject the data. Prefer compatible forward fixes. Never strip metadata, replace the database with an older snapshot or replay migration/initialization to force a downgrade. Full backend deployment precautions are in the backend repository's `docs/roadmap-level-management/RELEASE.md`.

Remaining gates: green PR CI and separate merge/deployment approval. No additional functional blocker is known from accepted verification. A pre-existing global toast stack can overlap mobile tabs after rapid consecutive notifications; this unrelated behavior was not redesigned in the roadmap release.
