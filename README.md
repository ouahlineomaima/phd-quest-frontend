# PhD Quest frontend

**Feature 4 is closed locally: all 43 original checks, 14 refinements and 22 final manual checks passed (user validated).** See [final acceptance](docs/feature-4/FINAL-ACCEPTANCE.md) and the sibling backend production release plan. Normal local UX demo is restored on 4200/3000; the social acceptance dataset is retained. Publication and production rollout require separate authorization.

**Feature 3.13: all ten UX/UI reviews and refinements are accepted locally.**
[Final acceptance and release notes](docs/feature-3.13/FINAL-ACCEPTANCE.md),
[consolidated Design System](docs/feature-3.13/DESIGN-SYSTEM.md) and
[isolated UX demo](docs/feature-3.13/UX-DEMO.md). Production publication/upgrade is a separate action.

[Cloudflare Pages production operations](docs/deployment/README.md) — **Feature 3.12 is completed and user accepted.** See [production closure](docs/deployment/RELEASE-STATUS.md).

Angular 22 standalone/signals frontend for an authenticated PhD research workspace. Supported runtime: Node.js 24.15+ within 24.x, declared in package engines and `.nvmrc`. The [NestJS/MongoDB backend](https://github.com/ouahlineomaima/phd-quest-backend) supplies authoritative records, native email/password and Google authentication, and workspace-scoped research. **https://phd-quest.pages.dev is the authoritative daily application**, with same-origin `/api` through Pages Functions to Render and Atlas. Local 4200/3000 configuration remains preserved for development; local research copies must not overwrite production.

## Features and navigation

| Route                                              | Purpose                                                                                                              |
| -------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------- |
| `/dashboard`                                       | Current week, research and achievement summaries                                                                     |
| `/weekly-plan`                                     | Manual Sunday-start plans, objectives/tasks, workload budgets, safe JSON merge, completion and time                  |
| `/focus`                                           | Manual-control server timer, timestamp recovery, saved sessions, corrections and explicit time application           |
| `/supervisor-meetings`, `/supervisor-meetings/:id` | Profiles, meeting notes, actions, history and linked activity                                                        |
| `/skills`                                          | Categories, prerequisites, evidence, manual proficiency/history and readiness                                        |
| `/roadmap`                                         | Separate Preparation Camp, configurable years/levels, guarded management, future goal planning and manual validation |
| `/goals`                                           | Cross-week task links, derived progress, manual completion/reopening and archive                                     |
| `/achievements`                                    | Permanent awards, authoritative progress and automatic synchronization                                               |
| `/settings`                                        | Appearance and guarded backup export/preview/restore                                                                 |
| `/help`                                            | Onboarding, workflow guide, planning prompts and JSON examples                                                       |

The public root serves the landing page. Authenticated research uses /app; the listed legacy aliases redirect there, and unknown research routes show a styled 404. Shell/pages are lazy-loaded. Task/goal/checkpoint progress does not automatically confirm goals, checkpoints, skill proficiency or meeting-action status, and Focus does not automatically complete tasks or award XP.

Weekly tasks and Focus share one backend-persisted manual timer. It continues across tab switches, inactivity, closed browsers, network loss and computer sleep until explicit Pause or Stop. Reopening restores the same session from its server timestamp. Stopped sessions retain measured duration and allow corrected whole minutes before explicit application. Historical Focus applications remain separate; new confirmed applications add to task actual minutes. See the backend [Focus guide](https://github.com/ouahlineomaima/phd-quest-backend/blob/main/docs/FOCUS.md) for recovery and compatibility details.

## Start

Production daily research belongs at **https://phd-quest.pages.dev**. The original canonical checkouts retain local UI **http://localhost:4200**, authenticated backend 3000 and database `phd_quest_auth_dev`. The local backend remains stopped as a research writer after cutover. Use owned disposable databases for testing; review the backend operations guide before intentionally resuming local development. Do not run another frontend on 4200 while it is occupied.

For canonical build/configuration verification using Node 24 and existing locked dependencies:

```powershell
npm ci --no-audit --no-fund
npm run build
npm run test:startup
```

For intentional local development, `npm start` (or `npm run start:auth`) binds localhost:4200 with proxy.auth.cjs -> http://127.0.0.1:3000, preserving browser Origin. It never falls back to a legacy service. Pages is the deployed public frontend; the local command does not connect to production. Local API/provider secrets remain in the backend's ignored `infra/.env.auth`; production secrets remain in hosting settings, never this checkout or browser bundle.

Canonical [backend setup](https://github.com/ouahlineomaima/phd-quest-backend) documents the exact database/origin/Google callback contract, existing MongoDB external volume and optional Mailpit. Do not start legacy unauthenticated writers or initialize/migrate/restore the existing database as setup. Temporary worktree contents and recovery evidence are preserved securely before authorized retirement. The Node executable currently used by the daily frontend lives under canonical backend .artifacts/tools and must be retained.

Mission 3 manual acceptance passed all 15 user-validated checks. Local-only encrypted recovery and the historical Docker/Mailpit exception remain accepted; off-host verification and exact affected-email preservation are not claimed. Subsequent legitimate research can change migration baselines and invalidate guarded compensation eligibility. Historical handover/retirement evidence remains in backend `docs/architecture/feature-3.10/FINAL-CONSOLIDATION.md`; the current [production closure](docs/deployment/RELEASE-STATUS.md) supersedes its earlier pending deployment/manual-action status.

## Angular organization

`core/` owns layout, navigation, theme and typed API clients. `shared/` contains domain enums, presentation components, reference-loading state and conflict feedback. Feature folders contain `.ts`, `.html` and `.scss` files.

Skills/Meetings pages own navigation/filter/selection state; page-scoped facades own authoritative server records. Detail components present inputs and emit commands. Editor components own local drafts and captured edit versions; shared feedback preserves stale drafts for explicit inspection/discard. Imperatively opened editors mark their OnPush view, and focus returns only after refresh finishes. Optional goal/roadmap/supervisor reads recover independently and expose retry controls. Meeting Upcoming/History uses a reactive boundary clock with cleanup, not a non-reactive Date.now computed value.

The backend protects existing records with quoted `If-Match` versions. Missing/stale versions return 428/409; the UI retains drafts and never silently retries with a new token. Refresh open editors after restore. Checkpoint associations combine public IDs with immutable identities; legacy identity-less links remain unverified until explicitly removed/saved/relinked. Manual proficiency/history and manual actions remain independent.

## Themes and accessibility

Review 10 organizes Manage account into Profile, Connected Accounts, and Security & Sessions. Names use explicit focused editors; email, verification and ownership remain read-only. Journey setup is visible only when the authoritative initialization status permits it; Settings retains backup restoration. Help & Guide is searchable by topic and retains the AI Agent Toolkit and downloads.

Application notifications share one top-right toast host and `ToastService`. Existing feature signals use the shared notification adapter; command handlers can call the same service directly. Success messages dismiss after six seconds, informational messages after ten seconds, and errors stay until dismissed. Hover and keyboard focus pause expiration. The host remains usable above native action dialogs and fits both themes and mobile screens. Field validation, recovery actions and conflict inspection remain beside their forms.

Skill selection opens a non-modal right-hand details workspace in both tree and list views. Overview contains skill editing, manual proficiency, prerequisites and readiness; Activities contains links and target levels; Evidence contains notes/resources; History contains recorded proficiency changes. Tabs and expanded width persist while switching skills or closing/reopening the panel during the current page visit. The panel header and tabs stay visible while its content scrolls independently; expanded mode preserves the tree beneath it. Mobile uses a content-filling non-modal panel below the global header.

Use Left/Right, Home and End on the detail tabs. Close returns focus to the selected skill where available; Escape inside the panel closes it when no action modal is active. Existing native action dialogs retain their drafts on failure and return to the same panel context. Dirty Cancel/Escape and navigation require explicit discard confirmation, and an in-flight save blocks navigation. Editor commands capture the skill identity and edit version when opened. Category collapse, filters and tree/list state remain local to the page; viewing or expanding details does not write proficiency, history or activity records.

The global header holds the original branding, route-aware breadcrumb, one active Focus mini timer, streak/XP/level indicators, theme control and workspace avatar. The status dot uses the existing API/database health check; its accessible label reports checking, connected or unavailable. Sidebar navigation and main content scroll independently below the header. At narrower widths the same timer link moves into a secondary header strip; mobile navigation keeps its drawer and keyboard handling.

Streak, XP and level buttons open one anchored native popover at a time, with keyboard activation, Escape/outside dismissal, focus restoration and viewport-safe placement. All values use the shared `GamificationState`, including task mutation responses and backup-restore refresh. Local-date boundaries and returning to a stale workspace refresh this state without route polling. The current summary has no daily/weekly XP, seven-day qualifying activity history or rank titles, so these secondary details are omitted. Scheduled task dates are not substituted for activity history. Level progress uses the server's XP interval and percentage.

The global header and popovers are part of the accepted application. Feature 3.12 production acceptance is recorded in [release status](docs/deployment/RELEASE-STATUS.md). Future changes still require focused validation and reviewed publication through `main` to `production`.

Semantic CSS variables support dark/light themes; preference is restored early and shared through ThemeService/localStorage. Fonts are self-hosted with their licenses. Desktop navigation collapses; mobile navigation has Escape/focus handling, an inert closed state and reduced-motion support. Skill nodes remain native buttons exposing selection and their labelled detail relationship; keyboard selection/return and both themes have visible focus rings. No incomplete ARIA tree interaction is advertised.

Browser automation verifies semantics, keyboard interaction and responsive layouts. Actual screen-reader testing remains outstanding; automated checks do not substitute for assistive-technology testing.

## Data and backups

Authoritative state stays on the backend. Dashboard/achievement navigation uses read-only GETs; **Check eligible achievements** is an explicit guarded command. Version-1 backups preserve original records plus optional Focus/Meeting/Skill sections. Settings validates a file, previews counts/version/timezone and requires `REPLACE ALL DATA` before atomic restore. Stale previews must be validated again. Restore replaces research data and rotates editor tokens; export the current workspace first when retaining it matters. Old optional sections initialize empty; unverified historical checkpoint links are preserved. Theme is a device preference. Maximum backup size is 20 MiB.

## Verification and contribution

```powershell
npm test                 # Focus engine, domain contracts, facades, references and clock
npm run verify           # Production build, scoped lint, maintained-file format check, tests
npm run test:stage3       # Focused facade/reference/conflict/clock group
npm run lint
npm run format:check
npm run format           # Deliberate formatting
```

These default checks require no MongoDB and refuse unsupported Node versions. Formatting covers maintained source/templates/styles/tests/config/docs; lint remains staged adoption in `quality-scope.json`. Generated output, dependencies, lockfiles and agent instructions are excluded from formatting.

`npm run test:browser` delegates to the sibling backend's owned disposable workflow, which requires Node 24, its dependencies, a frontend build, an explicit `TEST_MONGODB_URI` and an available Edge/Chrome/Chromium browser. Playwright Core is a local backend dev dependency; no external path or automatic browser download is required. [Frontend verification](docs/VERIFICATION.md) and the backend guide explain full regression commands and safety. Artifacts stay ignored.

The Node 24 GitHub Actions workflow runs `npm ci` and `npm run verify` without production secrets or a database. Browser/integration suites are intentionally separate. Keep commits focused, do not commit research backups/secrets/generated artifacts, and never force-push.

Manual planning uses one shared editor from Weekly Plan and the global Quick create menu (New task, New weekly plan, New goal). Weekly, Monthly and Research Goals use the same cards, editor, details and management actions. Weekly Goals sit beside daily focus; broader goals contributing through the week's tasks start collapsed. Goals can exist before a plan. Filters select scope, period and status. Out-of-period task associations and rescheduling require explicit eligible promotion or unlinking; validation remains manual.

Task cards expose actions through a three-dot menu, description editing through Edit task, and independently collapsible Deliverable & linked goals sections expanded by default. Shared violet-outline creation controls and responsive execution controls preserve timer continuity. Planning retains precise duration inputs, advisory XP/custom rewards, protected history and atomic workload adjustments. Legacy JSON `objectives` remains the v1 transport for Weekly Goal titles; no new root `goals` property is accepted. Version-1 restore previews disclose deterministic legacy migration and preserve source history. See Help → Weekly planning and the backend backup guide for recovery instructions.

## Activity review — Feature 3.14

Feature 3.14 adds the local [Activity page, streak calendar and shared heatmaps](docs/feature-3.14/ACTIVITY.md),
including independent date navigation and recorded-history coverage. Production publication
remains deferred. Feature 3.14 and its navigation refinements are completed and manually
accepted locally; see the acceptance record linked above.

## Deferred improvements

- Personal Settings & Customization: password changes and permanent account deletion. Existing forgot-password recovery and session revocation remain supported.
- Every future feature, fix or UX change requires the same-cycle Help & Guide impact assessment and report required by AGENTS.md.

## Local closure and release policy

Feature 3.13 is closed locally, including the complete AI Agent Toolkit content audit on 7 December 2026. ChatGPT, Claude and Gemini are examples of compatible agents; copied prompts do not require a particular platform. Production deployment is intentionally deferred. Continue development on main with uncommitted changes until explicit commit approval; commit, push, PR, merge and deployment each require explicit approval.

### Feature 4.2 security configuration

The public challenge configuration comes from `/api/auth/protection`; no secret or new frontend environment binding is needed. All keys, policy limits and confirmed email usage offsets are backend settings. See [prepared security implementation](docs/feature-4.2/REGISTRATION-SECURITY.md) for staged compatibility and the separate verification gate. No deployment or runtime restart is implied.
