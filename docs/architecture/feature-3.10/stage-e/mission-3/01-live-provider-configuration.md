# Local provider configuration

**Stage E accepted and closure-ready on 2026-12-01.** Local configuration and authorized activation succeeded; the user validated existing-account live Google/Resend workflows and approved manual acceptance. The documented recovery exception is accepted. Setup instructions below remain reference material and contain no credentials. No additional activation or account action is requested by closure.

Open this existing ignored file directly in the local editor:

`D:\PhD\phd-quest\phd-quest-auth-stage-b\infra\.env.auth`

Edit the corresponding entries, removing duplicates, while preserving all unrelated settings and the existing encryption/rate keys. Do not overwrite the file from the example. Do not paste values into chat, terminal commands, screenshots, logs or frontend configuration.

```dotenv
AUTH_PUBLIC_ORIGIN=http://localhost:4300
AUTH_ALLOWED_ORIGINS=http://localhost:4300
AUTH_GOOGLE_CLIENT_ID=<enter locally>
AUTH_GOOGLE_CLIENT_SECRET=<enter locally>
AUTH_GOOGLE_REDIRECT_URI=http://localhost:4300/api/auth/google/callback
AUTH_EMAIL_PROVIDER=resend
AUTH_RESEND_API_KEY=<enter locally>
AUTH_EMAIL_FROM=PhD Quest <onboarding@resend.dev>
AUTH_RESEND_TEST_RECIPIENT=<enter the single permitted recipient locally>
```

`AUTH_OIDC_TEST_ISSUER` must be unset. The recipient must match the existing account and the email permitted by the Resend shared test sender. If these differ, stop before sending and resolve the provider setup separately. [Resend limits its shared domain to the account owner's address](https://resend.com/docs/knowledge-base/403-error-resend-dev-domain); a verified sending domain is required for other recipients. The application independently enforces its configured address before HTTP. This is a development verification setup, not public signup delivery.

Google Web application settings:

| Setting                                                        | Exact value                                                         |
| -------------------------------------------------------------- | ------------------------------------------------------------------- |
| Authorized JavaScript origin                                   | `http://localhost:4300`                                             |
| Authorized redirect URI for signup, login and explicit linking | `http://localhost:4300/api/auth/google/callback`                    |
| Audience/status                                                | Existing External / Testing configuration with authorized test user |
| Scopes                                                         | Existing OpenID, email, profile                                     |

No separate identity-linking redirect or port-3100 callback is needed. `/api/auth/identities/google/link` initiates linking, and `/auth/complete` is an internal return path. Use `localhost`, consistently with the exact allowed origin.

Compose loads `infra/.env.auth` through `env_file`. Its provider override has been removed in source. Explicit `resend` requires a valid key, sender and recipient; otherwise startup rejects configuration. Omitted selection remains Mailpit. There is no fallback. The ignored local file is also excluded from the Docker build context.

After saving locally, reply only that configuration is saved and whether backend activation/restart is authorized. Never send the values. The backend's `npm run auth:config:status` command, under Node 24 after its auth build, prints presence/validity booleans only and has no provider, data or service side effects. Exit 1 means not ready. Avoid `docker compose config`, `docker inspect` environment dumps and raw logs containing action links.

After explicit confirmation, rebuild/recreate only the existing auth-backend service. Retain MongoDB, Mailpit and native frontend. Then stop for [manual validation](03-manual-acceptance-guide.md); no personal authentication is automated.
