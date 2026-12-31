# Phase 9.3 — Local implementation and acceptance

Phase 9.2 is accepted. Optional level due dates and the permanent Defense target
are edited in Manage roadmap. Dates can be removed, are visible in details/map
tooltips, and never change progression, rewards or validation. Overdue incomplete
levels retain their progression status with a supplementary amber clock.

The main Roadmap toolbar now owns Fantasy Game / Anime Adventure / Normal.
Existing selections remain valid; Fantasy Game is the missing-value default.
Normal uses flat cards with the same level actions and Defense date information.
All modes share existing persisted preferences independently of light/dark theme.

Two targeted reference-based Defense assets replace only the destination imagery:
icy foundation for Fantasy Game, green foundation for Anime Adventure, prominent
graduation caps and live accessible sign text. Existing islands/backgrounds remain
unchanged. See ARTWORK.md and phase93-assets.manifest.json.

Independent Level deadline and PhD Defense reminders reuse the existing durable
scheduler, preferences and channel safeguards. Defaults: 7 days/24 hours and
30 days/7 days. Changes invalidate pending jobs; delivery rechecks current dates,
completion and preferences. Delivered history remains. Web Push and SSE stay off.

## Verification

- Final frontend build and affected ESLint/format checks passed.
- Focused isolated browser pass passed: real date editing/removal, reload,
  independent overdue status, all three appearances in both themes, preference
  persistence, mobile overflow and Defense remaining-time interaction.
- Backend deadline integration: five results passed, including actual guarded
  completion, V2 import confirmation and dated backup restoration. Focused policy
  and existing management/reminder checks passed; unchanged 9.1/9.2 evidence reused.
- Screenshots and sanitized browser results: backend `.artifacts/feature-9-3/`.
- Help & Guide impact: roadmap dates, appearances and reminder instructions updated.
  Shared patterns are recorded in the Design System; artwork prompts are retained.

Canonical API, migration/rollback precautions and scheduler limitations:
backend `docs/feature-9/PHASE-9.3.md`. Backend must precede frontend; no destructive
migration, new infrastructure, environment variable or production action is required.
New dated exports require this updated reader. No real email was sent.

## Owner acceptance

1. Set/clear level dates in Manage; inspect details and overdue marker tooltip.
2. Set/clear Defense target; inspect date and remaining time in each appearance.
3. Switch all appearances, reload, and inspect dark/light/mobile layouts.
4. Inspect independent Level / Defense reminder timing and channel controls.
5. Confirm ordinary validation/progression remains unchanged using synthetic data.

## Final visual acceptance corrections

Normal's actual progression template was restored from pre-Feature-9 commit
`27eeae1` (`src/app/features/roadmap/roadmap.html`): the Camp row, year headings,
connected staggered level nodes, checkpoint counts and completed/current/locked
styling. Its existing SCSS remains authoritative. Historical management controls
and obsolete business logic were not restored: nodes open the current guarded
drawers and structure editing stays on Manage roadmap. Due dates supplement the
historical layout; the permanent Defense card retains date/remaining-time information.

The toolbar label and success feedback now say Roadmap view. The Defense editor
has a labelled date/ghost Clear date row, right-aligned Cancel then Save changes,
and 24px separation before Preparation Camp. Existing draft/revision behavior is unchanged.

Focused browser correction pass: PASS, 128 requests, no page errors. Verified
historical DOM/status structure, details interaction, due indicator, Clear/Save/Cancel,
24px spacing, both themes/mobile and unchanged research state. New screenshots/results
are isolated under backend `.artifacts/feature-9-3/visual-corrections/`; previous evidence
is preserved. Scoped lint/format and frontend build passed. No backend/reminder suite
was repeated. Help & Guide and Design System terminology/presentation updated.

Owner fully accepted Feature 9, including these final corrections. See RELEASE.md
for publication and backend-first deployment requirements. Production operations
remain separately gated.
