# Feature 3.13 UX/UI review environment

Use the canonical Angular application at `http://localhost:4200` with the dedicated
synthetic backend on port 3000. The existing `proxy.auth.cjs` accepts only loopback
upstreams; no frontend or production configuration changes are required.

1. In `../phd-quest-backend`, follow [the demo guide](../../../phd-quest-backend/docs/feature-3.13/UX-DEMO.md)
   to build/setup once and run `npm run ux:start`.
2. In this repository, run `npm start` unless the canonical frontend is already serving 4200.
3. Open `/login` and sign in as `researcher@ux-demo.test`. Read its generated password
   locally from the backend's ignored `.artifacts/ux-demo/config.private.ejson` file.
4. Stop Angular with Ctrl+C; stop the demo backend using `npm run ux:stop` in the backend.
   Demo data and edits persist for the next review session.

The backend uses only `phd_quest_ux_demo`, fresh local keys and captured in-memory email.
The ordinary backend `npm start` is not the demo launcher and must not be used for this review.
Production remains authoritative for real research. Do not copy production sessions or
research into this environment. Do not publish demo credentials or private configuration.

This setup introduces no UX/UI changes. Future screen reviews can use the synthetic data
in desktop/mobile layouts and both existing themes, progressively adopting approved shared
patterns without changing the research rules.
