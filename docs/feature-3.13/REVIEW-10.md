# Review 10 — Settings, Account and Help & Guide

Settings retains its existing layout and controls. Journey setup is shown only for initialization-eligible workspaces; its route reads current authoritative account/workspace/initialization state before allowing access. Initialized/restored workspaces redirect to Dashboard. Settings and Help remain available before initialization, including backup restoration. Existing initialization business rules and preserving writes are unchanged.

Account uses compact Profile, Connected Accounts, Security & Sessions sections. Focused display/workspace-name editors preserve email, verification, ownership and credentials. Names update explicitly with expected-original-value conflict checks. Failed/conflicting edits retain drafts; Cancel/Escape/navigation protect dirty work. Current session stays first; other sessions are newest-activity-first, five per page through the shared pager. Revocation/sign-out confirmations retain recent-authentication checks. Google linking keeps the existing secure explicit popup workflow. No fabricated device/location details.

Help is organized into 14 searchable topics, desktop section navigation, a mobile selector and expandable content, preserving prompt copying, downloads and fragment links. The audit corrected outdated local ports, initialization eligibility, goal drawer/activity editing, future checkpoint planning, guarded weekly merging, automatic achievements, timer controls/break lifecycle and backup recovery semantics. Weekly-plan prompts retain the real V1 contract; suggested goal/task mappings stay outside import JSON. Old V1/V2 backups remain supported by the updated reader; new break metadata requires that reader. Research backup restoration does not replace account credentials or other workspaces.

Active timer controls now sit below a larger dial. Character-aware sizing protects long durations within its padded interior; coffee icons identify break controls and the global foreground timer. Streak labels distinguish one day from multiple days. Lifecycle, measured time, application receipts and XP/streak rules are unchanged.

## Documentation and scope

**Help & Guide impact: updated.** In-app topics and planning prompts were audited/updated together with this review. Design System, both repositories' AGENTS.md, README backlog and backend endpoint notes document the new conventions. Future features/fixes/UX changes must report this impact and update affected guide content in the same cycle.

Password changes and permanent account deletion are deferred to Personal Settings & Customization; existing forgot-password recovery remains available. No new dependencies, deployment configuration or migration. Personal/production data and recovery artifacts are untouched. Runtime remains the isolated UX demo at localhost:4200/3000.

## Focused verification

- Backend: four integration subtests plus their parent pass on owned UUID databases. Real name persistence, trimming, invalid/extra fields, untrusted origins, stale/concurrent updates, unchanged credentials/identities/other owners, initialized/empty/restored eligibility, recent authentication and owned-session revocation.
- Frontend: 41 results pass: six account/guide/pager/guard checks plus 35 retained Focus checks. Covers name payloads/drafts, sorting/paging/clamping, fresh eligibility, pre-initialization Settings/Help access and literal search. Timer lifecycle behavior is retained.
- Browser checks use real UX demo authentication/reads with intercepted profile, session and timer changes. Backend checks above verify actual persistence separately. Screenshots/evidence remain ignored under `.artifacts/feature-3.13/review-10/`.
- Six Review 10 browser groups and four retained break workflow groups pass. Covers desktop/mobile dark/light layouts, keyboard disclosures, prompt deep links/copy, draft protection, setup gating, five-session paging and clamping, singular streak text, coffee icons, long timer values inside the enlarged circle, and controls below it. The demo's persisted research, credentials, names and workspace ownership remain unchanged.
- Frontend production build, authenticated backend build, configured lint and changed-file formatting pass. No full authentication/provider regression suites or database migrations were run.

Live Google provider tests and physical screen-reader testing are not repeated. Manual acceptance is pending; no push or deployment.

## Final refinements

Connected Accounts now uses token-based spacing between Link Google account and its explanation. Short/long break buttons center the coffee icon and title above the duration; the active break badge uses the same small icon sizing. Timer circle, controls and lifecycle are preserved.

**Help & Guide impact: updated.** AI Agent Toolkit replaces the provider-specific toolkit name in navigation, headings, instructions, copy feedback and documentation. ChatGPT, Claude, Gemini or another compatible agent can use the unchanged prompt content and structure. Stable prompt IDs, deep links, copy behavior, JSON contracts and safeguards remain intact. AGENTS.md now refers to AI agent prompts. Backend files, data and configuration are unchanged.

Final refinement checks: 12 focused account/help/break regressions and six browser check groups pass. Dark/light at 1440×900 and 390×844 verifies action-note spacing, centered coffee icons in both placements, no overflow, toolkit navigation and complete copying of all four prompts. Persisted demo research remains unchanged. Frontend production build, lint and changed-file formatting pass. Refined screenshots are ignored under `.artifacts/feature-3.13/review-10/final-refinements/`.
