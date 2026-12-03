# Dependency remediation — 2026-12-02

Status at Feature 3.12 closure: compatible fixes are deployed and user accepted; the evidence below is reused without another audit/build/suite. [Release acceptance](RELEASE-STATUS.md) records production authority and manual acceptance. The original remediation change itself did not deploy or modify production.

Compatible overrides fix cross-spawn at 7.1.0 and scope Miniflare's patched children to Sharp 0.35.5, Undici 7.30.1 and ws 8.23.0. Miniflare remains 4.20260730.0; no dependency major upgrade, downgrade or forced audit fix was applied.

Full and production-only audits report **0 vulnerabilities**. The Miniflare children are development/test dependencies; production Pages uses the Workers runtime rather than these Node packages. Verification covers the Angular production build and focused synthetic proxy tests in real workerd/Miniflare.

Backend's separate remediation leaves three moderate development-only Nest CLI/Glob/Minimatch findings requiring incompatible majors; those are deferred. No live provider tests, production configuration changes, push or redeployment belong to this change.
