const fs = require('node:fs')
const path = require('node:path')
const { spawn, execFileSync } = require('node:child_process')
const { assertInsideAny, assertNoSymlinkChain, isInside } = require('../Storage/paths.cjs')
const { ensureDir, writeTextAtomic } = require('../Storage/fsAtomic.cjs')

function firstExisting(candidates) {
  for (const candidate of candidates) {
    if (!candidate) continue
    try {
      if (fs.existsSync(candidate) && fs.statSync(candidate).isFile()) {
        return path.resolve(candidate)
      }
    } catch {}
  }
  return null
}

function findInPath(names) {
  const pathEnv = process.env.PATH || process.env.Path || ''
  const dirs = pathEnv.split(path.delimiter).filter(Boolean)
  for (const dir of dirs) {
    for (const name of names) {
      const full = path.join(dir, name)
      try {
        if (fs.existsSync(full) && fs.statSync(full).isFile()) {
          return path.resolve(full)
        }
      } catch {}
    }
  }
  return null
}

function detectLaunchers() {
  const localAppData = process.env.LOCALAPPDATA || ''
  const appData = process.env.APPDATA || ''
  const programFiles = process.env.ProgramFiles || 'C:\\Program Files'
  const systemRoot = process.env.SystemRoot || 'C:\\Windows'

  const antigravity = firstExisting([
    localAppData ? path.join(localAppData, 'Programs', 'Antigravity', 'Antigravity.exe') : '',
    findInPath(['Antigravity.exe', 'antigravity.exe']),
  ])

  const agy = firstExisting([
    localAppData
      ? path.join(
          localAppData,
          'Microsoft',
          'WinGet',
          'Packages',
          'Google.AntigravityCLI_Microsoft.Winget.Source_8wekyb3d8bbwe',
          'agy.exe',
        )
      : '',
    findInPath(['agy.exe', 'agy.cmd', 'agy']),
  ])

  const codexJs = firstExisting([
    appData ? path.join(appData, 'npm', 'node_modules', '@openai', 'codex', 'bin', 'codex.js') : '',
  ])
  const codexCmd = firstExisting([
    appData ? path.join(appData, 'npm', 'codex.cmd') : '',
    findInPath(['codex.exe', 'codex.cmd', 'codex']),
  ])
  const codex = codexJs || codexCmd

  const nodeExe = firstExisting([
    path.join(programFiles, 'nodejs', 'node.exe'),
    findInPath(['node.exe', 'node']),
  ])

  const wt = firstExisting([
    localAppData ? path.join(localAppData, 'Microsoft', 'WindowsApps', 'wt.exe') : '',
    findInPath(['wt.exe']),
  ])

  const powershell = firstExisting([
    path.join(systemRoot, 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe'),
    findInPath(['powershell.exe', 'pwsh.exe']),
  ])

  const explorer = firstExisting([
    path.join(systemRoot, 'explorer.exe'),
    findInPath(['explorer.exe']),
  ])

  return {
    publicMap: {
      antigravity: {
        available: Boolean(antigravity),
        path: antigravity,
        label: 'Antigravity',
      },
      agy: {
        available: Boolean(agy),
        path: agy,
        label: 'Antigravity CLI',
      },
      codex: {
        available: Boolean(codex),
        path: codex,
        label: 'Codex',
      },
    },
    internal: {
      antigravity,
      agy,
      codex,
      codexJs,
      codexCmd,
      nodeExe,
      wt,
      powershell,
      explorer,
    },
  }
}

function psSingleQuote(value) {
  return `'${String(value ?? '').replace(/'/g, "''")}'`
}

function validateLocalTarget(paths, targetPath, mustExist = true) {
  const raw = targetPath ? String(targetPath) : paths.rootDir
  const resolved = assertInsideAny(paths.allowedRoots, raw)
  for (const root of paths.allowedRoots) {
    if (isInside(root, resolved)) {
      assertNoSymlinkChain(root, resolved)
      break
    }
  }
  if (mustExist && !fs.existsSync(resolved)) {
    throw Error(`Path does not exist: ${path.basename(resolved)}`)
  }
  return resolved
}

function spawnDetachedStrict(exePath, args, options = {}) {
  return new Promise((resolve, reject) => {
    let settled = false
    const child = spawn(exePath, args, {
      detached: true,
      stdio: 'ignore',
      windowsHide: Boolean(options.windowsHide),
      cwd: options.cwd || undefined,
    })
    child.once('error', (err) => {
      if (settled) return
      settled = true
      reject(err)
    })
    child.once('spawn', () => {
      if (settled) return
      settled = true
      child.unref()
      resolve()
    })
  })
}

function copyText(text) {
  const { internal } = detectLaunchers()
  if (!internal.powershell) {
    throw Error('PowerShell is required for clipboard access.')
  }
  execFileSync(
    internal.powershell,
    [
      '-NoProfile',
      '-NonInteractive',
      '-Command',
      '[Console]::InputEncoding=[Text.Encoding]::UTF8; [Console]::In.ReadToEnd() | Set-Clipboard',
    ],
    {
      input: String(text ?? ''),
      windowsHide: true,
      timeout: 8000,
    },
  )
}

function buildAccountPrompt(account, scripts = [], focusScriptId = '') {
  const focus = focusScriptId ? scripts.find((item) => item.id === focusScriptId) : null
  const voiceLine =
    account.voiceMode === 'custom' && account.voice
      ? `custom voice \`${account.voice}\``
      : 'AI-selected voice (`voiceMode: "ai"`)'
  const lines = [
    `Read \`GUIDE.md\` and \`Accounts/${account.folderName}/GUIDE.md\`.`,
    `Active account: **${account.name}** (\`Accounts/${account.folderName}/\`).`,
    `Video contract: locked \`9:16\` aspect ratio, independent duration per script, ${voiceLine}, save final MP4s to \`Accounts/${account.folderName}/Output/\`.`,
  ]
  if (focus) {
    lines.push(
      `Focus script: \`Accounts/${account.folderName}/Scripts/${focus.fileName}\`${
        focus.linkGroupId ? ` (interlinked group \`${focus.linkGroupId}\` — read all linked scripts together)` : ' (standalone)'
      }.`,
    )
  } else {
    const sorted = [...scripts].sort((a, b) => (a.order ?? 0) - (b.order ?? 0))
    const pending = sorted.filter((item) => item.status === 'queued' || item.status === 'in_progress')
    if (pending.length) {
      const queueLines = pending.map((item, idx) => {
        const linkNote = item.linkGroupId ? `interlinked group \`${item.linkGroupId}\`` : 'standalone'
        return `${idx + 1}. ${item.title} — \`Accounts/${account.folderName}/Scripts/${item.fileName}\` [${item.status}, ${linkNote}]`
      })
      lines.push(
        `Complete video creation for these queued/in_progress scripts in ascending order:\n${queueLines.join('\n')}`,
      )
      const pendingGroupIds = new Set(pending.map((item) => item.linkGroupId).filter(Boolean))
      if (pendingGroupIds.size) {
        const groupSummary = Array.from(pendingGroupIds)
          .map((groupId) => {
            const members = sorted.filter((item) => item.linkGroupId === groupId).map((item) => item.title)
            return `- \`${groupId}\`: ${members.join(', ')}`
          })
          .join('\n')
        lines.push(`Interlinked script groups (read linked scripts together before producing):\n${groupSummary}`)
      }
    } else {
      lines.push(
        `Check \`Accounts/${account.folderName}/Scripts/queue.json\` and complete queued/in_progress scripts in ascending order (read interlinked scripts sharing \`linkGroupId\` together).`,
      )
    }
  }
  lines.push(
    `Honor assigned skills in \`Accounts/${account.folderName}/Skills/\`, references in \`Accounts/${account.folderName}/References/\` (respecting each reference's \`processMode\`: \`extract\` uses separated visual elements, \`simple\` is editing/style reference only without modifying \`Style/entities.json\`), and enabled entries in \`Accounts/${account.folderName}/Style/entities.json\`.`,
    `Update script statuses in \`Accounts/${account.folderName}/Scripts/queue.json\` as finished and save final \`9:16\` MP4s to \`Accounts/${account.folderName}/Output/\`.`,
  )
  return lines.join('\n\n')
}

