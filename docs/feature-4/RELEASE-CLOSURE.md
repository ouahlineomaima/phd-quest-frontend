# Feature 4 / Feature 4.1 — final local release closure

11 December 2026. **Closed locally; not published or deployed.** The owner accepts B4 (57 frontend and26 backend results, both builds and browser verification), all9 B5 manual checks, and Privacy/Terms wording. Prior Feature 4 and Phase A acceptance remain valid; no additional regression campaign was run.

Help & Guide consistently describes conditional open registration, verification, account isolation, public policies/support, silent social refresh, cooldown recovery and persistent Focus. Closure introduces no new user workflow; no in-app content change was necessary.

Owner-reported Resend domain/outgoing delivery and Cloudflare incoming support tests passed. Planned sender: PhD Quest <notifications@send.phd-quest.com>; public support remains support@phd-quest.com. These are approved future Render settings, not changes made here. Production origin remains https://phd-quest.pages.dev; Google callback and production-only Pages bindings are unchanged.

The owner temporarily accepts registration/email-quota abuse exposure. **Feature 4.2 — Registration Security & Abuse Protection must follow Feature 4 deployment immediately, before Feature 6 or any other backlog feature.** Existing security controls remain. Focus return-read optimization, SSE and all other backlog work remain deferred.

## Release gate and instructions

**BLOCKED: fresh verified full production backup.** Existing migration backups do not cover latest production activity. The approved operational runbook requires a reviewed production-only runner, not replaying migration preview/backup/transfer. No suitable runner is available; no backup, new keys, production connection or integrity PASS is claimed. All local data/recovery artifacts remain preserved.

The authoritative exact Git commands, backend-first deployment, future configuration bundle and rollback/recovery procedure are in the sibling backend docs/feature-4/RELEASE-CLOSURE.md. Publication requires fresh remote-ancestry/outgoing safety checks and separate push/PR/merge approvals. Pages can deploy on a production merge, so hold frontend merge until the backend is healthy and compatible.

Future Render changes only: AUTH_REGISTRATION_MODE=open; AUTH_EMAIL_FROM=PhD Quest <notifications@send.phd-quest.com>; remove AUTH_BETA_EMAILS and AUTH_RESEND_TEST_RECIPIENT. Preserve all other values/secrets. No hosting configuration was applied. Existing production, databases and provider accounts were not accessed during closure.

Rollback frontend first to a confirmed compatible revision; preserve backend protections. Close admission before an older backend that cannot parse open. Older backends may reject new catalogs/data even when collections are empty: never delete new fields or restore stale research to force rollback. Any real data restore requires its own reviewed plan and approval.

Final local commits include only accepted B1–B5/open-beta implementation, related tests/tooling and closure documentation. Private artifacts/build outputs/dependencies remain excluded. No push, PR, merge or deployment is authorized by this closure.
