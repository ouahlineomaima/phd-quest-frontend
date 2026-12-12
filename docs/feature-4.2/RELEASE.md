# Feature 4.2 — accepted frontend release preparation

12 December 2026. Owner manual acceptance and Phase C are approved: 34 backend cases, five frontend cases, eight browser checks, both builds (backend declarations included) and changed-scope lint/format passed. No accepted suite is repeated during publication. Main commits/push and PRs targeting production are authorized; PR merge, deployment/configuration changes, production database access and cleanup deletion remain prohibited.

Fresh production merge `0f6ed27a645fdc633bb188f76f88505d216634d5` has the exact pre-4.2 main tree. Main was fast-forwarded to preserve it with no source conflict. Backend production baseline is `068fb6c227ad1005f9d5c2d7300e725836603aa3`. GitHub PR/check results and the final publication report hold published hashes and actual CI/mergeability evidence.

The synthetic widget controls and mock Google route exist only in the backend's loopback browser test server. They are not under Angular source/public assets, are not part of application bundles and are never enabled by an application route or production flag. No test login fallback or production fixture initialization exists. Production backend rejects test fixture providers/database identity and enabled Turnstile dummy keys. Test source may exist in a deployment checkout, but is not imported by the reviewed production boot path.

Help & Guide, Privacy, Design System and deployment docs were reviewed against accepted behavior. No new workflow is introduced by closure. Existing transient error-toast overlap on small public pages remains a known UI limitation; keyboard theme operation passed. Actual managed-provider activation is not claimed from local mocks.

Use backend `docs/feature-4.2/RELEASE.md` for the full exact environment bundle, quota-offset procedure, preservation/rollback rules and execution gates:

1. Backend with security/Turnstile off and cleanup disabled.
2. Matching frontend; unchanged production Pages bindings and encrypted proxy secret.
3. Actual managed keys and optional Turnstile, pre-clearance off.
4. Required Turnstile plus enforced budgets with confirmed current Resend usage offsets.
5. Non-deleting cleanup dry-run after approval. Deletion remains separately gated by appropriate operational recovery coverage and explicit approval.

No new frontend environment variable or secret is needed. Keep origin `https://phd-quest.pages.dev` and existing Google callback. Existing research-only/local-only recovery exceptions remain limited; full operational backup tooling is deferred. Workspace export does not recover accounts/social/security controls and is insufficient for enabling automatic deletion.
