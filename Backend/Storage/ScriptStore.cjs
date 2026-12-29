const fs = require('node:fs')
const path = require('node:path')
const { accountPaths, assertInside, shortId, slugify } = require('./paths.cjs')
const { copyFileSafe, ensureDir, readJsonSafe, readTextSafe, removePathSafe, writeJsonAtomic, writeTextAtomic } = require('./fsAtomic.cjs')

const LINK_COLORS = [
  '#4AF6A8',
  '#38BDF8',
  '#A78BFA',
  '#FBBF24',
  '#FB7185',
  '#34D399',
  '#F97316',
  '#E879F9',
]
const VALID_STATUSES = new Set(['queued', 'in_progress', 'done'])

function uniqueFileName(dirPath, desiredName) {
  const parsed = path.parse(desiredName)
  const ext = parsed.ext || '.md'
  const base = slugify(parsed.name, 'script')
  let candidate = `${base}${ext}`
  let idx = 2
  while (fs.existsSync(path.join(dirPath, candidate))) {
    candidate = `${base}-${idx}${ext}`
    idx += 1
  }
  return candidate
}

function pickLinkColor(items) {
  const used = new Set(items.map((item) => item.linkColor).filter(Boolean))
  for (const color of LINK_COLORS) {
    if (!used.has(color)) return color
  }
  return LINK_COLORS[used.size % LINK_COLORS.length]
}

function normalizeQueue(rawItems) {
  const items = Array.isArray(rawItems) ? [...rawItems] : []
  items.sort((a, b) => (a.order ?? 0) - (b.order ?? 0))
  const groupCounts = new Map()
  for (const item of items) {
    if (item.linkGroupId) {
      groupCounts.set(item.linkGroupId, (groupCounts.get(item.linkGroupId) || 0) + 1)
    }
  }
  return items.map((item, index) => {
    const keepGroup = item.linkGroupId && (groupCounts.get(item.linkGroupId) || 0) >= 2
    return {
      ...item,
      order: index,
      status: VALID_STATUSES.has(item.status) ? item.status : 'queued',
      linkGroupId: keepGroup ? item.linkGroupId : null,
      linkColor: keepGroup ? item.linkColor || LINK_COLORS[0] : null,
    }
  })
}

