# Incremental Design System — Reviews 01–03

Adopt these foundations when reviewing each screen. Existing domain components, routes,
facades and data contracts stay in their current feature folders. Review 01 establishes the
application shell and shared foundations; Review 02 applies compact overview patterns to the
dashboard. Review 03 applies planning, modal and activity-selection patterns to weekly planning
and its shared goal interfaces. Other feature screens remain subject to their individual reviews.

## Foundations

`src/styles.scss` imports `styles/_tokens.scss`, `_controls.scss` and `_overlays.scss`.
Existing semantic surface/color tokens and the Inter/Space Grotesk heading hierarchy remain
the foundation. Dark and light modes use the existing ThemeService and persistence key.

| Standard   | Tokens / nominal values                                                                                                     |
| ---------- | --------------------------------------------------------------------------------------------------------------------------- |
| Spacing    | `--space-4`, `8`, `12`, `16`, `24`, `32`: 4–32px                                                                            |
| Typography | `--text-caption`, `--text-body`, `--text-emphasis`: 12 / 14 / 16px at default text size; rem units respect text preferences |
| Controls   | `--control-sm`, `--control-md`, `--control-touch`: 32 / 40 / 44px minimums                                                  |
| Radius     | `--radius-6`, `8`, `12`, `16`, `pill`                                                                                       |
| Icons      | `--icon-sm`, `--icon-md`, `--icon-lg`: 16 / 20 / 24px                                                                       |
| Feedback   | Existing `--success`, `--warning`; new `--error`, `--error-soft`, `--destructive`, `--button-destructive`                   |
| Motion     | `--motion-fast`: 160ms; existing global reduced-motion overrides remain active                                              |

Warning and destructive/error feedback have distinct roles. `--color-warning` aliases the
existing `--warning` token for compatibility until its owning feature is reviewed. New code
uses the canonical names. Solid destructive buttons use white text on the destructive fill;
destructive menu actions use the theme-aware destructive text/soft background.

## Controls

Reuse `.button` with `.primary`, `.secondary`, `.outline`, `.ghost` or `.destructive`.
The existing `.create-outline` class remains an alias for outline styling. Default controls
use 40px minimum height; `.small` uses 32px and `.touch` uses 44px. Coarse pointers and mobile
receive 44px minimum targets. Minimums permit content to grow with text scaling.

Hover/active states, shared visible keyboard focus, disabled opacity and busy feedback are
consistent. Pair `aria-busy="true"` with the actual native `disabled` property while a command
is pending; CSS does not prevent submissions. An aria-disabled navigation link also needs
appropriate activation prevention in its owning component. Do not disable the theme switch
or unrelated navigation during a feature mutation.

Thin theme-aware scrollbars continue to cover nested application surfaces; native scrolling
and the existing forced-colors exception are preserved. Do not hide scrollbars to conceal overflow.

## Contextual overlays

Reuse the standalone `Popover` directive (`pqPopover`, exported as `pqPopover`) on a native
popover with `.pq-popover`. Use `pqPopoverKind="menu"` and `.pq-menu` for dropdowns; use
`.pq-menu-item` with native buttons/links and `role="menuitem"`. Separators use
`.pq-menu-separator`; destructive actions add `.destructive`.

The default width is 280px at normal text size, bounded by the viewport. Shared placement
aligns to the trigger, flips above where possible, clamps to an 8px viewport gutter and
responds to panel resizing and scrolling. Panels scroll inside shorter viewports.

Call `toggle(trigger)` / `show(trigger)` and bind the trigger's expanded state to `isOpen()`.
Menus focus their first enabled item immediately. Arrow keys, Home and End navigate menu
items; Escape closes and returns focus. Native outside-click dismissal remains active.
Tab can leave a contextual popover; it closes without trapping or stealing external focus.
These are nonmodal overlays, not replacements for native modal dialogs.

Statistics, account controls, Quick create and the existing row action menu use this shared
behavior. The row action menu preserves its existing inputs and chosen-action output.

`pqTooltip="Label"` supplies a descriptive, noninteractive tooltip on hover or focus, links
it with `aria-describedby`, supports Escape, and permits hovering its content. Use it for
collapsed navigation and icon-only controls, while retaining an explicit accessible name.
Never place interactive controls or essential instructions inside a tooltip.

Tooltips share one pending/visible owner application-wide. Initial pointer entry waits 300ms;
focus and handoff from another visible tooltip are immediate. Leaving cancels pending opens;
a 120ms bridge permits entering tooltip content. Independent open/close timers and owner
checks prevent delayed callbacks from reopening stale tooltips. Escape, click, double-click,
focus leaving the trigger, window blur, resize and destruction dismiss them without stealing
focus. Pointer leave relinquishes focus ownership too: a mouse-focused button must not pin
its hover tooltip. The 120ms bridge still permits hovering tooltip content. Dismissal clears
all interaction ownership, cancels both timers and removes listeners, so stale focus flags
cannot reopen it. Keyboard focus still opens a tooltip, and its accessible control name is
independent of that tooltip.

