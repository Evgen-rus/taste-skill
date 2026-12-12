# Local Taste Skill for Codex Desktop

## Terminal execution

- Use normal integrated execution tools for commands and CLI workers. Do not open separate terminal windows unless the user explicitly requests them.
- Preserve command output in tool results or logs.

## Use from a neighboring project

A site can opt in with this prompt or the same instruction in its own AGENTS.md.

> Read ../taste-skill/AGENTS.md and ../taste-skill/skills/taste-skill/SKILL.md.
> Apply Taste Skill in this site, preserving its stack, language, content and brand.
> Use local assets, check in Chrome, fix failures and report results with screenshots.

Resolve the skill from the site root. Use the absolute checkout path for other layouts.
Run each command in the **site project**, keeping this checkout read-only. Do not clone,
install, register hooks or change global settings. Repeat the setup in each PowerShell process.

```powershell
$taste = (Resolve-Path -LiteralPath '..\taste-skill').Path
$skill = Join-Path $taste 'skills\taste-skill'
$env:TASTE_SKILL_OFFLINE = '1'
Get-Content -LiteralPath "$skill\SKILL.md" -Raw -Encoding utf8
node --version
```

Use Node.js 22+ with fetch and WebSocket, and local Chrome. Set CHROME_PATH to the
browser executable if needed. FFmpeg is optional for image conversion. Use the site's
existing build tooling. Keep local output in the site's ignored .taste-skill/ directory.

## Build

1. Read the relevant references under $skill. Confirm the page type, real content,
   assets and main action. Run the gate setup with the actual HTML path and page copy.
   The example below is for a Russian bakery. For a static export use
   --start dist/index.html --root dist. For a trusted local development server use
   its loopback URL and the individual checks in SKILL.md.
2. Use the layout, type, palette and moment choices from the dealers. Replace every
   sample string, link and photo slot in the selected template. Copy only the required
   assets and their imports into the site. Preserve relative paths, attribution and
   existing project files. Never ship a link back to this checkout.

```powershell
node "$skill\scripts\gate.mjs" --start index.html --kind place --category "Пекарня" --primary "Выбрать хлеб"
node "$skill\assets\layout\deal.mjs" --type place --has photo --history .taste-skill/layout-history.json
node "$skill\scripts\start.mjs" deal --page place --trade bakery --lang ru --offline --history .taste-skill/history.json
node "$skill\scripts\moments.mjs" pick --page place --count 1 --fits section --photo --history .taste-skill/history.json
```

3. Pass --offline to start.mjs, photos.mjs and icons.mjs. Use local fonts, bundled
   files or client media. For maps use saved input with --in. Skip external search,
   fonts, CDN links and analytics. The offline flag does not sandbox arbitrary page code.
4. For Russian pages use UTF-8, lang="ru", --lang ru for start.mjs and photos.mjs credits,
   and a Cyrillic-capable font. Check glyphs, ruble prices, long words, dates, accessible
   labels and form messages. Set data-tz for local hours. Verify wording manually.

## Verify and fix

For built HTML, run the following from the site root after --start.

```powershell
node "$taste\tools\check.mjs"
```

- The stages are copy, consistency, layout, shots, perf and gate. Select stages while
  the build is open with e.g. `node "$taste\tools\check.mjs" layout shots`.
  Use trusted pages and disposable profiles. Keep output paths separate from source.
- Read .taste-skill/consistency/report.json, .taste-skill/perf.json and .taste-skill/gate.json.
  Inspect .taste-skill/shots/ at 1440, 1024, 820, 768 and 390 px. Check overflow at 320 px,
  keyboard navigation, contrast, motion preferences, broken requests and layout shifts.
- Fix the site's source, rebuild and rerun failed checks. The gate reports defects.
  Codex makes repairs. Run the full checks before finishing. Respect the three gate
  rounds and report open issues, errors and waivers. PASS closes the build.
- Report the gate verdict, assumptions, assets still needed, warnings, screenshots,
  performance measurements and any untested behavior.
