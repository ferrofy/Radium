const fs = require('node:fs')
const path = require('node:path')
const { assertInside, shortId, slugify } = require('./paths.cjs')
const {
  copyDirRecursive,
  ensureDir,
  readJsonSafe,
  readTextSafe,
  removePathSafe,
  writeJsonAtomic,
  writeTextAtomic,
} = require('./fsAtomic.cjs')
const { getBuiltinSkillMeta } = require('./SkillMetadata.cjs')

const OLD_SEEDED_STYLE_IDS = new Set([
  'style_midnight_studio',
  'style_editorial_slate',
  'style_paper_mono',
])

function parseSkillMarkdown(rawMarkdown, fallbackName = 'Skill') {
  const text = String(rawMarkdown ?? '').replace(/^\uFEFF/, '')
  let name = fallbackName
  let description = ''
  let body = text
  const match = text.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?/)
  if (match) {
    const frontmatter = match[1]
    body = text.slice(match[0].length)
    for (const line of frontmatter.split(/\r?\n/)) {
      const colon = line.indexOf(':')
      if (colon <= 0) continue
      const key = line.slice(0, colon).trim().toLowerCase()
      const value = line
        .slice(colon + 1)
        .trim()
        .replace(/^['"]|['"]$/g, '')
      if (key === 'name' && value) name = value
      if (key === 'description' && value) description = value
    }
  }
  if (!description) {
    const firstLine = body
      .split(/\r?\n/)
      .map((line) => line.replace(/^#+\s*/, '').trim())
      .find((line) => line.length > 0)
    if (firstLine) description = firstLine.slice(0, 160)
  }
  const headings = body
    .split(/\r?\n/)
    .filter((line) => /^##\s+/.test(line))
    .map((line) => line.replace(/^##\s+/, '').trim())
    .filter(Boolean)
    .slice(0, 5)
  return {
    name: name.trim() || fallbackName,
    description: description.trim(),
    headings,
    content: text,
  }
}

function buildSkillMarkdown({ name, description, content }) {
  const cleanName = String(name || 'Custom Skill').trim()
  const cleanDesc = String(description || '').trim()
  const rawBody = String(content || '').trim()
  if (/^---\r?\n[\s\S]*?\r?\n---/.test(rawBody)) return rawBody + '\n'
  return [
    '---',
    `name: ${cleanName.replace(/[\r\n]+/g, ' ')}`,
    `description: ${cleanDesc.replace(/[\r\n]+/g, ' ')}`,
    '---',
    '',
    rawBody || `# ${cleanName}\n\nInstructions for this video skill.`,
    '',
  ].join('\n')
}

function buildCustomMeta(parsed) {
  const summary = parsed.description
    ? parsed.description.split(/\.\s+/)[0].replace(/\.$/, '') + '.'
    : `Custom skill: ${parsed.name}.`
  const whatItDoes =
    parsed.description || 'Applies custom instructions and reusable conventions when generating videos.'
  const metaCapabilities = parsed.headings?.length
    ? parsed.headings
    : ['Custom instructions', 'Reusable across accounts']
  return { summary, whatItDoes, metaCapabilities }
}

function createLibraryStore(paths) {
  function cleanupLegacyStyles() {
    if (!fs.existsSync(paths.libraryStylesDir)) return
    for (const entry of fs.readdirSync(paths.libraryStylesDir)) {
      if (!entry.endsWith('.json')) continue
      const fullPath = path.join(paths.libraryStylesDir, entry)
      const parsed = readJsonSafe(fullPath, null)
      if (parsed?.id && OLD_SEEDED_STYLE_IDS.has(parsed.id)) {
        removePathSafe(fullPath)
      }
    }
    try {
      if (fs.readdirSync(paths.libraryStylesDir).length === 0) {
        removePathSafe(paths.libraryStylesDir)
      }
    } catch {}
  }

  function ensureLayout() {
    ensureDir(paths.libraryDir)
    ensureDir(paths.librarySkillsDir)
    cleanupLegacyStyles()
    if (!fs.existsSync(paths.libraryFile)) {
      writeJsonAtomic(paths.libraryFile, {
        version: 2,
        skills: [],
      })
    }
  }

  function readState() {
    ensureLayout()
    const raw = readJsonSafe(paths.libraryFile, null)
    return {
      version: 2,
      skills: Array.isArray(raw?.skills) ? raw.skills : [],
    }
  }

  function saveState(state) {
    ensureLayout()
    writeJsonAtomic(paths.libraryFile, {
      version: 2,
      skills: state.skills,
    })
  }

  function discoverBuiltinSkills(assignedSet = new Set()) {
    if (!fs.existsSync(paths.builtinSkillsDir)) return []
    const entries = fs.readdirSync(paths.builtinSkillsDir, { withFileTypes: true })
    const skills = []
    for (const entry of entries) {
      if (!entry.isDirectory()) continue
      const skillDir = path.join(paths.builtinSkillsDir, entry.name)
      const skillMd = path.join(skillDir, 'SKILL.md')
      if (!fs.existsSync(skillMd)) continue
      const parsed = parseSkillMarkdown(readTextSafe(skillMd, ''), entry.name)
      const meta = getBuiltinSkillMeta(entry.name, parsed.description)
      const id = `builtin:${entry.name}`
      skills.push({
        id,
        name: parsed.name,
        description: meta.summary,
        summary: meta.summary,
        whatItDoes: meta.whatItDoes,
        metaCapabilities: meta.metaCapabilities,
        source: 'builtin',
        folderPath: skillDir,
        skillMdPath: skillMd,
        assigned: assignedSet.has(id),
        readonly: true,
      })
    }
    return skills.sort((a, b) => a.name.localeCompare(b.name))
  }

  function hydrateCustomSkill(item, assignedSet = new Set()) {
    const skillMdPath = item.skillMdPath || item.entryFile || path.join(item.folderPath || item.path || '', 'SKILL.md')
    const folderPath = item.folderPath || item.path || path.dirname(skillMdPath)
    const raw = fs.existsSync(skillMdPath) ? readTextSafe(skillMdPath, '') : ''
    const parsed = parseSkillMarkdown(raw, item.name || 'Custom Skill')
    const meta = buildCustomMeta(parsed)
    return {
      id: item.id,
      name: item.name || parsed.name,
      description: item.description || meta.summary,
      summary: item.summary || meta.summary,
      whatItDoes: item.whatItDoes || meta.whatItDoes,
      metaCapabilities:
        Array.isArray(item.metaCapabilities) && item.metaCapabilities.length
          ? item.metaCapabilities
          : meta.metaCapabilities,
      source: 'library',
      folderPath,
      skillMdPath,
      assigned: assignedSet.has(item.id),
      readonly: false,
    }
  }

  function listSkills(assignedIds = []) {
    const assignedSet = new Set(Array.isArray(assignedIds) ? assignedIds : [])
    const state = readState()
    const builtin = discoverBuiltinSkills(assignedSet)
    const custom = state.skills
      .map((item) => hydrateCustomSkill(item, assignedSet))
      .sort((a, b) => a.name.localeCompare(b.name))
    return [...builtin, ...custom]
  }

  function getBuiltinSkillIds() {
    return discoverBuiltinSkills().map((item) => item.id)
  }

  function getSkillById(skillId, assignedIds = []) {
    return listSkills(assignedIds).find((item) => item.id === skillId) || null
  }

  function readSkill(skillId, assignedIds = []) {
    const skill = getSkillById(skillId, assignedIds)
    if (!skill) throw Error('Skill not found.')
    const content = fs.existsSync(skill.skillMdPath) ? readTextSafe(skill.skillMdPath, '') : ''
    return { skill, content }
  }

  function uniqueSkillDir(baseSlug) {
    let candidate = slugify(baseSlug, 'skill')
    let index = 2
    while (fs.existsSync(path.join(paths.librarySkillsDir, candidate))) {
      candidate = `${slugify(baseSlug, 'skill')}-${index}`
      index += 1
    }
    return candidate
  }

  function createSkill(input = {}) {
    const state = readState()
    const name = String(input.name || '').trim()
    if (!name) throw Error('Skill name is required.')
    const description = String(input.description || '').trim()
    const slug = uniqueSkillDir(name)
    const destDir = assertInside(paths.librarySkillsDir, slug)
    const skillMdPath = path.join(destDir, 'SKILL.md')
    const markdown = buildSkillMarkdown({ name, description, content: input.content })
    const parsed = parseSkillMarkdown(markdown, name)
    const meta = buildCustomMeta(parsed)
    writeTextAtomic(skillMdPath, markdown)
    const record = {
      id: shortId('skill'),
      name: parsed.name,
      description: parsed.description || meta.summary,
      summary: meta.summary,
      whatItDoes: meta.whatItDoes,
      metaCapabilities: meta.metaCapabilities,
      source: 'library',
      folderPath: destDir,
      skillMdPath,
      readonly: false,
    }
    state.skills.push(record)
    saveState(state)
    return hydrateCustomSkill(record, new Set([record.id]))
  }

  function importSkillPath(sourcePath) {
    const resolved = path.resolve(String(sourcePath || ''))
    const stat = fs.lstatSync(resolved, { throwIfNoEntry: false })
    if (!stat || stat.isSymbolicLink()) {
      throw Error('Skill source path is missing or invalid.')
    }
    const state = readState()
    if (stat.isDirectory()) {
      const skillMd = path.join(resolved, 'SKILL.md')
      if (!fs.existsSync(skillMd)) {
        throw Error('Selected folder must contain a SKILL.md file.')
      }
      const parsed = parseSkillMarkdown(readTextSafe(skillMd, ''), path.basename(resolved))
      const meta = buildCustomMeta(parsed)
      const slug = uniqueSkillDir(parsed.name || path.basename(resolved))
      const destDir = assertInside(paths.librarySkillsDir, slug)
      copyDirRecursive(resolved, destDir)
      const record = {
        id: shortId('skill'),
        name: parsed.name,
        description: parsed.description || meta.summary,
        summary: meta.summary,
        whatItDoes: meta.whatItDoes,
        metaCapabilities: meta.metaCapabilities,
        source: 'library',
        folderPath: destDir,
        skillMdPath: path.join(destDir, 'SKILL.md'),
        readonly: false,
      }
      state.skills.push(record)
      saveState(state)
      return hydrateCustomSkill(record, new Set([record.id]))
    }
    if (stat.isFile()) {
      const raw = readTextSafe(resolved, '')
      const ext = path.extname(resolved).toLowerCase()
      const baseName = path.basename(resolved, ext)
      const fallback = baseName.toLowerCase() === 'skill' ? path.basename(path.dirname(resolved)) : baseName
      const parsed = parseSkillMarkdown(raw, fallback)
      const meta = buildCustomMeta(parsed)
      const slug = uniqueSkillDir(parsed.name)
      const destDir = assertInside(paths.librarySkillsDir, slug)
      const destMd = path.join(destDir, 'SKILL.md')
      writeTextAtomic(destMd, buildSkillMarkdown({ name: parsed.name, description: parsed.description, content: raw }))
      const record = {
        id: shortId('skill'),
        name: parsed.name,
        description: parsed.description || meta.summary,
        summary: meta.summary,
        whatItDoes: meta.whatItDoes,
        metaCapabilities: meta.metaCapabilities,
        source: 'library',
        folderPath: destDir,
        skillMdPath: destMd,
        readonly: false,
      }
      state.skills.push(record)
      saveState(state)
      return hydrateCustomSkill(record, new Set([record.id]))
    }
    throw Error('Unsupported skill import target.')
  }

  function importSkillBuffer(originalName, buffer) {
    const ext = path.extname(String(originalName || 'skill.md')).toLowerCase()
    const baseName = path.basename(String(originalName || 'skill.md'), ext)
    const raw = Buffer.from(buffer).toString('utf8')
    const parsed = parseSkillMarkdown(raw, baseName || 'Custom Skill')
    return createSkill({
      name: parsed.name,
      description: parsed.description,
      content: raw,
    })
  }

  function deleteSkill(skillId) {
    if (String(skillId).startsWith('builtin:')) {
      throw Error('Built-in skills cannot be deleted.')
    }
    const state = readState()
    const idx = state.skills.findIndex((item) => item.id === skillId)
    if (idx < 0) return false
    const [removed] = state.skills.splice(idx, 1)
    const folder = removed?.folderPath || removed?.path
    if (folder && fs.existsSync(folder)) {
      removePathSafe(assertInside(paths.librarySkillsDir, folder))
    }
    saveState(state)
    return true
  }

  return {
    ensureLayout,
    listSkills,
    getBuiltinSkillIds,
    getSkillById,
    readSkill,
    createSkill,
    importSkillPath,
    importSkillBuffer,
    deleteSkill,
    parseSkillMarkdown,
  }
}

module.exports = {
  createLibraryStore,
  parseSkillMarkdown,
  buildSkillMarkdown,
}
