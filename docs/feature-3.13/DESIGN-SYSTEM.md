# PhD Quest Design System — accepted Reviews 01–10

Feature 6 reminder preferences reuse shared Switch controls and bordered disclosures. Keep a global reminder enable switch, explicit Save/Cancel, a draft-only Restore defaults action, exact `time` inputs, an editable IANA scheduling timezone and at most three lead-time inputs per event category. Category channel switches intersect global channel permissions; never enable external delivery implicitly. Quiet hours have an explicit optional switch. Show source capability limitations beside unavailable controls; never infer review completion or fabricate deadlines. Preserve independent research/calendar timezone semantics. Collapsed sections retain all values and server errors remain visible above the form.

All ten Feature 3.13 reviews, including their final refinements, are user accepted on
6 December 2026. This is the consolidated current contract. Individual `REVIEW-*.md`
reports retain historical scope, checks and screenshots; their earlier pending/deferred
statements do not supersede [final acceptance](FINAL-ACCEPTANCE.md).

Keep standalone Angular components, domain facades and API contracts in the existing
architecture. Shared primitives live in `src/app/shared`; domain-aware pickers remain in
their feature folders and are reused across features. Do not introduce a parallel UI kit.

## Foundations and density

`src/styles.scss` imports `_tokens.scss`, `_controls.scss` and `_overlays.scss`.
Use existing semantic colors/surfaces, Inter body type, Space Grotesk headings and the
existing `ThemeService` persistence. Dark and light themes have equal status.

| Standard | Tokens / nominal values                                                                         |
| -------- | ----------------------------------------------------------------------------------------------- |
| Spacing  | `--space-4`, `8`, `12`, `16`, `24`, `32`                                                        |
| Text     | `--text-caption`, `--text-body`, `--text-emphasis`: 12 / 14 / 16px, expressed in rem            |
| Controls | `--control-sm`, `--control-md`, `--control-touch`: 32 / 40 / 44px minimums                      |
| Radius   | `--radius-6`, `8`, `12`, `16`, `pill`                                                           |
| Icons    | `--icon-sm`, `--icon-md`, `--icon-lg`: 16 / 20 / 24px                                           |
| Feedback | Semantic success/warning/error; `--destructive`, `--button-destructive` for destructive actions |
| Motion   | `--motion-fast`; honor reduced motion and forced colors                                         |

Compact density reduces spacing rather than shrinking readable text or fixing content
heights. Minimum heights grow with text scaling. Mobile/coarse pointers retain 44px
interaction targets. Thin, theme-aware native scrollbars apply to actual nested scroll
containers; keep the forced-colors exception and never hide overflow to conceal a defect.
Retain compatibility aliases (`--color-warning`, `.create-outline`) while consumers exist.

## Shared inventory and ownership

| Reuse                                                                         | Source and current consumers                                                                                                  |
| ----------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| Card, page/section heading, badge, progress, ring, stat, empty/loading states | `shared/components/ui.ts`; application pages and previews                                                                     |
| Icon, theme switch, Switch                                                    | `shared/components/{icon/icon,theme-switch,switch}.ts`; shell, forms and boolean options                                      |
| Popover, Tooltip, ActionMenu                                                  | Shared native overlay lifecycle; header, sidebar, charts and contextual actions                                               |
| FormValidation, Disclosure, InlineTitle                                       | Shared validation, optional form sections and year-title editing                                                              |
| SectionTabs, StatusChips, Pagination                                          | Feature sections/filtering; Focus, Skill Tree, Supervision and Account paging                                                 |
| Proficiency, VisualPicker, ReferenceStatus, StaleConflict                     | Competency presentation, supported visuals and honest reference/conflict states                                               |
| TaskLinksPicker, GoalPicker, CheckpointPicker                                 | Feature-owned task/goal pickers plus shared checkpoint picker; reused by planning, goals, roadmap, skills, meetings and Focus |
| TimerDial and research formatters                                             | Focus/global timer presentation; shared dates, timestamps, counts and durations                                               |
| ToastService / Toasts / Notification adapter                                  | One global notification host; existing feature notification inputs remain compatible                                          |

The `Notification` adapter is still used and routes through the global host; it is not
an obsolete local banner. Different domain drafts, modal controllers and reference state
helpers are intentional. Preserve feature-specific layouts and compatibility aliases rather
than extracting global abstractions merely because selectors or labels look similar.

## Shell and overview pages

- Keep the original logo exclusively in the header. Desktop header targets 56–64px at
  normal text size; compact variants/wrapping preserve controls, statistics and the timer.
- Preserve Workspace/Research/Progress sidebar navigation groups. Settings and Help & Guide
  belong in the existing profile dropdown before Sign out, with shared menu-item icons and
  styling. Retain their route metadata for page titles/breadcrumbs. This move must not add
  header controls or change sidebar dimensions, spacing, typography or collapse behavior.
  Sidebar text matches the approved production reference: 0.75rem, weight 500. Compact
  width/height variants change spacing, not labels, grouping or active-state identity.
- The small circular collapse control follows the sidebar/main border, half on either
  side just below the header, outside scrollable navigation. Keep its accessible name,
  tooltip, keyboard handling and adequate interaction target. There is no bottom row.
- Keep 760px mobile drawer and 1100px compact-desktop conventions, plus height-aware laptop
  density. Sidebar/navigation and main content scroll independently. Mobile navigation
  preserves inert background, focus trap/return, Escape, backdrop dismissal and touch targets.
- Header statistics use the shared server-backed gamification state; popovers explain
  existing values without inventing analytics. Streak flame reflects qualifying activity
  today; labels use `1 day` and plural otherwise. Keep player level distinct from research level.
- Dashboard uses compact actionable widgets, empty/error states and authoritative workload
  values. Calendar dates must not shift timezone; use shared `researchDate`,
  `researchTimestamp`, `researchNumber` and `researchDuration` presentation helpers.

## Buttons, fields and action labels

Use shared `.button` variants and `.icon-button`; compact secondary destructive icons retain
visible focus, an explicit accessible name and Tooltip. Filled destructive buttons belong
in explicit confirmation. Disabled styling is accompanied by native disabled behavior;
busy scopes block conflicting commands, not unrelated navigation or theme changes.

Use user intent for the first action: **Create task**, **Create goal**, **Save changes**,
**Save links**, **Validate goal**, **Archive goal**, **Reschedule task**. Authoritative preview
and signed proof remain mandatory internally. Ordinary goal actions use that explicit intent to
execute preview/confirm without a routine review page. Consequential decisions and destructive
actions retain explicit confirmation; current task/plan review flows remain unchanged.