Any outside/ancestor scrolling dismisses visible and pending tooltips, including focused ones;
keyboard focus stays on its control. Scrolling within tooltip content itself preserves it.
Inline editors explicitly call the shared tooltip's `hide()` before replacing their trigger
with an input; directive destruction also removes its panel and ownership. Do not rely only
on DOM replacement or leave a feature-specific tooltip outside this shared lifecycle.

Compact controls retain side placement where space allows. Tall targets prefer above/below
placement to keep adjacent hover targets clear. Placement and tooltip dimensions respect an
8px viewport gutter. Only the tooltip's own `aria-describedby` ID is removed on dismissal;
other descriptions remain intact. Charts must also expose essential values independently,
such as the workload chart's keyboard-accessible daily values table.

## Shell conventions

- Navigation data defines Workspace, Research and Progress groups, with Settings/Help in
  a bottom utility section. Desktop collapse sits at the top of the sidebar/main boundary;
  short viewports scroll the navigation region without moving or clipping that control.
- Sidebar item type matches the `production` branch: 12px nominal, weight 500, expressed as
  0.75rem to preserve text scaling. Compact density affects spacing, without changing groups,
  active-state styling or the border-centered collapse control.
- Branding stays exclusively in the global header. The existing asset is reused; the mobile
  header uses its compact mark. Theme changes retain the existing brand identity.
- Header control/statistic values remain reactive. Statistics use backend-supplied values;
  formatting a local calendar date must not shift it into a different timezone.
- Mobile keeps primary controls and statistics in two rows and hides redundant breadcrumbs.
  An active timer receives another row when necessary. Tablet header composition can also
  wrap; every action remains accessible. The drawer has a top close control, inert background,
  trapped navigation focus, Escape/backdrop dismissal and focus return to its trigger.
- Existing shell breakpoints at 760px (drawer) and 1100px (compact desktop) remain recognizable.
  The tablet header composes at 1000px; compact controls and timer wrapping have local thresholds.
  Do not force specialized feature layouts into these shell breakpoints.

Native dialogs, feature forms, cards and state patterns will be consolidated only through
their approved screen reviews. No UI library, dependency or architectural replacement is introduced.

## Compact density and height-aware layouts

- The desktop header targets 56–64px at normal text size: 56px minimum, 8px vertical padding,
  existing 40px controls and shell-scoped branding (32px mark, nominal 18px wordmark, 1.2 line
  height). The shared brand defaults used by public/authentication screens remain unchanged.
  Minimum heights let larger text and active-timer/tablet/mobile rows grow without clipping.
- On fine-pointer desktops at most 760px high, compact navigation uses 8px sidebar padding,
  4px group spacing, no inter-item gap and 4px item vertical padding. Items retain their
  40px minimum; captions/body text remain 12/14px. Density reduces whitespace, not type size.
- Expanded sidebars use 13rem (208px at default text size) through 1366px desktop width,
  otherwise 14rem. Rem sizing supports larger text; labels may wrap when scaling requires it.
- Desktop collapse/expand uses a 26px circular face inside a transparent 44px interaction
  target. Position it absolutely in the sidebar, 4px below the global header, centered on the
  boundary with `translateX(50%)`. A half-pixel right offset centers it on the 1px border's
  stroke. Left/right chevrons indicate collapse/expand; retain the native button, explicit
  accessible name, `aria-expanded`, `aria-controls`, visible focus and shared tooltip.
- The desktop sidebar allows visible overflow for the boundary control; only its inner
  navigation region scrolls. No bottom control/footer row is reserved. Mobile hides this
  desktop control and retains the existing top close button and drawer overflow behavior.
- Keep navigation in the existing flex scroll region with `min-height: 0` and `overflow-y: auto`.
  The boundary control stays outside that scroll region. All items should fit the requested
  laptop sizes at 100% zoom, while very short windows and 200% text retain native scrolling.
  Never force a fixed height or hide overflow to satisfy a density screenshot.
- Chrome's previous WebKit rule explicitly selected a 10px scrollbar after overriding the
  standard `thin` setting. Chrome/Safari now use the token `--scrollbar-size` (8px, with a
  2px transparent thumb inset); Firefox retains standard `thin`. The rules apply to actual
  nested scroll containers, including `main` and `.sidebar-scroll`, rather than only the body.
  Coarse pointers use 12px/native auto; forced-colors mode keeps platform scrollbars. OS
  overlay visibility still follows browser/platform settings. Preserve wheel, keyboard and
  drag scrolling, themed hover feedback and accessible focus.

## Review 02 — overview widgets and formatting

- Existing `Card`, `SectionHeading`, `Stat`, `Badge`, `Ring` and `EmptyState` accept an opt-in
  `density="compact"`; their default presentation stays unchanged for unreviewed screens.
  Compact cards use 16px padding/12px radius, widget headings use 16px type and 12px captions,
  metric values use 26px type, badges use readable 12px captions, and compact rings are 96px.
  `Stat` projects optional supporting progress/navigation without a new metric subsystem.
