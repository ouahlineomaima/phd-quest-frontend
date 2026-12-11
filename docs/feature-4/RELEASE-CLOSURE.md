# Feature 4 / Feature 4.1 — final local release closure

11 December 2026. **Closed locally; repository publication authorized, production not deployed.** The owner accepts B4 (57 frontend and26 backend results, both builds and browser verification), all9 B5 manual checks, and Privacy/Terms wording. Prior Feature 4 and Phase A acceptance remain valid; no additional regression campaign was run.

Help & Guide consistently describes conditional open registration, verification, account isolation, public policies/support, silent social refresh, cooldown recovery and persistent Focus. Closure introduces no new user workflow; no in-app content change was necessary.

Owner-reported Resend domain/outgoing delivery and Cloudflare incoming support tests passed. Planned sender: PhD Quest <notifications@send.phd-quest.com>; public support remains support@phd-quest.com. These are approved future Render settings, not changes made here. Production origin remains https://phd-quest.pages.dev; Google callback and production-only Pages bindings are unchanged.

The owner temporarily accepts registration/email-quota abuse exposure. **Feature 4.2 — Registration Security & Abuse Protection must follow Feature 4 deployment immediately, before Feature 6 or any other backlog feature.** Existing security controls remain. Focus return-read optimization, SSE and all other backlog work remain deferred.

## Release gate and instructions

**Owner-accepted temporary research-only backup exception.** The owner reports a successful current production workspace export and accepts its limited coverage for this release. It is not full account/authentication/social/control recovery; no checksum, encryption, off-host copy or restore integrity is independently verified. Full operational backup tooling is deferred, not PASS. Do not replay migration as a substitute. Existing local data, recovery artifacts and keys remain preserved; no production connection was made.

The authoritative exact Git commands, backend-first deployment, future configuration bundle and rollback/recovery procedure are in the sibling backend docs/feature-4/RELEASE-CLOSURE.md. The owner now authorizes production-history merges into main, local commits, main pushes and PR creation after ancestry/outgoing safety checks. PR merge, deployment, settings and database access remain prohibited. Pages can deploy on a production merge, so hold frontend merge until the backend is healthy and compatible.

Future Render changes only: AUTH_REGISTRATION_MODE=open; AUTH_EMAIL_FROM=PhD Quest <notifications@send.phd-quest.com>; remove AUTH_BETA_EMAILS and AUTH_RESEND_TEST_RECIPIENT. Preserve all other values/secrets. No hosting configuration was applied. Existing production, databases and provider accounts were not accessed during closure.

Rollback frontend first to a confirmed compatible revision; preserve backend protections. Close admission before an older backend that cannot parse open. Older backends may reject new catalogs/data even when collections are empty: never delete new fields or restore stale research to force rollback. Any real data restore requires its own reviewed plan and approval.

Final local commits include only accepted B1–B5/open-beta implementation, related tests/tooling and closure documentation. Private artifacts/build outputs/dependencies remain excluded. Current authorization covers local integration and repository publication only; no PR merge, deployment or production change is authorized.
