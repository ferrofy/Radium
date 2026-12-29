const path = require('node:path')
const { accountPaths } = require('./paths.cjs')
const { writeTextAtomic } = require('./fsAtomic.cjs')

function buildWorkspaceGuide() {
  return [
    '# Radium Studio Guide',
    '',
    'This workspace powers multi-account vertical video production. Every path below is relative to this workspace root.',
    '',
    '## Folder Layout',
    '',
    '| Path | Purpose |',
    '| --- | --- |',
    '| `Accounts/<AccountName>/GUIDE.md` | Account-specific rules, defaults, and current assets |',
    '| `Accounts/<AccountName>/Scripts/` | Ordered video queue (`queue.json`) and one text file per video |',
    '| `Accounts/<AccountName>/Skills/` | Skills assigned to this account |',
    '| `Accounts/<AccountName>/References/` | Reference videos, links, and companion `<Name>_Ref.md` breakdowns |',
    '| `Accounts/<AccountName>/Style/entities.json` | Extracted visual bible for this account |',
    '| `Accounts/<AccountName>/Output/` | Final rendered `.mp4` videos |',
    '| `.agents/skills/` | Built-in shared video skills |',
    '| `engine/`, `scripts/`, `templates/` | Shared HyperFrames rendering pipeline |',
    '',
    '## Global Video Contract',
    '',
    '- Aspect ratio is locked to `9:16` vertical (`1080x1920`).',
    '- Video duration is independent per script — pace each video naturally to fit its narration and hooks.',
    '- Voice defaults to AI choice (`voiceMode: "ai"`). When an account sets `voiceMode: "custom"`, use the exact `voice` value from `account.json`.',
    '- Always write final rendered `.mp4` files inside `Accounts/<AccountName>/Output/`.',
    '',
    '## Reading Scripts (`Scripts/queue.json`)',
    '',
    '- Each entry in `Scripts/queue.json` points to one textual script file (`.md`, `.txt`, `.srt`, `.vtt`, `.json`, `.csv`, `.rtf`).',
    '- Scripts sharing the same non-null `linkGroupId` are **interlinked**: read them together as a connected series or multi-part narrative before writing or rendering.',
    '- Scripts with `linkGroupId: null` are **independent**: treat each one as its own standalone video.',
    '- Respect the ascending `order` field: complete `queued` and `in_progress` scripts in order, update each script status when finished, and save final `9:16` `.mp4` files to `Accounts/<AccountName>/Output/`.',
    '',
    '## Analyzing References (`References/<Name>_Ref.md`)',
    '',
    'Every reference has a `processMode` (`extract` by default, or `simple`):',
    '',
    '- **`extract` (Extract Elements)**: inspect the source frame by frame, fill `Accounts/<AccountName>/References/<Name>_Ref.md` (pacing, cuts, camera/zooms, transitions, typography, captions, color grade, BGM, SFX, editing style, and checklist), and separate every unique visual element (`character`, `sub_character`, `creature`, `object`, `background`, `visual_style` — foreground elements and backgrounds separated for reuse) into `Accounts/<AccountName>/Style/entities.json`.',
    '- **`simple` (Simple Reference)**: write a concise editing and generation breakdown into `Accounts/<AccountName>/References/<Name>_Ref.md` (pacing, cuts, camera/zooms, transitions, typography, captions, color grade, BGM, SFX, editing style) and do NOT extract or modify `Accounts/<AccountName>/Style/entities.json`.',
    '',
    '## Style Bible (`Style/entities.json`)',
    '',
    'Allowed entity types: `character`, `sub_character`, `creature`, `object`, `background`, `visual_style`.',
    '',
    '```json',
    '[',
    '  {',
    '    "id": "ent_unique",',
    '    "type": "character",',
    '    "name": "Hero Name",',
    '    "role": "Lead host",',
    '    "colors": ["#0A0D10", "#4AF6A8"],',
    '    "height": "1.75m athletic build",',
    '    "face": "Expressive clean stylized face",',
    '    "outfit": "Minimal charcoal hoodie",',
    '    "details": "Key visual cues",',
    '    "attributes": {},',
    '    "sourceRef": "Vid_1",',
    '    "enabled": true',
    '  }',
    ']',
    '```',
    '',
    'Rules for `Style/entities.json`:',
    '',
    '- Extract characters, sub-characters, creatures/animals, vehicles/trees/props (`object`), environments (`background`), and overall look (`visual_style`).',
    '- Never include `height` on `background` or `visual_style` entries.',
    '- Always treat the latest `Style/entities.json` as source of truth: honor user renames, color edits, height/attribute edits, `enabled: false`, and deleted entries.',
    '- Do not re-add entities the user deleted unless explicitly asked.',
    '',
    '## Active Workflow',
    '',
    '1. Read `Accounts/<AccountName>/GUIDE.md` and `account.json`.',
    '2. Read `Scripts/queue.json` and complete `queued` / `in_progress` scripts in ascending order (reading linked `linkGroupId` scripts together).',
    '3. Apply assigned `Skills/` and enabled entries from `Style/entities.json`.',
    '4. Consult `References/*_Ref.md` honoring each reference `processMode` (`extract` vs `simple`).',
    '5. Render each final `9:16` MP4 to `Accounts/<AccountName>/Output/` and update script status.',
    '',
  ].join('\n')
}