- Compose widgets in a two-column grid with 16px gaps and `align-items: start`. Avoid fixed
  card heights or stretching content to fill neighboring cards. At 620px or less of available
  content width, use one widget column; mobile also uses a single column. Summary metrics
  use three desktop columns and stack on small phones. The shell remains responsible for
  navigation and global XP/streak/player-level presentation.
- Use existing semantic scope colors: weekly primary/violet, monthly accent/cyan, research
  gold. Task progress and manual validation stay separately labeled. Manual goals have no
  invented percentages. Journey progress and current-level checkpoint progress have
  distinct labels and accessible progress indicators.
- Use `shared/formatting/research-format.ts` for explicit English (`en-GB`) number, calendar-date
  and timestamp presentation. Calendar dates are formatted as supplied using UTC only to
  prevent date shifting; event instants use the server-supplied workspace timezone. Hours
  round to one decimal for display. Never hardcode an assumed timezone offset or baseline.
- Paired workload bars share a scale based on the maximum of **both** planned and recorded
  values. Zero stays zero; no minimum bar fabricates work. Provide a legend, readable day
  labels, a today marker based on the workspace date and a keyboard-accessible values table.
  Skill distribution uses authoritative active counts: levels 1–3 in development, level 4
  advanced, with the remaining active skills not started; archived exclusions stay server-owned.
- Initial loading/error states replace missing content; refreshing keeps confirmed content
  available with busy feedback. Errors continue through the central toast host, with an
  inline retry/state where needed. Optional reference failures must not erase history.

## Modal and planning conventions — Review 03

- Opt in to `.pq-modal`, with `.pq-modal-header`, one `.pq-modal-body` and
  `.pq-modal-footer`. A form wrapper uses `.pq-modal-form`. Header and footer never scroll;
  the body owns overflow with `min-height: 0`. Set `--modal-width` when needed. Use a native
  named dialog, a top-right X with an accessible close name, and right-aligned wrapping
  Cancel/Review/Confirm actions. Keep the existing busy, Escape, focus-return and unsaved-change
  protections. Essential confirmation actions belong in the fixed footer, not deep in the body.
- `.compact-form` and `.form-grid` provide consistent inputs and two-column layouts that
  become one column on small screens. Preserve labels, validation constraints, duration shortcuts,
  suggested/custom XP behavior and protected historical values. Workload lists share the
  modal body scroll; do not add a second scrolling pane merely to limit form length.
- Weekly planning has a single week/date/previous/next/Today toolbar and a compact summary
  for completion, planned/recorded workload and earned XP. Capacity/remaining allocation
  share one secondary line; potential XP and planning explanations can be disclosed there.
  Completed-task counts and completion percentage remain green. Empty days show no fabricated
  completion. Use actual saved statuses for every day indicator. Task card compactness is
  opt-in; preserve priority/mandatory tags, status/menu alignment and execution controls.
- Import stages are Select file, Review & resolve, Confirm. Use one native file selector,
  a compact reviewed summary, and disclosures for merge settings, identity decisions,
  workload and daily previews. Conflicts remain visible outside disclosures. Any adjustment
  invalidates confirmation until backend review succeeds again. Confirmation remains explicit.
- Edit goal retains all metadata and task management. Link activities is a separate focused
  interface with read-only goal context (now inline in the Activities tab; see Review 04). Both use
  `TaskLinksPicker`: eligible weeks, date groups, search, status/duration, total selected count,
  All/Selected filtering and optional review/removal of selections across weeks. Filtering
  never clears links. Existing out-of-period links stay preserved and removable; new selections
  respect the current scope/period. Server promotion, rescheduling and validation rules remain
  authoritative. Other existing consumers can omit the optional period restriction.
- Link-only requests send the saved title (required by the current DTO) and selected task
  references with the existing goal version and planning preview/confirm digest. Other metadata
  is omitted, including API-normalized null fields. Metadata editing preserves links unless
  explicitly changed; stale versions require inspection/review. Manual validation is separate.

These patterns do not introduce tracking or change domain calculations. Apply the modal frame
incrementally to later reviews; unreviewed dialogs retain their existing behavior.

## Shared disclosure and Switch conventions — Review 03 refinements

Use native `<details pqDisclosure>` with one `<summary>` and `.pq-disclosure-body` for
optional modal sections. The shared directive supplies `.pq-disclosure`; styles provide a
bordered surface, consistent padding, readable title and far-right chevron. The whole summary
is the native clickable/focusable control, with Enter/Space and native expanded semantics.
Keep controls mounted inside the details; do not use conditional rendering to hide its body.
Collapsing must preserve draft values, selected references and validation. Invalid events
open affected sections before the validation controller focuses the field. An attempted invalid
section retains a visible “Check fields” marker until corrected. Server conflicts and unresolved
identity/promotion messages stay outside collapsible content as well as near their controls.
Counts belong in the summary when useful, such as contributing goals or selected activities.

