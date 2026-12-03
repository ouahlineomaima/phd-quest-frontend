# Review 01 — Application shell and initial Design System

## Implementation

- Workspace / Research / Progress navigation groups and bottom Settings / Help section.
  Navigation retains its original routes and breadcrumb titles; visible labels use Skill Tree
  and Supervision. Compact items, active indicators, collapsed-mode tooltips and a pinned
  collapse control reduce unnecessary scrolling.
- Header retains the existing brand asset, breadcrumbs, reactive streak/XP/level, Quick create,
  theme/account controls and global timer. Mobile removes redundant breadcrumbs, keeps all
  primary controls/statistics, and places the drawer close control at its top.
- Compact statistics panels present authoritative values and readable backend-local dates.
  Level details include an accessible progress bar; information is not duplicated unnecessarily.
- Account menu contains an avatar/name/email header, icon-led navigation, separators and a
  distinct destructive sign-out action. Existing authentication commands remain unchanged.
- Shared native-popover behavior now serves statistics, account, Quick create and row action
  menus. Shared tooltip, button and semantic token standards are documented in
  [DESIGN-SYSTEM.md](DESIGN-SYSTEM.md).

Dashboard and other feature content/templates, research rules, guards, session handling,
progress calculations and timer commands are unchanged. Shared control styling deliberately
adopts the approved baseline; future screen reviews can refine feature-specific overrides.

## Local review

Use the persistent [isolated demo](UX-DEMO.md) at localhost:4200 / backend:3000. No provider,
production, database, recovery or infrastructure configuration is changed by this review.
Browser checks use the synthetic account's normal authentication and compare backup data
before/after. Authentication sessions/rate-limit records are expected to change during login;
research writes and external requests are blocked in the browser checks.

Before/after images and machine-readable evidence are under the frontend's ignored
`.artifacts/feature-3.13/review-01/` directory. Do not publish private demo configuration or
session material. The timer display check uses a browser-only paused-timer response retaining
the real synthetic session's authorization headers; it does not create or mutate a timer.

## Verification — 2026-12-03

| Check                                                                      | Result                                                                         |
| -------------------------------------------------------------------------- | ------------------------------------------------------------------------------ |
| Final frontend production build                                            | PASS — initial bundle 314.08 kB, within existing budgets                       |
| Targeted TypeScript/template/browser-script ESLint                         | PASS — no warnings                                                             |
| Geometry, startup, authentication/gamification and timer regression checks | PASS — 12 selected tests                                                       |
| Browser viewport/theme matrix                                              | PASS — 1440×960, 1440×600, 1024×768, 768×900, 390×844, 320×740; dark and light |
| Expanded/collapsed navigation, utility access and tooltips                 | PASS                                                                           |
| Statistics/account/Quick create and shared row menu keyboard behavior      | PASS                                                                           |
| Escape/outside dismissal, drawer focus trap and focus restoration          | PASS                                                                           |
| Quick create opens the existing editor without saving                      | PASS                                                                           |
| Manage account, Journey setup and normal synthetic sign-out                | PASS                                                                           |
| Timer visibility/return navigation                                         | PASS — browser-only paused fixture at four widths                              |
| Shell text scaling                                                         | PASS — 200% at desktop/mobile widths                                           |
| Representative semantic text contrast                                      | PASS — seven text/background pairs in both themes; lowest ratio 5.36:1         |
| Uncaught browser JavaScript errors                                         | None                                                                           |
| Exported synthetic research fingerprint before/after                       | Unchanged                                                                      |
| Backend working tree / production and recovery changes                     | Unchanged / none                                                               |

The browser run completed 19 checks, including the 12 viewport/theme cases. Original shell
images are in `before/`; final `after/` images include `shell-{dark,light}-{1440,768,390}.png`,
`sidebar-collapsed.png`, `popover-{streak,xp,level,account}.png`, `mobile-active-timer.png`
and `text-200-{1440,390}.png`. The machine-readable result is `after/verification.json`.
Intermediate draft images are not acceptance evidence.

Screenshot acceptance and assistive-technology review remain user items. Chromium was used;
Safari/Firefox and a full screen-reader audit were not executed. Text scaling covers the shell's
relative typography, not a complete redesign of unreviewed feature content. No real timer
mutation or live provider tests were performed. This is not a complete application accessibility
certification; production remains untouched.

```powershell
node --test test/design-system/position.test.cjs test/auth/startup.test.cjs
node --test --test-name-pattern="gamification|streak|timer|research routes|private gate" test/auth/auth.test.cjs test/stage3/state.test.cjs
node --test --test-name-pattern="one shared session|pause/resume|hiding, blurring" test/integrated-timer.test.cjs
node test/design-system/shell.browser.cjs
npm run build
```