function writeCodexLauncherScript(paths, internal, account, promptFilePath) {
  ensureDir(paths.launchersDir)
  const scriptPath = path.join(paths.launchersDir, 'codex-launch.ps1')
  const accountLabel = account ? account.name : 'Workspace'
  const accountGuide = account
    ? path.join(paths.accountsDir, account.folderName, 'GUIDE.md')
    : path.join(paths.rootDir, 'GUIDE.md')
  const lines = [
    `Set-Location -LiteralPath ${psSingleQuote(paths.rootDir)}`,
    'Write-Host "Radium Studio - Codex" -ForegroundColor Green',
    `Write-Host ${psSingleQuote(`Workspace: ${paths.rootDir}`)}`,
    `Write-Host ${psSingleQuote(`Account:   ${accountLabel}`)}`,
    `Write-Host ${psSingleQuote(`Guide:     ${accountGuide}`)}`,
  ]
  if (promptFilePath) {
    lines.push(`Write-Host ${psSingleQuote(`Prompt:    ${promptFilePath} (also copied to clipboard)`)}`)
  }
  lines.push('Write-Host ""')
  if (internal.codexJs && internal.nodeExe) {
    lines.push(`& ${psSingleQuote(internal.nodeExe)} ${psSingleQuote(internal.codexJs)}`)
  } else {
    lines.push(`& ${psSingleQuote(internal.codexCmd || internal.codex)}`)
  }
  writeTextAtomic(scriptPath, lines.join('\r\n') + '\r\n')
  return scriptPath
}

