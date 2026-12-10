# Feature 3.15 — Resource Manager frontend

**CLOSED LOCALLY — user functional acceptance recorded.** The final four corrections
match up/down chevrons, centralize selector width/placement/viewport handling, and
present used-category deletion refusal as a contextual toast without resetting the
modal. Focused position/resource checks and the real-API synthetic browser workflow
verify geometry, persistence and preserved functionality. Prior backend/import evidence
is reused; no publication is authorized.

Implementation on canonical main; separate frontend/backend local closure commits are authorized.
Production publication is deferred. Resources is added under Research without moving
Settings or Help & Guide back from the accepted profile menu.

## Integration

- Library: compact themed cards, provider/category, authoritative association counts,
  safe external links, search/category/exact-provider/status filters, stable sorting
  and real server pagination (default 5; 10/20/50 available).
- Drawer: Overview, Linked tasks and Linked goals. Each activity tab requests its
  own typed server page with safe activity titles/status and unlink actions.
- Shared editor: category/title/URL/provider/description, hostname-only detection,
  manual provider override, duplicate reuse and explicit archived reuse/restoration.
  Resource creation plus its first activity link is atomic.
- Automatic guarded category initialization; category manager: custom create/edit/icon/color,
  reorder with Save order, archive/restore, protected defaults and backend-enforced
  unused-custom deletion. No initialization in GET handlers. Authenticated shell entry
  uses the idempotent POST; renamed/archived defaults and matching custom names stay intact.
- Shared activity section/picker: lazy independent task disclosure, goal Resources
  tab, backend search/pages, selections retained across filters/pages, create/link
  and unlink. No XP/streak/completion/progress coupling.
- Existing three-stage import: optional resourceImport, proposed/reused entries,
  category Create/Map/Restore/Reuse, archived resource decisions, safe goal alias
  mapping and original revision/proof confirmation. Legacy JSON stays compatible.
- Backup preview includes resource counts and old-backup replacement implications.
  No separate serializer or new backup schema version is introduced.

ResourceData exists only in the authenticated ResearchScope and uses its scoped
HttpClient. It clears caches on destruction and invalidates from existing same-tab
and cross-tab research events. Requests cancel on view/scope destruction; stale
search responses cannot replace the latest query. Private resource data is never
stored in localStorage or public previews. Mutations have no automatic retries.

Multiple existing-resource selections use the per-resource idempotent endpoints.
A later failure can leave earlier links saved; the dialog discloses this and retains
selections. It does not claim atomicity across different resources. Single-resource
create-and-link and complete weekly imports remain transactional.

## Necessary backend corrections

Additive corrections preserve business rules, persistence and transaction guards:

1. GET list/detail adds batched linkCounts `{tasks,goals,total}` for library cards.
2. GET links accepts validated targetType before DB pagination and safe bounded,
   scoped target summaries `{title,status,date}` for the two activity tabs.
3. Duplicate metadata now appears in the standard error details envelope.
4. The published weekly JSON Schema includes the already implemented resourceImport
   extension; it previously contradicted the actual validator.
5. Resource-enabled preview accepts an already saved week for safe merge inspection.
   The legacy confirmation still refuses existing weeks, and planning confirmation
   retains the original signed preview, revision and transaction safeguards.

No new indexes, migration or permissions relaxation is required. Exact contracts
remain in backend `docs/feature-3.15/RESOURCES.md`.

## Documentation and acceptance

**Help & Guide impact:** updated resource/category/lifecycle/association help,
additive import resolution, backup compatibility and AI Agent Toolkit weekly prompts.
Prompts forbid invented URLs and make references optional. The new downloadable
example contains supplied public Google Scholar/OpenAlex URLs, complete task fields,
task links and an objective:0 goal link. The legacy example remains separate.
The Design System documents the reused modal, drawer, disclosure, selection,
pagination and dirty-state conventions.

Manual acceptance:

1. Verify automatic defaults; manage categories, rename/reorder/archive/restore; verify default and
   used-category deletion protections.
2. Add/edit/filter/page resources; reuse a duplicate; archive/restore and review
   deletion impact. Confirm external links open in a separate tab.
3. Link a resource to a task and goal, reload, inspect both drawer tabs and unlink.
   Check unchanged completion, XP, streaks and goal progress.