`<pq-switch label="Optional task" [checked]="value" [disabled]="busy" (changed)="updateDraft($event)" />`
is the shared binary control. It uses a native `type="button"` with `role="switch"`, a stable
accessible label, `aria-checked`, visible keyboard focus, Space/Enter activation, disabled
behavior, a neutral inactive track, violet active track and sliding thumb. It supports both
themes, reduced motion and forced colors. Its boolean output changes draft state only;
existing validation and explicit review/save/confirmation still apply. Native fieldset
disabling continues to work. The separate approved sun/moon theme switch retains its design.

| Use                                                                                     | Control                  |
| --------------------------------------------------------------------------------------- | ------------------------ |
| Independent binary option/settings, such as Optional task or applying imported metadata | `pq-switch`              |
| Selecting several contributing goals or linked activities                               | Native checkboxes        |
| Explicit destructive acknowledgement/consent, such as confirming deletion               | Required native checkbox |

Apply this distinction in subsequent reviews. Do not convert multi-selection or required
acknowledgements into switches. Current reviewed forms use Switch for Optional task and
“Also apply the imported title and notes”; toggling either does not save automatically.

Task date/duration inputs share the compact control height. Compact duration controls retain
visible Hours/Minutes labels immediately above their inputs. Date helper text
stays directly below and is associated with its input. Other duration-control consumers keep
their default layout. Control heights grow with enlarged text rather than clipping it at the
nominal pixel height. The import drop area restores the dashed upload surface using a single
native file input across the entire area; review labels distinguish the first review from
subsequent attempts without changing the three-stage workflow.

The centralized toast host uses one floating top-right popover, including while drawers are open.
A real native modal temporarily owns that same popover to keep dismissal within its focus scope;
it remains fixed in the top layer and never consumes drawer content space. Position it below
the active drawer/modal header and bound its scroll area above fixed footer actions so X and
confirmation controls stay usable. Closing a modal returns the host to its application parent.
Queuing, expiry/pause, live announcements and error dismissal stay centralized in `ToastService`.
Features must not create local hosts or add a second success handler.

## Goals and lateral drawers — Review 04

- Use the existing planning editor's named native dialog as one persistent goal drawer for
  View/Edit/Create. Desktop drawers are nonmodal, right aligned below the measured global
  header; mobile drawers are modal and fill the available width. Expanded desktop width stops
  at the current sidebar boundary. Follow the Skill Tree interaction pattern: independent body
  scrolling, fixed header and form footer, named X, Escape, focus return and responsive sizing.
  Do not add a second editor or another research data service.
- View/Edit keep the selected goal, parent page, active tab and view scroll context. Width and
  disclosure changes retain mounted form controls. Cancel returns an existing goal to View;
  X/Escape closes the drawer. Dirty cancellation, closing and switching goals require explicit
  discard confirmation. Busy operations cannot be discarded. Quick create and Weekly plan
  use the same entry points. Mobile changes modality without resetting the draft.
- Goal view uses keyboard-operable Overview/Activities/Relationships tabs (arrows, Home/End).
  Activities use authoritative task DTOs, stable composite identities, week/day grouping and
  All/Completed/Pending chips. Relationships show only existing plan/level metadata and current
  roadmap checkpoint links. Unavailable references stay explicit and do not clear associations.
- Use single-selection `aria-pressed` chips for status filters; retain existing goal type tabs
  and accessible icon/placeholder search. Center chips with the search control and wrap at small
  widths. Card titles lead beside the goal icon; the type badge and period/deadline form a
  secondary row below. Scope labels are Weekly/violet, Monthly/cyan and Research/gold. Task completion
  bars are green. Manual validation has a separate label and action, including at 100% progress.
  Do not derive validation from task completion or invent progress for manual goals.
- Goal forms retain metadata and linked activities. Use bordered disclosures for optional
  context and Linked tasks with a selected count. Roadmap context uses existing level options;
  preserve an unavailable current reference rather than replacing it. Display calendar dates
  through the existing formatter; date inputs retain browser date-entry controls.
- Every goal-side Link activities action opens inline editing in the drawer's Activities tab;
  this replaces the earlier separate modal. Cancel and successful confirmation return to
  read-only Activities. Retain selections across tabs, width changes, filters and weeks.
  The task-side Link to goals remains a separate modal. Reuse `TaskLinksPicker`
  and `GoalPicker`, including scope eligibility, composite task identity, multi-selection
  checkboxes, search, status/type filters and selections across filters/weeks. Put the task list
  before the optional selected-activities review. No editable metadata belongs in either focused mode.
  Task linking sends only `task.goalIds` plus the existing plan/task identity and version. Goal
  linking sends saved title and task references plus goal identity/version; unrelated metadata
  is omitted. Keep backend preview, promotion resolution, stale checks and explicit confirmation.
- Named X buttons have no Close tooltip. Use the global floating toast contract above;
  preserve contextual validation errors and header/footer access.

## Field validation and action wording — Review 04

Reviewed planning forms opt into `form[pqFormValidation]` (`FormValidation`). It sets
`novalidate` to replace native validation popovers while keeping native constraint definitions
(`required`, bounds, type, maxlength) authoritative for client checks. It does not replace backend
validation. Unreviewed forms retain their existing validation behavior.

