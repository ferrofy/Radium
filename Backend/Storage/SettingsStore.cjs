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
    }
  }

  function saveTheme(theme) {
    const nextTheme = VALID_THEMES.has(theme) ? theme : 'dark'
    writeJsonAtomic(filePath, {
      theme: nextTheme,
      updatedAt: new Date().toISOString(),
    })
    return get()
  }

  return {
    filePath,
    get,
    saveTheme,
  }
}

module.exports = {
  DEFAULT_AVATARS,
  listDefaultAvatars,
  createSettingsStore,
}
