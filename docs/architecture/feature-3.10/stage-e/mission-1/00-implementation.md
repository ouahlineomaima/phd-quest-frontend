# Stage E Mission 1 implementation

2026-11-30. Stage D and the Stage E decisions are approved. This mission implements the isolated Angular authentication foundation and screens only. Research pages remain disconnected until Mission 2.

## Isolation and runtime

The canonical frontend was clean at `f6c800c`. The only new branch/worktree is `feat/auth-stage-e` at `D:\PhD\phd-quest\phd-quest-frontend-auth-stage-e`. The existing backend worktree/branch `phd-quest-auth-stage-b` / `feat/auth-stage-b` started clean at `6179496`. Both canonical source checkouts remain unchanged.

Both `npm start` and `npm run start:auth` start native Angular at `http://localhost:4300`; this branch cannot accidentally use the inherited 4200/legacy proxy through its default start script. `proxy.auth.cjs` forwards `/api/**` to loopback port 3100 without rewriting Origin. Its optional test target accepts only local HTTP API ports and rejects original app/database ports. Browser integration temporarily targets a proven owned disposable API; normal development uses the existing isolated backend on 3100.

The backend change is configuration only: `infra/docker-compose.auth.yml` sets both `AUTH_PUBLIC_ORIGIN` and `AUTH_ALLOWED_ORIGINS` to exactly `http://localhost:4300`. This also gives emails and a future configured Google provider the correct frontend/callback origin. No backend security architecture, endpoint, cookie, body limit or proxy trust setting changes. A targeted configuration regression is added to the existing auth unit suite. No image build or additional Docker service is required; applying the environment recreates the same existing auth service.

The existing environment was found stopped before work. Only existing MongoDB, Mailpit and the isolated auth service were activated. The original backend/frontend remain stopped as found; starting the original backend would execute legacy real-database write hooks. The fresh real baseline is 141 records and revision 463, superseding Stage D's historical 137/444 observation. See [preservation and verification](02-verification-report.md).

Locked dependencies were installed only inside the new worktree because the canonical installation lacked its declared lint/format tools. Package versions and lockfile are unchanged. Heavy builds and verification run sequentially.

## Delivered behavior

- Typed in-memory authentication state, flow/session CSRF handling, bounded requests, ordered bootstrap, centralized safe error presentation and generation-based cancellation.
- Public welcome, login, registration, verification/resend, forgot/reset and result routes; protected `/app` transition; safe internal return navigation and no research shell imports.
- Explicit scanner-safe email actions, exact password handling and no automatic sign-in after verification/reset.
- Backend-managed Google sign-in in a popup, safe callback JSON handling and authoritative session bootstrap; cancellation/errors/collisions never merge accounts. No frontend OAuth client or provider token storage.
- Reusable split-screen account shell with existing branding/fonts/tokens, lightweight inline SVG, dark/light themes, mobile layout, keyboard controls and reduced-motion support. Existing centralized toasts remain the one notification surface.

No journey is initialized automatically. No dedicated account/session-management UI, research-store integration, first-login choice, cross-tab synchronization, real migration, deployment, merge or push is included. See the [frontend contract](01-authentication-frontend-contract.md), [screenshots and results](02-verification-report.md) and [Mission 2 handoff](03-mission-2-handoff.md).