- Keep a visible label and existing helper associations. Required fields get a shared visual
  asterisk immediately after its label text, inside a shared caption span. The marker is
  `aria-hidden`; native `required` exposes the semantic requirement and the accessible name
  stays unchanged. Do not mark multi-selection
  checkboxes as required unless the domain requires acknowledgement.
- Validate on blur and after attempted submission; input/change clears stale server messages
  and rechecks touched fields. Render English inline errors with invalid borders, `aria-invalid`
  and `aria-describedby`, preserving existing helper IDs. Accessible names stay independent of
  error text. Values and selections remain mounted after failure.
- Submission renders all field errors, opens containing disclosures, then scrolls/focuses the
  first invalid control. Server `{field, message}` details map to stable input names such as
  `goal.title` or `task.estimatedMinutes.hours`. Unmapped errors remain in the existing inline
  summary and centralized toast; never guess a field. Disclosure headers flag remaining errors.
- Successful client validation still requires the existing backend preview. Changes invalidate
  that preview, and failed/stale confirmations retain drafts and require review again.

Use intent labels for the first action even though it only validates and requests a preview.
Show explicit confirmation wording in the next step, plus Back to editing. Do not expose
implementation terminology such as "Review changes" as the primary action. Preview changes,
promotion/conflict resolution, version/digest checks and explicit confirmation remain mandatory;
this convention never means a direct save. File-review controls in the separate three-stage
import workflow keep their existing descriptive wording.

| Context        | Intent action (opens preview) | Confirmation          |
| -------------- | ----------------------------- | --------------------- |
| Create goal    | Create goal                   | Confirm goal creation |
| Create task    | Create task                   | Confirm task creation |
| Edit goal/task | Save changes                  | Confirm changes       |
| Linking        | Save links                    | Confirm links         |
| Validation     | Validate goal                 | Confirm validation    |
| Archive        | Archive goal                  | Confirm archive       |
| Rescheduling   | Reschedule task               | Confirm reschedule    |

Archive actions use destructive styling. These labels describe the existing two-step workflow;
they never trigger automatic saves or change manual validation semantics.

## Roadmap and inline headings — Review 05A

- Keep the journey path, state-colored nodes and a text/color legend. Make each entire level
  a single native button, including Preparation Camp. Titles and states must remain readable;
  locked levels can be inspected. Use a compact Preparation summary on the map and show its
  full description/outcomes in the drawer. Do not add a selected-level section below the map.
- Reuse `.pq-modal.pq-drawer`, measured shell offsets, expandable desktop width and modal mobile
  behavior. Keep header, two-tab navigation and footer outside the independently scrolling body.
  Overview contains information, outcomes, manual checkpoint progress and an inline metadata form.
  Checkpoints use `details[pqDisclosure]` with full-width headers and right-aligned chevrons.
  Mounted controls retain drafts through tab/disclosure/width changes. Close, level switching,
  import and route departure protect unsaved edits; busy saves cannot be abandoned.
- A checkpoint shows Required/Optional, Validated/Not validated, **derived goal progress** and
  linked goal metadata separately. Derived 100% never validates a checkpoint, completes a level
  or unlocks another level. The level summary measures manually validated checkpoints. Level
  completion still requires all required checkpoints plus explicit user confirmation.
- Keep goal management inside its checkpoint. Reuse `GoalPicker` with `context="checkpoint"`,
  search, type filters, selected count and checkboxes; avoid another scrolling pane. This context
  preserves the existing roadmap policy allowing archived goals, whose contribution/history stays
  visible. Default task context retains its existing archived-goal restrictions. Unavailable goal
  references disable saving rather than clearing links. Current and future levels support goal
  association editing; evidence and validation mutations remain restricted to the current level.
  Completed checkpoint history remains readable and protected.
- Roadmap saves use the revision-checked stable-identity commands introduced in Review 05B;
  destructive commands retain their signed preview and explicit confirmation. Intent labels
  describe the existing saves without skipping safeguards. Save evidence preserves the validation
  flag. Saving links must not clear evidence drafts or unrelated checkpoint edits.

### Reusable inline-title editing

`InlineTitle` (`pq-inline-title`) provides the year-heading pattern. Pass `value`, a specific
`label`, `busy` and `disabled`; handle `saved` through the existing API. On success call
`accept()`. On failure call `fail(message, details)` so the shared `FormValidation` can associate
server field errors. `started`/`ended` let the parent allow only one heading edit at a time.

- The displayed title stays a semantic heading with a native button. Pointer double-click starts
  editing; year titles intentionally have no tooltip. Enter/Space and assistive
  activation also start editing. A compact pencil action is keyboard accessible and visible on
  hover/focus and touch layouts; touch does not depend on double-tap.
- Start with the current saved value, focus/select its input, and retain the same page context.
  Enter or Save submits after shared inline validation; blur never saves or discards. Keep the
  draft and inline errors after server failure. Only server success closes the editor.
