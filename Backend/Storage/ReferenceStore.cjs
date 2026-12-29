const fs = require('node:fs')
const path = require('node:path')
const { accountPaths, assertInside, sanitizeFolderName, shortId, slugify } = require('./paths.cjs')
const {
  copyFileSafe,
  ensureDir,
  readJsonSafe,
  readTextSafe,
  removePathSafe,
  writeJsonAtomic,
  writeTextAtomic,
} = require('./fsAtomic.cjs')

const VIDEO_EXTS = new Set(['.mp4', '.webm', '.mov', '.mkv', '.m4v'])
const IMAGE_EXTS = new Set(['.png', '.jpg', '.jpeg', '.webp', '.gif', '.svg', '.avif'])
const VALID_PROCESS_MODES = new Set(['extract', 'simple'])

function normalizeProcessMode(rawMode, allowEmpty = false) {
  if (rawMode === undefined || rawMode === null || rawMode === '') {
    if (allowEmpty) return 'extract'
    throw Error('Process mode must be "extract" or "simple".')
  }
  const cleaned = String(rawMode).trim().toLowerCase()
  if (VALID_PROCESS_MODES.has(cleaned)) return cleaned
  throw Error(`Invalid process mode "${rawMode}". Expected "extract" or "simple".`)
}

function detectKind(fileName) {
  const ext = path.extname(String(fileName || '')).toLowerCase()
  if (VIDEO_EXTS.has(ext)) return 'video'
  if (IMAGE_EXTS.has(ext)) return 'image'
  return 'file'
}

function validateHttpUrl(rawUrl) {
  let parsed
  try {
    parsed = new URL(String(rawUrl || '').trim())
  } catch {
    throw Error('Enter a valid URL starting with http:// or https://.')
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw Error('Only http and https URLs are allowed.')
  }
  return parsed.href
}

function safeRefBaseName(rawName, fallback = 'Ref') {
  return sanitizeFolderName(String(rawName || fallback), fallback).replace(/\s+/g, '_')
}

function buildReferenceTemplate({ name, kind, sourceUrl, mediaFileName, processMode = 'extract' }) {
  const mode = normalizeProcessMode(processMode, true)
  const modeLabel = mode === 'simple' ? 'Simple Reference' : 'Extract Elements'
  const sourceLine =
    kind === 'url' && sourceUrl
      ? sourceUrl
      : mediaFileName
        ? `./${mediaFileName}`
        : 'Local reference'
  const sections = [
    `# Reference Breakdown: ${name}`,
    '',
    '| Field | Value |',
    '| --- | --- |',
    `| Source | ${sourceLine} |`,
    `| Type | ${kind} |`,
    `| Mode | ${modeLabel} |`,
    '| Status | Pending analysis |',
    '',
    '## Pacing & Cuts',
    '',
    '- Hook length (first 2s):',
    '- Average shot length:',
    '- Cut rhythm & jump cuts:',
    '',
    '## Camera & Zooms',
    '',
    '- Punch-in / zoom cues:',
    '- Pans, shakes, or parallax:',
    '',
    '## Transitions',
    '',
    '- Primary transition style:',
    '- Accent / impact transitions:',
    '',
    '## Audio (BGM & SFX)',
    '',
    '- Voice tone & pacing:',
    '- Background music mood / energy:',
    '- Key sound effects (whoosh, pop, riser):',
    '',
    '## Visual Style, Typography & Grade',
    '',
    '- Color palette & grading:',
    '- Caption placement, font & highlight style:',
    '- Editing style notes:',
    '',
  ]
  if (mode === 'extract') {
    sections.push(
      '## Extracted Entities Checklist',
      '',
      '- [ ] Characters (`character`)',
      '- [ ] Sub-characters (`sub_character`)',
      '- [ ] Creatures / Animals (`creature`)',
      '- [ ] Objects / Vehicles / Props (`object`)',
      '- [ ] Backgrounds / Environments (`background`, no height)',
      '- [ ] Overall Visual Style (`visual_style`, no height)',
      '',
    )
  }
  return sections.join('\n')
}

