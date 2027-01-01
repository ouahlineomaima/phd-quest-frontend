# Feature 13 — frontend integration preparation

Phase 13.3 is implemented separately; see PHASE-13.3.md. The UI deferral below records the original accepted 13.1/13.2 scope.

Phases 13.1/13.2 add typed workload analytics/forecast contracts, the shared ResearchApi.workload read helper and an optional workloadAnalytics field on authoritative planning previews. Phase 13.3 UI integration is intentionally absent. Existing Weekly Plan, Activity, Dashboard and Research Preferences interfaces remain unchanged.

Read helper uses existing private-context teardown, same-request single-flight and scoped recovery; it creates no background requests or polling. Workload heavy_read cooldown does not block identity revalidation. Different chart filters are separate reads, but the backend always calculates the global factor from all eligible historical weeks.

Backend calculation, response fields, actual-minute semantics, eligibility, limitations, performance and backward compatibility are documented in backend docs/feature-13/PHASE-13.1-13.2.md. Existing task actual minutes include applied Focus time: do not add sessions again. Future UI must distinguish ordinary workload totals from paired estimation observations and omit personalized values when null.

Help & Guide / Design System impact assessed: no new UI is exposed, so no active instructions need changing. Add workload forecasts, accuracy, advisory warnings and empty/insufficient-data explanations with Phase 13.3, not before. No import JSON, research backup, roadmap, preference or authentication contract changes. Backend-first deployment is necessary before any future UI consumes the new endpoint.

Verification on 2027-01-01: the new shared-read/cooldown regression passed (two subscribers, one HTTP request; scoped heavy_read recovery preserves identity and ordinary read/write access). Scoped lint/format passed and the frontend production build passed once. Backend: 10 calculation cases and 6 isolated database/API scenarios passed across focused runs, with a boundary-only rerun after the precision correction. Unaffected UI and security acceptance evidence reused. No browser campaign is needed for a contract-only phase. Existing acceptance environments and data remain intact; all changes are local and uncommitted.