- Escape restores the saved value. Explicit Cancel confirms a dirty discard. Parent close,
  switch, import, route and browser-unload guards must consult the editor's `dirty()` state.
  Saving disables editing/cancellation until the response. Return keyboard focus to the heading
  after saving or cancellation. Do not use a modal for a simple heading rename.

Review 05A does not introduce configurable years/levels, level or checkpoint CRUD, reordering
or future-level goal management. Those remain Review 05B work.

### Drawer content flow — Review 05A refinements

The shared `.pq-modal-body` retains its flexible viewport height and owns scrolling. When it
or a contained tab panel uses `.stack` (CSS Grid), use `align-content: start` and
`align-items: start`. Content-sized rows flow from the introduction through disclosures at
their token-defined gap; unused height remains below the content. Do not distribute spare
drawer height into paragraphs or stretch collapsed cards. A closed disclosure should occupy
only its summary and borders. Keep headers, tabs and footers outside that scroll region.
Do not fix card heights, clip overflow or conceal scrollbars to achieve compact spacing.

# Review 05B.2 — Roadmap management

Normal roadmap mode prioritizes manual research progression. Manage roadmap reveals structural controls within the existing map and level drawer. Creation/editing uses the shared fixed modal header, independently scrolling body and right-aligned footer; boolean checkpoint requirements and explicit post-completion activation use Switch. Deletion opens a checked, signed preview listing blockers and requires explicit confirmation. Disabled history-protected definitions explain why they cannot change.

Years, levels, selections and mutation payloads use immutable identities. Displayed numbering is a projection, never a relationship key. Future checkpoint goal pickers use the same component and progress semantics as current checkpoints; only the current level exposes validation/completion. Empty years and setup levels have useful explanatory states. Structural editors retain drafts on conflict and require explicit refresh and review before resubmission.

Inline year editing has **no tooltip**. Double-click, keyboard Enter/Space and the touch-accessible edit control remain available, with validation, Escape restoration and unsaved-change protection. Stable year identity and captured workspace revision protect the edit. Drawer disclosures continue to size to their content, with no stretched collapsed cards.

## Review 05B final refinements — contextual actions and feedback

- Use **Level** in application copy, accessible names, validation messages and Help & Guide. Keep stored research content, stable identifiers, model names and API contracts intact.
- Secondary record actions use `icon-button compact`: 32px desktop controls with visible focus and 44px touch targets. Use a meaningful accessible name and the shared tooltip. Destructive icons use the destructive foreground and a subtle hover surface; reserve filled destructive buttons for explicit confirmations.
- Center a level's management action below its node without moving its progression connector. Checkpoint header actions sit outside the native disclosure toggle, remain visible while collapsed and do not toggle the disclosure when activated.
- Show successful mutations through the single global toast host. Avoid local success banners and duplicate feedback. Retain contextual validation, conflict and recovery guidance next to the affected editor.
- Put a contextual Save action and Cancel beside the relevant **Unsaved changes** indicator, before lengthy selection lists. Keep exactly one Save action per editing scope; use a sticky section toolbar when the surrounding drawer scrolls.
- Save keeps the draft dirty and controls busy until the server confirms success, then refreshes authoritative associations/progress. Failure retains the draft. Cancel restores persisted selections for that editing scope without clearing other drafts. Closing or hiding dirty content requires an explicit decision; native disclosure bodies retain drafts rather than destroying controls.

## Review 06 - competency maps and association management

- Use `Proficiency` for named confirmed skill proficiency (0-4), with redundant text and segmented marks. Use player level only for XP progression and roadmap level only for research progression. Readiness is activity evidence for a manual assessment, never a new confirmed proficiency.
- Solid category connectors and dashed recommended-prerequisite connections have a visible text legend; neither is a locked progression path. Category color is reinforced with names, icons and proficiency text. Keep keyboard focus visible on nodes, pickers and compact controls.
- `Pagination` uses native buttons/selects, named Previous/Next controls, a result range and page count. Filter and sort the complete result first. Reset on filter/page-size changes, clamp after data changes, retain state across drill-in drawers, and keep map/tree views unpaginated.
- Embedded association management reuses the relevant task, goal and checkpoint pickers. Keep each source's search/filter controls in its picker, preserve selections across sources, hide technical IDs, and keep target proficiency controls in the selected-activities review. Put exactly one sticky Save links/Cancel toolbar beside its dirty indicator before lengthy lists. Preserve drafts after failure and capture versions before editing. Only an authoritative successful response/read clears dirty state.
- Visual pickers use supported icon/color values, names, explicit pressed states, keyboard-operable native buttons, focus rings and a live preview. Move controls edit a local ordering draft and require explicit Save; do not expose raw sort numbers or autosave. Preserve version checks and explain partial-save recovery if an API only supports individual record updates.
- Assessment timelines are newest-first and show previous/new named proficiency, assessment date and supporting explanation. Use shared workspace-timezone formatting; increases, decreases and reaffirmations are neutral historical events. Compact evidence actions keep meaningful accessible names and existing confirmation safeguards.

## Review 07 — section navigation and contextual editing

