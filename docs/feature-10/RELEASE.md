# Feature 10 — Accepted release

The owner accepted Phases 10.1–10.4 on 2027-01-01. Reuse their recorded automated,
both-theme/mobile browser and manual acceptance evidence. Publication to main and
main-to-production PRs is authorized; merging/deployment requires owner approval.

Accepted functionality: personal and tracked challenges, templates, challenge celebrations,
shared Freeze inventory/history and automatic streak protection, Classic/High Stakes rewards,
deferred penalties, net-versus-earned XP presentation and final competition/history corrections.
Permanent copy/UX principles are in AGENTS.md. Help & Guide and Design System match the
accepted UI; no deferred behavior is presented as already available.

Deferred, not implemented: D29 remove creator consent checkbox (creation implies consent,
invitees still explicitly accept); D30 replace visible View payments with View deductions
in a three-dot menu if useful; D31 dedicated shared Rewards page; D32 cumulative lost XP
in the header popover separately from pending debt. Current accepted behavior remains intact.

Canonical backup/index/compatibility and backend-first release instructions are in backend
docs/feature-10/RELEASE.md. No new environment values or destructive migrations. Full
operational backup is mandatory before deployment. Keep SSE/Web Push disabled, preserve
existing security/email configuration and prefer compatible forward fixes after accounting
writes. Research-only restore cannot reverse financial history.

Non-destructive production smoke: sign in, navigate Challenges/Rewards/Activity/Competitions,
verify list/detail reads and existing research history, inspect responsive themes and open/
cancel forms or invitation confirmation without saving. Do not manufacture research activity,
send email, accept High Stakes, apply time, consume inventory or create penalties in the real
workspace. Local synthetic acceptance remains the mutation evidence.

Private fixtures, credentials, acceptance guides, screenshots, logs and Feature 6 experiments
are excluded from publication. No PR merge, production access or deployment is authorized here.
