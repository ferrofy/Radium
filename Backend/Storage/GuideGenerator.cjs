const path = require('node:path')
const { accountPaths } = require('./paths.cjs')
const { writeTextAtomic } = require('./fsAtomic.cjs')

function buildWorkspaceGuide() {
  return [
    '# Radium Studio Guide',
    '',
    'Multi-account vertical video workspace. Paths below are relative to the workspace root.',
    '',
    '## Folder Layout',
    '',
    '| Path | Purpose |',
    '| --- | --- |',
    '| `Accounts/<AccountName>/GUIDE.md` | Account rules, defaults, and current assets |',
    '| `Accounts/<AccountName>/Scripts/` | Ordered queue (`queue.json`) and script files |',
    '| `Accounts/<AccountName>/Instructions/` | Custom instructions (`instructions.json`, synced `INSTRUCTIONS.md`) |',
    '| `Accounts/<AccountName>/Skills/` | Skills assigned to this account |',
    '| `Accounts/<AccountName>/References/` | Reference videos, links, and companion `<Name>_Ref.md` breakdowns |',
    '| `Accounts/<AccountName>/Attachments/` | Prompt image attachments for Create Video |',
    '| `Accounts/<AccountName>/Output/` | Final rendered `.mp4` videos |',
    '| `.agents/skills/` | Built-in shared video skills |',
    '| `engine/`, `scripts/`, `templates/` | Shared HyperFrames rendering pipeline |',
    '',
    '## Video Contract',
    '',
    '- Aspect ratio is locked to `9:16` vertical (`1080x1920`).',
    '- Duration is independent per script.',
    '- Voice defaults to AI choice (`voiceMode: "ai"`). If `voiceMode: "custom"`, use `voice` from `account.json`.',
    '- Save final rendered `.mp4` files in `Accounts/<AccountName>/Output/`.',
    '',
    '## Scripts (`Scripts/queue.json`)',
    '',
    '- Each entry maps to one script file (`.md`, `.txt`, `.srt`, `.vtt`, `.json`, `.csv`, `.rtf`).',
    '- Scripts sharing a non-null `linkGroupId` are interlinked; read them together before producing.',
    '- Scripts with `linkGroupId: null` are standalone.',
    '- Work through `queued` and `in_progress` scripts in ascending `order`, then update statuses when finished.',
    '',
    '## Custom Instructions (`Instructions/INSTRUCTIONS.md`)',
    '',
    '- Follow all enabled rules synced in `Accounts/<AccountName>/Instructions/INSTRUCTIONS.md`.',
    '',
    '## Visual Style & References (`References/*_Ref.md`)',
    '',
    '- Styles, colors, typography, characters, props, and backgrounds come from `Accounts/<AccountName>/References/*_Ref.md`.',
    '- If no references define a look, create a cohesive visual style matching the script.',
    '- Any style choice can be changed whenever the user asks.',
    '- When analyzing a new reference, fill its `<Name>_Ref.md` completely: overview & hook, pacing/cuts, camera/zooms, transitions, timeline table, typography/captions, color grade/lighting, subjects/props, voice/BGM/SFX, reusable prompt rules, and checklist.',
    '',
    '## Workflow',
    '',
    '1. Read `Accounts/<AccountName>/GUIDE.md`, `account.json`, and `Instructions/INSTRUCTIONS.md`.',
    '2. Read `Scripts/queue.json` and produce `queued` / `in_progress` scripts in ascending order.',
    '3. Apply assigned `Skills/` and `References/*_Ref.md` (or craft a cohesive style when none apply).',
    '4. Inspect any attached image paths included in the prompt.',
    '5. Save final `9:16` MP4s to `Accounts/<AccountName>/Output/` and update script statuses.',
    '',
  ].join('\n')
}

function buildAccountGuide({ account, scripts = [], skills = [], references = [], instructions = [] }) {
  const voiceLine =
    account.voiceMode === 'custom' && account.voice
      ? `Custom (\`${account.voice}\`)`
      : 'AI-selected'
  const lines = [
    `# Account Guide: ${account.name}`,
    '',
    'Workspace root: `../..` (see `../../GUIDE.md`).',
    '',
    '## Settings',
    '',
    '| Setting | Value |',
    '| --- | --- |',
    `| Folder | \`Accounts/${account.folderName}/\` |`,
    '| Format | `9:16` vertical (locked) |',
    '| Duration | Independent per script |',
    `| Voice | ${voiceLine} |`,
    `| Output Folder | \`Accounts/${account.folderName}/Output/\` |`,
    '',
    '## Folders',
    '',
    '- `Scripts/` — ordered queue (`queue.json`) + script files',
    '- `Instructions/` — custom instructions (`instructions.json`, synced `INSTRUCTIONS.md`)',
    '- `Skills/` — mirrored skills for this account',
    '- `References/` — links, videos, and companion `<Name>_Ref.md` breakdowns',
    '- `Attachments/` — Create Video image attachments',
    '- `Output/` — final rendered `.mp4` videos',
    '',
  ]

  lines.push('## Custom Instructions (`Instructions/INSTRUCTIONS.md`)', '')
  const enabledInstructions = instructions.filter((item) => item.enabled !== false)
  if (enabledInstructions.length) {
    for (const item of enabledInstructions) {
      const snippet = item.content ? ` — ${item.content.replace(/\s+/g, ' ').trim()}` : ''
      lines.push(`- ${item.emoji || '📌'} **${item.title}**${snippet}`)
    }
  } else {
    lines.push('- No enabled custom instructions.')
  }
  lines.push('')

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
    lines.push(`Complete \`queued\` / \`in_progress\` scripts in ascending order and save final \`9:16\` MP4s to \`Accounts/${account.folderName}/Output/\`.`)
  } else {
    lines.push('No scripts queued yet.')
  }
  lines.push('')

  lines.push('## References (`References/`)', '')
  if (references.length) {
    for (const ref of references) {
      const refFile = path.basename(ref.refMdPath || `${ref.slug}_Ref.md`)
      lines.push(`- **${ref.name}** (${ref.kind}, ${ref.analysisStatus}) — \`References/${refFile}\``)
    }
  } else {
    lines.push('No references added yet.')
  }
  lines.push('')

  lines.push(
    '## Visual Style',
    '',
    'Styles, colors, typography, characters, and backgrounds come from `References/*_Ref.md` (or create a cohesive look if none apply). Adjust them whenever the user asks.',
    '',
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
