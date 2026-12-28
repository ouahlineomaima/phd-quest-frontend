# Feature 6 frontend release record

Owner functional/manual acceptance and received real-email acceptance are complete. The release contains notifications, reminder preferences/presentation, celebrations/sounds, Desktop opt-in and shared controls. Delivery channels reports the three visible channels: In-app, Desktop and Email. Web Push stays hidden/disabled and SSE suspended indefinitely; its disabled foundation and historical regressions remain preserved.

Production publication and staged activation are owner-authorized. **Hold the frontend production merge until the matching backend is deployed and verified.** No new Pages bindings/secrets or application origin change is needed. Existing REST proxy, authentication, workspace isolation, polling/recovery and saved preferences remain intact. Email availability reflects the backend release gate; saving opt-in never bypasses budgets or sends automatically.

The backend `docs/feature-6/RELEASE-READINESS.md` and `RELEASE-CLOSURE.md` define recovery precautions, initial disabled flags, old-sender exclusion, conservative rolling cutover, activation, smoke and rollback. Full operational recovery coverage remains limited/deferred; do not treat a research export as a database rollback. Backend/frontend hosted revisions and production acceptance must be recorded from actual deployment evidence.

Previous verified production branch: `77da9be34bc857bbf917b13a4710267a09016d1d`. Main integrated its merge ancestry without application-tree changes. Exact release commits/PRs/CI are recorded by the release operator. No hosted deployment, production smoke, cutover or email activation is claimed yet.

Reuse accepted verification. The final 12 targeted budget/release results and both builds/quality passed; the channel-label refinement passed its affected frontend build/lint/format. Help & Guide, Privacy and Design System are consistent with the active channels and limitations. Exclude feasibility harnesses, private runtime/configuration/data/evidence from publication; preserve all historical branches and recovery artifacts.

Initial publication CI exposed a test-injector omission: five auth-interceptor cases did not provide the new `PresentationContext` dependency. The isolated fixture now supplies the real provider. All five affected cases plus file-scoped lint/format pass; application source/security assertions are unchanged and no build or successful suite was repeated locally. Help & Guide impact: none from this test-only correction. Await required GitHub CI before merge.
