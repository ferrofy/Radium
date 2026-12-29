const path = require('node:path')
const { accountPaths, shortId } = require('./paths.cjs')
const { ensureDir, readJsonSafe, writeJsonAtomic, writeTextAtomic } = require('./fsAtomic.cjs')

const DEFAULT_EMOJI = '📌'

function cleanTitle(rawTitle) {
  return String(rawTitle ?? '').replace(/[\r\n]+/g, ' ').trim().slice(0, 96)
}

function cleanContent(rawContent) {
  return String(rawContent ?? '').trim().slice(0, 8000)
}

function cleanEmoji(rawEmoji) {
  const cleaned = String(rawEmoji ?? '').replace(/[\r\n]+/g, '').trim().slice(0, 16)
  return cleaned || DEFAULT_EMOJI
}

function normalizeInstructions(rawItems) {
  const list = Array.isArray(rawItems) ? [...rawItems] : []
  list.sort((a, b) => (a.order ?? 0) - (b.order ?? 0))
  const now = new Date().toISOString()
  return list
    .filter((item) => item && typeof item === 'object')
    .map((item, index) => ({
      id: typeof item.id === 'string' && item.id.trim() ? item.id.trim() : shortId('ins'),
      title: cleanTitle(item.title) || 'Instruction',
      content: cleanContent(item.content),
      emoji: cleanEmoji(item.emoji),
      enabled: item.enabled !== false,
      order: index,
      createdAt: item.createdAt || now,
      updatedAt: item.updatedAt || now,
    }))
}

function buildInstructionsMarkdown(items) {
  const enabled = normalizeInstructions(items).filter((item) => item.enabled)
  const lines = ['# Custom Instructions', '']
  if (!enabled.length) {
    lines.push('No enabled instructions.', '')
    return lines.join('\n')
  }
  for (const item of enabled) {
    lines.push(`## ${item.emoji} ${item.title}`, '')
    if (item.content) {
      lines.push(item.content, '')
    }
  }
  return lines.join('\n')
}

