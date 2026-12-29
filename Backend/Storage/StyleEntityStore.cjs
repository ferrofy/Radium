const path = require('node:path')
const { accountPaths, shortId } = require('./paths.cjs')
const { ensureDir, readJsonSafe, writeJsonAtomic } = require('./fsAtomic.cjs')

const VALID_ENTITY_TYPES = new Set([
  'character',
  'sub_character',
  'creature',
  'object',
  'background',
  'visual_style',
])
const HEIGHTLESS_TYPES = new Set(['background', 'visual_style'])

function cleanColors(rawColors) {
  if (!Array.isArray(rawColors)) return []
  return Array.from(
    new Set(
      rawColors
        .map((color) => String(color || '').trim())
        .filter(Boolean)
        .slice(0, 12),
    ),
  )
}

function cleanAttributes(rawAttributes) {
  if (!rawAttributes || typeof rawAttributes !== 'object' || Array.isArray(rawAttributes)) {
    return {}
  }
  const result = {}
  for (const [key, value] of Object.entries(rawAttributes)) {
    const cleanKey = String(key || '').trim().slice(0, 48)
    if (!cleanKey) continue
    result[cleanKey] = String(value ?? '').trim().slice(0, 240)
  }
  return result
}

function normalizeEntity(input, existing = null) {
  const now = new Date().toISOString()
  const type = VALID_ENTITY_TYPES.has(input.type)
    ? input.type
    : existing?.type || 'character'
  const stripHeight = HEIGHTLESS_TYPES.has(type)
  const entity = {
    id: existing?.id || shortId('ent'),
    type,
    name: String(input.name ?? existing?.name ?? 'Untitled Entity').trim().slice(0, 80) || 'Untitled Entity',
    colors: input.colors !== undefined ? cleanColors(input.colors) : existing?.colors || [],
    attributes:
      input.attributes !== undefined
        ? cleanAttributes(input.attributes)
        : existing?.attributes || {},
    enabled: input.enabled !== undefined ? Boolean(input.enabled) : existing?.enabled ?? true,
    createdAt: existing?.createdAt || now,
    updatedAt: now,
  }
  const optionalText = ['role', 'face', 'outfit', 'setting', 'mood', 'lighting', 'details', 'sourceRef']
  for (const field of optionalText) {
    const value = input[field] !== undefined ? input[field] : existing?.[field]
    if (typeof value === 'string' && value.trim()) {
      entity[field] = value.trim().slice(0, 600)
    }
  }
  if (!stripHeight) {
    const heightVal = input.height !== undefined ? input.height : existing?.height
    if (typeof heightVal === 'string' && heightVal.trim()) {
      entity.height = heightVal.trim().slice(0, 80)
    }
  }
  return entity
}

function createStyleEntityStore(paths, accountStore) {
  function getEntitiesFile(account) {
    const dirs = accountPaths(paths, account.folderName)
    ensureDir(dirs.styleDir)
    return path.join(dirs.styleDir, 'entities.json')
  }

  function readEntities(account) {
    const filePath = getEntitiesFile(account)
    const raw = readJsonSafe(filePath, null)
    const list = Array.isArray(raw) ? raw : Array.isArray(raw?.entities) ? raw.entities : []
    return {
      filePath,
      entities: list.filter((item) => item && typeof item === 'object').map((item) => normalizeEntity(item, item)),
    }
  }

  function writeEntities(filePath, entities) {
    writeJsonAtomic(filePath, entities)
    return entities
  }

  function listEntities(accountId) {
    const account = accountStore.getRawAccount(accountId)
    if (!account) return []
    return readEntities(account).entities
  }

  function createEntity(accountId, input = {}) {
    const account = accountStore.getRawAccount(accountId)
    if (!account) throw Error('Account not found.')
    const { filePath, entities } = readEntities(account)
    const entity = normalizeEntity(input, null)
    entities.push(entity)
    writeEntities(filePath, entities)
    return entity
  }

  function updateEntity(accountId, entityId, patch = {}) {
    const account = accountStore.getRawAccount(accountId)
    if (!account) throw Error('Account not found.')
    const { filePath, entities } = readEntities(account)
    const idx = entities.findIndex((item) => item.id === entityId)
    if (idx < 0) throw Error('Entity not found.')
    const updated = normalizeEntity(patch, entities[idx])
    entities[idx] = updated
    writeEntities(filePath, entities)
    return updated
  }

  function deleteEntity(accountId, entityId) {
    const account = accountStore.getRawAccount(accountId)
    if (!account) return false
    const { filePath, entities } = readEntities(account)
    const idx = entities.findIndex((item) => item.id === entityId)
    if (idx < 0) return false
    entities.splice(idx, 1)
    writeEntities(filePath, entities)
    return true
  }

  function countEntities(account) {
    const dirs = accountPaths(paths, account.folderName)
    const raw = readJsonSafe(path.join(dirs.styleDir, 'entities.json'), null)
    if (Array.isArray(raw)) return raw.length
    if (Array.isArray(raw?.entities)) return raw.entities.length
    return 0
  }

  return {
    listEntities,
    createEntity,
    updateEntity,
    deleteEntity,
    countEntities,
  }
}

module.exports = {
  VALID_ENTITY_TYPES,
  HEIGHTLESS_TYPES,
  normalizeEntity,
  createStyleEntityStore,
}