function pickFilesNative({ title, filter, multi = true }) {
  const { internal } = detectLaunchers()
  if (!internal.powershell) throw Error('PowerShell is unavailable for file picker.')
  const script = [
    'Add-Type -AssemblyName System.Windows.Forms',
    '$dlg = New-Object System.Windows.Forms.OpenFileDialog',
    '$dlg.Title = $env:RADIUM_PICK_TITLE',
    '$dlg.Filter = $env:RADIUM_PICK_FILTER',
    `$dlg.Multiselect = ${multi ? '$true' : '$false'}`,
    '$top = New-Object System.Windows.Forms.Form',
    '$top.TopMost = $true',
    'if ($dlg.ShowDialog($top) -eq [System.Windows.Forms.DialogResult]::OK) {',
    '  if ($dlg.Multiselect) { $dlg.FileNames | ForEach-Object { Write-Output $_ } } else { Write-Output $dlg.FileName }',
    '}',
    '$top.Dispose()',
  ].join('\n')
  const output = execFileSync(
    internal.powershell,
    ['-NoProfile', '-NonInteractive', '-STA', '-Command', script],
    {
      windowsHide: true,
      encoding: 'utf8',
      timeout: 120000,
      env: {
        ...process.env,
        RADIUM_PICK_TITLE: title || 'Select Files',
        RADIUM_PICK_FILTER: filter || 'All Files (*.*)|*.*',
      },
    },
  )
  return output
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
}

function pickFolderNative({ title }) {
  const { internal } = detectLaunchers()
  if (!internal.powershell) throw Error('PowerShell is unavailable for folder picker.')
  const script = [
    'Add-Type -AssemblyName System.Windows.Forms',
    '$dlg = New-Object System.Windows.Forms.FolderBrowserDialog',
    '$dlg.Description = $env:RADIUM_PICK_TITLE',
    '$dlg.ShowNewFolderButton = $false',
    '$top = New-Object System.Windows.Forms.Form',
    '$top.TopMost = $true',
    'if ($dlg.ShowDialog($top) -eq [System.Windows.Forms.DialogResult]::OK) {',
    '  Write-Output $dlg.SelectedPath',
    '}',
    '$top.Dispose()',
  ].join('\n')
  const output = execFileSync(
    internal.powershell,
    ['-NoProfile', '-NonInteractive', '-STA', '-Command', script],
    {
      windowsHide: true,
      encoding: 'utf8',
      timeout: 120000,
      env: {
        ...process.env,
        RADIUM_PICK_TITLE: title || 'Select Folder',
      },
    },
  )
  return output.trim() || null
}

