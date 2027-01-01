# Feature 11.1/11.2 - local acceptance

Research Preferences remains in the former Weekly workload card position. Current/upcoming policies, immediate new-plan capacity defaults, Sunday activation/edit/cancel, weekly defaults, day/week header units and distinct rest/Freeze Activity states use existing components and spacing. No Settings reorganization or new polling.

Help & Guide and Design System updated. Three focused frontend tests and scoped lint/format passed; production build passed, then was repeated only for the browser-confirmed native select binding correction. Browser interaction evidence and corrected theme/mobile screenshots are under backend .artifacts/feature-11 (ignored/private). Backend docs/feature-11/PHASE-11.1-11.2.md contains contract, accounting, compatibility, consumer audit and verification.

Acceptance URL: http://127.0.0.1:4312. Private synthetic login guide: backend .artifacts/feature-11/ACCEPTANCE.private.md. Existing synthetic accounts/data retained. Publication is authorized; deployment and production changes remain prohibited. See RELEASE.md.

## F11-D1-D4 acceptance corrections

Challenges logout failure traced to its unconditional canDeactivate dereferencing a null component after the authentication gate destroys private content. A narrowly scoped guard preserves normal draft vetoes and permits signed-out teardown. Session generation, cancellation and fail-closed checks are unchanged. Research Preferences now separates capacity, Active/Upcoming cards and segmented draft controls, with Discard, disabled no-op Save, contextual retry and shared success toasts. Daily/weekly popovers share flame/count hierarchy, qualification indicators, coffee cups and secondary dates; weekly rest indicators exclude today and do not change settlement. F11-D5 global light-theme brightness is deferred. Targeted evidence and screenshots are in backend .artifacts/feature-11; previous accounting evidence reused. No Phase11.3 work.

Phase11.3 now completes weekly milestone integration, separate paginated Activity history, whole-week calendar states and mode-aware Dashboard/reminder presentation. F11-D6 spacing/actions applied. Backend docs/feature-11/PHASE-11.3.md is the final contract/compatibility/evidence reference. Accepted11.1/11.2 evidence reused; final acceptance is recorded in RELEASE.md.
