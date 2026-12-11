# B4 — minimal consolidated verification

Final acceptance: all 9 B5 manual checks and Privacy/Terms wording are owner approved. Feature 4/4.1 are closed locally; see [CLOSURE.md](CLOSURE.md). Statements below about uncommitted work describe the B4 handoff, before the separately authorized final local commits. No production release is implied.

11 December 2026. Main remains uncommitted; no production operation or live email. Authoritative cross-repository results and caveats are in backend docs/feature-4.1/PHASE-B4.md.

- PASS: one frontend production build and one backend authenticated build.
- PASS: 57 affected frontend auth/scope/recovery/social cases; 26 backend results across rate/social (10), Focus/break lifecycle (9), open/closed admission and mocked delivery (5), selected mock-Google collision/linking (2). Node totals include parent tests.
- PASS: concise browser scenario against built main and an owned disposable synthetic clone: legal routes with no private requests, dark/light/narrow layout, two tabs, independent-account isolation, friend actions, injected scoped 429 recovery, and new victory discovery. Final scenario: 147 API requests. No screenshots or hour simulation.
- No application-code correction or second build. Test-only setup/selector/filtered-counter corrections were necessary. The retained race had already finished; the test created a fresh race through normal commands only inside its disposable clone. Existing acceptance fixtures were not reset.
- Actual runtime: http://localhost:4200, fixed local API proxy to the matching main backend on3000. Synthetic account instructions: backend .artifacts/social-acceptance/ACCEPTANCE.private.md. The frontend serves the one production build without another dev compilation. Normal npm start can be used later after stopping this local listener.

Manual acceptance: existing synthetic login; two tabs/navigation; paused Focus/break reload and explicit resume; social request/notification actions and current competition states; public policies signed in/out; independent-account privacy. The passed backend tests cover restart, backup and exactly-once behavior; do not repeat the old full acceptance suites.

No confirmed source blocker remains from essential checks. External provider/legal/operational review and explicit production approval remain. The owner temporarily accepts registration abuse exposure; Feature 4.2 is immediately next after deployment, ahead of every backlog feature. Focus return-request optimization and Feature 6 remain deferred.

Help & Guide impact: existing recovery/social/open-registration instructions remain accurate; B4 introduces no new user workflow. Open-beta status, Feature 4.2 priority and repository workflow documentation are updated. No new in-app wording is necessary. No commit, push, PR or deployment.