function createReferenceStore(paths, accountStore) {
  function getRefsMeta(account) {
    const dirs = accountPaths(paths, account.folderName)
    ensureDir(dirs.referencesDir)
    const indexFile = path.join(dirs.referencesDir, 'references.json')
    const raw = readJsonSafe(indexFile, null)
    const items = Array.isArray(raw?.references) ? raw.references : Array.isArray(raw) ? raw : []
    return {
      referencesDir: dirs.referencesDir,
      indexFile,
      items,
    }
  }

  function saveRefsMeta(indexFile, items) {
    writeJsonAtomic(indexFile, {
      version: 2,
      updatedAt: new Date().toISOString(),
      references: items,
    })
  }

  function uniqueSlug(existingItems, refsDir, baseName) {
    const base = safeRefBaseName(baseName, 'Ref')
    let candidate = base
    let index = 2
    while (
      existingItems.some((item) => item.slug.toLowerCase() === candidate.toLowerCase()) ||
      fs.existsSync(path.join(refsDir, `${candidate}_Ref.md`))
    ) {
      candidate = `${base}_${index}`
      index += 1
    }
    return candidate
  }

  function hydrateReference(refsDir, item) {
    const refMdPath = assertInside(refsDir, item.refMdFileName || `${item.slug}_Ref.md`)
    const mediaPath = item.mediaFileName ? assertInside(refsDir, item.mediaFileName) : null
    const processMode = item.processMode === 'simple' ? 'simple' : 'extract'
    return {
      id: item.id,
      name: item.name,
      slug: item.slug,
      kind: item.kind,
      processMode,
      sourceUrl: item.sourceUrl || null,
      mediaPath: mediaPath && fs.existsSync(mediaPath) ? mediaPath : null,
      refMdPath,
      analysisStatus: item.analysisStatus === 'analyzed' ? 'analyzed' : 'pending',
      accepted: true,
      sizeBytes: item.sizeBytes || undefined,
      createdAt: item.createdAt,
      updatedAt: item.updatedAt,
    }
  }

  function listReferences(accountId) {
    const account = accountStore.getRawAccount(accountId)
    if (!account) return []
    const { referencesDir, items } = getRefsMeta(account)
    return items
      .map((item) => hydrateReference(referencesDir, item))
      .sort((a, b) => String(b.updatedAt || '').localeCompare(String(a.updatedAt || '')))
  }

  function addReferenceUrl(accountId, name, url, processMode = 'extract') {
    const account = accountStore.getRawAccount(accountId)
    if (!account) throw Error('Account not found.')
    const href = validateHttpUrl(url)
    const mode = normalizeProcessMode(processMode, true)
    const parsed = new URL(href)
    const cleanName = String(name || parsed.hostname.replace(/^www\./, '')).trim().slice(0, 64) || 'Reference'
    const { referencesDir, indexFile, items } = getRefsMeta(account)
    const slug = uniqueSlug(items, referencesDir, cleanName)
    const refMdFileName = `${slug}_Ref.md`
    const refMdPath = assertInside(referencesDir, refMdFileName)
    writeTextAtomic(
      refMdPath,
      buildReferenceTemplate({
        name: cleanName,
        kind: 'url',
        sourceUrl: href,
        mediaFileName: null,
        processMode: mode,
      }),
    )
    const now = new Date().toISOString()
    const record = {
      id: shortId('ref'),
      name: cleanName,
      slug,
      kind: 'url',
      processMode: mode,
      sourceUrl: href,
      mediaFileName: null,
      refMdFileName,
      analysisStatus: 'pending',
      accepted: true,
      createdAt: now,
      updatedAt: now,
    }
    items.push(record)
    saveRefsMeta(indexFile, items)
    return hydrateReference(referencesDir, record)
  }

  function addReferenceFile(accountId, sourcePath, customName = '', originalNameOverride = '', processMode = 'extract') {
    const account = accountStore.getRawAccount(accountId)
    if (!account) throw Error('Account not found.')
    const mode = normalizeProcessMode(processMode, true)
    const resolved = path.resolve(String(sourcePath || ''))
    const stat = fs.lstatSync(resolved, { throwIfNoEntry: false })
    if (!stat || stat.isSymbolicLink() || !stat.isFile()) {
      throw Error('Reference source must be a regular file.')
    }
    const { referencesDir, indexFile, items } = getRefsMeta(account)
    const originalName = path.basename(originalNameOverride || resolved)
    const ext = path.extname(originalName).toLowerCase()
    const stem = String(customName || path.basename(originalName, ext)).trim().slice(0, 64) || 'Reference'
    const slug = uniqueSlug(items, referencesDir, stem)
    const mediaFileName = `${slug}${ext}`
    const refMdFileName = `${slug}_Ref.md`
    const mediaDest = assertInside(referencesDir, mediaFileName)
    copyFileSafe(resolved, mediaDest)
    const kind = detectKind(originalName)
    writeTextAtomic(
      assertInside(referencesDir, refMdFileName),
      buildReferenceTemplate({
        name: stem,
        kind,
        sourceUrl: null,
        mediaFileName,
        processMode: mode,
      }),
    )
    const now = new Date().toISOString()
    const record = {
      id: shortId('ref'),
      name: stem,
      slug,
      kind,
      processMode: mode,
      sourceUrl: null,
      mediaFileName,
      refMdFileName,
      analysisStatus: 'pending',
      accepted: true,
      sizeBytes: stat.size,
      createdAt: now,
      updatedAt: now,
    }
    items.push(record)
    saveRefsMeta(indexFile, items)
    return hydrateReference(referencesDir, record)
  }

  function addReferenceFromTempFile(accountId, originalName, tempPath, processMode = 'extract') {
    const ext = path.extname(String(originalName || ''))
    const stem = path.basename(String(originalName || 'Reference'), ext)
    return addReferenceFile(accountId, tempPath, stem, originalName, processMode)
  }

  function updateReferenceMode(accountId, refId, processMode) {
    const account = accountStore.getRawAccount(accountId)
    if (!account) throw Error('Account not found.')
    const mode = normalizeProcessMode(processMode, false)
    const { referencesDir, indexFile, items } = getRefsMeta(account)
    const found = items.find((item) => item.id === refId)
    if (!found) throw Error('Reference not found.')
    found.processMode = mode
    found.updatedAt = new Date().toISOString()
    saveRefsMeta(indexFile, items)
    return hydrateReference(referencesDir, found)
  }

  function readReferenceMd(accountId, refId) {
    const account = accountStore.getRawAccount(accountId)
    if (!account) throw Error('Account not found.')
    const { referencesDir, items } = getRefsMeta(account)
    const found = items.find((item) => item.id === refId)
    if (!found) throw Error('Reference not found.')
    const hydrated = hydrateReference(referencesDir, found)
    return {
      reference: hydrated,
      content: readTextSafe(hydrated.refMdPath, ''),
    }
  }

  function saveReferenceMd(accountId, refId, content) {
    const account = accountStore.getRawAccount(accountId)
    if (!account) throw Error('Account not found.')
    const { referencesDir, indexFile, items } = getRefsMeta(account)
    const found = items.find((item) => item.id === refId)
    if (!found) throw Error('Reference not found.')
    const refMdPath = assertInside(referencesDir, found.refMdFileName || `${found.slug}_Ref.md`)
    const text = String(content ?? '')
    writeTextAtomic(refMdPath, text)
    found.analysisStatus = text.includes('Pending analysis') ? found.analysisStatus : 'analyzed'
    found.updatedAt = new Date().toISOString()
    saveRefsMeta(indexFile, items)
    return {
      reference: hydrateReference(referencesDir, found),
      content: text,
    }
  }

  function deleteReference(accountId, refId) {
    const account = accountStore.getRawAccount(accountId)
    if (!account) return false
    const { referencesDir, indexFile, items } = getRefsMeta(account)
    const idx = items.findIndex((item) => item.id === refId)
    if (idx < 0) return false
    const [removed] = items.splice(idx, 1)
    if (removed.refMdFileName) {
      removePathSafe(assertInside(referencesDir, removed.refMdFileName))
    }
    if (removed.mediaFileName) {
      removePathSafe(assertInside(referencesDir, removed.mediaFileName))
    }
    saveRefsMeta(indexFile, items)
    return true
  }

  function buildReferenceAnalysisPrompt(accountId, refId, processMode) {
    const account = accountStore.getRawAccount(accountId)
    if (!account) throw Error('Account not found.')
    const { referencesDir, items } = getRefsMeta(account)
    const found = items.find((item) => item.id === refId)
    if (!found) throw Error('Reference not found.')
    const ref = hydrateReference(referencesDir, found)
    const mode =
      processMode === undefined || processMode === null || processMode === ''
        ? ref.processMode
        : normalizeProcessMode(processMode, false)
    const sourceTarget = ref.sourceUrl || `Accounts/${account.folderName}/References/${found.mediaFileName}`
    const refMdRel = `Accounts/${account.folderName}/References/${found.refMdFileName}`
    const entitiesRel = `Accounts/${account.folderName}/Style/entities.json`
    if (mode === 'simple') {
      return [
        `Read \`GUIDE.md\` and \`Accounts/${account.folderName}/GUIDE.md\`.`,
        `Process reference "${ref.name}" (${sourceTarget}) in \`simple\` reference mode.`,
        `Write a concise generation reference breakdown into \`${refMdRel}\` covering pacing, cuts, camera/zooms, transitions, typography, captions, color grade, BGM, SFX, and editing style.`,
        `Do NOT extract visual elements or modify \`${entitiesRel}\`.`,
        `Mark the reference status as analyzed in \`${refMdRel}\` when finished.`,
      ].join('\n\n')
    }
    return [
      `Read \`GUIDE.md\` and \`Accounts/${account.folderName}/GUIDE.md\`.`,
      `Analyze reference "${ref.name}" (${sourceTarget}) frame by frame in \`extract\` mode.`,
      `Write the full breakdown into \`${refMdRel}\` (pacing, cuts, camera/zooms, transitions, typography, captions, color grade, BGM, SFX, editing style, and checklist).`,
      `Separate all unique visual elements (\`character\`, \`sub_character\`, \`creature\`, \`object\`, \`background\`, \`visual_style\`) into \`${entitiesRel}\`, keeping foreground elements and backgrounds separated for video reuse. Never include \`height\` on \`background\` or \`visual_style\`, and respect existing user edits/deletions.`,
      `Mark the reference status as analyzed in \`${refMdRel}\` when finished.`,
    ].join('\n\n')
  }

  function countReferences(account) {
    const dirs = accountPaths(paths, account.folderName)
    const raw = readJsonSafe(path.join(dirs.referencesDir, 'references.json'), null)
    if (Array.isArray(raw?.references)) return raw.references.length
    if (Array.isArray(raw)) return raw.length
    return 0
  }

  return {
    listReferences,
    addReferenceUrl,
    addReferenceFile,
    addReferenceFromTempFile,
    updateReferenceMode,
    readReferenceMd,
    saveReferenceMd,
    deleteReference,
    buildReferenceAnalysisPrompt,
    countReferences,
    buildReferenceTemplate,
    normalizeProcessMode,
  }
}

module.exports = {
  createReferenceStore,
  buildReferenceTemplate,
  normalizeProcessMode,
  safeRefBaseName,
  validateHttpUrl,
}