- Reuse `FormValidation` for inline messages, visible focus, required markers and invalid
  field/disclosure expansion. Required asterisks immediately follow their captions.
- Dynamic captions use a `.pq-field-label` span and bound accessible name; let validation
  supply the marker rather than duplicating it or moving Angular-managed text.
- Keep Hours/Minutes labels, duration presets and totals. Date helper text belongs directly
  beneath its own field. Responsive compact form columns align controls without stretching hints.
- Preserve suggested XP, existing reward/history restrictions, unsaved-change protection and
  preview/confirmation. Reopening or metadata changes never fabricate earned activity.

| Intent                                                 | Control                                                                                    |
| ------------------------------------------------------ | ------------------------------------------------------------------------------------------ |
| Independent binary draft option, such as Optional task | `pq-switch`: neutral/violet track, sliding thumb, native keyboard behavior, `aria-checked` |
| Multiple activities/goals                              | Native checkboxes                                                                          |
| Explicit destructive consent/acknowledgement           | Required native checkbox                                                                   |
| Exclusive timer mode                                   | Native radio segments                                                                      |
| Sun/moon theme                                         | Existing dedicated pill `ThemeSwitch`                                                      |

Switches change drafts only; saving/confirmation remains explicit. Do not convert
multi-selection, consent or the theme control into a generic boolean switch.

## Overlays, drawers and disclosures

Use `pqPopover` with `.pq-popover`, `.pq-menu` and `.pq-menu-item` for contextual native
popovers. Shared placement flips/clamps to an 8px viewport gutter, follows resize/scroll
and limits internal height. Menus preserve Arrow/Home/End navigation, enabled-item focus,
Escape/outside dismissal and focus return; Tab may leave without a focus trap.

Tooltips are descriptive, noninteractive and supplementary to an accessible control name.
One pending/visible owner is allowed application-wide: initial pointer delay 300ms,
immediate focus/handoff, 120ms bridge to hover content. Leave, blur, Escape, click/double-click,
window blur, resize, outside/ancestor scroll and destruction dismiss visible/pending tooltips
and cancel stale timers/listeners. Scrolling tooltip content may retain it. Remove only the
tooltip's own `aria-describedby` ID. Charts expose essential daily values independently.
Year-title inline editing has **no tooltip**.

Native action dialogs use `.pq-modal` / `.pq-modal-form`, fixed `.pq-modal-header` with a
named top-right X, independently scrolling `.pq-modal-body` and fixed, right-aligned
`.pq-modal-footer`. Goals, roadmap and skills retain their approved lateral detail pattern
and feature-specific desktop/mobile modality. Do not globally change modality or force
Supervision's routed details into a drawer.

Bodies and tab panels using grid/`.stack` use `align-content: start` and `align-items: start`.
Content flows naturally; collapsed cards never stretch into spare height. Headers, tabs and
footers stay outside body scrolling. Keep controls/drafts mounted across tab/disclosure or
width changes. Dirty close, switch, Escape, route and unload require the existing protection;
in-flight saves cannot be discarded. Return focus to the originating control when appropriate.

Use native `<details pqDisclosure>` with a full clickable/keyboard-operable `<summary>`,
bordered container, token padding, right-aligned chevron and `.pq-disclosure-body`.
Selected counts belong in the summary. Collapsing retains values and validation; invalid
sections open and show a clear marker. Keep unresolved conflicts visible outside hidden content.

## Selection, pagination and contextual saving

Task identity is `weekId:taskId`; displayed labels or task ID alone are never relationship keys.
Reuse existing task/goal/checkpoint pickers with search, readable metadata, date/week grouping,
selection counts, status filters and selections retained across eligible weeks/filters.
Show unavailable references honestly; do not silently relink by title or displayed number.

Place exactly one Save links/Cancel group beside **Unsaved changes**, before long pickers;
use the existing sticky toolbar where needed. Capture identity and revision/edit version
before editing. Keep drafts on failure, restore persisted selections on Cancel, and clear
dirty state only after authoritative success. Never retry uncertain mutations blindly.

Goal-side **Link activities** opens inline editing in the drawer's Activities tab. Save/Cancel
returns to read-only Activities. Full Create/Edit retains metadata and links together; the
task-side **Link to goals** remains a separate focused dialog. Goal link-only payloads retain
the saved title required by the existing contract and the chosen task references, omitting
unrelated metadata. Task link-only edits use goal IDs and the existing task/plan identity/version.

`Pagination` is shared by Focus, Skill Tree, Supervision and Account. Defaults are 10 with
10/20/50 options; Account uses fixed `[sizes]="[5]"` / `[size]="5"` for **other** sessions and
hides the redundant size selector. Preserve named Previous/Next, page numbers, current page,
visible range, focus and mobile touch targets. Filter/sort before paging (server-side for
server-paged lists), reset after filter/size changes, clamp after mutations and preserve page
context through detail editing. Current Account session is separate from the paged collection.

## Accepted feature compositions

- **Weekly planning:** compact navigation/summary/day selector and task cards; preserve priority,
  mandatory/optional and status styling, descriptions, deliverables, linked goals and timers.
  Contextual plan actions contain edit/workload/delete. Capacity/remaining work are summarized
  without a duplicate standalone card. Plan notes collapse; daily deliverables stay with tasks.
  Import has Select file → Review & resolve → Confirm, one upload control, collapsible settings,
  visible conflicts and all original identity/promotion/workload safeguards.