4. Import legacy and resource-enabled plans using genuine supplied URLs. Resolve
   categories/archive conflicts, review again and explicitly confirm.
5. Check light/dark, laptop/mobile, keyboard controls, close/Escape and fixed footers.
   Review Settings backup counts and the searchable resource Help topic.

Verification results follow after focused tests, browser checks and build. Browser
writes use a disposable owned auth-test database through a test-only API route;
they never reach the UX-demo backend, personal databases or production.

Final checks: 3 frontend unit checks and 19 targeted backend checks passed. Both real-API
browser workflows passed, covering resource/category initialization, ordering, editing,
duplicate reuse, archive/restore, pagination, task/goal persistence, typed detail pages,
Escape handling, light/dark/mobile layouts, sign-out isolation, legacy imports,
category creation, repeat-import idempotency, archived resolutions, existing-goal alias
mapping and rejection of dangling task instructions. Backend and frontend builds passed;
changed-file lint/formatting and secret/private-artifact checks passed. No broad accepted suite or
live provider test was repeated. Physical-device and screen-reader checks remain manual.

Screenshots: `.artifacts/resources/resources-desktop-dark.png`,
`resources-desktop-light.png`, `resources-mobile.png` (synthetic data, ignored files).
The managed UX demo remains available on ports 4200/3000. The original implementation's
research/control fingerprint matched before/after restart. This refinement intentionally
makes missing default resource categories available on authenticated entry, without
reseed or changes to research history. Personal/production data and recovery artifacts remain intact.

## Manual acceptance refinements

- Right-aligned contextual action groups across Resources, weekly planning, Goals,
  account, Focus/history, Skill Tree and shared page headings; view navigation and
  centered timer controls retain their intentional layouts.
- Shared popover-based Select reuses the existing keyboard, dismissal and viewport
  handling, with native form constraint validation behind the custom presentation.
  Other sorts last only in selectors, not in persisted category management order.
- Resource drawer uses status badges, labeled description, compact destructive
  confirmation, and bidirectional association management. A new read-only
  GET /resources/activities supplies workspace-scoped, searched, paginated task/goal
  options with existing-link flags (five per page, bounded at 50).
- Scoped EntityNavigation uses existing planning dismissal/draft safeguards before
  routing; resources and goals open their drawers, tasks reveal/focus their saved
  week/day/card. Named buttons provide keyboard and touch alternatives to double-click.
  External URLs open only through explicit external-link actions.
- Import review puts expanded orange task/goal/workload/category/resource conflicts
  first. Category mismatches show existing/imported names from safe backend context.
  Resolution choices are drafts; Review resolutions obtains a new signed preview.
  Only a successfully validated current preview enables confirmation and green details.
- Research errors use contextual inline messages without duplicate auth toasts.
  Authentication invalidation and permission-denied handling remain active even when
  presentation is local. Missing mandatory JSON fields are identified explicitly.
- Goal drawers offer Copy goal reference. Help and AI prompts document actual
  root goal IDs, verified objective identities, objective:N, and explicit alias mapping.

Limitations: a workspace at the existing 200-category limit must free capacity before
missing defaults can be added. Cross-resource batch selection still uses individual
idempotent writes with disclosed partial-success handling; a resource-side activity
selection saves up to 100 links in one transaction. Physical-device and screen-reader
acceptance remain manual. No new dependency, migration or index is required.

Refinement verification: **21 backend checks**, **3 frontend resource checks** and
**3 targeted interceptor checks** pass. Both real-API synthetic browser workflows
pass, including automatic categories, visible required-selector validation, duplicate
reuse, resource-side task/goal linking and unlinking, task focus, resource/goal drawer
navigation, dark/light/mobile layouts, scope disposal, legacy and documented resource
imports, repeat idempotency, alias/archive resolution, category mismatch preservation
and missing mandatory fields without irrelevant authentication notifications.
Builds, changed-file lint/format and Git diff checks pass. The managed demo was
restarted without setup/reseed; its complete research/control digest and counts match
before/after restart, including the user's latest synthetic acceptance activity.
Updated conflict screenshots are `.artifacts/resources/import-conflict-dark.png`,
`import-conflict-light.png` and `import-conflict-mobile.png`; library screenshots retain
their existing paths. Personal/production operations remain excluded; local closure
commits are authorized and publication remains deferred.
