# Feature 3.11 — Premium landing page and onboarding

Implemented in the original canonical frontend. The updated public home page is available at http://localhost:4200; the authenticated backend remains on port 3000. Existing runtime processes, configuration and database are retained. No provider, account or research changes were made.

## Implementation

- The approved dark/light mockups guide the composition: existing application logo, local fonts and theme tokens, solid content surfaces, violet mesh gradients and restrained SVG waves. Responsive navigation retains Features, theme switching and authentication actions on mobile.
- Hero and fictional dashboard preview, four feature cards, three setup steps, four keyboard-accessible FAQs and final CTA. Signed-in visitors receive Open dashboard. Preview values are static and never load research records; the existing session bootstrap supplies identity/workspace metadata only.
- The reusable `ProductVideo` component renders no section, placeholder or controls while `Landing.productVideo` is `null`. A future real MP4, poster and caption asset can enable it between Features and How it works.
- Onboarding receives matching surfaces and accents. Existing default initialization, explicit backup restoration, empty-workspace choice, authentication guards and session behavior are unchanged.
- SEO title/description, Open Graph/Twitter metadata and a synthetic 1200×630 social image are included. Public-domain absolute URLs remain a deployment concern for Feature 3.12; no production hostname is invented.
- Footer includes the existing logo and copyright. No legal policies/routes currently exist, so none are fabricated; redundant navigation and invented contact information are omitted.

## Focused verification

| Check                                                                               | Result                                                                             |
| ----------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------- |
| Frontend production build                                                           | PASS, one build; 309.85 kB initial bundle, landing lazy chunk 31.94 kB             |
| ESLint on affected TypeScript, template and browser harness                         | PASS, zero warnings                                                                |
| Formatting and diff whitespace                                                      | PASS on all changed text files                                                     |
| Existing runtime availability                                                       | PASS, HTTP 200 at 4200 and direct/proxied backend health on 3000; no restart       |
| Focused browser checks                                                              | PASS: five scenarios (six Node test entries including parent), zero failures/skips |
| Landing layouts/themes                                                              | PASS at 1440, 768 and 390px in dark/light; 320px narrow-layout check               |
| Theme persistence, navigation, login/register CTAs and native FAQ keyboard controls | PASS                                                                               |
| Reduced motion and skip link                                                        | PASS                                                                               |
| Sampled feature, FAQ and primary-button text contrast                               | PASS, at least 4.5:1 in both themes                                                |
| Signed-in dashboard link and public preview separation                              | PASS with synthetic session responses; no research requests from landing           |
| Onboarding choices/layout                                                           | PASS in both themes at 1440 and 390px; no initialization/restore actions executed  |

Browser evidence is in [browser-evidence.json](browser-evidence.json). Every API request was fulfilled by an isolated browser fixture; provider requests were blocked. No real account session, copied cookie or research data was used. Screenshots and the social asset contain fictional examples only. Tests exercised the existing development runtime at 4200; the production build is a separate compilation check, not a production deployment. No redundant auth/provider or Stage A–F regression suite was run. Screen-reader and non-Chromium coverage are not claimed.

## Screenshots

| Layout                     | Dark                                           | Light                                           |
| -------------------------- | ---------------------------------------------- | ----------------------------------------------- |
| Landing desktop            | [1440px](screenshots/landing-dark-1440.png)    | [1440px](screenshots/landing-light-1440.png)    |
| Landing tablet             | [768px](screenshots/landing-dark-768.png)      | [768px](screenshots/landing-light-768.png)      |
| Landing mobile             | [390px](screenshots/landing-dark-390.png)      | [390px](screenshots/landing-light-390.png)      |
| Onboarding desktop         | [1440px](screenshots/onboarding-dark-1440.png) | [1440px](screenshots/onboarding-light-1440.png) |
| Onboarding mobile viewport | [390px](screenshots/onboarding-dark-390.png)   | [390px](screenshots/onboarding-light-390.png)   |

Onboarding retains the application's scrolling content area; mobile screenshots show its initial viewport. All three choices remain available by scrolling.

## Acceptance and synchronization

Feature 3.10's five final runtime checks are recorded as PASS — user validated, and its closure is committed separately in the backend documentation. Features 3.10 and 3.11 are completed and Feature 3.12 preparation is accepted. The user now explicitly authorizes Git synchronization of `main` and matching `production` branches; final branch hashes/results are reported in delivery. Existing local-only recovery and Docker/Mailpit exceptions remain documented; no new recovery verification is claimed here.

Manual acceptance: review the landing page in both themes on desktop/mobile, open a FAQ, follow Sign in/Get started, and confirm Open dashboard with your existing session. New-account onboarding keeps its existing choices; no account creation or research replacement is necessary for visual acceptance. The future video section must remain absent.

**FEATURE 3.11 — COMPLETED AND ACCEPTED, 2026-12-02.** Existing verification/screenshots above remain historical evidence. Feature 3.12 preparation is accepted; Git publication is separately authorized. Cloud deployment and data transfer remain unauthorized.
