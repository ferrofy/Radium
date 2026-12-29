const fs = require('node:fs')
const path = require('node:path')
const crypto = require('node:crypto')
const {
  ACCOUNT_SUBDIRS,
  accountPaths,
  assertInside,
  normalizeForCompare,
  sanitizeFolderName,
  shortId,
  slugify,
} = require('./paths.cjs')
const {
  copyDirRecursive,
  copyFileSafe,
  ensureDir,
  readJsonSafe,
  removePathSafe,
  renameWithRetry,
  writeJsonAtomic,
} = require('./fsAtomic.cjs')
const { scanDirectoryForVideos } = require('./OutputScanner.cjs')
const { DEFAULT_AVATARS } = require('./SettingsStore.cjs')

const MIRROR_META_FILE = '.radium-mirror.json'
const LEGACY_STYLE_IDS = new Set([
  'style_midnight_studio',
  'style_editorial_slate',
  'style_paper_mono',
])

function cleanHexColor(value, fallback = '#4af6a8') {
  const str = String(value || '').trim()
  return /^#[0-9a-fA-F]{3,8}$/.test(str) ? str.toLowerCase() : fallback
}

function uniqueStringList(value) {
  if (!Array.isArray(value)) return []
  const seen = new Set()
  const result = []
  for (const item of value) {
    const str = String(item || '').trim()
    if (!str || seen.has(str)) continue
    seen.add(str)
    result.push(str)
  }
  return result
}

function hashPassword(plainPassword) {
  const password = String(plainPassword ?? '')
  if (!password) return null
  const salt = crypto.randomBytes(16).toString('hex')
  const derived = crypto.scryptSync(password, salt, 64).toString('hex')
  return `${salt}:${derived}`
}

function verifyPasswordHash(plainPassword, storedHash) {
  if (!storedHash || typeof storedHash !== 'string') return false
  const parts = storedHash.split(':')
  if (parts.length !== 2) return false
  const [salt, expectedHex] = parts
  if (!salt || !expectedHex) return false
  try {
    const expected = Buffer.from(expectedHex, 'hex')
    const actual = crypto.scryptSync(String(plainPassword ?? ''), salt, expected.length)
    return crypto.timingSafeEqual(expected, actual)
  } catch {
    return false
  }
}

function defaultStarterAccounts() {
  return [
    { name: 'Shorts', avatar: 'avatar-01.png', accent: '#4af6a8' },
    { name: 'Explainer', avatar: 'avatar-02.png', accent: '#38bdf8' },
    { name: 'Brand', avatar: 'avatar-03.png', accent: '#a78bfa' },
  ]
}

function buildManifest(input, existing = null, forcedFolderName = null, defaultSkillIds = []) {
  const now = new Date().toISOString()
  const name = String(input.name ?? existing?.name ?? 'Untitled').trim().slice(0, 64) || 'Untitled'
  const folderName = forcedFolderName || sanitizeFolderName(name, existing?.folderName || 'Account')
  const isMigrating = !existing || !existing.v2Migrated
  const assignedSkillIds =
    input.assignedSkillIds !== undefined
      ? uniqueStringList(input.assignedSkillIds)
      : isMigrating
        ? uniqueStringList([...(existing?.assignedSkillIds || []), ...defaultSkillIds])
        : uniqueStringList(existing?.assignedSkillIds || [])
  const voiceMode = input.voiceMode === 'custom' || (input.voiceMode === undefined && existing?.voiceMode === 'custom')
    ? 'custom'
    : 'ai'
  const passwordHash =
    input.passwordHash !== undefined
      ? input.passwordHash
      : existing?.passwordHash || null

  return {
    id: existing?.id || shortId('acc'),
    name,
    folderName,
    avatar: String(input.avatar ?? existing?.avatar ?? DEFAULT_AVATARS[0]).trim() || DEFAULT_AVATARS[0],
    accent: cleanHexColor(input.accent, existing?.accent || '#4af6a8'),
    passwordHash,
    voiceMode,
    voice: String(input.voice ?? existing?.voice ?? '').trim().slice(0, 64),
    format: '9:16',
    durationMode: 'independent',
    assignedSkillIds,
    v2Migrated: true,
    createdAt: existing?.createdAt || now,
    updatedAt: now,
  }
}

