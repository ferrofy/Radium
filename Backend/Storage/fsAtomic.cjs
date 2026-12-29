const fs = require('node:fs')
const path = require('node:path')
const { randomUUID, createHash } = require('node:crypto')

const RETRYABLE_CODES = new Set(['EPERM', 'EBUSY', 'EACCES'])
const RETRY_DELAYS_MS = [15, 30, 60, 120, 200]
const SLEEP_BUFFER = new Int32Array(new SharedArrayBuffer(4))

function sha256(content) {
  return createHash('sha256').update(content).digest('hex')
}

function sleepSync(ms) {
  try {
    Atomics.wait(SLEEP_BUFFER, 0, 0, ms)
  } catch {}
}

function assertNotSymlink(filePath) {
  const parent = fs.lstatSync(path.dirname(filePath), { throwIfNoEntry: false })
  const stat = fs.lstatSync(filePath, { throwIfNoEntry: false })
  if (parent?.isSymbolicLink() || stat?.isSymbolicLink()) {
    throw Error('Symbolic links are not allowed.')
  }
  if (stat && !stat.isFile()) {
    throw Error('Expected a regular file.')
  }
  return stat
}

function renameWithRetry(srcPath, destPath) {
  for (let attempt = 0; ; attempt += 1) {
    try {
      fs.renameSync(srcPath, destPath)
      return
    } catch (err) {
      if (!RETRYABLE_CODES.has(err?.code) || attempt >= RETRY_DELAYS_MS.length) {
        throw err
      }
      if (process.platform === 'win32' && (err.code === 'EPERM' || err.code === 'EACCES')) {
        try {
          const stat = fs.lstatSync(destPath, { throwIfNoEntry: false })
          if (stat?.isFile() && !stat.isSymbolicLink()) {
            fs.chmodSync(destPath, (stat.mode & 0o600) | 0o200)
          }
        } catch {}
      }
      sleepSync(RETRY_DELAYS_MS[attempt])
    }
  }
}

function writeTextAtomic(filePath, text) {
  assertNotSymlink(filePath)
  fs.mkdirSync(path.dirname(filePath), { recursive: true })
  const tempPath = `${filePath}.${process.pid}.${randomUUID()}.tmp`
  try {
    fs.writeFileSync(tempPath, String(text ?? ''), { encoding: 'utf8', flag: 'wx' })
    renameWithRetry(tempPath, filePath)
  } catch (err) {
    try {
      fs.unlinkSync(tempPath)
    } catch {}
    throw err
  }
}

function writeJsonAtomic(filePath, value) {
  const json = JSON.stringify(value, null, 2)
  if (json === undefined) throw TypeError('Cannot serialize undefined as JSON.')
  writeTextAtomic(filePath, json)
}

function readTextSafe(filePath, fallback = '') {
  try {
    if (!assertNotSymlink(filePath)) return fallback
    return fs.readFileSync(filePath, 'utf8')
  } catch {
    return fallback
  }
}

function readJsonSafe(filePath, fallback = null) {
  try {
    const raw = readTextSafe(filePath, null)
    if (raw === null) return fallback
    const cleaned = raw.charCodeAt(0) === 0xfeff ? raw.slice(1) : raw
    return JSON.parse(cleaned)
  } catch {
    return fallback
  }
}

function ensureDir(dirPath) {
  fs.mkdirSync(dirPath, { recursive: true })
  return dirPath
}

function removePathSafe(targetPath) {
  const stat = fs.lstatSync(targetPath, { throwIfNoEntry: false })
  if (!stat) return false
  if (stat.isSymbolicLink()) {
    fs.unlinkSync(targetPath)
    return true
  }
  fs.rmSync(targetPath, { recursive: true, force: true })
  return true
}

function copyFileSafe(srcPath, destPath) {
  const stat = fs.lstatSync(srcPath)
  if (stat.isSymbolicLink() || !stat.isFile()) {
    throw Error('Source must be a regular file.')
  }
  ensureDir(path.dirname(destPath))
  const tempPath = `${destPath}.${process.pid}.${randomUUID()}.tmp`
  try {
    fs.copyFileSync(srcPath, tempPath)
    renameWithRetry(tempPath, destPath)
  } catch (err) {
    try {
      fs.unlinkSync(tempPath)
    } catch {}
    throw err
  }
}

function copyDirRecursive(srcDir, destDir, options = {}) {
  const maxBytes = options.maxBytes ?? 2 * 1024 * 1024 * 1024
  let totalBytes = 0
  const walk = (fromDir, toDir) => {
    ensureDir(toDir)
    const entries = fs.readdirSync(fromDir, { withFileTypes: true })
    for (const entry of entries) {
      if (entry.name === 'node_modules' || entry.name === '.git') continue
      const srcItem = path.join(fromDir, entry.name)
      const destItem = path.join(toDir, entry.name)
      const stat = fs.lstatSync(srcItem)
      if (stat.isSymbolicLink()) continue
      if (stat.isDirectory()) {
        walk(srcItem, destItem)
      } else if (stat.isFile()) {
        totalBytes += stat.size
        if (totalBytes > maxBytes) {
          throw Error('Import exceeds allowed size limit.')
        }
        fs.copyFileSync(srcItem, destItem)
      }
    }
  }
  walk(srcDir, destDir)
  return totalBytes
}

function dirSizeAndCount(targetPath) {
  let files = 0
  let bytes = 0
  const walk = (cursor) => {
    const stat = fs.lstatSync(cursor, { throwIfNoEntry: false })
    if (!stat || stat.isSymbolicLink()) return
    if (stat.isFile()) {
      files += 1
      bytes += stat.size
      return
    }
    if (!stat.isDirectory()) return
    for (const entry of fs.readdirSync(cursor)) {
      walk(path.join(cursor, entry))
    }
  }
  walk(targetPath)
  return { files, bytes }
}

module.exports = {
  sha256,
  assertNotSymlink,
  renameWithRetry,
  writeTextAtomic,
  writeJsonAtomic,
  readTextSafe,
  readJsonSafe,
  ensureDir,
  removePathSafe,
  copyFileSafe,
  copyDirRecursive,
  dirSizeAndCount,
}