- Use `SectionTabs` for section navigation, with named tablists, selected state, panel IDs and Arrow/Home/End keyboard navigation. Use ordinary buttons for actions, not navigation. Parent draft guards may decline a tab change; focus remains on the selected tab. On narrow screens the tab strip scrolls natively.
- Use `StatusChips` for small, fixed sets of status values. Use dropdowns or searchable pickers for larger/dynamic sets such as supervisors and meetings. Lifecycle status and archival scope remain separate domain values; All must clearly identify its scope. Place secondary filters in a disclosure whose header shows the active count/context.
- Use compact statistics with icon, value and readable label on one content surface. Prefer one section-specific primary action. Remove redundant refresh buttons only when initial, mutation, return/focus synchronization and explicit error recovery cover their purpose.
- Contextual editors expose only the fields promised by their action labels. Reuse one parameterized form for related note sections or action phases. Send narrow updates, capture the existing version before editing and preserve unrelated fields. A stale save retains its draft; explicit cancellation/discard can refresh persisted state, without automatically retrying a mutation.
- Retain the shared fixed modal header, named X, scrollable body, required markers, inline English validation, Hours/Minutes input and fixed right-aligned footer. Confirmation labels name the operation: Archive meeting, Archive supervisor or Remove action. Preserve native disclosure controls and selections when collapsed.
- List pagination follows Review 06 after filtering/sorting. Preserve section/filter/page state through both detail Back links and breadcrumbs. Do not turn archival filters into lifecycle mutations.
- Embedded association management keeps exactly one contextual Save links/Cancel group next to its dirty indicator above the pickers. Save only that scope; retain drafts on failure and protect route, tab, collapse, Escape and unload dismissal. Preserve stable identities and historical unresolved links explicitly rather than substituting similarly named current records.
- Mark sticky Save/Cancel toolbars with `data-pq-context-actions` and contextual primary page headers with `data-pq-page-header`. The single global toast host repositions beneath visible priority controls on scroll/resize, outside content flow. This preserves essential actions while retaining contextual errors, central queuing and accessible modal dismissal.

## Review 08 — achievement recognition

- Use the existing achievement medal, locked/unlocked surfaces and collection gradient. Keep collection progress separate from authoritative progress toward a locked milestone. Use shared status chips for All/Unlocked/Locked, and shared workspace-timezone formatting for unlock timestamps.
- Achievement notices use `ToastService.showAchievement` in the existing floating host: icon, “Achievement unlocked”, name and short description. Deliver simultaneous unlocks sequentially, with exactly one achievement notice visible. Preserve polite atomic announcements, named dismissal, hover/focus timer pausing, reduced motion and mobile viewport bounds. Ordinary feedback may coexist in the same non-overlapping stack; it cannot evict an active achievement notice.
- Only a confirmed locked-to-unlocked transition following a relevant successful save may enqueue recognition. Initial loads, navigation, historical restores and quiet freshness reads are silent. Deduplicate by achievement code within the authenticated shell; discard queues and collection state at account/workspace teardown.
- Reconcile through one scoped, coalesced collection read after relevant transactions. Never evaluate eligibility from a component, poll for unlocks or replay mutations. Show errors with explicit Retry while retaining the last confirmed collection. The backend alone owns eligibility, historical unlock dates and permanent unlocks.
- Locked progress uses the same authoritative evidence as eligibility, including distinct composite task history and the longest qualifying streak. Bound counts to the threshold; do not substitute current task statuses, the current streak or linked-goal percentages for historical evidence. Omit progress for unknown definitions rather than inventing it. Derived progress remains presentation-only and awards no XP.

## Review 09A — Focus, duration and pagination

- `Pagination` is the single pager for Focus, Skill Tree and Supervision: 10 by default, 10/20/50 options, named Previous/Next controls, result range, selected page and bounded numbered buttons. Show up to five page numbers on desktop and immediate neighbors on mobile. Keep native keyboard behavior, visible focus and touch targets. Filter/sort the full result before paging, reset after filter/size changes and clamp invalid pages. Contextual editing preserves the current page. Server-paged lists must send filters to the server; never filter only the visible slice.
- `TimerDial` presents the same shared timer value as the header, with `role="timer"` and live announcements off. Countdown means remaining time; elapsed time is separately labelled and continues after the target. Stopwatch means elapsed time, with a decorative ring rather than fabricated percentage progress. A full ring never implies a stop, save or application.
- Use native radio segments for exclusive timer modes, pressed preset buttons for 15/25/50 minutes and Custom, and the shared Hours/Minutes input for custom countdowns and effective durations. Selection changes are drafts; starting, stopping and saving require explicit actions. Reuse the task picker in single-selection mode with Independent research as the default, preserving composite identities and selections across filters/weeks. Keep multi-selection behavior in existing relationship editors.
- `researchDuration` formats authoritative seconds as hours/minutes, with seconds when needed for measured history. It never changes rounding, totals or persistence. Clearly label measured, effective and applied duration; use workspace-timezone timestamps and human-readable task titles, not internal references.
- Compact history rows place task/date/mode together, duration/application status together and contextual actions alongside them. Independent sessions remain distinguishable from unavailable linked tasks. Keep primary time application visible only where supported; correction remains unavailable after application/discard.
- Session review uses the shared fixed header/X, independently scrolling body, inline validation and right-aligned fixed footer. Cancel discards only an unsaved correction, never a saved session. Save only/Save correction and Apply time remain distinct intents. Show Inspect latest record only for stale/uncertain-save recovery, retain the draft while refreshing the authoritative version and require another explicit save. Protect Escape, route and unload dismissal without emitting a timer command.
- Review 09A retained standalone-only breaks; the Review 09B lifecycle below supersedes that restriction.

