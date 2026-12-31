# Feature 9.2 — Local implementation

Owner acceptance complete, including all visual refinements. This historical phase
record is complemented by PHASE-9.3.md and the final RELEASE.md.

The progression page now uses illustrated Camp/year islands and connected semantic
level markers. Management and its accepted editors remain separate; island
pickers use actual asset previews. `adventure-layout.ts` owns bounded responsive
coordinates, serpentine rows, title space and additional painted terrain tiers.
`AdventureMap` observes only its container width; `LevelMarker` separates
progression/revalidation from optional presentational deadline state. No deadline
API, persisted date, reminder behavior, external image request or dependency is added.

Checkpoint corrections include Add above progress, independent evidence saving
(including locked levels and clearing), no repeated bottom status, unchanged
goal-independent validation eligibility and compact explicit validation/invalidation
confirmation. Existing server revision/ownership/history/reward safeguards remain.

See backend `docs/feature-9/PHASE-9.2.md` for exact eligibility, additive command,
verification, limitations, compatibility and manual acceptance checklist. Artwork
prompts/fingerprints are in `ARTWORK.md`. Help & Guide and Design System are updated.
Owner acceptance pending. No commit, push, production access or deployment.

## Final visual refinements

Theme-specific painted landscapes replace geometric mountains. Decorative SVG
signs sit beside each style's landmark, with dynamic HTML year numbers/titles;
long signs grow upwards with reserved space and keep marker targets clear.
Shared marker tooltips now read “Level N: title. Status”, with a deadline only
when supplied. Accessible names and existing browser selectors use the same
concise Level wording.

A permanent grounded mountain summit follows every research year in responsive
placement. It has a golden flag and live PhD Defense text on its painted sign;
the incoming trail sits behind the illustration. It is never a research year or
interactive progression node and is unaffected by level completion. No defense
date, persistence, management controls, reward or reminder is introduced.

Help & Guide and Design System explain the decorative destination and reusable
landscape/sign patterns. Updated artwork prompts/fingerprints are in ARTWORK.md
and visual-assets.manifest.json. Existing backend/management/checkpoint evidence
is reused; no backend application changes are necessary for these refinements.

## Remaining visual acceptance corrections

Connections now use one subtle 2px dashed line with smooth cubic curves, without
the brown backing or glow. Mobile same-gutter connections use continuous bends;
the final connection approaches the lower-left painted climbing trail, routing
around the mountain base when the last research island is to its right.

Only Defense artwork was regenerated: simpler snow-covered icy peaks, a large
recognizable graduation cap with gold tassel, and a smaller golden flag. Live
destination text and all permanent/decorative behavior remain unchanged.
Exactly one background alternative per theme was generated and selected after
comparison: quieter fantasy-game ridges, gradients and clouds, with sunlight in
light mode. Previous assets/fingerprints are retained. Accepted islands, banners,
markers, picker and all management/progression behavior are unchanged.

The three affected layout tests passed, including curve/order and permanent
destination checks. Scoped ESLint/Prettier and the frontend production build
passed. Isolated visual checks cover desktop/mobile, both themes, long titles,
empty years, varying counts, single-stroke curved paths and destination placement.
Fresh captures/results are in backend `.artifacts/feature-9-2/final-acceptance/`.
Unaffected backend and mutation evidence is reused. Help & Guide impact assessed:
existing navigation/status/destination instructions remain accurate; no new
user-facing operation requires instructions. Artwork prompts/manifests, Design
System and phase notes are updated. Phase 9.3 remains excluded; no publication.

## Final appearance and serpentine pass

Manage roadmap now offers Fantasy Game (default) / Anime Adventure. Both reuse
one layout/component, shared islands/signs/markers and separate light/dark art.
Anime reuses the original detailed backgrounds and original summit. Fantasy night
is darkened with CSS. One targeted built-in edit removed the Defense cloud fringe,
preserving peaks/cap/flag; previous assets are retained. No islands or backgrounds
were regenerated. See ARTWORK.md for the prompt and grounded asset fingerprints.

Desktop island rows and marker coordinates alternate direction. Mirroring is
visual only: arrays, numbering, identities and DOM/keyboard order stay unchanged.
Tier rows mirror with the island; mobile stays top-to-bottom. Cross-row connectors
use the appropriate incoming/outgoing side. Summit art mirrors with reversed rows,
while live text stays readable and uses the matching sign/trail anchors.

Appearance persists in the existing authenticated user/workspace preferences
collection through a small guarded subresource. It has its own edit version so
notification setup/drafts/versions and reminder schedules remain untouched. Stale
or failed saves stay contextual and require explicit reload; no automatic retries.
Backend must precede frontend. There are no new environment variables or collections.
The existing startup initializer applies the additive preferences validator;
research backups/templates and all roadmap/progression contracts are unchanged.

Help & Guide now explains the selector and desktop/keyboard order. Design System
and backend phase notes describe the shared layout and preference compatibility.
Owner acceptance pending; all changes remain local and uncommitted.

Verification: four layout tests and the focused backend preference integration
passed. The final isolated browser pass passed all four appearance/theme combinations,
reload persistence, both responsive layouts, variable/empty years, long titles and
terrain tiers, with zero page errors, external requests or validation mutations.
Screenshots/results: backend `.artifacts/feature-9-2/appearance-acceptance/`.
Backend build/declarations, final frontend build and scoped lint/format passed;
21 current/historical asset fingerprints verified. The synthetic acceptance runtime
was resumed on port 4312 without reseeding its existing database. No further art
attempts, experiments, Phase 9.3 work or production operations were performed.
