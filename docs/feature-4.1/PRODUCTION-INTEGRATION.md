# Production-history integration and publication

The owner authorizes local production-history integration, commits, main pushes and PR creation targeting production. PR merges, deployment, production settings and database access remain prohibited.

## Compared inputs and conflict decisions

Validated frontend candidate: 2921c66691d254fd2f0a27b3127fe2383fb62448. Fetched production236cfbfdb6c9ce9e1cc4458a310c936b3278a182 has exactly the approved Phase A hotfix tree cb37eb74440c1c09a45bd749d08a708f599adae0. No new production-only behavior requires an implementation decision.

| Conflict               | Resolution after comparing both branches                                                                                                                                                                |
| ---------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| PHASE-A.md             | Retain later validated acceptance/provenance; original production closure remains in the merge parent.                                                                                                  |
| quality-scope.json     | Retain the reviewed superset: all76 production TypeScript,21 template and20 JavaScript files remain covered (candidate144/39/51). No format coverage is lost.                                           |
| focus-timer.service.ts | Retain integrated persistent breaks, finalization/notice version guards and quiet commands together with Phase A leader polling, scoped admission/recovery, authoritative timing and explicit controls. |
| research-api.ts        | Retain Phase A recovery-aware GETs plus the validated optional social read identity; HTTP contracts remain unchanged.                                                                                   |
| sync-recovery.ts       | Main retains the production implementation and adds only approved social quota/channel scopes. Keep those additions.                                                                                    |
| help.html              | Retain the reviewed searchable guide, all Phase A recovery instructions and accepted research/social/legal workflows. Reverting to production would remove later approved guides.                       |
| sync-hotfix.test.cjs   | Main includes every production case plus the accepted independent social-cooldown regression; retain both.                                                                                              |

After conflict resolution the entire working tree matched the validated candidate before documentation edits. Final application source, tests, dependencies, assets, hosting/build configuration and quality scope must remain identical to it. Only release/operator documentation and guidelines change. Reuse B4/B5; no build or test repetition is needed. Production becomes an ancestor while all accepted main history remains preserved.

The owner accepts the current research-only production export as temporary limited recovery coverage. Full operational backup tooling remains deferred, with no independent integrity/full-account/social/control recovery PASS. Backend docs/feature-4/RELEASE-CLOSURE.md records the exception and deployed rollback references. Deployment stays backend-first and separately approved; Pages may deploy on a production merge, which is not authorized here.

Help & Guide impact: in-app instructions remain byte-identical to the validated guide; no additional content change is necessary. Feature 4.2 is the immediate post-deployment priority; no new implementation, database work or recovery artifact modification occurred.
