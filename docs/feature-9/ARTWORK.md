# Roadmap island artwork

**Current Phase 9.3 selection:** Fantasy Game uses `landscape-game-{dark,light}`
and `defense-fantasy-island-{640,1280}`; Anime Adventure uses `landscape-{dark,light}`
and `defense-anime-island-{640,1280}`. Normal renders flat cards without map artwork.
All research islands, signs and backgrounds are unchanged. The four new alpha-preserving
3:2 WebP derivatives total 575,802 bytes; `phase93-assets.manifest.json` records
their bytes and SHA-256 hashes. Existing Sharp performs proportional resizing and
conversion only. Two targeted built-in image generations used the owner-provided
two-mountain board, one per style, without iterations. Both foundations match the
new approved reference; Defense remains permanent metadata, not a research year.
The shared serpentine layout mirrors art while keeping dynamic text readable.
Trail anchors are Fantasy x22%/y74% and Anime x25%/y75% before mirroring.
Historical artwork and fingerprints below remain preserved unchanged.

### Phase 9.3 exact generation prompts

**Fantasy Game**

> Use the attached approved two-mountain reference board as visual source of truth. Produce ONE standalone transparent game sprite for PhD Quest, not a comparison board. Polished dimensional hand-painted fantasy-game art matching the reference's rock, vegetation, snow, lighting and purple shadows, no anime line art. Whole subject visible, natural proportional 3:2 landscape composition with adequate transparent margin, NO text, letters or UI. A blank wooden sign at foreground lower right for live HTML text. Trail entrance at the lower left of the terrain. Preserve a prominent recognisable purple graduation cap with golden tassel at the summit and a secondary golden flag. Use the LEFT snowy mountain reference: snow-covered icy mountain on a broad thick icy/snowy island foundation with purple rocky underside, bright icy peaks, a few snow-dusted evergreen trees and a winding pale trail. The cap is large and visually dominant. Foundation firmly supports the mountain. Do not include the green mountain. Keep sign around x68%-91%, y68%-81% and base in lower quarter.

**Anime Adventure**

> Use the attached approved two-mountain reference board as visual source of truth. Produce ONE standalone transparent game sprite for PhD Quest, not a comparison board. Polished dimensional hand-painted fantasy-game art matching the reference's rock, vegetation, snow, lighting and purple shadows, no anime line art. Whole subject visible, natural proportional 3:2 landscape composition with adequate transparent margin, NO text, letters or UI. A blank wooden sign at foreground lower right for live HTML text. Trail entrance at the lower left of the terrain. Preserve a prominent recognisable purple graduation cap with golden tassel at the summit and a secondary golden flag. Use the RIGHT natural mountain reference: detailed natural purple/grey mountain with snow at high peaks, green slopes and scattered evergreen trees, winding golden climbing trail, resting on a lush green island foundation with purple rock underside matching the existing research islands. Make the graduation cap at summit MUCH larger and clearly recognizable, replacing the tiny summit building in the reference; golden flag is secondary. Do not include the icy island. Keep sign around x68%-91%, y68%-81% and base in lower quarter.

## Historical Phase 9.2 appearance selection

Fantasy Game used `landscape-game-{dark,light}`
and `defense-summit-grounded`; Anime Adventure uses the preserved `landscape-{dark,light}`
and original `defense-summit` WebP assets. All islands/signs are shared. No artwork
was regenerated apart from one targeted Defense grounding edit in the final appearance/serpentine pass. Fantasy night uses CSS
brightness/saturation and a deep navy overlay. CSS alone retained a visible cloud
fringe, so one built-in edit replaced only that lower fringe with a firm snowy/rocky
foot. Peaks/cap/flag are preserved. Tight contact shadow remains; the temporary CSS
mask is removed. The summit artwork mirrors on reversed rows; its live text stays
unmirrored and moves to the matching sign. Trail anchors are appearance-specific;
the layout algorithm, semantic markers and interaction remain shared. Historical
generation prompts/fingerprints below are retained unchanged.

The grounded summit derivatives are `public/art/roadmap/defense-summit-grounded-{640,1280}.webp`,
180,838 bytes total, alpha-preserving and proportionally scaled by the existing
Sharp dependency. `grounded-assets.manifest.json` records SHA-256/byte evidence;
the original edit source is retained in ignored local evidence. This was the only
new image-generation call in the appearance/serpentine pass.