function buildAccountGuide({ account, scripts = [], skills = [], references = [], entities = [] }) {
  const voiceLine =
    account.voiceMode === 'custom' && account.voice
      ? `Custom (\`${account.voice}\`)`
      : 'Let AI choose best voice for each script'
  const lines = [
    `# Account Guide: ${account.name}`,
    '',
    'Relative workspace root: `../..` (see `../../GUIDE.md` for global rules).',
    '',
    '## Account Settings',
    '',
    '| Setting | Value |',
    '| --- | --- |',
    `| Folder | \`Accounts/${account.folderName}/\` |`,
    '| Format | `9:16` vertical (locked) |',
    '| Duration | Independent per script |',
    `| Voice | ${voiceLine} |`,
    `| Output Folder | \`Accounts/${account.folderName}/Output/\` |`,
    '',
    '## Folder Structure',
    '',
    '- `Scripts/` — ordered video queue (`queue.json`) + one script file per video',
    '- `Skills/` — mirrored skills active for this account',
    '- `References/` — videos, links, and companion `<Name>_Ref.md` breakdowns',
    '- `Style/entities.json` — visual bible (characters, sub-characters, creatures, objects, backgrounds, visual styles)',
    '- `Output/` — save all final rendered `.mp4` videos here',
    '',
  ]

  lines.push('## Assigned Skills', '')
  if (skills.length) {
    for (const skill of skills) {
      const desc = skill.summary || skill.description || ''
      lines.push(`- **${skill.name}**${desc ? ` — ${desc}` : ''}`)
    }
  } else {
    lines.push('- None assigned.')
  }
  lines.push('')

  lines.push('## Script Queue (`Scripts/queue.json`)', '')
  if (scripts.length) {
    lines.push('| # | Title | File | Status | Link Group |')
    lines.push('| --- | --- | --- | --- | --- |')
    scripts.forEach((script, index) => {
      const group = script.linkGroupId ? `\`${script.linkGroupId}\`` : 'Standalone'
      lines.push(`| ${index + 1} | ${script.title} | \`${script.fileName}\` | ${script.status} | ${group} |`)
    })
    lines.push('')
    lines.push('Complete `queued` / `in_progress` scripts in ascending order, reading interlinked scripts sharing a `linkGroupId` together, and save final `9:16` `.mp4` videos to `Accounts/' + account.folderName + '/Output/`.')
  } else {
    lines.push('No scripts queued yet.')
  }
  lines.push('')

  lines.push('## References (`References/`)', '')
  if (references.length) {
    for (const ref of references) {
      const refFile = path.basename(ref.refMdPath || `${ref.slug}_Ref.md`)
      const mode = ref.processMode === 'simple' ? 'simple' : 'extract'
      lines.push(`- **${ref.name}** (${ref.kind}, ${mode}, ${ref.analysisStatus}) — \`References/${refFile}\``)
    }
  } else {
    lines.push('No references added yet.')
  }
  lines.push('')

  lines.push('## Style Bible (`Style/entities.json`)', '')
  const enabledEntities = entities.filter((item) => item.enabled !== false)
  if (enabledEntities.length) {
    for (const entity of enabledEntities) {
      const colors = Array.isArray(entity.colors) && entity.colors.length ? ` (${entity.colors.join(', ')})` : ''
      lines.push(`- **${entity.name}** [\`${entity.type}\`]${colors}`)
    }
  } else {
    lines.push('Empty — extract entities from references into `Style/entities.json` when requested.')
  }
  lines.push('')

  lines.push(
    '## Delivery',
    '',
    `Save final \`9:16\` rendered videos to \`Accounts/${account.folderName}/Output/\`.`,
    '',
  )

  return lines.join('\n')
}

function createGuideGenerator(paths) {
  function writeWorkspaceGuide() {
    const target = path.join(paths.rootDir, 'GUIDE.md')
    writeTextAtomic(target, buildWorkspaceGuide())
    return target
  }

  function writeAccountGuide(account, context = {}) {
    const dirs = accountPaths(paths, account.folderName)
    const target = path.join(dirs.accountDir, 'GUIDE.md')
    writeTextAtomic(target, buildAccountGuide({ account, ...context }))
    return target
  }

  return {
    writeWorkspaceGuide,
    writeAccountGuide,
  }
}

module.exports = {
  buildWorkspaceGuide,
  buildAccountGuide,
  createGuideGenerator,
}