- **Goals:** title/icon lead, type and period/deadline follow; Weekly/violet, Monthly/cyan,
  Research/gold and green task progress remain. Overview/Activities/**Relationships** tabs
  expose authoritative values; manual validation remains distinct from 100% derived progress.
- **Roadmap:** compact gamified path, independent Preparation Camp, completed/current/locked
  states and legend. Click a level to open Overview/Checkpoints directly. Management reveals
  existing guarded year/level/checkpoint actions and centered destructive icons. Immutable root,
  year and checkpoint identities drive edits; displayed numbering is presentation only. Future
  goal linking is available; validation/progression remain current-level-only. Completed
  structure, required-checkpoint rules, signed deletion and explicit post-completion activation
  remain protected. No reordering. Checkpoint evidence, derived progress and validation are distinct.
- **Inline year titles:** double-click, keyboard Enter/Space or touch edit control opens a
  prefilled input. Enter/Save validates and saves; Escape restores; explicit Cancel protects a
  dirty draft. Blur never saves/discards. Preserve stable year identity, captured revision,
  server errors, focus return and parent dismissal guards; no year-title tooltip.
- **Skill Tree:** shared named 0–4 Proficiency and separate task/goal/checkpoint readiness;
  prerequisites recommend, never lock. Overview/Activities/Evidence/History preserve manual
  assessments. Supported visual pickers and local ordering drafts save explicitly. Existing
  per-record ordering can partially succeed: retain the draft and require inspection; no blind
  compensation. Archived categories/skills are read-only; no restore endpoint is invented.
- **Supervision:** shared section tabs and compact statistics; routed meeting details retain
  Notes/Actions/Connections, before/after action phases, shared linking and timezone formatting.
  Preserve filters/pages on return, manual action/meeting states and archived history.
- **Achievements:** preserve collection gradient and locked/unlocked cards. All/Unlocked/Locked,
  newest unlocks first, shared dates and trustworthy bounded locked progress. Silent initial/
  historical reads do not announce unlocks; coalesced relevant successful actions refresh the
  shared collection. No polling/evaluation writes or new rewards.

## Focus and break presentation

`TimerDial` shares the foreground value/state with the global timer, with live announcements
off. Violet identifies Focus; cyan/coffee identifies breaks. The enlarged circle uses padded,
character-aware container sizing, including long/mobile durations. Active Pause/Resume/Stop
icon controls sit **below** it, with distinct Focus/break names, shared tooltips and 44px targets.
Discard stays secondary with confirmation and is unavailable during an attached active break.
Five/fifteen-minute break controls precede statistics; duration presets remain 15/25/50/Custom.

Center each break option's small coffee icon/title group above its duration (`--icon-sm`,
`--space-8`); compact status badges use the same icon size with `--space-4`. Preserve native
scrolling on short screens, readable labels, height-aware idle setup and shared task selection.

The parent Focus snapshot remains authoritative for task protection, identity, accumulated
duration and active reservation. Show suspended activity/duration while its embedded break is
foreground. Running timestamps survive absence/reload; navigation/inactivity never pauses.
New breaks complete naturally through guarded server reconciliation; legacy unmarked breaks
remain manual. Every break leaves Focus paused until explicit resume. Break/paused intervals
never enter research history, statistics or task time. Focus countdown targets do not auto-stop.

History preserves measured/effective/applied distinctions, shared readable durations, search,
application/source filters and shared paging. Review/correction dialogs preserve draft and
conflict inspection, explicit Save only/Save correction/Apply time and exactly-once application.

## Notifications and application states

One global floating top-right host owns generic and dedicated notices. Drawers do not turn it
into a local banner. A real modal temporarily owns the same top-layer host for inert/focus
compatibility; position it below the header and above fixed footer actions, returning it when
the modal closes. Preserve accessible dismissal, bounded scrolling, expiry and hover/focus pause.
Contextual validation/conflicts remain with their editors; avoid duplicate error/success paths.

Achievement notices carry icon/name/description and queue sequentially for observed locked-to-
unlocked transitions after successful operations. Historical loads/restores remain silent.
Break-completion notices use a persisted atomic claim across tabs/reloads: best-effort at most
once per claim; a lost response can suppress a notice. Neither notice changes domain progress.
Retain confirmed data with explicit error/recovery states; never invent a value for missing data.

## Account, Settings, Help and ongoing development

Account order is Profile → Connected Accounts → Security & Sessions. Focused name editors use
explicit Save changes, expected-original-value conflicts and draft protection. Email,
verification and ownership stay read-only. Session ordering/paging follows the shared contract;
revocation/sign-out confirmations preserve recent credentials and explicit retry. Do not infer
device/location information absent from the API. Google linking keeps its existing secure flow.
Separate Link Google account from its explanatory note with `--space-12`.

Settings retains its accepted layout and backup tools; there is no additional customization.
Journey setup visibility and direct access follow authoritative initialization eligibility.
Help uses literal case-insensitive section search, desktop navigation, a labelled mobile topic
selector, expandable content, deep links, no-results guidance and full-prompt copying.

**AI Agent Toolkit** is the shared name; ChatGPT, Claude and Gemini are examples. Capabilities
such as downloads/code execution depend on the agent; preserve JSON-copy alternatives and
manual confirmation. The complete four-prompt content audit and platform-independent working
boundaries are completed in the final closure refinement on 7 December 2026. Password changes and permanent account deletion
remain deferred to **Personal Settings & Customization**.

Both repositories' AGENTS.md require a Help & Guide impact assessment for every feature, fix
and UX change, with affected instructions/examples/prompts updated in the same cycle. Every
report states the impact and updates, or justifies no change. Do not present deferred behavior
as implemented. Use isolated synthetic data; public previews never access private research.

For accepted evidence, limitations and release boundaries see [final acceptance](FINAL-ACCEPTANCE.md)
and the backend [upgrade runbook](../../../phd-quest-backend/docs/feature-3.13/UPGRADE.md).

## Activity heatmaps and calendar navigation — Feature 3.14

Reuse `ActivityHeatmap` for yearly and compact rolling-range views: seven Sunday-first rows,
correct month labels, one roving keyboard stop with arrow/Home/End movement, shared dismissible
tooltips and native scrolling. Coarse-pointer cells have a 24px target. Every selectable day
has a complete accessible label and selection outline; Enter/Space and tap select it.

Use a fluid grid across available card width, consistent gaps and responsive minimum cell
sizes. Compact rolling widgets cap row height without leaving unused horizontal space;
narrow/coarse-pointer views scroll instead of shrinking targets. Keep metric selectors
secondary (small type, compact padding) and right-aligned in Activity and Dashboard;
the activity grid is the dominant element.
`pqTooltipHeading` optionally adds a muted date heading above a semibold selected-metric
value. Both lines use text nodes, never raw HTML, and retain the shared single-owner,
hover/focus, Escape, scroll and destruction lifecycle. Existing plain tooltips are unchanged.

Keep period controls compact, clearly named and independent for each visualization. Shared
selected-day state must not move another visualization's displayed period. Current-week
views remain tied to the authoritative application date. Label lifetime versus selected-year
statistics explicitly. Reuse shared `Pagination` with the server's five-item default and
bounded sizes; filters act on the server and reset pages. Aggregate totals never depend on pages.

Both year menus have exactly 41 options (authoritative current year −20 through +20),
independent of viewed year and historical coverage. Disable arrows at those bounds, including
calendar month rollover. Integrate the selected-date header, totals and paginated events below
the calendar in the same surface, separated by a subtle divider. Put definitions/coverage
details in Help & Guide; keep only concise unavailable/future indicators in the view and legend.

Heatmap intensity is presentation only: XP 0/1–5/6–15/16–30/31+, tasks 0/1/2/3–4/5+,
Focus minutes 0/1–15/16–30/31–60/61+. Round positive Focus minutes up for intensity only;
retain measured seconds in details. Always show the numeric legend with units. Distinguish
recorded zero, unavailable stripes, future dots and selection with pattern/border as well as
color. Null historical information must not become an invented zero. No motion or chart
library is needed. Private caches belong to the authenticated shell and must be invalidated
on research changes and discarded on authentication/workspace transitions.

## Resource references — Feature 3.15

Use compact solid cards with a category icon/color, a primary title, secondary
provider/category text, authoritative association counts and the shared action menu.
Use existing typography/spacing/theme tokens. External references are HTTP/HTTPS
anchors with target="_blank", rel="noopener noreferrer" and an explicit accessible
name; never fetch metadata or embed external content.

Reuse the fixed-header/footer modal and pq-drawer layouts. Resource details use
Overview, Linked tasks and Linked goals tabs; the latter request typed server pages.
Editor/category forms use shared validation and inline required markers. The shared
visual picker covers icon/color choices; default categories remain deletion-protected.
Ordering is a draft with visible Save order/Cancel controls, not automatic saving.

Task Resources is an independently collapsible disclosure, with no network read
until expanded. Goal Resources is a separate detail tab. Both reuse the same activity
section, resource editor and searchable selection dialog. Multi-resource choices use
checkboxes and persist across server pages/filters; explicit archived consent uses
the shared Switch. The goal picker supports an opt-in single radio choice for import
alias mapping; all existing multi-selection modes retain their behavior.

Resource lists follow their API default of five per page, overriding the general
ten-row default through existing Pagination inputs; the library offers 5/10/20/50.
Filter before requesting a page; never filter a mixed task/goal page client-side.
After deletion/unlinking, clamp invalid pages by authoritative totals.

Keep drafts on failures. Distinguish unlinking, archiving and permanent deletion.
Deletion requires fresh association-impact review and explicit confirmation. Multiple
resource links use idempotent per-resource commands; disclose partial success rather
than claiming a transaction across resources. Nested modals handle their own Escape;
drawer shortcuts must not swallow Escape from an inner dialog. Preserve keyboard
focus and native mobile modal behavior.

### Contextual actions and associated-entity navigation

Contextual action groups use `justify-content: flex-end`, including groups with
several actions; status/context text can use auto margin to stay left. This applies
to page actions, resource sections, goal/account actions, history and editing surfaces.
Keep intentional navigation (for example Skill views), filters and centered timer
controls separate. Modal footers remain fixed and right-aligned. Do not compensate
with a full-width primary button or add duplicate actions.

Associated resources, tasks and goals open internal details on double-click, with a
named title/button as the touch and keyboard alternative. Use scoped EntityNavigation
so current planning drafts go through the existing dismissal safeguard. Close the
previous shared drawer before changing routes; do not leave overlapping drawers.
Resource links route to Resources with its drawer open; task links reveal and focus
the exact week/day/card; goal links open Goals with its drawer. Only explicit external
anchors open resource URLs. They stop double-click propagation and use safe HTTP(S),
noopener/noreferrer and new tabs. Empty lists hide shared pagination.

### Single selection, import conflicts and error presentation

`pq-select` reuses shared Popover placement, arrow/Home/End keyboard handling,
Escape/light dismissal and focus return. A native backing field participates in
existing form validation; its visible trigger receives invalid/description attributes
and required feedback. Selection dispatches the normal field change event. Menus
use named menuitemradio options and themes/tokens, not browser-native dropdown styling.
Use checkbox lists for multiple associations and Switch for independent booleans.
Resource Other sorts last in selector projections only; never rewrite persisted order.

Import review is conflict-first across identity, goal period, workload and resources.
Expand orange bordered conflict disclosures automatically; name the affected entity,
show authoritative saved/imported values where available and put only applicable
resolution controls inside. A selected choice is a draft, never a validated success.
Review resolutions obtains a fresh backend preview. Display green validated sections
below only after successful validation of the current command, then enable Continue
to confirm. Retain the separate explicit confirmation/proof step. Matched categories
need no manual choice; resource reuse preserves saved metadata.

Present actionable business/field errors once in context. Do not also emit an error
toast for the same inline failure. Research failures never use email-action-link
wording. Local presentation must not suppress expired-session or workspace-permission
enforcement. Destructive confirmations name the entity, summarize link impact and
state what survives; use Cancel and the explicit destructive intent, such as Delete
resource. Distinguish permanent deletion, archival and unlinking.

Selector closure refinement: single-select menus opt into shared Popover trigger-width
matching, viewport-clamped placement and available-height scrolling. Observe both anchor
and panel on resize; recompute on nested scrolling and dismiss when the anchor leaves
the viewport. Generic action menus retain their existing width. Up/down ordering uses
the same chevron geometry, reversed. A category-in-use refusal is contextual toast
feedback and leaves the category list, order and edit state intact.

## Feature 4 — private social surfaces

Social navigation adds Friends and Competitions as independent pages; notification history
is reached from the existing header bell panel, not another sidebar entry. Preserve shell
dimensions, typography, collapse control, mobile drawer and profile menu. Use compact
three-value summaries, five-item server pagination, shared search/select/chips and accessible
View details actions alongside optional double-click. User/competition avatars and icons use
existing semantic colors; never imply permission to open private research from participation.

Use the existing native lateral drawer with fixed header/footer and independently scrolling
body. Competition sections are Overview, Leaderboard, Participants. Feature-local SocialDialog
centralizes that lifecycle and dirty-state protection; it is not a parallel overlay system.
Projected footer action groups use existing right-aligned spacing and destructive variants.
Forms capture their opening version; polling cannot replace a draft's optimistic version.
Rule-renewal consequences precede explicit confirmation. Separate invitation commands may
partially succeed: retain remaining selections and inspect authoritative state before retrying.

Show server rank, coverage, units and lifecycle flags. Zero and unavailable differ. Scheduled
rows have no competitive rank; target races have progress bars, challenges have scores only.
Pending materialization never declares winners. Final result recognition is conditional on
server finalization and permitted participant visibility, not client score comparisons.

Persistent recipient notifications are distinct from global floating toasts. The bell panel
and paginated history share readable timestamps, read states and revalidated contextual actions.
Poll once per30 seconds while visible, refresh on return/actions, queue behind an in-flight
read, dispose with private generation, and avoid refreshing unrelated lists for read-state
changes. Use global toasts for confirmed user commands; keep actionable failures in context.

Tooltip focus/handoff presentation runs in a microtask in the same frame. Native popover
focus restoration can occur during another show/hide operation; never synchronously open a
nested tooltip there. Existing owner/generation guards cancel pending presentation after
handoff, leave, Escape or destruction. The300ms pointer delay and viewport rules remain.

## Feature 4: silent refresh and social actions

Treat first/query loading separately from background transport refresh. Keep visible content and stable persisted row identities, preserve tabs/scroll/pagination/drafts and do not replace equal response state. Ignore display-only as-of clock changes when deciding whether content changed. Retain content on transient refresh failures; clear protected content on authoritative access revocation. Cancel superseded reads, reject responses from older mutation/account epochs, and dispose account-scoped listeners on logout. Keep scheduling separate from consumption so polling can later be replaced. No unchanged-refresh spinner or success toast.

Use one compact contextual action group above drawer tabs for invitation/management actions, driven by server permissions. Use Leave competition for personal departure and Cancel competition for creator cancellation. Direct non-destructive creation need not have a second confirmation screen; destructive actions and rule-change warnings keep explicit confirmation.

Comparative score bars use the leader as a reference and no completion percentage, with textual units, rank denominator, gap, ties/zero/unavailable states. Decorative bars are aria-hidden; authoritative numbers remain readable. Target-race progress stays distinct.

New competition victories reuse the global queued achievement-style trophy toast with an intent label, competition title, target/metric and View competition action. Persistent server claims prevent duplicate celebrations across tabs/reloads. Transient feedback never substitutes for the durable notification/result.

## Feature 4.2: managed security verification

Use the shared `pq-security-challenge` only for protected public operations: signup, recovery, verification resend and Google initiation. Keep normal password login usable independently of widget loading. Render the official managed widget explicitly, using current theme and flexible sizing; keep status, expiry and explicit retry messages accessible. Never store or copy challenge tokens to persistent storage, reset after a protected attempt, ignore stale callbacks and dispose widgets on theme/action changes or destruction. Fail closed on configuration/provider failures when required. Opening a Google popup must remain inside the original user gesture. No automatic mutation replay after a challenge/network failure.

### Ordered level content and historical revalidation

Expected outcomes and checkpoint definitions use local drafts inside the existing Overview and Checkpoints tabs. Checkpoint management is available directly: place a compact Add checkpoint action at the top right and edit/delete icons beside each card's disclosure header. The first management action starts the existing shared structural draft; a global edit-mode entry button is unnecessary. Editing opens and focuses the selected card. Keep controls outside the native summary so their clicks do not toggle it. Use native drag handles with compact, labelled Move up/Move down alternatives for keyboard and touch; commit the drag into the draft only on a valid same-level drop. Preserve card identity and disclosure state while reordering. On narrow screens, wrap the actions above the summary within the card border instead of squeezing its title. Disabled deletion uses a focusable shared-tooltip wrapper explaining that validation must be undone first. Save changes commits the ordered collection atomically; Cancel editing discards the draft. Failed or stale saves retain the draft. Validation and goal-link commands remain explicit and are unavailable inside structural drafts.

Deletion uses the server preview to expose blockers, then one clear confirmation when saving the draft. The confirmation names checkpoint removal and association impact; goals and tasks are preserved. Validated checkpoints must be invalidated first. New checkpoint IDs/history are created by the backend; clients cannot submit authoritative validation fields.

Historical completion and current validation requirements are distinct. A completed level needing review keeps its completion date and journey position, shows Needs revalidation, and offers Revalidate level only when all required checkpoints are validated. Use the existing gold badge tone for this condition. Optional checkpoints, metadata edits and reordering are non-gating. Removing pending work does not clear the sticky review condition.

# Feature 6 additions - notification delivery

Extend the existing bell, center, status chips, shared pagination and Settings cards; categories are Social, Readiness, Milestones and Reminders. Channel controls use the shared Switch, with explicit Save preferences/Cancel and a nearby dirty-state indicator. Browser permission/subscription actions remain separate from saving channel preferences. Capability failures remain readable and do not remove in-app history.

Readiness actions say Review readiness and recheck authoritative state; never imply automatic validation. Milestones reuse the trophy/achievement queue and introduce no rewards. Toasts use one global top-layer surface with fixed-header/footer clearance. Focus moving between children does not restart expiry; reparenting reconciles pointer/focus pause state, navigation clears transient feedback, and account teardown clears all private messages. The celebration queue is bounded; history remains the durable recovery surface. Desktop presentation uses private category summaries by default with optional concise entity names; push stays generic. Both use stable notification identities.

## Feature 6 acceptance corrections

Group notification header actions and keep a 16px gap below category chips. General Settings and Appearance precede collapsible notification preferences. Use only the shared disclosure indicator (no duplicate icon); compact Switch labels sit beside their own tracks, with three active channels in one row when space permits. Shared Select supports optional search; timezone options come from the server IANA catalogue. Shared TimeFields uses accessible hour/minute selects. Lead selectors use human-readable presets and preserve a saved custom value.

Scoped default restoration uses SocialConfirm: confirmation persists only that scope immediately, retains unrelated drafts with the new version, and never grants browser permissions/subscriptions. Celebration toasts precede ordinary success and queue readiness behind milestones; sound/confetti occur only for newly presented achievements, not previews or historical loads. Four procedural sound styles last about 1-2 seconds; default volume is 60%, playback is bounded/non-overlapping, failures are silent and reduced motion suppresses confetti. Desktop summaries omit entity names unless explicitly enabled.

Final notification refinements: after a committed research action, hold ordinary success out of the DOM until the existing scoped notification discovery settles. A celebration discards redundant success and retains readiness until the celebration ends or is dismissed. Without a celebration, release ordinary success immediately after discovery. Bound pending feedback and abandon it on discovery failure, timeout or account/navigation teardown; never retry a command to obtain feedback. Errors remain immediate. No extra polling or artificial success delay is required.

Browser permission controls use compact status/action rows. Desktop Allowed has no permission button; Default offers Allow, Denied explains browser settings, and unsupported capabilities show a reason. An explicit Desktop channel enable may synchronously request permission without saving the channel. Web Push offers Connect only when available/disconnected and Disconnect only when connected, verified against both this login session's enrolled device and the browser subscription. Status checks never request permission or enroll. Detailed-content preferences remain below these rows. Level up uses staccato electronic ascending notes; Triumph uses brass-like chord calls and resolution. Achievement and Gentle chime retain their original synthesis.

Reminder toasts reuse the global queue, expiry and accessible status surface with muted amber from gold/muted tokens, category/icon, authoritative title/context and an intent-specific link. Never add confetti. Celebrations preempt reminders; the server claim remains the cross-tab authority. Audio has bounded deduplication/rate suppression, authoritative quiet permission and celebration priority.

Shared SoundControls pairs a filling selector with a square 44px Play/Stop button of matching height, shared tooltips, distinct accessible names and native keyboard support. Volume/percentage share a row above a primary-purple slider. One audio owner prevents overlapping previews and cancels pending playback on Stop/mute. Reminder sound defaults to enabled/Soft bell/50% and resets only with reminder defaults. Explicit previews do not write history or use quiet scheduling. Accepted celebration voices remain unchanged.

Feature 6 release deferral: only In-app, Desktop and Email channels are visible. Remove all Push rows, statuses, permission actions and active-user explanations, while preserving stored push fields and dormant technical implementation. Status refresh must not probe subscriptions while deferred. Active Help/Privacy describe only released functionality; future Push activation instructions remain in technical documentation.

Saved channel opt-in and service availability are separate. Preserve switches and saved choices while delivery is paused; show one compact supporting status in the channel definition when the server explicitly reports `emailAvailable=false`. Authentication messages remain independent. Do not imply that saving preferences sends a message or overrides service budgets. Legacy servers without availability metadata retain the established presentation.

## Feature 7 refinements

- Searchable Select inputs own native Home/End text editing (including selection modifiers). Menu options retain Arrow/Home/End navigation when focus is on an option; Escape closes and restores trigger focus. Do not let a parent menu claim text-editing keys.
- Ordinary goal/task/weekly-plan forms and rescheduling/workload saves execute their guarded preview/confirm protocol internally. Standalone Validate goal and Reopen goal instead open a compact confirmation and wait for the explicit action button. Keep blockers, promotions, supplemental workload and consequential scope changes in visible decision state; preserve destructive and level-completion confirmations.
- Collapse is not discard: retained draft disclosures close without a confirmation, retain values and show Unsaved changes on the summary. Saving can still block collapse. Keep actual discard and destructive-navigation guards.
- A contextual failure/retry should have one accessible error surface. Do not broadcast an identical local Supervision error through the global notification bridge. Preserve drafts and intentional persistent errors elsewhere.
- Timer synchronization errors offer a read-only Retry. Legacy recovery has its own error state and explicit clear action; clearing it never clears synchronization errors or server timer state.
- Toast close controls use --control-touch (44px) on mobile/coarse pointers and 32px on desktop. Keep measured header/footer/context-action clearance and keyboard focus styles; change placement only after reproducing overlap.
- Default and compact empty-state supporting text use --text-caption. Preserve their distinct spacing/density and existing theme colors.
- EmptyState spans all columns when it is a direct grid child, retaining centered content and existing density/typography. Wrapping grid items still own their span (for example the resource library card).
- Planning dialogs keep errors and recovery actions in one contextual accessible surface; do not emit an identical global toast. Committed success uses concise intent-specific wording through the existing celebration/readiness feedback barrier, without technical history/XP explanations.

## Feature 7 planning interaction correction

Internal preview proofs are passed directly to the commit method and never stored in template review state. Ordinary goal/task/plan/reschedule saves and explicit Manage workload edits retain their form and submit-button loading. Only genuine blockers, supplementary workload adjustments, promotions, scope changes and destructive actions enter visible decision state. Validation and reopening open a compact named confirmation (question, Cancel, explicit action), with no request on opening. Preserve proof/version safeguards and never retry uncertain writes. This supersedes earlier Feature 7 automatic standalone validation instructions.

# Weekly import identity resolution (Feature 8)

Keep goal actions separate from searchable existing-goal choices; show the latter
only for Reuse existing goal. Place the goal/task editor after the plan review.
Keep local IDs inline in muted text, use horizontal native checkbox labels and
count effective links, deduplicated by resolved identity. Preview cards render
goal names as non-navigating text until saved. Weekly summaries and daily cards
share the draft projection and retain saved additive links; pending edits are
clearly marked as needing authoritative review.

Keep the existing Select file → Review & resolve → Confirm stages. Within the
review, use shared bordered disclosures, a searchable Select for create/reuse/skip
identity choices and checkboxes for multiple task contributions. Display goal title,
scope/period and status in reuse options; duplicate titles require an explicit
choice. Keep task/reference warnings visible and distinguish omitted associations
from blocking conflicts. A compact summary counts new/reused/skipped goals, tasks,
associations and warnings. Editing invalidates the proof until Review resolutions;
never silently replace saved metadata or remove existing links. No extra modal or
routine confirmation is added. Native checkbox/select keyboard behavior, theme
tokens and the existing fixed modal footer remain authoritative.

# Dedicated management groups and decorative choices

## Personal challenge patterns (Feature 10.1)

Use distinct muted Bronze, Silver and Gold medal colors with readable tier labels;
place metric icons beside measured counters. Snowflakes identify earned Freezes
or the reward on completion. Align icons/text with inline-flex and spacing tokens.
Simple manual challenges show
completion state without a numeric progress bar. Measurable manual challenges use
the user's required unit, shared numeric inputs and a compact progress editor.
Keep the challenge widget within the Dashboard grid alongside goals, after summary
cards. Upcoming countdowns refer to the start date, with the full date range retained.

Neutral icon buttons use readable text color and transparent resting backgrounds;
hover, borders and focus retain theme-aware tokens. Do not layer low-contrast muted
colors over browser button backgrounds. Destructive actions retain their danger style.
Challenge milestones reuse the existing celebration queue, preferences and reduced
motion support. Suppress ordinary success while a celebration communicates completion.
Inline Preparation Camp details omit the entire duplicate modal header; standalone
details retain their close controls.

Use motivational metric icons and muted Personal/Bronze/Silver/Gold top accents,
not a duplicate goal-card layout. Pair a large numeric counter with its unit,
shared Progress, compact status/date information and optional personal reward.
History is read-only. Dashboard uses a compact linked progress list without polling.
Reuse shared pagination, menu actions and native fixed-footer modals. A unified
template/custom form shows a live server-policy-derived tier, reward on completion
and next threshold. Mandatory start/deadline fields use date controls and explicit
timezone. Locked fields remain readable. Contextual errors preserve drafts and
block stale/uncertain resubmission. Never show a fabricated reward balance/claim.
Support both themes, responsive single-column fields and native keyboard focus.

Phase 10.2: Rewards uses a real available balance and compact paginated acquisition/
consumption rows. The header snowflake links directly to Rewards beside the streak.
Protected Activity dates use an accent snowflake, a legend and explicit accessible
status; keep their research counts unchanged. Manual Metric/Tracking mode share one
row, with measurable Target/Unit on the next; stack pairs on mobile. Use the shared
`pq-modal-form` frame so only the body scrolls and footer actions stay reachable.
Known overlap/validation rejection can recover after relevant edits; stale or uncertain
mutations remain blocked. Keep the single completion celebration, including earned
Freezes, instead of introducing another reward toast.

## Adventure map (Feature 9.2)

The main Roadmap toolbar places a compact labelled Roadmap view select beside
Manage roadmap, wrapping naturally on mobile. Fantasy Game is the backward-compatible
default; Anime Adventure uses detailed backgrounds; Normal uses flat semantic cards.
Theme is independent. The illustrated modes share one map component and layout;
Normal restores the historical pre-Feature-9 Camp row, year cards, connected staggered
level nodes and status styling from commit `27eeae1`, using the current data,
level details and actions. Persist appearance through the existing authenticated workspace
preferences store. Save once on explicit selection, disable while saving and retain
contextual errors with an explicit reload action after stale/uncertain failures.
Do not couple appearance saves to reminder or notification configuration versions.

Desktop rows alternate direction, including marker positions within each island.
Mirror visual coordinates only; level arrays, accessible DOM order and identities
retain logical progression. One-column mobile stays top-to-bottom. Side gutters
follow row direction so transitions do not traverse back across the map. Mirror
destination artwork on reversed rows while keeping HTML text readable and using
the corresponding painted-trail anchor. Fantasy night art uses a navy CSS overlay;
Defense uses style-specific icy/green foundation artwork with a tight contact shadow.

Optional level dates belong in the existing Overview editor and Save/Cancel draft.
The independent Defense target editor lives in Manage roadmap. Use a compact
date/ghost Clear date row, a trailing Cancel then Save changes action row when dirty,
and standard 24px separation from Preparation Camp. Use readable dates; an amber
clock supplements an overdue incomplete level without
replacing its progression ring. Tooltips include the due date. The permanent Defense
date sits below its sign with keyboard-accessible remaining-time information; Normal
shows equivalent information without artwork. Dates never imply completion.

Level deadline and PhD Defense reminder categories reuse compact timing/channel
controls, with at most three lead times. Defaults are 7 days/24 hours and 30 days/7 days
respectively. External channels remain off until explicit opt-in. Existing quiet-hour,
timezone, disabled Web Push and contextual error patterns remain shared.

Use local alpha-preserving island artwork at its natural 3:2 aspect ratio. Camp
and the four stable research styles share terrain, lighting and perspective;
year pickers and management summaries reuse the same assets. Responsive size
variants scale proportionally. Additional level rows use clipped painted terrain
terraces rather than stretching the architecture or shrinking touch targets.
Semantic level buttons remain at least 48px and follow progression in DOM order.
Connecting SVG trails are decorative, including cross-year connections; empty
years do not create artificial levels. Preserve long titles with wrapping and
reserve heading space. Keep the sky/background static and honor reduced motion.

Render one subtle dashed trail per connection, with smooth organic cubic curves
through outer corridors. Use a 2px warm muted stroke in dark mode and muted violet
in light mode, without a backing stroke or glow. The final connector joins the
summit's painted climbing trail. Backgrounds remain subordinate: simplified layered
mountains, soft clouds and atmospheric gradients; light mode includes sunlight.

Use layered painted landscape backgrounds with theme-specific atmospheric colors,
clouds and receding mountain ranges. Decorative year signs reuse a local SVG frame;
keep dynamic year/title text in semantic HTML. Anchor Camp and Temple signs to the
right of their landmark, and Watchtower, Observatory and Fortress signs to the left.
Grow long signs upwards, reserving space above the art rather than covering marker
targets. Maintain the landmark silhouette; do not place a full-width header above it.

The final PhD Defense destination is a grounded illustrated mountain with a golden
flag and live text on its wooden sign. Include it after all years in responsive
placement, connected by a decorative trail. It is not a year, level, button or
completion indicator; never infer a defense completion state from research progress.

The reusable marker presents completed/current/locked state and a separate
revalidation indication. Deadline presentation (`none`, `upcoming`, `overdue`)
is independent, with a calendar indicator as well as color. These variants do
not calculate dates or schedule reminders. Use descriptive accessible labels,
status descriptions, keyboard focus and the shared tooltip. Tooltip copy is
“Level N: title. Status”, adding a deadline only when available; omit “Open”. Never disable access
to a locked level's details merely because its validation is locked.

Checkpoint Add belongs at the upper right, before progress. Evidence Save is a
separate action and supports clearing a note without toggling validation. Do not
repeat a Not validated label below a card whose header already shows it. Validate
and Undo validation use the existing compact confirmation pattern; preserve
historical consequences, revision binding, contextual failures and one submission.

Roadmap Overview contains metadata, description and expected outcomes; Checkpoints
contains checkpoint progress, cards and its empty state. Keep inactive tab panels
explicitly `display: none` when `[hidden]` is set, including when layout utility
classes declare `display: grid` or `flex`. Retain their DOM to preserve drafts and
validation. Completion actions remain accessible outside the tab panels.

Use a compact native confirmation dialog for level completion/revalidation, with
an action-specific title, the level name, Cancel and an explicit action. Opening
the dialog performs no mutation. Bind confirmation to the opened revision,
disable duplicate submissions and show failures contextually. A stale or uncertain
result requires cancellation and inspection before another attempt; never retry
automatically. Do not require a preliminary confirmation checkbox. Level
descriptions are optional, with the existing text limit retained. Prefer
"Validated checkpoints" and concise status labels over repeated rule explanations.

Keep progression separate from structural management. Management pages use
bordered native year disclosures, compact inline level disclosures and the
existing Overview/Checkpoints editors. Save/Cancel belongs to the active level;
structural commands are atomic, with accessible named Move up/down actions.
Buttons inside summaries prevent the disclosure's default toggle. Preserve
visible focus, unsaved drafts and contextual errors; destructive actions retain
their guarded confirmation. Use spacing and surface tokens in both themes.

Decorative style selection uses a responsive 2×2 native radio group: preview,
readable name, selected border/check and visible keyboard focus. Illustrations
are decorative (`aria-hidden`), never the sole accessible label. Style choices
may repeat and must not imply progression or research themes. Current SVGs are
temporary previews for the later island artwork library.

## Competition rewards and accounting (Phase 10.3)

Use a strong available-inventory number with a compact secondary label. Ledger rows use
success/earned, accent/used and warning/forfeited or deducted tokens, always paired with
plain labels and units. Pending obligations are separate from actual charges. Snowflakes
represent inventory; XP uses its own unit. Four mobile progress indicators use equal grid
columns, touch-height controls and single-line icon/value content; detailed values remain
in accessible popovers. Never communicate financial consequences by color alone.

Classic and High Stakes share the established editor/drawer, bounded participant pagination
and concise result rows. Put meaningful risk and explicit consent before joining; routine
technical rules belong in Help. Preserve contextual errors, duplicate-submit guards and
existing victory priority. Authoritative mutation snapshots and coalesced scoped accounting
invalidation refresh header/Rewards; do not introduce a separate polling timer.

## Final competition presentation (Phase 10.4)

Place mode first, then compact Information, Competition rules, Ranking rewards and Invitations
sections. Ranking reward inputs use three equal desktop columns, one column on mobile,
with shared medal/snowflake icons and explicit place labels. Do not encode allocations in
punctuation separators. Creation closes the form without opening another surface. Count
the creator as a participant, never an invited friend.

Group each penalty into one ledger entry with visible paid/pending totals. An aria-expanded
button reveals payments with genuine five-row pagination and contextual loading/error
feedback; preserve accounting records. Use current competition names with saved/unavailable
fallbacks. Keep essential consent, risks and validation visible; put detailed accounting
mechanics in Help. Apply the permanent copy principles in AGENTS.md to future interfaces.

## Feature 11.1/11.2 Research Preferences

Compact Settings card retains its existing position. Numeric weekly hours, native mode/rest selectors, current/upcoming summary and inline status/errors share existing form tokens. Save schedules streak changes for Sunday; cancel targets only the pending revision. Header streak labels use days/weeks; weekly progress and remaining daily rest allowance appear in the existing popover. Activity uses a coffee icon for rest and snowflake for Freeze protection, with accessible status text; actual activity colors and heatmap values remain unchanged.

### Feature 11 acceptance corrections

Separate capacity from streak settings. Active and neutral Upcoming cards distinguish effective state from the editable draft. Reuse Focus segmented radio controls, coffee icons, compact token spacing, Discard/Save actions and contextual retry. Disable unchanged saves; success feedback uses shared toasts only. Streak popovers share a flame/count hero, secondary longest value, required-day indicators, remaining/used coffee cups and secondary date/timezone. No moon substitution or global theme changes. F11-D5 (overly bright light theme) remains deferred to a general UX review.

### Phase 11.3 final streak integration

Research Preferences places Edit streak preferences after24px and right-aligns Discard/Save with Save last. Streak history uses existing tabs and paginated compact segment rows; units remain mode-specific and the current segment is distinct. Calendar cells keep their actual daily icon/background and add a subtle weekly edge/status; protected-week snowflakes supplement rather than replace actual flames. Mode-aware Dashboard snapshots reuse flame/coffee/qualification indicators without changing the heatmap. All states have text/accessible labels, token spacing, responsive wrapping and theme tokens. F11-D5 remains deferred.

### Feature 13 — workload analysis

F13-D1–D8: estimates use --workload-estimate and forecasts --workload-forecast, preserving distinct purple contrast in both themes; actual time uses --workload-actual. Progress supports an inherited --progress-color override without changing other tones. Group overload/recommendations in shared InlineMessage: themed amber fill/border, decorative warning icon and contextual note role, never the toast-publishing Notification bridge. Remove redundant week captions.

Use Estimation deviation for signed differences. Activity uses shared Select, a duration Y-axis, subtle gridlines and month/day week-start labels. Show range years and transition years; thin dense labels while preserving every grouped bar, tooltip and accessible table. Formula definitions use plain HTML fractions and a full accessible mathematical label; keep dynamic substitution in minutes. Workload tooltips opt into pqTooltipAtPointer; keyboard anchors and viewport clamping remain accessible, touch opens after completed tap and scrolling/outside tap/Escape dismiss. Default tooltips retain existing placement. No mathematical or chart dependency.

Reuse WorkloadOverview for Weekly Plan, import projections and the existing Dashboard workload widget. Use token spacing, wrapping value grids, muted purple estimates/forecasts, --workload-actual blue comparisons and amber overload text. Shared Progress bars clamp visual fill while adjacent percentage labels can exceed 100%; zero capacity shows durations without invalid percentages. Keep forecasts below estimates and zero forecasts visible. Null personalized values remove their complete related containers silently; errors retain ordinary statistics and offer contextual retry.

Activity uses grouped weekly bars with full text labels, keyboard-accessible detail rows/table, theme-aware colors and card-local overflow on mobile. Filters affect chart rows only; paired estimation analysis stays distinct from ordinary workload totals. Recommendations remain in Weekly Plan/import; Dashboard stays compact. No statistical toasts, near-capacity warning, balanced-success banner or extra widgets. Import summaries use reviewed server projections and disappear while resolution drafts await re-review; editing must not trigger analysis per keystroke.

## Weekly review (Feature 14)

Use an outlined Start/Continue/View review action immediately before the saved week's menu, with no external review badge. Review is a full-width nested Weekly Plan page: breadcrumb and week-preserving return, internal lifecycle badge, compact left summary/rating and right reflections/actions; stack below 800px. Optional rating uses native keyboard-accessible radios and a clear action. Completed content is read-only until Edit reflection. Reuse themed cards, typography, contextual errors and explicit busy states; preserve drafts and require reload after uncertain writes. No celebration or reward feedback for review completion.

### Feature 14 final UI corrections

The review entry reuses `button create-outline` from Quick create, including shared theme/hover/focus tokens, with a clipboard icon and no dropdown or review badge. The review breadcrumb contains an arrow-left Back to weekly plan link above the heading. Weekly summary uses the shared compact `pq-stat` metric cards in a responsive two-column grid: task/check success, XP/sparkles gold, goal/target primary, estimate/clock primary, actual/timer accent and active-day/calendar success. Reflections start at two rows/64px, remain vertically resizable and use 16px spacing. Success uses one confirmed-write toast: Weekly review draft saved / Weekly review completed / Weekly review updated. Cancellation is silent and errors remain contextual. Mobile sidebar behavior is deferred to Feature 20.
