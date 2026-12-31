# Feature 9.1 — Dedicated roadmap management

Owner acceptance complete, including final corrections. See RELEASE.md for the
accepted Feature 9 publication and deployment scope.

The dedicated `/app/roadmap/manage` route reuses guarded roadmap editors inside
expandable year/level cards. The progression route keeps its existing map and
validation drawer. Year/level ordering uses accessible move buttons; future
levels can append to an eligible destination year. Backend topology protection
remains authoritative. There is no global roadmap draft: each level's Overview
or Checkpoints draft saves separately, and navigation protects unsaved edits.

Year create/edit supports Watchtower, Observatory, Temple and Fortress with
temporary SVG previews; final artwork and the adventure map are deferred to 9.2.
Styles may repeat and have deterministic defaults for old years. Template export
includes resolved styles but no saved progress or goal associations. Research
backups preserve those, using the updated reader. No migration is required;
deploy backend first and avoid older strict backend/backup readers after new
metadata is written.

The full goal editor's optional Linked checkpoints picker edits the existing
many-to-many association. It sends stable level/checkpoint identities through
the guarded planning protocol; omission preserves links and empty selection
unlinks only this goal. Both entry points reload shared authoritative data, while
drafts retain stale-write protection. No extra goal persistence field is added.

Help & Guide, the roadmap AI prompt and Design System are updated in this cycle.
Backend contract, verification and manual checklist:
`phd-quest-backend/docs/feature-9/PHASE-9.1.md`.

Acceptance pending. No commit, push, deployment or production data operation.

Focused verification: backend command/style and transaction checks passed;
frontend build, scoped lint/format and resumed browser checks passed. Browser
evidence covers real synthetic saves/reloads, independent drafts, reciprocal
links, keyboard controls, template export and 1440/390px dark/light layouts.
The management breadcrumb, controlled disclosure activation, initial move-year
selection and compact mobile headings were corrected during review. Existing
unaffected historical/reward/deletion evidence is reused. Acceptance URL:
`http://127.0.0.1:4312/app/roadmap/manage`. Screenshots are ignored locally in the
backend `.artifacts/feature-9-1/` directory.

Owner corrections D1–D5: repeated roadmap explanations are removed; Overview and
Checkpoints have distinct content with reliable hidden-panel styling. Labels use
"Validated checkpoints". Descriptions are optional in editors and compatible
V1/V2 imports. Camp/level completion and revalidation use compact explicit
confirmation dialogs without a preliminary checkbox; opening/cancelling never
mutates. Guarded revisions, eligibility and duplicate-submission protection stay
authoritative. Help & Guide, roadmap prompt and Design System describe this flow.

The description unit/integration checks and six focused browser scenario groups
passed. Coverage includes both entry points, empty/populated tabs, dark/light and
desktop/mobile, actual completion/revalidation in a disposable owned database,
cancel/no-mutation, duplicate activation and stale-proof recovery. Historical dates
and the later current level were preserved. Existing manual acceptance journeys
on port 4312 were kept unchanged. Scoped quality checks and affected builds passed.

The responsive confirmation follow-up also passed: resizing cannot reopen the
underlying drawer above the confirmation, cancellation restores the appropriate
drawer mode, and both entry points issue zero mutations on cancellation. This
follow-up reran only the affected dialog checks.