function createLauncherService({ paths }) {
  function getLaunchers() {
    return detectLaunchers().publicMap
  }

  function writePromptFile(text) {
    ensureDir(paths.launchersDir)
    const promptPath = path.join(paths.launchersDir, 'latest-prompt.md')
    writeTextAtomic(promptPath, String(text || '') + '\n')
    return promptPath
  }

  async function openAntigravity(account, customPrompt) {
    const { internal } = detectLaunchers()
    if (!internal.antigravity) {
      throw Error('Antigravity.exe was not found on this computer.')
    }
    const prompt =
      typeof customPrompt === 'string' && customPrompt.trim()
        ? customPrompt.trim()
        : account
          ? buildAccountPrompt(account)
          : `Read \`GUIDE.md\` in the workspace root.`
    let promptCopied = false
    try {
      copyText(prompt)
      promptCopied = true
    } catch {}
    writePromptFile(prompt)
    await spawnDetachedStrict(internal.antigravity, [paths.rootDir], {
      cwd: paths.rootDir,
      windowsHide: false,
    })
    return {
      launched: true,
      promptCopied,
      targetPath: paths.rootDir,
      prompt,
      message: promptCopied ? 'Opened workspace in Antigravity and copied prompt' : 'Opened workspace in Antigravity',
    }
  }

  async function openCodex(account, customPrompt) {
    const { internal } = detectLaunchers()
    if (!internal.codex) {
      throw Error('Codex CLI was not found on this computer.')
    }
    if (!internal.powershell) {
      throw Error('PowerShell was not found on this computer.')
    }
    const prompt =
      typeof customPrompt === 'string' && customPrompt.trim()
        ? customPrompt.trim()
        : account
          ? buildAccountPrompt(account)
          : `Read \`GUIDE.md\` in the workspace root.`
    let promptCopied = false
    try {
      copyText(prompt)
      promptCopied = true
    } catch {}
    const promptFile = writePromptFile(prompt)
    const psScript = writeCodexLauncherScript(paths, internal, account, promptFile)
    const psArgs = ['-NoExit', '-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', psScript]
    if (internal.wt) {
      try {
        await spawnDetachedStrict(
          internal.wt,
          ['-d', paths.rootDir, '--', internal.powershell, ...psArgs],
          { cwd: paths.rootDir, windowsHide: false },
        )
      } catch {
        await spawnDetachedStrict(internal.powershell, psArgs, {
          cwd: paths.rootDir,
          windowsHide: false,
        })
      }
    } else {
      await spawnDetachedStrict(internal.powershell, psArgs, {
        cwd: paths.rootDir,
        windowsHide: false,
      })
    }
    return {
      launched: true,
      promptCopied,
      targetPath: paths.rootDir,
      prompt,
      message: promptCopied ? 'Opened Codex at workspace root and copied prompt' : 'Opened Codex at workspace root',
    }
  }

  async function openFolder(targetPath) {
    const resolved = validateLocalTarget(paths, targetPath, true)
    const dir = fs.statSync(resolved).isDirectory() ? resolved : path.dirname(resolved)
    const { internal } = detectLaunchers()
    if (!internal.explorer) throw Error('Explorer was not found.')
    await spawnDetachedStrict(internal.explorer, [dir], { windowsHide: false })
  }

  async function revealFile(targetPath) {
    const resolved = validateLocalTarget(paths, targetPath, true)
    const { internal } = detectLaunchers()
    if (!internal.explorer) throw Error('Explorer was not found.')
    await spawnDetachedStrict(internal.explorer, [`/select,${resolved}`], { windowsHide: false })
  }

  async function openExternal(targetPathOrUrl) {
    const raw = String(targetPathOrUrl || '').trim()
    if (!raw) throw Error('Target URL or path is required.')
    if (/^https?:\/\//i.test(raw)) {
      const parsed = new URL(raw)
      if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
        throw Error('Unsupported URL protocol.')
      }
      await spawnDetachedStrict('rundll32.exe', ['url.dll,FileProtocolHandler', parsed.href], {
        windowsHide: false,
      })
      return
    }
    const resolved = validateLocalTarget(paths, raw, true)
    await spawnDetachedStrict('rundll32.exe', ['url.dll,FileProtocolHandler', resolved], {
      windowsHide: false,
    })
  }

  return {
    getLaunchers,
    openAntigravity,
    openCodex,
    openFolder,
    revealFile,
    openExternal,
    copyText,
    pickFilesNative,
    pickFolderNative,
    buildAccountPrompt,
  }
}

module.exports = {
  createLauncherService,
  detectLaunchers,
  validateLocalTarget,
  buildAccountPrompt,
  psSingleQuote,
}
