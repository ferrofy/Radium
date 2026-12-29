const fs = require('node:fs')
const path = require('node:path')
const { VIDEO_EXTENSIONS, accountPaths } = require('./paths.cjs')

function scanDirectoryForVideos(outputDir) {
  if (!fs.existsSync(outputDir)) return []
  const items = []
  const walk = (cursor) => {
    const entries = fs.readdirSync(cursor, { withFileTypes: true })
    for (const entry of entries) {
      if (entry.name.startsWith('.')) continue
      const fullPath = path.join(cursor, entry.name)
      const stat = fs.lstatSync(fullPath, { throwIfNoEntry: false })
      if (!stat || stat.isSymbolicLink()) continue
      if (stat.isDirectory()) {
        walk(fullPath)
        continue
      }
      if (!stat.isFile()) continue
      const ext = path.extname(entry.name).toLowerCase()
      if (!VIDEO_EXTENSIONS.has(ext)) continue
      items.push({
        name: entry.name,
        filePath: fullPath,
        sizeBytes: stat.size,
        modifiedAt: stat.mtime.toISOString(),
        mtimeMs: stat.mtimeMs,
        ext,
      })
    }
  }
  walk(outputDir)
  return items
}

function stripSortKey(item) {
  const { mtimeMs, ...rest } = item
  return rest
}

function createOutputScanner(paths, accountStore) {
  function scanOutputs(accountId) {
    const account = accountStore.getRawAccount(accountId)
    if (!account) return []
    const dirs = accountPaths(paths, account.folderName)
    return scanDirectoryForVideos(dirs.outputDir)
      .sort((a, b) => b.mtimeMs - a.mtimeMs)
      .map(stripSortKey)
  }

  return {
    scanOutputs,
    scan: scanOutputs,
  }
}

module.exports = {
  createOutputScanner,
  scanDirectoryForVideos,
}