The browser check requires the existing backend Playwright tooling/browser and normal-user
permission to read the ignored demo configuration. No dependency/browser downloads occur.

No backend changes, research modifications, push or deployment are part of Review 01.

## Final shell refinements — 2026-12-03

Manual feedback requested better use of laptop height. Desktop branding now uses smaller
shell-scoped dimensions and the header's normal height measures **56.4px**. Navigation keeps
the approved groups and 12/14px caption/body sizes, while fine-pointer desktops at heights
up to 760px reduce padding and gaps. The expanded sidebar is 208px wide through 1366px
desktop width. Collapse/expand is an icon-only 32px desktop control with an accessible name
and shared tooltip; its small footer remains outside the navigation scroll region.

Chrome's previous rule explicitly chose a 10px WebKit scrollbar after resetting standard
`thin` to `auto`. The explicit geometry is now 8px on the actual scroll containers, with
the existing theme colors/inset thumb and native scrolling. Touch/coarse pointers retain
wider scrollbars/targets; forced-colors keeps platform rendering.

| Updated focused check                                        | Result                                                                       |
| ------------------------------------------------------------ | ---------------------------------------------------------------------------- |
| Final frontend production build / targeted lint              | PASS — 314.25 kB initial bundle; no lint warnings                            |
| Installed Google Chrome                                      | PASS — 158.0.8127.38, default 100% zoom                                      |
| 1280×600, 1366×650, 1440×900, both themes                    | PASS — all navigation fits, no clipped/wrapped desktop labels; 56.4px header |
| 1024×768 and mobile 390×844 / 320×740, both themes           | PASS                                                                         |
| Compact icon control, tooltip, expanded/collapsed navigation | PASS                                                                         |
| 1280×400 constrained height                                  | PASS — navigation scrolls; utility links and collapse remain reachable       |
| 200% shell text, mobile drawer, menus, active-timer display  | PASS — existing focused checks reused                                        |
| Native wheel scrolling and actual Chrome scrollbar geometry  | PASS — 8px rule on `main`; themed native overflow retained                   |
| Browser errors / research fingerprint                        | None / unchanged                                                             |

The updated browser run passed 19 checks including 12 viewport/theme cases. The timer remains
a browser-only fixture; no timer or research data was persisted. Authentication verification
uses only the synthetic account's own sessions. No backend or production changes were made.

Updated evidence is separate from the first accepted screenshots:
`.artifacts/feature-3.13/review-01/final-refinements/{before,after}/`.
The `after/verification.json` file includes measured header/sidebar sizes, navigation overflow
and Chrome scrollbar styles. Updated images include `shell-{dark,light}-{width}x{height}.png`,
the compact/collapsed sidebar, scaled text, timer and `chrome-scrollbar.png`.

Platform overlay-scrollbar visibility still follows OS/browser preferences. This focused pass
does not add Safari/Firefox or a full screen-reader certification to the previous evidence.

## Final boundary-control placement

The desktop collapse/expand control now sits just below the global header on the sidebar/main
border, replacing the bottom row entirely. Its 26px circular face is centered on the 1px border
inside a transparent 44px target. Absolute positioning in the sidebar follows expanded,
collapsed and text-scaled widths without JavaScript layout calculations. The control stays
outside `.sidebar-scroll`; desktop overflow allows it to extend into the main-content gutter.

Left/right chevrons indicate collapse/expand. The native button retains its accessible name,
expanded state, controlled navigation reference, focus indication and shared tooltip. Mobile
hides the boundary control and retains the existing drawer close, overflow and focus behavior.

Run only the focused placement check with the isolated demonstration environment:

```powershell
node test/design-system/sidebar-boundary.browser.cjs
```

Evidence and updated expanded/collapsed screenshots in both themes are saved separately under
`.artifacts/feature-3.13/review-01/sidebar-boundary/`. Authentication uses the synthetic account;
research writes and external requests are blocked and the research export is compared before/after.

Focused Chrome verification passed for 12 desktop size/theme/state combinations across
1280×600, 1366×650 and 1440×900. Alignment is on the border stroke in both states, including
clicks on the transparent hit area on either side. Keyboard activation, tooltip/Escape,
scroll independence, 200% text and the unchanged mobile drawer at 390/320px passed. The
research fingerprint remained unchanged. Targeted lint and the production build passed
(314.32 kB initial bundle). No broader regression suites or live-provider checks were rerun.
