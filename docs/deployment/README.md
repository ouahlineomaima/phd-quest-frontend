# Feature 3.12 — Pages deployment preparation

The canonical app still runs locally at http://localhost:4200 with API port 3000. **Features 3.10 and 3.11 are completed; Feature 3.12 production preparation is accepted.** The user now authorizes Git synchronization of `main` and matching `production` branches, keeping local checkouts on `main`. Cloud provisioning/deployment, data transfer and infrastructure changes remain unauthorized.

After separate deployment approval: use the existing frontend repository's **production** branch, framework **None**, Node **24.22.3**, build **npm ci --include=dev && npm run build**, output **dist/phd-quest/browser**. The proposed Pages project **phd-quest** matches `wrangler.toml`; Render's proposed service is **phd-quest-api** and the Atlas database is **phd_quest_auth_production**. Names are not reserved or provisioned; stop for review if unavailable. Keep Functions at repository-root `functions/`; `_routes.json` restricts invocation to `/api` and `/api/*`, `_redirects` supplies SPA routing. Configure quota behavior **Fail closed** and disable preview builds. [Pages routing](https://developers.cloudflare.com/pages/functions/routing/).

The three non-secret **Production runtime bindings** below are managed in `wrangler.toml` under `[env.production.vars]`, not as dashboard text variables. Keep `PHDQ_PROXY_SECRET` separately in Pages Production settings as an encrypted secret; never define its value in Wrangler or browser assets. Cloudflare's [environment-specific configuration](https://developers.cloudflare.com/pages/functions/wrangler-configuration/) keeps these text bindings scoped to production.

| Binding             | Value                                              |
| ------------------- | -------------------------------------------------- |
| PHDQ_DEPLOYMENT_ENV | production                                         |
| PHDQ_PUBLIC_ORIGIN  | https://phd-quest.pages.dev                        |
| PHDQ_API_ORIGIN     | https://phd-quest-api.onrender.com                 |
| PHDQ_PROXY_SECRET   | Encrypted secret matching Render AUTH_PROXY_SECRET |

The explicit empty `[env.preview.vars]` table leaves Preview unbound; do not add a production proxy secret to Preview. The proxy also rejects hosts other than the exact production pages.dev origin, so inherited bindings cannot enable preview access. Runtime bindings, not request parameters/headers, select the fixed HTTPS Render upstream. No API response is cached; cookies, OAuth redirects, original Origin, CSRF/auth, If-Match and identity headers are preserved. Browser-supplied proxy/client-IP headers are replaced. No automatic redirect following or request retry occurs.

The app allows a longer waiting budget for sleeping APIs and displays connection feedback. Errors require explicit user action; a failed/timed-out mutation may already have committed, so inspect current state before retrying. All existing guards and workspace ownership behavior remain in use. No real research data appears in public previews.

Full environment matrix, Render/Atlas settings, Google login/linking callback, Resend limitations, privacy prerequisites and the **proposal-only** later identity-preserving data transfer are documented in the sibling canonical backend: `docs/deployment/PRODUCTION.md`. Backend verification/publication results are in `docs/deployment/VERIFICATION.md`.

The free Pages hostname does not provide an owned email sender domain. Resend's onboarding test sender supports only its owner's single invited address; delivery to other beta participants needs a verified sender domain. Google consent/client configuration, actual provider delivery and cloud routing remain pending external acceptance checks. No unrestricted public registration, fabricated legal policies, paid resources or deployment is included.
