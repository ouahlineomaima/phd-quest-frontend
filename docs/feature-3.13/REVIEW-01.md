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
