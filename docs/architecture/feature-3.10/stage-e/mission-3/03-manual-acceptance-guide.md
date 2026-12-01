# Manual acceptance guide

**STAGE E MANUAL ACCEPTANCE APPROVED - 2026-12-01, user-confirmed.** The existing-account live workflows passed and the user subsequently approved Stage E manual tests and closure. The Docker/Mailpit exception is explicitly accepted. The instructions below are retained as a record/reference, not a request to repeat completed actions. Separate live signup, unavailable engines and specific screen-reader execution are not claimed as passed.

## Existing account and live delivery

1. Open Verify email / resend verification. Enter the email already registered; do not register again. Request one new verification link after activation. Confirm receipt in the real inbox through Resend. Generic feedback alone does not prove delivery; sanitized `delivery_failed` means delivery still needs investigation.
2. Open the newly received link in the browser that requested it, then explicitly confirm verification. Do not share the link/token or use a scanner's preview as proof. Confirm verified status. Stop on a different-account warning; do not delete or recreate the account.
3. Sign in with the existing password. If setup is pending, choose **Continue without defaults**. Keep this destination free of default research and test records for future migration. No real-data migration is authorized.
4. In Account, note user/workspace identifiers locally. Do not publish them. Confirm verified status and the existing password method. Review sessions and recent-authentication controls without revoking unrelated sessions unnecessarily.
5. Choose **Account → Connected Accounts → Link Google**. Reauthenticate with the existing password if requested. Deliberately consent using the authorized Google test user. Confirm both methods appear and the user/workspace identifiers are unchanged. Never treat matching emails as automatic linking.
6. Sign out, then use **Continue with Google**. Confirm return to the same account and workspace, with no duplicate account or default research. If a popup is blocked or correlation fails, record a sanitized browser/error description; do not unlink/recreate the permanent account to retry.
7. Sign out and request password recovery once. Confirm real delivery and the safe message. **Do not complete a password reset for this permanent account without separate authorization.** A request/delivery check is sufficient for this gate; synthetic automation covers reset semantics.

Google signup with a new identity is a separate PENDING item. It requires an explicitly authorized second Google test identity and its own allowed delivery/provider setup. Do not unlink or repurpose the permanent account to simulate signup. Report an authorization/availability limitation if a second identity is not supplied.

## Visual, functional and accessibility acceptance

Review Welcome, registration, verification, login, recovery, journey setup and Account, then the protected dashboard, weekly plan, Goals, Roadmap, Skill Tree, supervisors/meetings, Focus, Achievements, Settings/backups and Help. Preserve the permanent destination's clean research state: inspect empty screens there, and use separately created synthetic accounts for research edits, imports or timer mutations. Do not import real research as an acceptance shortcut.

Check desktop and a narrow mobile viewport in dark and light themes: readable text, no clipped controls or horizontal overflow, appropriate toast placement, menus/dialogs, empty/loading/error feedback, and clear separation between calculated progress and manual validation. User review is required even where automated screenshots and computed checks pass.

Using only the keyboard, verify visible focus, Tab/Shift+Tab order, account-menu operation, popup return, dialog entry/close/focus restoration, form labels/errors, password visibility and skill drawer tabs. With the user's supported screen reader, verify headings/landmarks, field names, error/status announcements, toast behavior, dialog names and focus return. Do not claim screen-reader acceptance from DOM assertions alone.

Edge and Chrome automation cover the installed Chromium family. Record manual browser/version results. Firefox/WebKit checks require those engines to be available; do not download or introduce new dependencies automatically. Real Google popup/COOP behavior is part of live manual acceptance. Production proxy/domain/Secure-cookie behavior remains deferred to a separately authorized deployment phase.

## Report without private data

For each step, report PASS, FAIL or PENDING and a brief sanitized observation. For identity continuity, say only whether identifiers stayed the same. Never send passwords, keys, cookies, action URLs/tokens, private identifiers or inbox screenshots. Distinguish the authorized verification/link/session/workspace-intent changes from unintended mutations. Any later read-only preservation comparison must explicitly account for those authorized changes.

The user has supplied live results and explicit final manual-test approval. The final matrix records acceptance, the accepted preservation exception and disclosed unexecuted checks. No more manual actions are requested for the accepted closure scope. This acceptance does not authorize Stage F, migration, deployment, merge or push.
