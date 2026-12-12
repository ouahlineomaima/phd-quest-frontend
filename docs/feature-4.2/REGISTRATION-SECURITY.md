# Feature 4.2 — Registration Security & Abuse Protection

Phase C and owner manual acceptance are approved; [release preparation](RELEASE.md) supersedes the earlier commit/publication gate. Production deployment/configuration and deletion remain separately gated.

12 December 2026. Source implementation **uncommitted**. Phase C completed the production build and five focused frontend cases, plus changed-scope quality checks. Backend `docs/feature-4.2/PHASE-C.md` records consolidated evidence and the isolated matching acceptance runtime. Existing configurations/data and production remain unchanged; publication/activation are not authorized.

`pq-security-challenge` fetches public `GET /api/auth/protection` configuration, single-flight and cached five minutes. Only an older backend's 404 falls back to off. Other errors block protected actions with explicit retry. The official managed widget is rendered explicitly with theme support; tokens stay in memory and reset after protected attempts, expiry or stale component/theme transitions. No frontend secret, new binding or dependency.

Protected: signup, password recovery, verification resend and unauthenticated Google initiation. Password login remains available even if the Google widget fails. Sessions and recent-credential Google linking are unchanged. Popup opening remains inside the user gesture, before awaited network work. Errors never replay mutations automatically. Capacity/cooldown feedback remains non-sensitive and generic email messages do not promise delivery.

Exact environment values, durable admission/email/cleanup rules, additive indexes, activation offsets and rollback restrictions: backend `docs/feature-4.2/REGISTRATION-SECURITY.md`. Backend modes off first, then this frontend, optional challenge verification, separately approved required/enforced activation with actual provider usage, then cleanup dry-run review. Old required-mode requests/in-flight Google states without proof must restart. Cleanup deletion needs separate approval; do not clear operational records to downgrade.

Frontend cases: `test/auth/security-challenge.test.cjs`, covering configuration single-flight/fail-closed behavior/old-backend compatibility, expiry/stale callbacks and password-login exemption (five passed). Browser verification uses a local managed-widget mock and signed OIDC fixture, never production providers. Actual managed-widget/provider activation remains a separately approved operational gate. Full CI/previous feature suites were not repeated.

**Help & Guide impact:** security checks, quota feedback and explicit fresh-link instructions updated. Privacy discloses Turnstile processing and conditional seven-day pending cleanup without claiming general account deletion. Terms/research instructions and accepted recovery exceptions are unchanged. Shared Design System documents lifecycle/login exemption. Publication, deployment and activation remain gated.