function cleanupLegacyAccountDirs(accountDir) {
  const oldBriefs = path.join(accountDir, 'Briefs')
  if (fs.existsSync(oldBriefs)) {
    try {
      if (fs.readdirSync(oldBriefs).length === 0) {
        removePathSafe(oldBriefs)
      }
    } catch {}
  }
  const oldStyles = path.join(accountDir, 'Styles')
  if (fs.existsSync(oldStyles)) {
    try {
      for (const entry of fs.readdirSync(oldStyles)) {
        if (entry === MIRROR_META_FILE) {
          removePathSafe(path.join(oldStyles, entry))
          continue
        }
        if (!entry.endsWith('.json')) continue
        const fullPath = path.join(oldStyles, entry)
        const parsed = readJsonSafe(fullPath, null)
        if (parsed?.id && LEGACY_STYLE_IDS.has(parsed.id)) {
          removePathSafe(fullPath)
        }
      }
      if (fs.readdirSync(oldStyles).length === 0) {
        removePathSafe(oldStyles)
      }
    } catch {}
  }
}

function createAccountStore(paths, libraryStore, options = {}) {
  const testHooks = options.testHooks || {}
  const getCounters = options.getCounters || (() => ({}))

  function ensureAccountDirs(folderName) {
    const dirs = accountPaths(paths, folderName)
    ensureDir(dirs.accountDir)
    for (const sub of ACCOUNT_SUBDIRS) {
      ensureDir(path.join(dirs.accountDir, sub))
    }
    const queueFile = path.join(dirs.scriptsDir, 'queue.json')
    if (!fs.existsSync(queueFile)) {
      writeJsonAtomic(queueFile, { version: 2, updatedAt: new Date().toISOString(), scripts: [] })
    }
    const instructionsFile = path.join(dirs.instructionsDir, 'instructions.json')
    if (!fs.existsSync(instructionsFile)) {
      writeJsonAtomic(instructionsFile, { version: 1, updatedAt: new Date().toISOString(), instructions: [] })
    }
    const refsFile = path.join(dirs.referencesDir, 'references.json')
    if (!fs.existsSync(refsFile)) {
      writeJsonAtomic(refsFile, { version: 2, updatedAt: new Date().toISOString(), references: [] })
    }
    const attachmentsFile = path.join(dirs.attachmentsDir, 'attachments.json')
    if (!fs.existsSync(attachmentsFile)) {
      writeJsonAtomic(attachmentsFile, { version: 1, updatedAt: new Date().toISOString(), attachments: [] })
    }
    return dirs
  }

  function readRegistry() {
    ensureDir(paths.accountsDir)
    ensureDir(paths.dataDir)
    const raw = readJsonSafe(paths.registryFile, null)
    if (!raw || typeof raw !== 'object') {
      return { initialized: false, version: 2, accounts: [] }
    }
    return {
      initialized: Boolean(raw.initialized),
      version: 2,
      accounts: Array.isArray(raw.accounts) ? raw.accounts : [],
    }
  }

  function writeRegistry(entries) {
    if (typeof testHooks.beforeRegistryWrite === 'function') {
      testHooks.beforeRegistryWrite(entries)
    }
    writeJsonAtomic(paths.registryFile, {
      initialized: true,
      version: 2,
      updatedAt: new Date().toISOString(),
      accounts: entries.map((item) => ({
        id: item.id,
        name: item.name,
        folderName: item.folderName,
        accent: item.accent,
        updatedAt: item.updatedAt,
      })),
    })
  }

  function writeManifest(dirs, manifest) {
    if (typeof testHooks.beforeManifestWrite === 'function') {
      testHooks.beforeManifestWrite(dirs, manifest)
    }
    writeJsonAtomic(dirs.manifestFile, manifest)
  }

  function syncMirroredSkills(manifest) {
    const dirs = ensureAccountDirs(manifest.folderName)
    const metaPath = path.join(dirs.skillsDir, MIRROR_META_FILE)
    const prevMeta = readJsonSafe(metaPath, {})
    const prevMap = prevMeta && typeof prevMeta === 'object' ? prevMeta : {}
    const nextMap = {}
    for (const skillId of manifest.assignedSkillIds || []) {
      const skill = libraryStore.getSkillById(skillId, manifest.assignedSkillIds)
      if (!skill) continue
      const entryName =
        skill.source === 'builtin'
          ? `builtin-${slugify(skill.name, skill.id)}`
          : slugify(path.basename(skill.folderPath || skill.name), 'skill')
      const destPath = assertInside(dirs.skillsDir, entryName)
      const prevName = prevMap[skillId]
      if (prevName && prevName !== entryName) {
        removePathSafe(assertInside(dirs.skillsDir, prevName))
      }
      removePathSafe(destPath)
      if (skill.source === 'builtin') {
        ensureDir(destPath)
        if (skill.skillMdPath && fs.existsSync(skill.skillMdPath)) {
          copyFileSafe(skill.skillMdPath, path.join(destPath, 'SKILL.md'))
        }
        writeJsonAtomic(path.join(destPath, 'source.json'), {
          id: skill.id,
          name: skill.name,
          source: 'builtin',
        })
      } else if (skill.folderPath && fs.existsSync(skill.folderPath)) {
        copyDirRecursive(skill.folderPath, destPath)
      }
      nextMap[skillId] = entryName
    }
    for (const [prevId, prevName] of Object.entries(prevMap)) {
      if (nextMap[prevId]) continue
      if (typeof prevName === 'string' && prevName && prevName !== MIRROR_META_FILE) {
        removePathSafe(assertInside(dirs.skillsDir, prevName))
      }
    }
    writeJsonAtomic(metaPath, nextMap)
  }

  function hasExistingAccountDirs() {
    if (!fs.existsSync(paths.accountsDir)) return false
    return fs
      .readdirSync(paths.accountsDir, { withFileTypes: true })
      .some((entry) => entry.isDirectory() && !entry.name.startsWith('.'))
  }

  function pickAvatarForIndex(index) {
    return DEFAULT_AVATARS[index % DEFAULT_AVATARS.length]
  }

  function ensureSeeded() {
    ensureDir(paths.accountsDir)
    ensureDir(paths.dataDir)
    libraryStore.ensureLayout()
    const builtinSkillIds = libraryStore.getBuiltinSkillIds()
    const registry = readRegistry()
    if (!registry.initialized && !hasExistingAccountDirs()) {
      const created = []
      defaultStarterAccounts().forEach((seed, index) => {
        const folderName = sanitizeFolderName(seed.name)
        const manifest = buildManifest(
          { ...seed, avatar: seed.avatar || pickAvatarForIndex(index) },
          null,
          folderName,
          builtinSkillIds,
        )
        const dirs = ensureAccountDirs(folderName)
        writeManifest(dirs, manifest)
        syncMirroredSkills(manifest)
        created.push(manifest)
      })
      writeRegistry(created)
      return created
    }
    const migrated = migrateExistingAccounts(builtinSkillIds)
    writeRegistry(migrated)
    return migrated
  }

  function migrateExistingAccounts(builtinSkillIds) {
    ensureDir(paths.accountsDir)
    const entries = fs
      .readdirSync(paths.accountsDir, { withFileTypes: true })
      .filter((entry) => entry.isDirectory() && !entry.name.startsWith('.'))
      .sort((a, b) => a.name.localeCompare(b.name))
    const accounts = []
    entries.forEach((entry, index) => {
      const dirs = accountPaths(paths, entry.name)
      const raw = readJsonSafe(dirs.manifestFile, null)
      const needsMigration = !raw || !raw.v2Migrated
      if (needsMigration) {
        const manifest = buildManifest(
          {
            ...(raw || { name: entry.name }),
            assignedSkillIds: undefined,
            avatar: raw?.avatar || pickAvatarForIndex(index),
          },
          raw || null,
          entry.name,
          builtinSkillIds,
        )
        ensureAccountDirs(entry.name)
        cleanupLegacyAccountDirs(dirs.accountDir)
        writeManifest(dirs, manifest)
        syncMirroredSkills(manifest)
        accounts.push(manifest)
      } else {
        ensureAccountDirs(entry.name)
        accounts.push(buildManifest(raw, raw, entry.name, builtinSkillIds))
      }
    })
    return accounts
  }

  function listRawAccounts() {
    ensureDir(paths.accountsDir)
    const builtinSkillIds = libraryStore.getBuiltinSkillIds()
    const entries = fs.readdirSync(paths.accountsDir, { withFileTypes: true })
    const found = []
    for (const entry of entries) {
      if (!entry.isDirectory() || entry.name.startsWith('.')) continue
      const dirs = accountPaths(paths, entry.name)
      const raw = readJsonSafe(dirs.manifestFile, null)
      if (!raw || typeof raw !== 'object') {
        const created = buildManifest({ name: entry.name }, null, entry.name, builtinSkillIds)
        ensureAccountDirs(entry.name)
        writeJsonAtomic(dirs.manifestFile, created)
        found.push(created)
      } else {
        found.push(buildManifest(raw, raw, entry.name, builtinSkillIds))
      }
    }
    return found.sort((a, b) => a.name.localeCompare(b.name))
  }

  function hydrateAccount(manifest) {
    const dirs = accountPaths(paths, manifest.folderName)
    const videos = scanDirectoryForVideos(dirs.outputDir)
    const counters = getCounters(manifest) || {}
    return {
      id: manifest.id,
      name: manifest.name,
      folderName: manifest.folderName,
      path: dirs.accountDir,
      outputPath: dirs.outputDir,
      avatar: manifest.avatar,
      accent: manifest.accent,
      hasPassword: Boolean(manifest.passwordHash),
      voiceMode: manifest.voiceMode,
      voice: manifest.voice,
      format: '9:16',
      durationMode: 'independent',
      assignedSkillIds: manifest.assignedSkillIds,
      outputCount: videos.length,
      scriptCount: counters.scriptCount ?? countQueueJson(dirs.scriptsDir),
      instructionCount: counters.instructionCount ?? countInstructionsJson(dirs.instructionsDir),
      referenceCount: counters.referenceCount ?? countRefsJson(dirs.referencesDir),
      createdAt: manifest.createdAt,
      updatedAt: manifest.updatedAt,
    }
  }

  function countQueueJson(scriptsDir) {
    const raw = readJsonSafe(path.join(scriptsDir, 'queue.json'), null)
    return Array.isArray(raw?.scripts) ? raw.scripts.length : 0
  }

  function countInstructionsJson(instructionsDir) {
    const raw = readJsonSafe(path.join(instructionsDir, 'instructions.json'), null)
    return Array.isArray(raw?.instructions) ? raw.instructions.length : 0
  }

  function countRefsJson(refsDir) {
    const raw = readJsonSafe(path.join(refsDir, 'references.json'), null)
    return Array.isArray(raw?.references) ? raw.references.length : 0
  }

  function listAccounts() {
    ensureSeeded()
    return listRawAccounts().map(hydrateAccount)
  }

  function getRawAccount(accountId) {
    return listRawAccounts().find((item) => item.id === accountId) || null
  }

  function getAccount(accountId) {
    ensureSeeded()
    const raw = getRawAccount(accountId)
    return raw ? hydrateAccount(raw) : null
  }

  function assertFolderAvailable(folderName, ignoreAccountId = '') {
    const targetNorm = normalizeForCompare(path.join(paths.accountsDir, folderName))
    for (const acc of listRawAccounts()) {
      if (acc.id === ignoreAccountId) continue
      if (normalizeForCompare(path.join(paths.accountsDir, acc.folderName)) === targetNorm) {
        throw Error(`An account named "${acc.name}" already exists.`)
      }
    }
    const candidatePath = path.join(paths.accountsDir, folderName)
    if (fs.existsSync(candidatePath)) {
      const current = ignoreAccountId ? getRawAccount(ignoreAccountId) : null
      const isSelf =
        current && normalizeForCompare(path.join(paths.accountsDir, current.folderName)) === targetNorm
      if (!isSelf) {
        throw Error(`Folder "Accounts/${folderName}" already exists.`)
      }
    }
  }

  function createAccount(input = {}) {
    ensureSeeded()
    const rawName = String(input.name || '').trim()
    if (!rawName) throw Error('Account name is required.')
    const folderName = sanitizeFolderName(rawName, '')
    if (!folderName) throw Error('Account name contains no valid characters.')
    assertFolderAvailable(folderName)
    const builtinSkillIds = libraryStore.getBuiltinSkillIds()
    const existingCount = listRawAccounts().length
    const passwordHash = input.password ? hashPassword(input.password) : null
    const manifest = buildManifest(
      {
        name: rawName,
        avatar: input.avatar || pickAvatarForIndex(existingCount),
        accent: input.accent,
        passwordHash,
      },
      null,
      folderName,
      builtinSkillIds,
    )
    const dirs = ensureAccountDirs(folderName)
    writeManifest(dirs, manifest)
    syncMirroredSkills(manifest)
    writeRegistry(listRawAccounts())
    return hydrateAccount(manifest)
  }

  function performAtomicRename(oldFolderName, newFolderName, nextManifest, oldManifest) {
    const oldDirs = accountPaths(paths, oldFolderName)
    const newDirs = accountPaths(paths, newFolderName)
    const isCaseOnly = normalizeForCompare(oldDirs.accountDir) === normalizeForCompare(newDirs.accountDir)
    let movedToNew = false
    let tempDir = ''
    try {
      if (isCaseOnly) {
        tempDir = path.join(paths.accountsDir, `.rename_${crypto.randomUUID()}`)
        renameWithRetry(oldDirs.accountDir, tempDir)
        renameWithRetry(tempDir, newDirs.accountDir)
        tempDir = ''
        movedToNew = true
      } else {
        renameWithRetry(oldDirs.accountDir, newDirs.accountDir)
        movedToNew = true
      }
      writeManifest(newDirs, nextManifest)
      writeRegistry(listRawAccounts())
    } catch (err) {
      if (tempDir && fs.existsSync(tempDir) && !fs.existsSync(oldDirs.accountDir)) {
        try {
          renameWithRetry(tempDir, oldDirs.accountDir)
        } catch {}
      }
      if (movedToNew && fs.existsSync(newDirs.accountDir)) {
        try {
          writeJsonAtomic(newDirs.manifestFile, oldManifest)
        } catch {}
        try {
          if (isCaseOnly) {
            const rollbackTemp = path.join(paths.accountsDir, `.rollback_${crypto.randomUUID()}`)
            renameWithRetry(newDirs.accountDir, rollbackTemp)
            renameWithRetry(rollbackTemp, oldDirs.accountDir)
          } else if (!fs.existsSync(oldDirs.accountDir)) {
            renameWithRetry(newDirs.accountDir, oldDirs.accountDir)
          }
        } catch {}
      }
      throw err
    }
  }

  function renameAccount(accountId, newName) {
    ensureSeeded()
    const current = getRawAccount(accountId)
    if (!current) throw Error('Account not found.')
    const trimmedName = String(newName || '').trim()
    if (!trimmedName) throw Error('Account name is required.')
    const targetFolderName = sanitizeFolderName(trimmedName, '')
    if (!targetFolderName) throw Error('Account name contains no valid characters.')
    assertFolderAvailable(targetFolderName, accountId)
    const oldDirs = accountPaths(paths, current.folderName)
    const newDirs = accountPaths(paths, targetFolderName)
    let nextAvatar = current.avatar
    if (
      nextAvatar &&
      path.isAbsolute(nextAvatar) &&
      normalizeForCompare(nextAvatar).startsWith(normalizeForCompare(oldDirs.accountDir) + path.sep)
    ) {
      const rel = path.relative(oldDirs.accountDir, nextAvatar)
      nextAvatar = path.join(newDirs.accountDir, rel)
    }
    const nextManifest = buildManifest(
      { ...current, name: trimmedName, avatar: nextAvatar },
      current,
      targetFolderName,
    )
    if (targetFolderName === current.folderName) {
      const dirs = ensureAccountDirs(current.folderName)
      writeManifest(dirs, nextManifest)
      writeRegistry(listRawAccounts())
      return hydrateAccount(nextManifest)
    }
    performAtomicRename(current.folderName, targetFolderName, nextManifest, current)
    return hydrateAccount(nextManifest)
  }

  function updateAccount(accountId, patch = {}) {
    ensureSeeded()
    let current = getRawAccount(accountId)
    if (!current) throw Error('Account not found.')
    if (patch.name !== undefined && String(patch.name).trim() && String(patch.name).trim() !== current.name) {
      renameAccount(accountId, patch.name)
      current = getRawAccount(accountId)
    }
    const nextManifest = buildManifest(
      {
        avatar: patch.avatar,
        accent: patch.accent,
        voiceMode: patch.voiceMode,
        voice: patch.voice,
        assignedSkillIds: patch.assignedSkillIds,
        name: current.name,
      },
      current,
      current.folderName,
    )
    const dirs = ensureAccountDirs(current.folderName)
    writeManifest(dirs, nextManifest)
    if (patch.assignedSkillIds !== undefined) {
      syncMirroredSkills(nextManifest)
    }
    writeRegistry(listRawAccounts())
    return hydrateAccount(nextManifest)
  }

  function verifyAccountPassword(accountId, password) {
    const current = getRawAccount(accountId)
    if (!current) throw Error('Account not found.')
    if (!current.passwordHash) return { valid: true }
    return { valid: verifyPasswordHash(password, current.passwordHash) }
  }

  function setAccountPassword(accountId, currentPassword, newPassword) {
    const current = getRawAccount(accountId)
    if (!current) throw Error('Account not found.')
    if (current.passwordHash && !verifyPasswordHash(currentPassword, current.passwordHash)) {
      throw Error('Current password is incorrect.')
    }
    const nextHash = newPassword ? hashPassword(newPassword) : null
    const nextManifest = buildManifest(
      { ...current, passwordHash: nextHash },
      current,
      current.folderName,
    )
    const dirs = ensureAccountDirs(current.folderName)
    writeManifest(dirs, nextManifest)
    writeRegistry(listRawAccounts())
    return hydrateAccount(nextManifest)
  }

  function saveAvatarFile(sourcePath, accountId = '') {
    const resolved = path.resolve(String(sourcePath || ''))
    const stat = fs.lstatSync(resolved, { throwIfNoEntry: false })
    if (!stat || stat.isSymbolicLink() || !stat.isFile()) {
      throw Error('Avatar image file is invalid.')
    }
    const ext = path.extname(resolved).toLowerCase()
    if (!['.png', '.jpg', '.jpeg', '.webp', '.gif', '.avif'].includes(ext)) {
      throw Error('Select a PNG, JPG, WEBP, GIF, or AVIF image.')
    }
    if (accountId) {
      const account = getRawAccount(accountId)
      if (account) {
        const dirs = accountPaths(paths, account.folderName)
        const dest = path.join(dirs.accountDir, `avatar-${Date.now()}${ext}`)
        copyFileSafe(resolved, dest)
        updateAccount(accountId, { avatar: dest })
        return { avatar: dest }
      }
    }
    ensureDir(paths.avatarsTempDir)
    const dest = path.join(paths.avatarsTempDir, `avatar-${shortId('img')}${ext}`)
    copyFileSafe(resolved, dest)
    return { avatar: dest }
  }

  function saveAvatarBuffer(originalName, buffer, accountId = '') {
    const ext = path.extname(String(originalName || 'avatar.png')).toLowerCase()
    if (!['.png', '.jpg', '.jpeg', '.webp', '.gif', '.avif'].includes(ext)) {
      throw Error('Select a PNG, JPG, WEBP, GIF, or AVIF image.')
    }
    if (accountId) {
      const account = getRawAccount(accountId)
      if (account) {
        const dirs = accountPaths(paths, account.folderName)
        const dest = path.join(dirs.accountDir, `avatar-${Date.now()}${ext}`)
        fs.writeFileSync(dest, buffer)
        updateAccount(accountId, { avatar: dest })
        return { avatar: dest }
      }
    }
    ensureDir(paths.avatarsTempDir)
    const dest = path.join(paths.avatarsTempDir, `avatar-${shortId('img')}${ext}`)
    fs.writeFileSync(dest, buffer)
    return { avatar: dest }
  }

  function duplicateAccount(accountId, newName = '') {
    ensureSeeded()
    const source = getRawAccount(accountId)
    if (!source) throw Error('Account not found.')
    let candidateName = String(newName || `${source.name} Copy`).trim()
    let folderName = sanitizeFolderName(candidateName, `${source.folderName} Copy`)
    let counter = 2
    while (
      listRawAccounts().some(
        (acc) =>
          normalizeForCompare(path.join(paths.accountsDir, acc.folderName)) ===
          normalizeForCompare(path.join(paths.accountsDir, folderName)),
      ) ||
      fs.existsSync(path.join(paths.accountsDir, folderName))
    ) {
      candidateName = `${source.name} Copy ${counter}`
      folderName = sanitizeFolderName(candidateName)
      counter += 1
    }
    const manifest = buildManifest(
      {
        ...source,
        name: candidateName,
        passwordHash: source.passwordHash,
      },
      null,
      folderName,
      source.assignedSkillIds,
    )
    const dstDirs = ensureAccountDirs(folderName)
    writeManifest(dstDirs, manifest)
    const srcDirs = accountPaths(paths, source.folderName)
    for (const sub of ['Scripts', 'Instructions', 'Skills', 'References']) {
      const srcSub = path.join(srcDirs.accountDir, sub)
      const dstSub = path.join(dstDirs.accountDir, sub)
      if (fs.existsSync(srcSub)) copyDirRecursive(srcSub, dstSub)
    }
    writeRegistry(listRawAccounts())
    return hydrateAccount(manifest)
  }

  function deleteAccount(accountId) {
    ensureSeeded()
    const current = getRawAccount(accountId)
    if (!current) return false
    const dirs = accountPaths(paths, current.folderName)
    removePathSafe(assertInside(paths.accountsDir, dirs.accountDir))
    writeRegistry(listRawAccounts())
    return true
  }

  function assignSkill(accountId, skillId, assigned) {
    const current = getRawAccount(accountId)
    if (!current) throw Error('Account not found.')
    const set = new Set(current.assignedSkillIds || [])
    if (assigned) {
      set.add(skillId)
    } else {
      set.delete(skillId)
    }
    updateAccount(accountId, { assignedSkillIds: Array.from(set) })
    const updated = getRawAccount(accountId)
    return libraryStore.listSkills(updated.assignedSkillIds)
  }

  function removeSkillFromAllAccounts(skillId) {
    for (const acc of listRawAccounts()) {
      if (!(acc.assignedSkillIds || []).includes(skillId)) continue
      updateAccount(acc.id, {
        assignedSkillIds: acc.assignedSkillIds.filter((id) => id !== skillId),
      })
    }
  }

  return {
    ensureSeeded,
    ensureAccountDirs,
    listRawAccounts,
    listAccounts,
    getRawAccount,
    getAccount,
    createAccount,
    renameAccount,
    updateAccount,
    verifyAccountPassword,
    setAccountPassword,
    saveAvatarFile,
    saveAvatarBuffer,
    duplicateAccount,
    deleteAccount,
    assignSkill,
    removeSkillFromAllAccounts,
    syncMirroredSkills,
  }
}

module.exports = {
  hashPassword,
  verifyPasswordHash,
  createAccountStore,
}
