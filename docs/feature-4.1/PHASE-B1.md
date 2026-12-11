# Feature 4.1 Phase B1 — frontend integration into main

Final status: B4 verification and B5 manual acceptance are approved; see [CLOSURE.md](CLOSURE.md). The preparation/uncommitted/unverified statements below are historical stage records.

B4 update: essential consolidated verification passed; see [PHASE-B4.md](PHASE-B4.md). Source remains uncommitted and production unchanged. Preparation-only verification statements below are retained as historical stage evidence.

Status: approved Phase A source integrated locally into main, **uncommitted and unverified**. User acceptance of deployed Phase A is 25/25 local and 13/13 production checks, including C3, with no outstanding blockers. It is not acceptance of the combined main implementation.

Follow-up: B1 source integration is user approved. Separately authorized B2/B3 source implementation is recorded in [PHASE-B2-B3.md](PHASE-B2-B3.md); this document retains the B1-only integration history. Combined verification and commits remain pending.

## Provenance

- Applied `cb37eb74440c1c09a45bd749d08a708f599adae0` with `git cherry-pick --no-commit` onto retained main `f34f77625d8c3aabc86ac5d2f728ed36277fcb6c`.
- Fetched production `236cfbfdb6c9ce9e1cc4458a310c936b3278a182` contains that exact approved hotfix; backend production `f13bc71b1829e51edc0e7205b0cc5f1b7f563d31` contains approved backend `e7afa9bd936c17d870e0d3d49892d5b457d235da`.
- No main commit, hotfix reference or production reference was rewritten. Conflicts are resolved without continuing into an automatic cherry-pick commit; final changes are unstaged.

## Conflict resolutions

| File                     | Resolution                                                                                                                                                                                                                                                                                                                                                      |
| ------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `quality-scope.json`     | Union of main's newer components/templates and the hotfix synchronization/test/documentation entries.                                                                                                                                                                                                                                                           |
| `auth.interceptor.ts`    | Keep main's owned-private 401/permission enforcement and local presentation behavior; add scoped failure reporting without weakening generation checks.                                                                                                                                                                                                         |
| `focus-timer.service.ts` | Retain persistent attached/standalone breaks, finalization/notice version sets, quiet reconciliation, foreground state and explicit controls. Add hotfix leader/read admission, cooldown and bounded polling behavior. Clear the existing break version sets on a successful authoritative refresh; quiet commands remain quiet during cooldown/error handling. |
| `help.html`              | Keep main's complete searchable section-based guide. Insert the hotfix recovery guidance as an expandable Troubleshooting entry; retain current roadmap/resource/social, backup, timer and AI Agent Toolkit content.                                                                                                                                            |

Automatic merges preserve main's account refresh/action APIs, initialization route exceptions, safe API error behavior and Feature 4 implementation. Additional affected files are auth session/lifecycle, shared recovery/leader services, gamification/research GET integration, access messaging, focused tests and documentation. No social polling code, approved layout, timer persistence schema or API contract was replaced.

## Deferred observation and verification

**Focus current-state requests occur on repeated tab returns. Further optimization is deferred until after Feature 4 publication.** Return refreshes remain; C3's 60-second successful identity freshness is retained. No new optimization, SSE, Phase B2 or B3 implementation is included.

No tests, builds, lint/format checks or browser scenarios were run for B1. Existing hotfix evidence is retained without claiming combined-main verification. Separate verification should cover auth/account transitions, shared recovery with the existing social experience, persistent Focus/break controls and cross-tab state. Feature 4 synchronization work remains separate; production readiness is not inferred from this textual merge.

The source-watching frontend on4301 was stopped before branch switching to avoid an automatic build or unverified runtime handover. The compiled Phase A backend on3101 remains running. All acceptance fixture data/configuration and recovery artifacts are retained; no database or production configuration was accessed or changed. A matching main runtime requires the separately authorized verification step.

Help & Guide impact: recovery instructions were incorporated into current Troubleshooting while preserving the established guide structure and content. Backend [PHASE-B1.md](../../../phd-quest-backend/docs/feature-4.1/PHASE-B1.md) has the companion scope and rollout concerns; consult it in the backend repository.

Next: review the unstaged integration and approve targeted verification; final integration commits, pushes, PRs and deployments require separate approval.
