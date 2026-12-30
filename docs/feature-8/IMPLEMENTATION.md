# Feature 8 — Weekly import preview

## Owner corrections F8-D1–D7

The empty v2 Weekly goals list came from iterating only legacy objectives. Daily
cards never received linkedGoals, and counts mixed raw file refs with a stale
review snapshot. A pure draft projection now supplies the goal list, actual reused
titles, effective links/counts and warnings immediately after edits. Saved links
are retained using bounded, read-only savedTaskGoals metadata from the backend
preview (including migrated historical associations); no persistence or command
contract changed in this correction. Confirmation still requires a fresh proof.

Action and eligible-goal selectors are separate; search appears only for reuse.
The goal/task editor follows the plan review. Task titles/counts are explicit,
checkbox labels align horizontally, IDs are inline/secondary, singular/plural
wording is consistent, and daily cards display non-navigating effective goal names.
Skipped/unknown selections contribute no new links; existing saved links remain.
Duplicate-title decisions and stable identity guards remain server-authoritative.

Help & Guide and Design System updated for these interactions. Prior functional
integration evidence is reused. Five focused projection tests and one backend
saved-link metadata regression passed. Frontend production and backend builds,
scoped lint/format and whitespace checks passed. Browser checks covered all seven
corrections, desktop/mobile in both themes, keyboard checkbox alignment, inline
IDs, immediate draft updates, additive saved links and agreement after a fresh
guarded review. The final assertion initially inspected a collapsed disclosure;
only that setup was corrected and the affected review path rerun, reusing the
successful layout evidence. No confirmation or research mutation occurred.

Correction evidence (ignored): backend `.artifacts/feature-8-implementation/`
`ux-results-initial.json` (successful visual checks plus initial assertion),
`ux-results.json` (PASS), `ux-editor-desktop-dark.png`, `ux-daily-mobile-light.png`.
The existing acceptance URL remains `http://127.0.0.1:4312`, with the same synthetic
database and credentials. The owner accepted all six executed manual checks,
including these corrections and persisted associations; automated evidence covers
the remaining five checks. See the backend `docs/feature-8/RELEASE.md` for the
coverage matrix, backend-first publication and backup compatibility precautions.

The existing three-stage import dialog accepts v1 and v2 without another
confirmation step. V2 adds a bordered Goals & task associations disclosure:
searchable create/reuse/skip choices, multiple contribution checkboxes, exact
task/reference warnings and a compact summary. Changes invalidate the current
proof and require Review resolutions. Cancel/close preserves existing draft
protection; saving stays atomic through the guarded planning API.

Task-only files and standalone goals are supported. Duplicate titles require an
explicit choice. Existing saved goal metadata, progress/history and associations
are preserved; imported associations are additive. Skipped and unknown task
references are omitted without losing valid links. V1 conversion/resource aliases
remain intact. Backend contract and compatibility details:
`phd-quest-backend/docs/feature-8/IMPLEMENTATION.md`.

Help & Guide impact: updated weekly import instructions, resource goal aliases,
downloadable v2 example and AI Agent Toolkit generation prompt. V1 remains a
legacy-compatible file format, not an active Objective domain. No roadmap changes.

Owner acceptance and main publication/PR preparation are approved. Reuse previous
verification for unaffected planning, notification and Focus behavior. PR merging
and deployment remain manual owner actions; no production access is authorized.

Verification on 2026-12-29: seven focused browser checks passed, including actual
create/reuse imports, save/reload, keyboard association edits, duplicate-title
decisions, unresolved warnings and deduplication. Desktop dark (1366×768) and
mobile light (390×844) preserve readable layouts, no horizontal overflow and visible
footer actions. Two explicit confirmations; no production requests. Production
build and changed-scope lint/format passed. Evidence:
`phd-quest-backend/.artifacts/feature-8-implementation/browser-results.json`,
`preview-desktop-dark.png`, `preview-mobile-light.png` (ignored local artifacts).

Acceptance URL: `http://127.0.0.1:4312`. Existing synthetic credentials, settings and
fixtures are preserved; the new browser fixture week is 2041-01-06. Check create,
reuse, skip, checkbox edits, warning omission, confirm/reload, repeat import and
Cancel. No extra confirmation steps or automatic mutation retries were added.
