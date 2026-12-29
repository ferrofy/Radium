const fs = require('node:fs')
const path = require('node:path')
const crypto = require('node:crypto')

const RESERVED_WINDOWS_NAMES = new Set([
  'CON',
  'PRN',
  'AUX',
  'NUL',
  'COM1',
  'COM2',
  'COM3',
  'COM4',
  'COM5',
  'COM6',
  'COM7',
  'COM8',
  'COM9',
  'LPT1',
  'LPT2',
  'LPT3',
  'LPT4',
  'LPT5',
  'LPT6',
  'LPT7',
  'LPT8',
  'LPT9',
])

const ACCOUNT_SUBDIRS = ['Scripts', 'Instructions', 'Skills', 'References', 'Attachments', 'Output']
const VIDEO_EXTENSIONS = new Set(['.mp4', '.webm', '.mov', '.mkv'])

function resolvePaths(options = {}) {
  const envRoot = process.env.RADIUM_WORKSPACE_ROOT
    ? path.resolve(process.env.RADIUM_WORKSPACE_ROOT)
    : ''
  const defaultRoot = envRoot || path.resolve(__dirname, '..', '..')
  const rootDir = path.resolve(options.rootDir || options.appRoot || defaultRoot)
  const accountsDir = path.resolve(options.accountsDir || path.join(rootDir, 'Accounts'))
  const dataDir = path.resolve(options.dataDir || path.join(rootDir, 'Data'))
  const libraryDir = path.join(dataDir, 'Library')
  const librarySkillsDir = path.join(libraryDir, 'Skills')
  const avatarsTempDir = path.join(dataDir, 'Avatars')
  const launchersDir = path.join(dataDir, 'Launchers')
  const imagesDir = path.join(rootDir, 'Images')
  const avatarsDir = path.join(imagesDir, 'Avatars')
  const distDir = path.join(rootDir, 'dist')
  const distAvatarsDir = path.join(distDir, 'avatars')
  const builtinSkillsDir = path.join(rootDir, '.agents', 'skills')
  const engineDir = path.join(rootDir, 'engine')
  const scriptsDir = path.join(rootDir, 'scripts')
  const templatesDir = path.join(rootDir, 'templates')
  const videosDir = path.join(rootDir, 'videos')

  return {
    rootDir,
    accountsDir,
    dataDir,
    registryFile: path.join(dataDir, 'registry.json'),
    settingsFile: path.join(dataDir, 'settings.json'),
    serverLockFile: path.join(dataDir, 'server.lock'),
    guideFile: path.join(rootDir, 'GUIDE.md'),
    libraryDir,
    libraryFile: path.join(libraryDir, 'library.json'),
    librarySkillsDir,
    libraryStylesDir: path.join(libraryDir, 'Styles'),
    avatarsTempDir,
    launchersDir,
    imagesDir,
    avatarsDir,
    distDir,
    distAvatarsDir,
    builtinSkillsDir,
    engineDir,
    scriptsDir,
    templatesDir,
    videosDir,
    mediaRoots: [accountsDir, dataDir, videosDir, imagesDir],
    allowedRoots: [
      accountsDir,
      dataDir,
      builtinSkillsDir,
      engineDir,
      scriptsDir,
      templatesDir,
      videosDir,
      imagesDir,
      rootDir,
    ],
  }
}

function normalizeForCompare(targetPath) {
  const resolved = path.resolve(targetPath)
  return process.platform === 'win32' ? resolved.toLowerCase() : resolved
}

function isInside(baseDir, candidatePath) {
  const resolvedBase = path.resolve(baseDir)
  const resolvedCandidate = path.resolve(candidatePath)
  const rel = path.relative(
    normalizeForCompare(resolvedBase),
    normalizeForCompare(resolvedCandidate),
  )
  return rel === '' || (!rel.startsWith('..') && !path.isAbsolute(rel))
}

function assertInside(baseDir, relativeOrAbsolute) {
  const candidate = path.isAbsolute(relativeOrAbsolute)
    ? path.resolve(relativeOrAbsolute)
    : path.resolve(baseDir, relativeOrAbsolute)
  if (!isInside(baseDir, candidate)) {
    throw Error('Path escapes allowed directory.')
  }
  return candidate
}

function assertInsideAny(roots, candidatePath) {
  const resolved = path.resolve(candidatePath)
  for (const root of roots) {
    if (isInside(root, resolved)) return resolved
  }
  throw Error('Path is outside allowed workspace roots.')
}

function assertNoSymlinkChain(rootDir, targetPath) {
  const resolvedRoot = path.resolve(rootDir)
  const resolvedTarget = path.resolve(targetPath)
  if (!isInside(resolvedRoot, resolvedTarget)) {
    throw Error('Path escapes allowed directory.')
  }
  const rel = path.relative(resolvedRoot, resolvedTarget)
  if (!rel) return resolvedTarget
  const parts = rel.split(path.sep).filter(Boolean)
  let cursor = resolvedRoot
  for (const part of parts) {
    cursor = path.join(cursor, part)
    const stat = fs.lstatSync(cursor, { throwIfNoEntry: false })
    if (!stat) break
    if (stat.isSymbolicLink()) {
      throw Error('Symbolic links are not allowed.')
    }
  }
  return resolvedTarget
}

function sanitizeFolderName(rawName, fallback = 'Account') {
  let cleaned = String(rawName ?? '')
    .replace(/[\x00-\x1f\x7f]/g, '')
    .replace(/[<>:"/\\|?*]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/[. ]+$/g, '')
    .replace(/^[. ]+/g, '')
  if (!cleaned) cleaned = fallback
  if (cleaned.length > 64) {
    cleaned = cleaned.slice(0, 64).trim().replace(/[. ]+$/g, '')
  }
  const stem = cleaned.split('.')[0].toUpperCase()
  if (RESERVED_WINDOWS_NAMES.has(stem)) {
    cleaned = `${cleaned}_studio`
  }
  return cleaned || fallback
}

function slugify(rawValue, fallback = 'item') {
  const cleaned = String(rawValue ?? '')
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48)
  return cleaned || fallback
}

function shortId(prefix = 'id') {
  return `${prefix}_${crypto.randomBytes(6).toString('hex')}`
}

function accountPaths(paths, folderName) {
  const safeFolder = sanitizeFolderName(folderName, '')
  if (!safeFolder) throw Error('Invalid account folder name.')
  const accountDir = assertInside(paths.accountsDir, safeFolder)
  return {
    accountDir,
    manifestFile: path.join(accountDir, 'account.json'),
    guideFile: path.join(accountDir, 'GUIDE.md'),
    scriptsDir: path.join(accountDir, 'Scripts'),
    instructionsDir: path.join(accountDir, 'Instructions'),
    skillsDir: path.join(accountDir, 'Skills'),
    referencesDir: path.join(accountDir, 'References'),
    attachmentsDir: path.join(accountDir, 'Attachments'),
    outputDir: path.join(accountDir, 'Output'),
  }
}

module.exports = {
  RESERVED_WINDOWS_NAMES,
  ACCOUNT_SUBDIRS,
  VIDEO_EXTENSIONS,
  resolvePaths,
  normalizeForCompare,
  isInside,
  assertInside,
  assertInsideAny,
  assertNoSymlinkChain,
  sanitizeFolderName,
  slugify,
  shortId,
  accountPaths,
}