### Exact targeted grounding edit prompt

> Use case: precise-object-edit. Edit the provided PhD Quest snowy mountain sprite ONLY to correct its lower grounding. Keep the entire existing composition and 3:2 aspect, snow peaks, large purple graduation cap, gold tassel, small golden flag, upper warm halo, climbing trail and blank wooden sign unchanged in design and location. Remove ALL floating white cloud, fog, mist, blur and luminous rim around the mountain's bottom and lower side edges. Replace that lower fringe with a firm, low, broad, grounded natural foothill/base: pale blue/lavender solid rock and settled snow patches, restrained texture, clean non-glowing silhouette resting on a level ground footprint. No floating-island underside or suspended cliff; no pedestal/platform. Maintain the lower-left climbing trail entrance and the sign. Keep the same polished dimensional fantasy-game art, perspective, palette, lighting, proportions, and all recognizable summit details. Transparent background outside the actual mountain/base; no white cloudy halo at its foot. Do not add text or any other objects. This is one targeted correction, not a redesign.

Generated with the built-in image generation tool for Feature 9.2, based on the
owner-approved floating-island reference. No external asset pack, font/image
request, runtime generator or dependency was introduced. Final local assets are
`public/art/roadmap/{preparation,watchtower,observatory,temple,fortress}-{640,1280}.webp`.
All ten derivatives retain alpha and the source 3:2 aspect ratio; total 1,986,898
bytes. The existing development Sharp dependency performs proportional resizing
and WebP conversion only. Source PNGs remain preserved in ignored local evidence.
`island-assets.manifest.json` records derivative bytes and SHA-256 fingerprints.

## Shared generation prompt

> Production game illustration asset for PhD Quest, matching approved floating-island fantasy adventure board: polished hand-painted 3D isometric storybook game art, consistent soft left golden lighting, purple-indigo shadowed faceted floating rock underside, lush mossy bright green thick turf, textured stone, small stylized evergreen pines, scattered cobblestones and tufts. Elevated three-quarter isometric camera. Entire island visible, ample transparent margin, broad oval land platform extending forward with EMPTY OPEN GRASS in its front half for interface level markers added separately. Architecture occupies back half, never crowded. Warm inviting academically themed fantasy, mature polished quality, no geometric placeholder style, no black outlines, no text, no letters, no logo, no numbers, no interface, no paths or markers baked in. True transparent background. Consistent landscape 3:2 composition.

## Per-asset subjects appended to the shared prompt

- **Preparation:** PREPARATION CAMP: a glowing amber triangular canvas tent with wooden poles, rolled sleeping mat, tiny campfire, rough wooden signboard with NO writing, tall pines behind; a few books and a lantern. Unique camp, no buildings.
- **Watchtower:** WATCHTOWER: a single charming round pale grey medieval stone lookout tower, purple slate roof details, crenellations, small purple pennant, wooden notice board, clustered pines and low stone wall. Modest exploratory outpost, not a large castle.
- **Observatory:** OBSERVATORY: round cream stone observatory, shimmering lavender-blue hemispheric dome, brass telescope pointing toward upper right, violet crystalline quartz cluster to right, pines to left. Detailed scholarly astronomical landmark.
- **Temple:** TEMPLE: elegant pale cream classical knowledge temple with four stone columns, triangular pediment with small golden emblem, warm glowing interior, purple flowering trees on each side, stairs to broad open lawn. Scholarly sanctuary.
- **Fortress:** FORTRESS: advanced miniature fantasy stone castle with two crenellated towers and a central keep, purple pennants and banners, warm window light, small conifers framing it. More substantial than watchtower, coherent same art family.

## Reuse and visual limits

The year picker uses the same painted files as the map. Size variants preserve
proportions, with responsive raster resolutions and layout/terrain tiers rather
than new architectural drawings. Additional foreground tiers use an SVG window
onto the same painted turf/rock, without stretching the landmark. This supports
large valid years while retaining 48px controls. Very large years deliberately
look like connected terraces under one year landmark. The illustration family
matches the reference's perspective, materials and palette; it is bespoke art,
not a pixel-identical extraction. Deadline/number/status overlays remain semantic
HTML and SVG, independent of the artwork.

## Final visual refinements

