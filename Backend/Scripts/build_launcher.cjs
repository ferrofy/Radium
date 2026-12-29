const fs = require('node:fs')
const path = require('node:path')
const { execFileSync } = require('node:child_process')

const REPO_ROOT = path.resolve(__dirname, '..', '..')
const CSC_CANDIDATES = [
  'C:\\Windows\\Microsoft.NET\\Framework64\\v4.0.30319\\csc.exe',
  'C:\\Windows\\Microsoft.NET\\Framework\\v4.0.30319\\csc.exe',
]

function findCsc() {
  for (const candidate of CSC_CANDIDATES) {
    if (fs.existsSync(candidate)) return candidate
  }
  throw Error('Windows C# compiler (csc.exe) was not found.')
}

function buildLauncher(options = {}) {
  if (process.platform !== 'win32') {
    throw Error('Radium.exe launcher can only be built on Windows.')
  }
  const rootDir = path.resolve(options.rootDir || REPO_ROOT)
  const sourcePath = path.join(rootDir, 'Backend', 'Scripts', 'launcher.cs')
  const iconPath = path.join(rootDir, 'Images', 'Logo', 'radium.ico')
  const outputPath = path.resolve(options.outputPath || path.join(rootDir, 'Radium.exe'))
  if (!fs.existsSync(sourcePath)) throw Error(`Missing launcher source: ${sourcePath}`)
  if (!fs.existsSync(iconPath)) throw Error(`Missing icon file: ${iconPath}`)

  const csc = findCsc()
  const args = [
    '/nologo',
    '/target:winexe',
    '/optimize+',
    `/win32icon:${iconPath}`,
    `/out:${outputPath}`,
    '/reference:System.dll',
    '/reference:System.Windows.Forms.dll',
    sourcePath,
  ]
  execFileSync(csc, args, {
    cwd: rootDir,
    stdio: 'pipe',
    windowsHide: true,
    timeout: 30000,
  })
  const stat = fs.statSync(outputPath)
  return { outputPath, sizeBytes: stat.size }
}

if (require.main === module) {
  const result = buildLauncher()
  console.log(`Built ${result.outputPath} (${(result.sizeBytes / 1024).toFixed(1)} KB)`)
}

module.exports = { buildLauncher }
