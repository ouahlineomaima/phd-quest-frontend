# Feature 13 — Smart Workload Planning release

Owner accepted Phases 13.1–13.3 and F13-D1–D8, with **8/8 final manual checks passed** and merged-import calculations accepted. Reuse the implementation/correction evidence in PHASE-13.1-13.2.md and PHASE-13.3.md; no repeat acceptance campaign for publication. Actual CI results are checked separately.

Release includes Weekly Plan workload summaries, authoritative merged-import analysis, Activity estimation deviation/trends and the existing Dashboard workload widget. Distinct purple usage indicators, themed amber messages, axes/week-start labels, period dropdown, dynamic fraction and nearby accessible tooltips are accepted. Forecasts below estimates and zero forecasts remain visible; unavailable personalized values are silently omitted. Existing planning safeguards and meaningful confirmations remain unchanged.

## Deployment and compatibility

1. Before deploying, owner must prepare and verify a fresh **full operational database backup**, covering all research/authentication/workspace/social/notification/activity/preference/streak/challenge/reward/penalty/control data and receipts. Verify archive integrity and recovery access; keep all backup material outside Git. A research-only export is insufficient.
2. Record actual current Live revisions and deployment IDs. After owner approval, merge/deploy the matching backend **before** this frontend. Verify health, existing startup/scope/index tooling and authenticated workload reads, then deploy frontend. Preserve the current application origin and production configuration.
3. No new environment variables, dependencies, collections, indexes or migrations. Existing records, preferences, XP, streaks and accounting are unchanged. JSON v1/v2 and research backups remain compatible. New response fields are additive; old clients ignore them, but this UI requires the new endpoint/budget field.
4. Existing polling schedules are unchanged. Workload reads reuse explicit/current refresh triggers, request sharing and recovery; import does not add an analysis request. SSE and Web Push remain disabled. Preserve all email settings/caps/offsets/secrets; no send or activation is part of this release.

For a frontend-only issue, revert frontend and keep the additive backend. If rolling back backend too, revert frontend first or coordinate both under owner control. No database restoration is needed to revert this feature. Prefer compatible forward fixes and preserve Features 10/11 operational semantics. Full backup scope, backend deployment steps and rollback precautions are detailed in backend docs/feature-13/RELEASE.md.

## Read-only production smoke

- Confirm expected revisions/health; read existing plans and ordinary workload totals without editing research data.
- Inspect available forecasts and Activity deviation, all chart periods, date labels and mathematical definition. Do not manufacture history or claim unavailable production states were tested.
- Check the existing Dashboard daily chart, links, light/dark/mobile and tooltip keyboard/touch dismissal.
- Optional existing owner-approved import preview followed by Cancel only; no import confirmation, research/preference changes, reward activity, synthetic fixtures, test emails or restores. Accepted local evidence covers states absent in production.

Help & Guide and Design System updates are included. AI planning prompts/import schemas are unchanged and compatible. Private credentials, guides, fixtures, screenshots/logs and Feature 6 experiments are excluded. Feature 12, Paste JSON and other deferred features remain out of scope. No known functional blocker; verified backup, green CI and owner merge/deployment approval are prerequisites. No PR merge or deployment is authorized by this publication task.
