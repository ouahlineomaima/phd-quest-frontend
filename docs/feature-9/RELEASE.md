# Feature 9 — Accepted frontend release

The owner fully accepted Phases 9.1–9.3 and final visual corrections. This release
includes dedicated Manage roadmap, guarded current level/checkpoint editors,
bidirectional checkpoint/goal selection, island styles, three persistent Roadmap
views, optional dates and Level/Defense reminder preferences. Normal restores the
actual pre-Feature-9 template from `27eeae1` using current business logic. No Phase
9.4 cleanup or deferred Web Push/SSE activation is included.

The accepted builds, scoped quality, isolated API/browser evidence and owner
checks are documented in the phase files. No new full regression campaign is needed.
The final visual browser pass passed with 128 requests/zero page errors across
desktop/mobile and both themes. All 25 production artwork fingerprints were checked.
Original generation files, screenshots, private fixtures/configuration and historical
Feature 6 experiment files remain excluded. Production assets are optimized local
WebP/SVG; no new dependency or remote asset request is introduced.

Help & Guide impact: management, evidence/validation interactions, styles, dates,
Roadmap view and reminder instructions are updated. The AI roadmap prompt, shared
Design System and artwork prompts/manifests match the final implementation.

Fetched production baseline: `109a1c4872866094b2d05632be30c223d8ce4714`
(Feature 8 PR #11). Its tree matched prior main, so main was fast-forwarded without
application changes. This is Git evidence, not live hosting revision verification.

## Deployment and rollback

Deploy the matching backend **before** merging/deploying this frontend. Its existing
startup initializer needs `collMod` for additive preference/reminder validators.
No new environment variable, collection/index or destructive migration is required.
Preserve all existing production configuration, security controls and email budgets.

Before release, the owner should retain fresh full operational recovery coverage;
research-only exports/templates do not cover auth/preferences/notification delivery
state. Optional dates/styles are preserved by updated v1/v2 readers and backup tooling;
new dated/style files can be rejected by older strict readers. New preference/reminder
records make backend downgrade unsafe; prefer forward fixes. A frontend rollback
should retain a compatible backend and protect newer metadata from older writes.

Canonical backup, deployment, validators, rollback and minimal non-destructive smoke
instructions: backend `docs/feature-9/RELEASE.md`. Production smoke should inspect
existing data and cancel edits; accepted synthetic mutation/delivery tests need not
be repeated in the live workspace. No production access or live email is authorized.

Publication targets main → production. Only the owner may authorize merging and
deployment separately. Green PR CI and deployment prerequisites remain release gates.

## Publication CI correction

Initial frontend GitHub verification built successfully but four legacy state-unit
fixtures failed: prototype-created Roadmap fixtures lacked the new busy/modal state
and expected the obsolete immediate-save flow; two goal fixtures lacked the optional
checkpoint-link draft signal. The fixtures now model explicit confirmation/cancellation,
independent evidence saving, revision checks and one-shot submission, and initialize
the optional goal draft. No application code or CI safeguard changed. All four affected
cases passed locally (only the remaining failing case was rerun after setup correction),
with scoped test lint/format. Backend CI passed. Updated frontend CI is reported with
the final PR status; prior builds/browser acceptance remain valid.
