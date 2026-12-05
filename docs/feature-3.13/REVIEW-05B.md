# Review 05B.2 — Flexible roadmap

The approved 05A map and lateral drawer remain. Manage roadmap adds years and append-only levels, empty-year/future-level deletion previews, and checkpoint creation/editing/deletion inside the Checkpoints tab. Future goal linking is available without premature validation or progression. Historically evidenced/validated checkpoint definitions and completed structures remain protected.

The editor uses the existing Design System, API, authentication, validation, Switch, goal picker, notifications and draft guards. Mutations identify levels and checkpoints by immutable IDs and carry the workspace revision. Destructive operations obtain a signed preview and explain dependency blockers before confirmation. Changed research produces a conflict, never an automatic mutation retry.

The year title tooltip is removed. Double-click, keyboard and touch editing remain supported. Goal metadata, Skill Tree and meeting references carry stable level IDs and retain immutable legacy aliases; displayed numbering is used only for labels. Dashboard counts remain dynamic; player XP levels and historical rewards are unchanged.

V2 examples and generation prompts support ordered research years and preparation/research phases. V1 imports remain readable. Replacement resets the roadmap with fresh identities and refuses unresolved goal level contexts. Backup V2 includes roadmap state and restores related identities together. Full backend/API, recovery and eventual production upgrade details are in the backend's `docs/feature-3.13/FLEXIBLE-ROADMAP.md`.

Local acceptance uses only the existing owned UX demo on 4200/3000. No personal or production roadmap migration, deployment or push is performed. Recovery material and synthetic screenshots remain ignored under `.artifacts`; no credentials or session material belong in documentation or Git.

## Verification — 2026-12-05

- Production build, configured lint and formatting checks: PASS.
- Updated Review 05A browser regressions: 13/13 cases; roadmap writes were intercepted fixtures and persisted research remained unchanged.
- Real synthetic browser workflow: 9/9 scenarios, covering save/reload, stale drafts, checkpoint editing, protected deletion, future linking, inline year editing, signed cleanup and research preservation. Desktop 1440×900, laptop 1280×600 and mobile 390×844 passed in dark/light themes; drawer geometry also passed at 200% text scaling.
- Additional read-only checks passed for checkpoint-editor modal stacking across viewport resize, Escape dismissal and unchanged research.
- Screenshots: `.artifacts/feature-3.13/review-05b/` contains desktop/mobile map and checkpoint views in both themes, plus desktop dark and mobile light checkpoint-editor captures. Temporary browser fixtures were deleted through signed, dependency-checked commands.

Review 05B.2 is ready for manual acceptance at `http://localhost:4200` using the existing synthetic UX-demo account. Production migration remains a separately authorized future operation; the backend documentation contains its guarded procedure.

## Final refinements - 2026-12-05

Management uses centered destructive level icons and independent checkpoint header icons with accessible names, shared tooltips and touch targets. Goal-association Save links and Cancel sit beside the dirty indicator above the picker and remain visible while its list scrolls. Cancel restores saved links only; server failures retain selections; hiding or leaving dirty content is guarded. Successful roadmap mutations use the global toast host without local success banners.

Application copy and Help use Level. Stable contracts and stored research remain unchanged. The historical achievement catalogue remains byte-compatible with backup validation; achievement responses present the current Level wording without rewriting history.

Focused verification: 10/10 real synthetic workflow scenarios and 4/4 affected fixture regressions passed. Association saves were confirmed by fresh API reads, including derived progress; forced save failure retained drafts. Dark/light layouts passed at 1440x900, 1280x600 and 390x844, with drawer checks at 200% text scaling. Existing synthetic research/history fingerprints and rewards remained unchanged after signed cleanup of test-created records. Screenshots: `.artifacts/feature-3.13/review-05b/refinements/` (18 captures).

The isolated demo remains available at localhost:4200. No personal/production data changes, migrations, push or deployment. Stored user-authored wording is intentionally preserved. Manual acceptance is pending.

Final checks: frontend production build and configured lint passed; changed-file formatting and whitespace checks passed. Backend authenticated build, affected-file lint and the focused historical achievement compatibility regression (1/1) passed. UX-demo authentication, backup validation and original inventory remained valid.