function createInstructionStore(paths, accountStore) {
  function getInstructionPaths(account) {
    const dirs = accountPaths(paths, account.folderName)
    ensureDir(dirs.instructionsDir)
    return {
      instructionsDir: dirs.instructionsDir,
      jsonFile: path.join(dirs.instructionsDir, 'instructions.json'),
      mdFile: path.join(dirs.instructionsDir, 'INSTRUCTIONS.md'),
    }
  }

  function readInstructions(account) {
    const { instructionsDir, jsonFile, mdFile } = getInstructionPaths(account)
    const raw = readJsonSafe(jsonFile, null)
    const list = Array.isArray(raw?.instructions)
      ? raw.instructions
      : Array.isArray(raw)
        ? raw
        : []
    return {
      instructionsDir,
      jsonFile,
      mdFile,
      items: normalizeInstructions(list),
    }
  }

  function writeInstructions(jsonFile, mdFile, items) {
    const normalized = normalizeInstructions(items)
    writeJsonAtomic(jsonFile, {
      version: 1,
      updatedAt: new Date().toISOString(),
      instructions: normalized,
    })
    writeTextAtomic(mdFile, buildInstructionsMarkdown(normalized))
    return normalized
  }

  function listInstructions(accountId) {
    const account = accountStore.getRawAccount(accountId)
    if (!account) throw Error('Account not found.')
    return readInstructions(account).items
  }

  function createInstruction(accountId, input = {}) {
    const account = accountStore.getRawAccount(accountId)
    if (!account) throw Error('Account not found.')
    const title = cleanTitle(input.title)
    if (!title) throw Error('Instruction title is required.')
    const content = cleanContent(input.content)
    const { jsonFile, mdFile, items } = readInstructions(account)
    const now = new Date().toISOString()
    const item = {
      id: shortId('ins'),
      title,
      content,
      emoji: cleanEmoji(input.emoji),
      enabled: input.enabled !== false,
      order: items.length,
      createdAt: now,
      updatedAt: now,
    }
    items.push(item)
    const saved = writeInstructions(jsonFile, mdFile, items)
    return saved.find((entry) => entry.id === item.id)
  }

  function updateInstruction(accountId, instructionId, patch = {}) {
    const account = accountStore.getRawAccount(accountId)
    if (!account) throw Error('Account not found.')
    const { jsonFile, mdFile, items } = readInstructions(account)
    const idx = items.findIndex((entry) => entry.id === instructionId)
    if (idx < 0) return null
    const current = items[idx]
    const nextTitle = patch.title !== undefined ? cleanTitle(patch.title) : current.title
    if (!nextTitle) throw Error('Instruction title is required.')
    const updated = {
      ...current,
      title: nextTitle,
      content: patch.content !== undefined ? cleanContent(patch.content) : current.content,
      emoji: patch.emoji !== undefined ? cleanEmoji(patch.emoji) : current.emoji,
      enabled: patch.enabled !== undefined ? Boolean(patch.enabled) : current.enabled,
      order:
        patch.order !== undefined && Number.isFinite(Number(patch.order))
          ? Number(patch.order)
          : current.order,
      updatedAt: new Date().toISOString(),
    }
    items[idx] = updated
    if (patch.order !== undefined && Number.isFinite(Number(patch.order))) {
      const targetIndex = Math.max(0, Math.min(items.length - 1, Math.round(Number(patch.order))))
      const [moved] = items.splice(idx, 1)
      items.splice(targetIndex, 0, moved)
      items.forEach((entry, index) => {
        entry.order = index
      })
    }
    const saved = writeInstructions(jsonFile, mdFile, items)
    return saved.find((entry) => entry.id === instructionId)
  }

  function reorderInstructions(accountId, orderedIds) {
    const account = accountStore.getRawAccount(accountId)
    if (!account) throw Error('Account not found.')
    const { jsonFile, mdFile, items } = readInstructions(account)
    const map = new Map(items.map((entry) => [entry.id, entry]))
    const next = []
    const seen = new Set()
    for (const id of Array.isArray(orderedIds) ? orderedIds : []) {
      const found = map.get(id)
      if (!found || seen.has(id)) continue
      seen.add(id)
      next.push(found)
    }
    for (const entry of items) {
      if (!seen.has(entry.id)) next.push(entry)
    }
    next.forEach((entry, index) => {
      entry.order = index
    })
    return writeInstructions(jsonFile, mdFile, next)
  }

  function deleteInstruction(accountId, instructionId) {
    const account = accountStore.getRawAccount(accountId)
    if (!account) throw Error('Account not found.')
    const { jsonFile, mdFile, items } = readInstructions(account)
    const idx = items.findIndex((entry) => entry.id === instructionId)
    if (idx < 0) return false
    items.splice(idx, 1)
    writeInstructions(jsonFile, mdFile, items)
    return true
  }

  function syncInstructionsMd(account) {
    const { mdFile, items } = readInstructions(account)
    writeTextAtomic(mdFile, buildInstructionsMarkdown(items))
    return mdFile
  }

  function countInstructions(account) {
    const dirs = accountPaths(paths, account.folderName)
    const raw = readJsonSafe(path.join(dirs.instructionsDir, 'instructions.json'), null)
    const list = Array.isArray(raw?.instructions)
      ? raw.instructions
      : Array.isArray(raw)
        ? raw
        : []
    return list.length
  }

  return {
    listInstructions,
    createInstruction,
    updateInstruction,
    reorderInstructions,
    deleteInstruction,
    syncInstructionsMd,
    countInstructions,
    buildInstructionsMarkdown,
  }
}

module.exports = {
  DEFAULT_EMOJI,
  buildInstructionsMarkdown,
  createInstructionStore,
}
