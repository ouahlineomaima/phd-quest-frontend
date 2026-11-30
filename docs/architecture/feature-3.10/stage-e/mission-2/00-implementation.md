# Mission 2 implementation

The approved `feat/auth-stage-e` worktree now mounts the existing research application under `/app/...`. Public authentication stays outside the research shell. Direct Google registration uses the same backend OIDC flow as login, without a password or display-name form requirement.

The dedicated account page displays the server's profile, personal workspace, verification status and connected methods. It lists current/other sessions, supports individual revocation and sign-out everywhere, and provides the existing password reauthentication command or deliberate Google sign-in. Google linking is explicit and requires the backend's recent proof. Unsupported profile editing, password changes, unlinking and deletion are not introduced.

First login follows persisted initialization intent, never collection counts. Setup offers confirmed defaults, the existing backup preview/replace workflow, or persistent empty intent. The menu exposes setup later. Empty intent preserves all records and permits deliberate later defaults; restore intent cannot be overwritten by either choice.

Dashboard, weekly planning/tasks, unified goals, roadmap, skills, supervisors/meetings, focus, achievements, settings/backups and Help retain their existing components and business services. Navigation and links use the protected namespace. The header displays the authenticated account menu. Both themes and the existing desktop/mobile shell are retained.

Focus recovers from the current account's server timer. Disposal, logout, browser navigation and offline errors perform no pause/stop command. A confirmed discard uses the existing quoted version, preserves history and prevents later application. Unowned legacy local timer data is cleared rather than adopted into an authenticated account.

Backend additions are limited to explicit empty initialization intent, safe connected-method names and trusted response context headers. No dependencies, new collection/index, infrastructure, real account designation, migration, deployment, merge or push are added. The original stopped frontend/backend remain stopped. See the state contract and verification report for enforcement, evidence and limits.