Generated with the same built-in tool; original island assets are unchanged.
New assets: `public/art/roadmap/defense-summit-{640,1280}.webp`,
`landscape-{dark,light}.webp`, and code-native `island-sign.svg`.
The summit retains transparency and its 3:2 proportions. Its golden flag and
blank wooden sign are painted; “PhD Defense” is live accessible HTML on that sign.
The mountain has a grounded base, not a floating-island underside. Theme-specific
landscapes provide receding ranges, gradient haze, clouds and soft light. They
remain static, with proportional cover sizing and no repeating landscape seams. The reusable SVG fantasy
sign separates ornament from dynamic year/title text and supports style-specific
anchors. Its decorative frame can grow vertically independently of live text;
the illustrated islands and summit always retain their own proportions.
`visual-assets.manifest.json` records final sizes and SHA-256 hashes.
Source PNGs remain in ignored local evidence. Only proportional resizing and WebP
conversion use the existing Sharp dependency.

### Exact generation prompts

**summit**

> Use case: stylized-concept. Production game artwork for PhD Quest, polished hand-painted fantasy adventure map, matching soft dimensional isometric islands with purple slate rock, mossy greens, warm gold lighting, painterly textures and crisp charming details. No typography, letters, UI, markers, watermarks or logos. Standalone mountain summit destination, NOT a floating island. Broad rugged lavender and violet mountain slopes continue down to a broad natural mountain base, snowy ridgelines, layered shaded stone faces, small evergreen trees on lower shoulders, softly glowing gold flag at the peak beside a tiny purple-and-gold graduation cap-shaped monument. No building. Strong detailed central mountain triangular silhouette. At lower right foreground a small ornate empty carved wooden scroll sign on two stakes, blank surface for live HTML text, do not write anything. Landscape 3:2 composition, whole mountain visible, transparent background, generous transparent margins, same scale and perspective as illustrated research islands. Mountain grounded in mist at base; no suspended rocky underside.

**dark**

> Use case: stylized-concept. Production game artwork for PhD Quest, polished hand-painted fantasy adventure map, matching soft dimensional isometric islands with purple slate rock, mossy greens, warm gold lighting, painterly textures and crisp charming details. No typography, letters, UI, markers, watermarks or logos. Wide 3:2 decorative landscape background only for nighttime adventure map. Several receding mountain ranges with intricate organic craggy ridgelines, deepest distant indigo peaks through lavender atmospheric haze, midground violet foothills, foreground softly lit purple cloud banks and mist, drifting layered clouds at upper edges, very subtle warm golden horizon glow at lower right. Quiet deep navy/purple sky and subdued middle open space for foreground islands and readable labels. Rich layered painterly landscape, soft gradients and dimensional light, NOT flat geometric polygon silhouettes. No floating islands, no buildings, no characters, no flags. Full bleed opaque backdrop.

**light**

> Use case: stylized-concept. Production game artwork for PhD Quest, polished hand-painted fantasy adventure map, matching soft dimensional isometric islands with purple slate rock, mossy greens, warm gold lighting, painterly textures and crisp charming details. No typography, letters, UI, markers, watermarks or logos. Wide 3:2 decorative landscape background only for daylight adventure map. Several receding mountain ranges with intricate organic craggy ridgelines, distant pale periwinkle peaks through lilac atmospheric haze, midground muted violet foothills, foreground softly lit pearl lavender cloud banks and mist, drifting layered clouds at upper edges, subtle warm golden morning horizon at lower right. Quiet pale blue/lilac sky and subdued middle open space for foreground islands and readable labels. Rich layered painterly landscape, soft gradients and dimensional light, NOT flat geometric polygon silhouettes. No floating islands, no buildings, no characters, no flags. Full bleed opaque backdrop.

## Final visual acceptance correction

Current active artwork uses `defense-summit-v2-{640,1280}.webp` and
`landscape-game-{dark,light}.webp` in `public/art/roadmap/`.
Only the Defense destination was regenerated; all five island illustrations,
picker assets and sign artwork are unchanged. Exactly one alternative was
generated per background theme. Both alternatives were selected because their
simple layered ridges, soft clouds and gradients are quieter and closer to the
approved fantasy-game dashboard than the detailed coastal scenery. Light mode
includes visible sunlight. Previous backgrounds and summit versions remain
preserved with their original fingerprints. `final-visual-assets.manifest.json`
records the four new derivatives (301,232 bytes total).

