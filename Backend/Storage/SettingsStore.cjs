const fs = require('node:fs')
const { readJsonSafe, writeJsonAtomic } = require('./fsAtomic.cjs')

const DEFAULT_AVATARS = [
  'avatar-01.png',
  'avatar-02.png',
  'avatar-03.png',
  'avatar-04.png',
  'avatar-05.png',
  'avatar-06.png',
  'avatar-07.png',
  'avatar-08.png',
]
const VALID_THEMES = new Set(['dark', 'light'])
const VALID_LAUNCHERS = new Set(['antigravity', 'chatgpt'])

function listDefaultAvatars(paths) {
  for (const dir of [paths.avatarsDir, paths.distAvatarsDir]) {
    if (!dir || !fs.existsSync(dir)) continue
    try {
      const files = fs
        .readdirSync(dir)
        .filter((name) => /^avatar-\d+\.png$/i.test(name))
        .sort((a, b) => a.localeCompare(b))
      if (files.length) return files
    } catch {}
  }
  return [...DEFAULT_AVATARS]
}

function createSettingsStore(paths) {
  const filePath = paths.settingsFile

  function get() {
    const raw = readJsonSafe(filePath, null)
    return {
      theme: VALID_THEMES.has(raw?.theme) ? raw.theme : 'dark',
      defaultAvatars: listDefaultAvatars(paths),
      defaultLauncher: VALID_LAUNCHERS.has(raw?.defaultLauncher) ? raw.defaultLauncher : 'antigravity',
    }
  }

  function saveTheme(theme) {
    const current = readJsonSafe(filePath, null)
    const nextTheme = VALID_THEMES.has(theme) ? theme : 'dark'
    const nextLauncher = VALID_LAUNCHERS.has(current?.defaultLauncher)
      ? current.defaultLauncher
      : 'antigravity'
    writeJsonAtomic(filePath, {
      theme: nextTheme,
      defaultLauncher: nextLauncher,
      updatedAt: new Date().toISOString(),
    })
    return get()
  }

  function saveDefaultLauncher(launcher) {
    const cleaned = String(launcher || '').trim().toLowerCase()
    if (!VALID_LAUNCHERS.has(cleaned)) {
      throw Error('Launcher must be "antigravity" or "chatgpt".')
    }
    const current = readJsonSafe(filePath, null)
    const nextTheme = VALID_THEMES.has(current?.theme) ? current.theme : 'dark'
    writeJsonAtomic(filePath, {
      theme: nextTheme,
      defaultLauncher: cleaned,
      updatedAt: new Date().toISOString(),
    })
    return get()
  }

  return {
    filePath,
    get,
    saveTheme,
    saveDefaultLauncher,
  }
}

module.exports = {
  DEFAULT_AVATARS,
  listDefaultAvatars,
  createSettingsStore,
}
