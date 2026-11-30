# Authentication frontend contract

## Routes and API

Public routes: `/`, `/login`, `/register`, `/verify-email`, `/forgot-password`, `/reset-password`, `/auth/complete`. Existing email links use the equivalent `/auth/verify-email` and `/auth/reset-password` aliases. Only login/registration are public-only guarded; verification and recovery links remain reachable for explicit account actions. Legacy research URLs resolve through guarded `/app`, never the research shell. Every `/app/...` route currently displays the same minimal transition screen.

Return navigation is restricted to literal internal `/app` paths. Schemes, protocol-relative paths, controls/whitespace, backslashes, percent escapes, fragments and dot/double-slash paths fall back to `/app`. An authenticated account with denied workspace access reaches an explanatory transition, rather than a login loop. Bootstrap errors display retry controls; network failure is not confirmed logout.

The actual Stage B/C/D APIs remain authoritative:

| Workflow        | Requests / result                                                                                                                                            |
| --------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Bootstrap       | GET `/api/auth/me` → GET `/api/workspaces/current` → GET `/api/research/initialization`; then GET `/api/auth/csrf` if needed                                 |
| Pre-auth action | POST `/api/auth/flow {}` → explicit action with its flow CSRF                                                                                                |
| Login           | POST `/api/auth/login {email,password}`; session cookie is HttpOnly, response CSRF stays in memory; authoritative bootstrap follows                          |
| Register        | POST `/api/auth/register {displayName,email,password,passwordConfirmation}`; generic verification instructions                                               |
| Verify/resend   | POST `/api/auth/email/verify {token,password?}` or `/email/resend {email}`; no session is issued                                                             |
| Recover/reset   | POST `/api/auth/password/forgot {email}` or `/password/reset {token,password,passwordConfirmation}`; generic recovery feedback, sign-in required after reset |
| Logout          | POST `/api/auth/logout {}` with session CSRF; if no session exists, a fresh flow supports explicit logout retry                                              |
| Google          | POST `/api/auth/google/start {returnPath:'/auth/complete'}`; navigate popup to returned authorization URL; backend handles GET callback and returns JSON     |

The popup's same-origin callback JSON is interpreted only as a result signal. User/workspace data is obtained again through ordered bootstrap; callback query parameters and user JSON do not grant frontend access. Provider tokens are never handled. Popup cancellation/expiry and identity collisions produce safe feedback. Live Google popup/opener policy remains a Mission 3 verification gate.

## State and security boundary

`AuthSession.state` is a readonly signal with `unknown`, `bootstrapping`, `unauthenticated`, `authenticated`, `workspace-denied` and recoverable `error` states. Authenticated state includes the safe user, PERSONAL OWNER workspace and read-only initialization status. `not_requested` initialization is metadata, not an instruction to seed. No POST initialization is performed anywhere in this mission.

`generation` is a readonly increasing counter. Beginning a login/action/bootstrap/logout or invalidating authentication cancels previous auth observables, clears in-memory security tokens and prevents late results from publishing. Coalesced bootstrap prevents duplicate guard requests. The interceptor captures generation before dispatch, so stale errors cannot invalidate a later identity. Research-store cancellation and cross-tab propagation remain Mission 2.

Relative `/api/` requests use browser credentials. Mutations carry JSON and `X-PhDQ-Auth: 1`; flow/session mutations also carry the appropriate in-memory `X-CSRF-Token`. Auth bootstrap is the deliberate no-CSRF exception. Neither Origin nor forwarding trust is rewritten. External requests receive none of these added headers. No opaque session credential, CSRF token, password, action token or provider token is saved to web storage. Existing theme preference is the only localStorage use.

Auth operations opt into local error handling so invalid credentials/action tokens do not become global expiry events. Other current-generation 401s invalidate authentication. Only explicit workspace access/permission codes change workspace access state on 403; CSRF/Origin/recent-auth errors retain their separate meaning. Rate limits and network/server failures use safe feedback rather than backend/provider messages. No mutation is retried automatically. Ambiguous logout remains an error until an explicit retry succeeds.

Action tokens are read from URL fragments, kept in the current component and removed from the visible URL with `replaceState`. Loading a page never consumes one. Verification/reset require form submission. Invalid, expired and consumed tokens share the backend's safe unavailable-link message. Cross-browser email verification can supply the current password. Password values are sent exactly; registration/reset validate 15–128 Unicode code points, bounded UTF-8 and matching confirmation without normalization/trimming/truncation. Token/password form signals are cleared on completion/destruction. Auth pages use `no-referrer`.

## Local runtime

Use Node 24 and the existing lockfile. `npm run start:auth` binds localhost:4300; no original proxy configuration is used. Exact `http://127.0.0.1:4300` is intentionally a different untrusted Origin. Same-origin cookies keep Path=/, HttpOnly, SameSite=Lax and the backend's local/HTTPS Secure policy. Account/session state is not added to the original frontend on 4200.

Browser tests reserve port 4300 only when unused, own their Angular process and disposable API/database, and close those resources afterward. Their real SMTP messages are synthetic `e-m1-<UUID>@example.test` recipients in the existing Mailpit. No persistent auth-dev account is registered, reset or used for login.