The summit is predominantly snow and ice with a visually dominant purple
mortarboard, a recognizable gold tassel, and a secondary small golden flag.
The label is still live HTML on the blank wooden sign. The connector joins the
painted trail at its lower-left foot (approximately 5.5% of canvas width and
87.5% of canvas height). The mountain stays proportionally scaled and decorative.

Cross-row and destination trails use interpolated cubic curves through safe
outer corridors. Each connection renders once as a subtle 2px dashed stroke:
warm muted light in dark mode and muted violet in light mode. There is no backing
stroke, glow, animation or new interaction. Banners and markers are unchanged.

Generated using the built-in image tool; originals remain in ignored local
evidence. Existing Sharp only resizes proportionally and converts to WebP.

### Final prompt set (one attempt per theme)

**defense**

> Use case: stylized-concept. PhD Quest fantasy adventure dashboard asset, matching the approved polished storybook-game concept board: soft dimensional painted game illustration, clean sculpted shapes, cohesive purple-indigo shadows and warm gold highlights. NOT anime, NOT realistic detailed landscape painting, NOT line art, NOT flat geometric wireframe. No words, letters, logos, UI or watermark. A single prominent grounded snow-covered mountain destination, whole mountain fully visible in a 3:2 transparent-background composition. Simple broad triangular mountain, a few clean icy blue and lavender peaks, generous bright white snow caps, restrained rock detail, no trees, no buildings, no vegetation, no clutter. A LARGE instantly recognizable purple academic graduation cap resting prominently at the summit: broad square mortarboard angled in perspective and a clearly visible golden tassel. The cap is the heroic focal point, roughly one quarter of mountain width, with a subtle warm halo. A small golden flag on a slim pole beside it is secondary, never larger than the cap. A simple winding climbing trail approaches from lower LEFT at approximately 20% of canvas width and 79% canvas height, rises towards the cap. Broad grounded snowy base fades softly to transparency, NO floating-island underside. A small simple blank wooden banner/sign near lower right with no writing, positioned about x69%-92%, y71%-85% of canvas for HTML label. Rounded polished game rendering, readable at small size. Transparent margins. Match approved dashboard concept with snow mountain, dominant cap and secondary flag.

**dark**

> Use case: stylized-concept. PhD Quest fantasy adventure dashboard asset, matching the approved polished storybook-game concept board: soft dimensional painted game illustration, clean sculpted shapes, cohesive purple-indigo shadows and warm gold highlights. NOT anime, NOT realistic detailed landscape painting, NOT line art, NOT flat geometric wireframe. No words, letters, logos, UI or watermark. Wide 3:2 atmospheric background only. Original approved fantasy-game dashboard mood: quiet deep navy-to-purple gradient sky, three or four simplified rounded mountain ranges receding into purple haze, soft sculpted lavender cloud banks framing the bottom and corners. Gentle moonlit gradients and subtle volumetric depth. Broad uninterrupted calm central negative space for highly detailed foreground islands. Subdued low contrast, softened edges, very little texture, no tiny rocks or vegetation, no water/coastline/islands, no buildings, no stars competing with controls. Mountains understated and layered, not sharp triangular silhouettes. Full bleed opaque image.

**light**

> Use case: stylized-concept. PhD Quest fantasy adventure dashboard asset, matching the approved polished storybook-game concept board: soft dimensional painted game illustration, clean sculpted shapes, cohesive purple-indigo shadows and warm gold highlights. NOT anime, NOT realistic detailed landscape painting, NOT line art, NOT flat geometric wireframe. No words, letters, logos, UI or watermark. Wide 3:2 atmospheric background only. Daylight version of original approved fantasy-game dashboard mood: quiet pale periwinkle-to-cream gradient sky, three or four simplified rounded mountain ranges receding into lilac atmospheric haze, soft sculpted white and lavender cloud banks framing bottom and corners. A visible warm golden sun in the UPPER RIGHT, with diffused sunlight gently lighting mountain edges. Broad uninterrupted calm central negative space for highly detailed foreground islands. Subdued low contrast, softened edges, very little texture, no tiny rocks or vegetation, no water/coastline/islands, no buildings. Mountains understated and layered, not sharp triangular silhouettes. Full bleed opaque image.
