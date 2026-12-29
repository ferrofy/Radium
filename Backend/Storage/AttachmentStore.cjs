const fs = require('node:fs')
const path = require('node:path')
const { accountPaths, assertInside, shortId, slugify } = require('./paths.cjs')
const {
  copyFileSafe,
  ensureDir,
  readJsonSafe,
  removePathSafe,
  writeJsonAtomic,
} = require('./fsAtomic.cjs')

const MAX_ATTACHMENT_BYTES = 20 * 1024 * 1024
const ALLOWED_ATTACHMENT_MIMES = {
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
}
const ALLOWED_MIME_VALUES = new Set(Object.values(ALLOWED_ATTACHMENT_MIMES))

function normalizeMime(declaredMime) {
  return String(declaredMime || '').split(';')[0].trim().toLowerCase()
}

function validateAttachmentFileName(originalName) {
  const safeBase = path.basename(String(originalName || '').trim())
  const ext = path.extname(safeBase).toLowerCase()
  const mimeType = ALLOWED_ATTACHMENT_MIMES[ext]
  if (!mimeType) {
    throw Error('Only PNG, JPG, JPEG, WEBP, and GIF images are supported.')
  }
  const stem = path.basename(safeBase, path.extname(safeBase))
  return {
    originalName: safeBase,
    ext,
    slug: slugify(stem, 'image'),
    mimeType,
  }
}

function createAttachmentStore(paths, accountStore) {
  function getMeta(account) {
    const dirs = accountPaths(paths, account.folderName)
    ensureDir(dirs.attachmentsDir)
    const indexFile = path.join(dirs.attachmentsDir, 'attachments.json')
    const raw = readJsonSafe(indexFile, null)
    const items = Array.isArray(raw?.attachments)
      ? raw.attachments
      : Array.isArray(raw)
        ? raw
        : []
    return {
      attachmentsDir: dirs.attachmentsDir,
      indexFile,
      items,
    }
  }

  function saveMeta(indexFile, items) {
    writeJsonAtomic(indexFile, {
      version: 1,
      updatedAt: new Date().toISOString(),
      attachments: items,
    })
  }

  function hydrate(attachmentsDir, item) {
    const filePath = assertInside(attachmentsDir, item.fileName)
    return {
      id: item.id,
      fileName: item.fileName,
      originalName: item.originalName || item.fileName,
      filePath,
      mimeType: item.mimeType || ALLOWED_ATTACHMENT_MIMES[path.extname(item.fileName).toLowerCase()] || 'image/png',
      sizeBytes: Number(item.sizeBytes) || 0,
      createdAt: item.createdAt,
    }
  }

  function listAttachments(accountId) {
    const account = accountStore.getRawAccount(accountId)
    if (!account) throw Error('Account not found.')
    const { attachmentsDir, items } = getMeta(account)
    const valid = []
    for (const item of items) {
      if (!item || typeof item !== 'object' || !item.fileName) continue
      const hydrated = hydrate(attachmentsDir, item)
      const stat = fs.lstatSync(hydrated.filePath, { throwIfNoEntry: false })
      if (!stat || stat.isSymbolicLink() || !stat.isFile()) continue
      valid.push({ ...hydrated, sizeBytes: stat.size })
    }
    return valid.sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')))
  }

  function getAttachmentsByIds(accountId, ids = []) {
    if (!Array.isArray(ids) || !ids.length) return []
    const wanted = new Set(ids.map((id) => String(id || '').trim()).filter(Boolean))
    if (!wanted.size) return []
    const all = listAttachments(accountId)
    const byId = new Map(all.map((item) => [item.id, item]))
    const result = []
    for (const id of ids) {
      const found = byId.get(id)
      if (found) result.push(found)
    }
    return result
  }

  function addAttachmentFromTempFile(accountId, originalName, tempPath, declaredMime = '') {
    const account = accountStore.getRawAccount(accountId)
    if (!account) throw Error('Account not found.')
    const info = validateAttachmentFileName(originalName)
    const cleanedMime = normalizeMime(declaredMime)
    if (cleanedMime && cleanedMime !== 'application/octet-stream' && !ALLOWED_MIME_VALUES.has(cleanedMime)) {
      throw Error('Unsupported image MIME type.')
    }
    const resolvedTemp = path.resolve(String(tempPath || ''))
    const stat = fs.lstatSync(resolvedTemp, { throwIfNoEntry: false })
    if (!stat || stat.isSymbolicLink() || !stat.isFile()) {
      throw Error('Uploaded image file is invalid.')
    }
    if (stat.size <= 0) {
      throw Error('Uploaded image file is empty.')
    }
    if (stat.size > MAX_ATTACHMENT_BYTES) {
      throw Error('Image exceeds 20 MB limit.')
    }
    const { attachmentsDir, indexFile, items } = getMeta(account)
    const id = shortId('att')
    const fileName = `${id}-${info.slug}${info.ext}`
    const destPath = assertInside(attachmentsDir, fileName)
    copyFileSafe(resolvedTemp, destPath)
    const record = {
      id,
      fileName,
      originalName: info.originalName,
      mimeType: info.mimeType,
      sizeBytes: stat.size,
      createdAt: new Date().toISOString(),
    }
    items.push(record)
    saveMeta(indexFile, items)
    return hydrate(attachmentsDir, record)
  }

  function deleteAttachment(accountId, attachmentId) {
    const account = accountStore.getRawAccount(accountId)
    if (!account) throw Error('Account not found.')
    const { attachmentsDir, indexFile, items } = getMeta(account)
    const idx = items.findIndex((item) => item.id === attachmentId)
    if (idx < 0) return false
    const [removed] = items.splice(idx, 1)
    if (removed?.fileName) {
      removePathSafe(assertInside(attachmentsDir, removed.fileName))
    }
    saveMeta(indexFile, items)
    return true
  }

  return {
    listAttachments,
    getAttachmentsByIds,
    addAttachmentFromTempFile,
    deleteAttachment,
  }
}

module.exports = {
  MAX_ATTACHMENT_BYTES,
  ALLOWED_ATTACHMENT_MIMES,
  validateAttachmentFileName,
  createAttachmentStore,
}