## Review 09B — foreground breaks and compact timer controls

- Reuse `TimerDial` with violet Focus and cyan break accents. Its foreground value and state must match the global timer. Preserve the parent Focus snapshot for task protections; never substitute a break's duration or task identity in research calculations. Show suspended activity and preserved duration beneath a break, with explicit Focus resumption afterward.
- Pause, Resume and Stop use native icon buttons with distinct accessible names (for example, Pause Focus versus Pause break), shared tooltips, visible focus and 44px interaction targets. Review 10 places these controls below the enlarged dial. Keep destructive discard in the secondary menu with confirmation, unavailable while an embedded break is active.

- Place five/fifteen-minute break controls above statistics. Use compact spacing and a height-aware two-column idle setup on shorter desktop viewports; preserve mobile flow and readable text. Do not hide content or disable native scrolling to fit the viewport.
- Natural break completion is an authoritative timing rule, unlike a Focus countdown target. Client interpolation is presentation only; guarded reconciliation checks persisted anchors. Never pause Focus because of navigation, inactivity, disconnection or browser closure. A break always returns to paused Focus; Resume remains explicit.
- Completion messages use the existing global toast host and a persisted atomic claim to avoid duplicates across tabs/reloads. Do not announce a completion on each render or refresh. Claim-based delivery is best effort; a lost response may suppress a notification. The timer display itself has live announcements off; controls and status changes remain accessible.

## Review 10 — account editors, session lists and help centers

- Account sections follow Profile, Connected Accounts, Security & Sessions. Use compact solid surfaces and read-only definition lists for identity/authorization facts. Edit one name at a time in the existing native modal structure: fixed header/X, scrollable body, right-aligned fixed footer, explicit Save changes, inline validation and draft protection. Capture the original value for conflict detection; retain drafts after failure. Name changes never imply email, credential, role or ownership changes.
- Dynamic field captions use an existing `.pq-field-label` span and an explicit bound accessible name. Let `FormValidation` supply the required marker; do not duplicate it manually or let it relocate Angular-managed dynamic text. Expected editor conflicts remain contextual rather than producing a duplicate error toast; success uses the global notification host.
- Session rows use readable workspace-timezone timestamps and named icon actions with shared tooltips. Show the current session separately, then other sessions by latest activity. The shared `Pagination` supports a fixed `[sizes]="[5]"` / `[size]="5"` variant, hiding its unnecessary size picker. Other consumers retain 10/20/50. Clamp after revocation without losing the current page unnecessarily. Do not infer device/location details that the API does not provide.
- Security confirmations state the exact intent: Revoke session, Sign out this session, Sign out everywhere. Preserve recent-credential checks and require an explicit retry after reauthentication. Cancelling confirmation never revokes access or changes timers.
- Help centers search the actual rendered guide/prompt content with literal, case-insensitive terms. Desktop uses section navigation; mobile uses a labelled topic selector. Keep expandable native disclosures, visible focus, deep links, no-results guidance and complete prompt copying. Search changes presentation only; documentation never reads or sends private research to an AI service.
- Timer digits fit a padded interior of the enlarged circle using its actual container width and character count, including long durations. Put active controls below the circle and preserve native scrolling on short viewports. Coffee icons identify break controls and foreground presentation, including the global timer. Retain distinct violet Focus/cyan break accents and server-authoritative lifecycle semantics. Streak labels use singular day for one and plural days otherwise.
- Every future implementation must assess Help & Guide impact and update affected instructions, examples and prompts in the same cycle. Record the assessment in its report. Password changes and permanent account deletion remain deferred to Personal Settings & Customization.

### Review 10 final refinements

- Separate a connected-account action from its explanatory paragraph with `--space-12` using a dedicated note class; avoid extra line breaks or empty elements.
- Break options center a compact inline icon/title group above their duration. Use `--icon-sm` for coffee icons, `--space-8` inside option titles and `--space-4` in compact status badges. Align the group and its children centrally rather than relying on text alignment for grid items. Timer geometry and lifecycle remain unchanged.
- **AI Agent Toolkit** is the shared name for reusable planning prompts. Instructions are platform-independent; ChatGPT, Claude and Gemini are examples, not required integrations. Downloads and code execution depend on the chosen agent; retain the complete JSON-copy alternatives, stable prompt IDs, academic safeguards and manual import confirmation.
