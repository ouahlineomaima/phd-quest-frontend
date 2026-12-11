# Feature 4 — frontend and local acceptance

Implemented and finally accepted locally on main. See [FINAL-ACCEPTANCE.md](FINAL-ACCEPTANCE.md) for the user's43/43,14/14 and 22/22 approval and local closure. Feature 3.15 remains the parent baseline at frontend `773fc22` / backend `d91107e`. No push, PR, production configuration change, deployment or real-data migration.

Final manual-feedback corrections are documented in [REFINEMENTS.md](REFINEMENTS.md), with the deferred event transport in [FEATURE-6-BACKLOG.md](FEATURE-6-BACKLOG.md). Backend `REFINEMENT-VERIFICATION.md` is the current verification report; the initial acceptance report remains historical evidence. Add friend now sends directly with toast-only errors, creation is single-step, and user-facing personal departure is labelled Leave competition. Profile footnotes are in Help instead of every drawer.

## Application integration

- Social sidebar group: independent `/app/friends` and `/app/competitions` pages. Existing layout, profile menu and research groups are retained. `/app/notifications` is reached through the header bell, without another sidebar entry.
- Friends: exact email/code lookup, own code/copy, accepted/incoming/outgoing counts, paginated search, explicit request lifecycle confirmations, limited aggregate profile drawer and all five server-ranked metrics/three periods. Missing history stays distinct from zero.
- Competitions: active/upcoming/victory summaries; four paginated lists; race/challenge forms; accepted-friend picker with selections retained across pages/search; explicit rule-renewal review; separate invitation requests with partial-success recovery. Drawer tabs Overview/Leaderboard/Participants use server permissions, versions, ranks, units and finalization flags. No private-profile links are exposed to non-friend participants.
- Notifications: recent panel/history, read/unread/all-read, current contextual actions, visible-only 30-second polling and immediate refresh after relevant actions/return. Polling never overlaps; a queued refresh follows an in-flight request. Read-state changes do not invalidate competition/friend data. Every contextual action is reauthorized server-side.
- Settings restoration preview explicitly discloses forfeiture of unfinished competition participation, including the backend's affected count. Research backup JSON formats remain unchanged.

`SocialData` and `NotificationsState` are scoped to the existing private shell generation, not root caches/localStorage. Logout/account switching destroys private views and polling, cancels requests and clears signals. The existing HTTP scope now distinguishes exact social account routes from research workspace routes: both require the correct session; social responses additionally require the correct authenticated user, and research responses retain workspace checks. Social mutations do not emit research-change notifications or invalidate research preview proofs.

The editor captures the version at opening. Background polling cannot silently replace that version while a draft is being edited. Ambiguous saves are never automatically retried. A saved competition plus a failed invitation retains pending selections and requires inspection before retrying invitation commands. No client scoring/winner calculation, sharing permissions or automatic research actions.

## Minimal backend integration additions

See backend `docs/feature-4/API.md`: recipient-owned Friends summary; owned competition summary; bounded page enrichment with counts, own score/rank, creator display name, eligible leading score, visible winner names and permitted actions. Participant metadata is fetched in bounded bulk queries, not one detail request per card. Pending invitees cannot obtain other participants' scores/names through the new card fields.

An explicit guarded local acceptance database option was needed because the existing development validator deliberately admitted only the ordinary auth-dev and UX-demo database names. This option accepts only one fixed loopback database, ports4200/3000, Mailpit and a matching ownership marker; live providers/production mode are refused. Existing runtime/production defaults remain unchanged.

## Design System and Help & Guide impact

Reuse existing Select, SectionTabs, StatusChips, Pagination (five items), ActionMenu, Tooltip, icons, FormValidation, badges/progress, native modal/drawer classes, dates/durations and global toasts. Social dialogs share one feature-local lifecycle wrapper for fixed header/footer, body scrolling, focus return and dirty-state protection. Destructive confirmation uses the existing destructive button variant.

The real browser workflow exposed nested native popover reentrancy when focus restoration opened a Tooltip during another show operation. Shared tooltip focus/handoff presentation is deferred to the next microtask in the same frame; existing owner/generation checks cancel superseded or destroyed opens. Pointer delay, Escape, viewport placement and shared single-tooltip ownership remain unchanged.

**Help & Guide updated in this cycle** with Friends privacy/requests/cooldown, leaderboard history/units, competition types/lifecycle/rule renewal/withdrawal/finalization, notifications/email limitations and restore forfeiture. Existing AI Agent Toolkit/weekly-plan JSON contracts do not change: social scores, relationships and competition evidence must never be generated by plan import.

## Verification and acceptance

Focused unit/contract checks cover private response authority, visible polling/queue/disposal, metric presentation, native tooltip reentrancy, local environment refusals, summary/card privacy and immutable result visibility. Real browser workflows use the canonical frontend with actual backend APIs in an owned disposable copy of the synthetic acceptance fixture; API responses are not fabricated. This preserves the reusable manual acceptance database. Previous accepted scoring/research suites are reused rather than rerun wholesale.

Final build/lint/format, browser results, screenshots and preservation evidence are recorded in the backend `docs/feature-4/FRONTEND-ACCEPTANCE.md` after verification. Representative screenshots remain ignored under `.artifacts/feature-4/screenshots/`; no credentials are committed.

## Limitations / production prerequisites

Multi-account research sharing is not implemented. Statistics expose retained coverage rather than reconstructing lost history. A sleeping backend delays lifecycle materialization/notifications; the UI distinguishes provisional and finalized outcomes. Competition creation and invitations are separate transactions, with explicit partial-success handling. Fixed creator timezone and conservative invitation capacity follow backend V1 rules.

Production is unchanged. Unrestricted email needs a verified sending domain and explicitly approved provider configuration; existing restricted-beta admission/verification policy remains in force. All previously documented evidence/backup/rollback and new-reader restrictions still apply. Local Mailpit delivery is synthetic only; it is not proof of production deliverability.
