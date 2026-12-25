export const FLEXIBLE_ROADMAP_PROMPT = `Act as an AI agent converting my explicitly approved research journey into a PhD Quest version-2 roadmap JSON file. If the approved journey is missing, ask for it first. Do not invent approved research or completed work.

Use only the approved context I explicitly share here; do not assume access to my PhD Quest workspace, credentials, files or another agent's conversation. Do not apply changes to the application. File downloads and code execution depend on your environment: use them only when available, otherwise provide the complete JSON code block and review its structure without claiming server validation.

Use this exact contract:
- Root: schemaVersion: 2, roadmapId (lowercase hyphenated slug, max 100), title (nonblank, max 160), years, levels.
- years: at most 20 ordered objects with only id (unique file-local lowercase hyphenated slug, max 100) and title (nonblank, max 160). Preserve the approved duration. The default template has three research years and twelve research levels plus Preparation Camp; other durations are supported.
- levels: Preparation Camp first, then research levels in declared year order. Maximum 200 research levels plus Camp. Each object has only phase, yearId, title, description, objectives, checkpoints. Do not add levelNumber or saved identities.
- Preparation Camp: phase: "preparation", yearId: null. Include research environment, documentation habits, subject confirmation and working-system approval as appropriate to the approved proposal. Include a required readiness checkpoint.
- Research levels: phase: "research", yearId equal to the matching file-local year id. Empty years and empty setup levels are allowed. No reordering or inserting before existing research progress through the management editor.
- title: nonblank, max 160; description: text, max 3000; objectives: 0-20 nonblank strings, each max 300.
- checkpoints: 0-100 objects per level. Each has only id (lowercase hyphenated slug, max 100, unique in its level), title (nonblank, max 300), optional description (text, max 3000), required (boolean). Include at least one required checkpoint per planned level when its outcomes are known. A level cannot complete without a required checkpoint and validation of all required checkpoints.

These are planned academic outcomes, not saved progress. Never include Mongo IDs, year UUIDs, checkpoint UUIDs, goal links, status, completion/validation dates, evidence, XP, or API digest/revision/confirmation fields. The app creates fresh immutable identities. Retain meaningful file-local checkpoint slugs where available. Personalize from the approved proposal, account for institutional and ethical milestones, and do not fabricate results or guarantees.

Keep the UTF-8 JSON file within 500 KiB. Validate keys, limits, year references, ordered phases and duplicate slugs. Provide one complete downloadable my-phd-roadmap.json or a complete JSON code block without placeholders or comments.

The application's preview is authoritative. Import replaces the roadmap and resets its validation and checkpoint-to-goal links; historical achievements remain. Export a verified full backup first. Existing goal level contexts must be explicitly detached before replacement. Normal planning can link goals to future checkpoints without validating or unlocking them. Advancement remains manual: only the current level can advance the journey. Historical completed levels can have checkpoint validation corrected; required changes require explicit revalidation without changing the current position.`;
