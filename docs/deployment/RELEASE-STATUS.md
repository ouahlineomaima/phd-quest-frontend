# Feature 3.12 — Production accepted

**Current release policy - 7 December 2026:** Feature 3.13 is closed locally, including the AI Agent Toolkit content refinement. Production deployment is intentionally deferred. Continue development on main; do not push, create production PRs, merge or deploy without explicit approval for those actions.

**Feature 3.13 update, 6 December 2026:** all ten reviews and refinements are accepted locally. See [final acceptance](../feature-3.13/FINAL-ACCEPTANCE.md). Publication, production preflight/backups, any explicit workspace upgrade and deployment remain separate unexecuted actions. The Feature 3.12 production record below remains historical evidence.

2026-12-02. Features **3.10, 3.11 and 3.12 are completed and user accepted**. **https://phd-quest.pages.dev is the authoritative daily research application.** Render `phd-quest-api`, Atlas `phd_quest_auth_production` and the same-origin Pages API proxy are deployed. Restricted-beta controls and preview isolation remain in force.

The user reports **all eight final production manual checks PASS**, explicitly confirming Google login and preserved existing research progress. The other six check descriptions were not separately supplied; no checklist detail or independent rerun is invented.

The backend's new, separately approved instrumented transfer committed once with majority acknowledgement using `f86a42b`; its signed receipt and full post-commit BSON verification passed. The baseline contained 3 users, 4 identities, 2 workspaces and 148 research/history records (160 records total). Credentials, Google subjects, ownership and progress were preserved; transient authentication records were excluded. These are migration-time counts, not current production totals. Subsequent legitimate research/authentication activity is authoritative and can invalidate old compensation guards.

The earlier failed attempt committed nothing; its exact original database error remains unresolved. All failed/successful journals, authorizations, backups and keys stay private and preserved. No prior approval was replayed.

Security remediation is deployed and accepted. Latest recorded dependency audits: **zero frontend findings; zero production-only findings in both repositories**. Backend retains three moderate development-tool findings requiring incompatible Nest CLI/Glob/Minimatch upgrades; these remain deferred. No audits or completed test suites are repeated for closure.

Local 4200/3000 configuration, both local databases, the MongoDB volume and recovery artifacts remain intact. The local backend remains stopped as a research writer. The accepted local-only recovery exception does not claim off-host protection; the Docker/Mailpit exception does not claim exact preservation of affected test emails. Unrestricted registration, wider email-delivery/provider/privacy readiness, a recovery SLA, scheduled full-account backups and manual screen-reader testing remain deferred/unexecuted as applicable.

Use [Pages operations](README.md) and the backend [deployment/recovery runbook](https://github.com/ouahlineomaima/phd-quest-backend/blob/main/docs/deployment/OPERATIONS.md). Workspace exports do not contain full account recovery material. Never replay migration or overwrite production with a stale local copy.

Closure publishes `main` and opens a review PR to `production` in each existing repository, including backend migration diagnostic improvements. PR merging and another deployment are not part of this publication. Exact final commit hashes and PR URLs are reported after remote verification; no publication success is predeclared here.