function createScriptStore(paths, accountStore) {
  function getQueuePaths(account) {
    const dirs = accountPaths(paths, account.folderName)
    ensureDir(dirs.scriptsDir)
    return {
      scriptsDir: dirs.scriptsDir,
      queueFile: path.join(dirs.scriptsDir, 'queue.json'),
    }
  }

  function readQueue(account) {
    const { scriptsDir, queueFile } = getQueuePaths(account)
    const raw = readJsonSafe(queueFile, null)
    const list = Array.isArray(raw?.scripts) ? raw.scripts : Array.isArray(raw) ? raw : []
    return {
      scriptsDir,
      queueFile,
      scripts: normalizeQueue(list),
    }
  }

  function writeQueue(queueFile, scripts) {
    const normalized = normalizeQueue(scripts)
    writeJsonAtomic(queueFile, {
      version: 2,
      updatedAt: new Date().toISOString(),
      scripts: normalized,
    })
    return normalized
  }

  function hydrateScript(scriptsDir, item) {
    const filePath = assertInside(scriptsDir, item.fileName)
    return {
      id: item.id,
      title: item.title,
      fileName: item.fileName,
      ext: path.extname(item.fileName).toLowerCase(),
      path: filePath,
      linkGroupId: item.linkGroupId || null,
      linkColor: item.linkColor || null,
      order: item.order,
      status: item.status,
      createdAt: item.createdAt,
      updatedAt: item.updatedAt,
    }
  }

  function listScripts(accountId) {
    const account = accountStore.getRawAccount(accountId)
    if (!account) return []
    const { scriptsDir, scripts } = readQueue(account)
    return scripts.map((item) => hydrateScript(scriptsDir, item))
  }

  function readScript(accountId, scriptId) {
    const account = accountStore.getRawAccount(accountId)
    if (!account) throw Error('Account not found.')
    const { scriptsDir, scripts } = readQueue(account)
    const found = scripts.find((item) => item.id === scriptId)
    if (!found) throw Error('Script not found.')
    const hydrated = hydrateScript(scriptsDir, found)
    return {
      ...hydrated,
      content: readTextSafe(hydrated.path, ''),
    }
  }

  function createScript(accountId, input = {}) {
    const account = accountStore.getRawAccount(accountId)
    if (!account) throw Error('Account not found.')
    const { scriptsDir, queueFile, scripts } = readQueue(account)
    const title = String(input.title || 'Untitled Script').trim().slice(0, 96) || 'Untitled Script'
    const rawExt = String(input.ext || '.md').trim().toLowerCase()
    const ext = rawExt.startsWith('.') ? rawExt : `.${rawExt}`
    const fileName = uniqueFileName(scriptsDir, `${title}${ext}`)
    const filePath = assertInside(scriptsDir, fileName)
    const content = typeof input.content === 'string' ? input.content : `# ${title}\n\n`
    writeTextAtomic(filePath, content)
    const now = new Date().toISOString()
    const entry = {
      id: shortId('scr'),
      title,
      fileName,
      linkGroupId: null,
      linkColor: null,
      order: scripts.length,
      status: VALID_STATUSES.has(input.status) ? input.status : 'queued',
      createdAt: now,
      updatedAt: now,
    }
    scripts.push(entry)
    const saved = writeQueue(queueFile, scripts)
    const stored = saved.find((item) => item.id === entry.id)
    return {
      ...hydrateScript(scriptsDir, stored),
      content,
    }
  }

  function updateScript(accountId, scriptId, patch = {}) {
    const account = accountStore.getRawAccount(accountId)
    if (!account) throw Error('Account not found.')
    const { scriptsDir, queueFile, scripts } = readQueue(account)
    const idx = scripts.findIndex((item) => item.id === scriptId)
    if (idx < 0) throw Error('Script not found.')
    const current = scripts[idx]
    const filePath = assertInside(scriptsDir, current.fileName)
    if (typeof patch.content === 'string') {
      writeTextAtomic(filePath, patch.content)
    }
    const updated = {
      ...current,
      title:
        patch.title !== undefined
          ? String(patch.title || '').trim().slice(0, 96) || current.title
          : current.title,
      status:
        patch.status !== undefined && VALID_STATUSES.has(patch.status)
          ? patch.status
          : current.status,
      updatedAt: new Date().toISOString(),
    }
    scripts[idx] = updated
    const saved = writeQueue(queueFile, scripts)
    const stored = saved.find((item) => item.id === scriptId)
    return {
      ...hydrateScript(scriptsDir, stored),
      content: readTextSafe(filePath, ''),
    }
  }

  function addScriptFile(accountId, sourcePath) {
    const account = accountStore.getRawAccount(accountId)
    if (!account) throw Error('Account not found.')
    const resolved = path.resolve(String(sourcePath || ''))
    const stat = fs.lstatSync(resolved, { throwIfNoEntry: false })
    if (!stat || stat.isSymbolicLink() || !stat.isFile()) {
      throw Error('Script source must be a regular file.')
    }
    const { scriptsDir, queueFile, scripts } = readQueue(account)
    const originalName = path.basename(resolved)
    const ext = path.extname(originalName).toLowerCase() || '.txt'
    const baseTitle = path.basename(originalName, path.extname(originalName)) || 'Script'
    const fileName = uniqueFileName(scriptsDir, `${baseTitle}${ext}`)
    const destPath = assertInside(scriptsDir, fileName)
    copyFileSafe(resolved, destPath)
    const now = new Date().toISOString()
    const entry = {
      id: shortId('scr'),
      title: baseTitle.slice(0, 96),
      fileName,
      linkGroupId: null,
      linkColor: null,
      order: scripts.length,
      status: 'queued',
      createdAt: now,
      updatedAt: now,
    }
    scripts.push(entry)
    const saved = writeQueue(queueFile, scripts)
    return hydrateScript(scriptsDir, saved.find((item) => item.id === entry.id))
  }

  function addScriptBuffer(accountId, originalName, buffer) {
    const account = accountStore.getRawAccount(accountId)
    if (!account) throw Error('Account not found.')
    const { scriptsDir, queueFile, scripts } = readQueue(account)
    const safeOrig = path.basename(String(originalName || 'script.md'))
    const ext = path.extname(safeOrig).toLowerCase() || '.md'
    const baseTitle = path.basename(safeOrig, path.extname(safeOrig)) || 'Script'
    const fileName = uniqueFileName(scriptsDir, `${baseTitle}${ext}`)
    const destPath = assertInside(scriptsDir, fileName)
    writeTextAtomic(destPath, Buffer.from(buffer).toString('utf8'))
    const now = new Date().toISOString()
    const entry = {
      id: shortId('scr'),
      title: baseTitle.slice(0, 96),
      fileName,
      linkGroupId: null,
      linkColor: null,
      order: scripts.length,
      status: 'queued',
      createdAt: now,
      updatedAt: now,
    }
    scripts.push(entry)
    const saved = writeQueue(queueFile, scripts)
    return hydrateScript(scriptsDir, saved.find((item) => item.id === entry.id))
  }

  function reorderScripts(accountId, orderedIds) {
    const account = accountStore.getRawAccount(accountId)
    if (!account) throw Error('Account not found.')
    const { scriptsDir, queueFile, scripts } = readQueue(account)
    const map = new Map(scripts.map((item) => [item.id, item]))
    const next = []
    const seen = new Set()
    for (const id of Array.isArray(orderedIds) ? orderedIds : []) {
      const found = map.get(id)
      if (!found || seen.has(id)) continue
      seen.add(id)
      next.push(found)
    }
    for (const item of scripts) {
      if (!seen.has(item.id)) next.push(item)
    }
    next.forEach((item, index) => {
      item.order = index
    })
    return writeQueue(queueFile, next).map((item) => hydrateScript(scriptsDir, item))
  }

  function linkScripts(accountId, scriptIds) {
    const account = accountStore.getRawAccount(accountId)
    if (!account) throw Error('Account not found.')
    const ids = Array.from(new Set((Array.isArray(scriptIds) ? scriptIds : []).filter(Boolean)))
    if (ids.length < 2) {
      throw Error('Select at least 2 scripts to link.')
    }
    const { scriptsDir, queueFile, scripts } = readQueue(account)
    const idSet = new Set(ids)
    const remaining = scripts.filter((item) => !idSet.has(item.id))
    const color = pickLinkColor(remaining)
    const groupId = shortId('grp')
    const now = new Date().toISOString()
    for (const item of scripts) {
      if (!idSet.has(item.id)) continue
      item.linkGroupId = groupId
      item.linkColor = color
      item.updatedAt = now
    }
    return writeQueue(queueFile, scripts).map((item) => hydrateScript(scriptsDir, item))
  }

  function unlinkScripts(accountId, scriptIds) {
    const account = accountStore.getRawAccount(accountId)
    if (!account) throw Error('Account not found.')
    const idSet = new Set((Array.isArray(scriptIds) ? scriptIds : []).filter(Boolean))
    const { scriptsDir, queueFile, scripts } = readQueue(account)
    const now = new Date().toISOString()
    for (const item of scripts) {
      if (!idSet.has(item.id)) continue
      item.linkGroupId = null
      item.linkColor = null
      item.updatedAt = now
    }
    return writeQueue(queueFile, scripts).map((item) => hydrateScript(scriptsDir, item))
  }

  function deleteScript(accountId, scriptId) {
    const account = accountStore.getRawAccount(accountId)
    if (!account) return false
    const { scriptsDir, queueFile, scripts } = readQueue(account)
    const idx = scripts.findIndex((item) => item.id === scriptId)
    if (idx < 0) return false
    const [removed] = scripts.splice(idx, 1)
    removePathSafe(assertInside(scriptsDir, removed.fileName))
    writeQueue(queueFile, scripts)
    return true
  }

  function countScripts(account) {
    const dirs = accountPaths(paths, account.folderName)
    const raw = readJsonSafe(path.join(dirs.scriptsDir, 'queue.json'), null)
    const list = Array.isArray(raw?.scripts) ? raw.scripts : Array.isArray(raw) ? raw : []
    return list.length
  }

  return {
    listScripts,
    readScript,
    createScript,
    updateScript,
    addScriptFile,
    addScriptBuffer,
    reorderScripts,
    linkScripts,
    unlinkScripts,
    deleteScript,
    countScripts,
  }
}

module.exports = {
  LINK_COLORS,
  createScriptStore,
}
