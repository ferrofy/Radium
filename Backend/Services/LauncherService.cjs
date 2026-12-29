const fs = require('node:fs')
const path = require('node:path')
const { spawn, execFileSync } = require('node:child_process')
const { assertInsideAny, assertNoSymlinkChain, isInside } = require('../Storage/paths.cjs')
const { ensureDir, writeTextAtomic } = require('../Storage/fsAtomic.cjs')

const CHATGPT_WEB_URL = 'https://chatgpt.com/'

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

  const chatgpt = firstExisting([
    localAppData ? path.join(localAppData, 'Programs', 'ChatGPT', 'ChatGPT.exe') : '',
    localAppData ? path.join(localAppData, 'Microsoft', 'WindowsApps', 'ChatGPT.exe') : '',
    path.join(programFiles, 'ChatGPT', 'ChatGPT.exe'),
    findInPath(['ChatGPT.exe', 'chatgpt.exe']),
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
      chatgpt: {
        available: true,
        path: chatgpt || CHATGPT_WEB_URL,
        label: 'ChatGPT',
      },
    },
    internal: {
      antigravity,
      agy,
      chatgpt,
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

function buildAccountPrompt(account, scripts = [], focusScriptId = '', options = {}) {
  const focus = focusScriptId ? scripts.find((item) => item.id === focusScriptId) : null
  const includeInstructions = options.includeInstructions !== false
  const instructions = Array.isArray(options.instructions)
    ? options.instructions.filter((item) => item && item.enabled !== false)
    : []
  const attachments = Array.isArray(options.attachments) ? options.attachments : []
  const voiceLine =
    account.voiceMode === 'custom' && account.voice
      ? `custom voice \`${account.voice}\``
      : 'AI-selected voice (`voiceMode: "ai"`)'
  const sections = [
    [
      `Read \`GUIDE.md\` and \`Accounts/${account.folderName}/GUIDE.md\`.`,
      `Active account: **${account.name}** (\`Accounts/${account.folderName}/\`).`,
      `Video contract: locked \`9:16\` aspect ratio, independent duration per script, ${voiceLine}, save final MP4s to \`Accounts/${account.folderName}/Output/\`.`,
    ].join('\n\n'),
  ]

  if (focus) {
    sections.push(
      `Focus script: \`Accounts/${account.folderName}/Scripts/${focus.fileName}\`${
        focus.linkGroupId ? ` (interlinked group \`${focus.linkGroupId}\` — read linked scripts together)` : ' (standalone)'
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
      sections.push(`Complete video creation for queued/in_progress scripts in ascending order:\n${queueLines.join('\n')}`)
      const pendingGroupIds = new Set(pending.map((item) => item.linkGroupId).filter(Boolean))
      if (pendingGroupIds.size) {
        const groupSummary = Array.from(pendingGroupIds)
          .map((groupId) => {
            const members = sorted.filter((item) => item.linkGroupId === groupId).map((item) => item.title)
            return `- \`${groupId}\`: ${members.join(', ')}`
          })
          .join('\n')
        sections.push(`Interlinked script groups (read linked scripts together):\n${groupSummary}`)
      }
    } else {
      sections.push(
        `Check \`Accounts/${account.folderName}/Scripts/queue.json\` and complete queued/in_progress scripts in ascending order.`,
      )
    }
  }

  if (includeInstructions) {
    const instructionLines = [
      '## Custom Instructions',
      '',
      `Source: \`Accounts/${account.folderName}/Instructions/INSTRUCTIONS.md\``,
    ]
    if (instructions.length) {
      instructionLines.push('')
      for (const item of instructions) {
        const body = item.content ? `: ${item.content}` : ''
        instructionLines.push(`- ${item.emoji || '📌'} **${item.title}**${body}`)
      }
    }
    sections.push(instructionLines.join('\n'))
  }

  if (attachments.length) {
    const attLines = [
      '## Attached Images',
      '',
      'Inspect and incorporate these reference images:',
      '',
      ...attachments.map(
        (att, idx) => `${idx + 1}. \`${att.filePath}\` (${att.originalName || att.fileName})`,
      ),
    ]
    sections.push(attLines.join('\n'))
  }

  sections.push(
    `Honor assigned skills in \`Accounts/${account.folderName}/Skills/\` and references in \`Accounts/${account.folderName}/References/*_Ref.md\`. Styles, colors, typography, characters, and backgrounds come from \`References/*_Ref.md\` (or create a cohesive look when none apply); adjust them if asked.`,
    `Update script statuses in \`Accounts/${account.folderName}/Scripts/queue.json\` when done and save final \`9:16\` MP4s to \`Accounts/${account.folderName}/Output/\`.`,
  )

  return sections.join('\n\n')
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

function writeLauncherPromptFile(paths, text, fileName = 'latest-prompt.md') {
  ensureDir(paths.launchersDir)
  const safeName = path.basename(String(fileName || 'latest-prompt.md'))
  const promptPath = path.join(paths.launchersDir, safeName)
  writeTextAtomic(promptPath, String(text || '') + '\n')
  return promptPath
}

function createLauncherService({ paths }) {
  function getLaunchers() {
    return detectLaunchers().publicMap
  }

  function writePromptFile(text) {
    return writeLauncherPromptFile(paths, text, 'latest-prompt.md')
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
          : 'Read `GUIDE.md` in the workspace root.'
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

  async function openChatGPT(account, customPrompt) {
    const { internal } = detectLaunchers()
    const prompt =
      typeof customPrompt === 'string' && customPrompt.trim()
        ? customPrompt.trim()
        : account
          ? buildAccountPrompt(account)
          : 'Read `GUIDE.md` in the workspace root.'
    let promptCopied = false
    try {
      copyText(prompt)
      promptCopied = true
    } catch {}
    writePromptFile(prompt)
    if (internal.chatgpt) {
      await spawnDetachedStrict(internal.chatgpt, [], {
        cwd: paths.rootDir,
        windowsHide: false,
      })
      return {
        launched: true,
        promptCopied,
        targetPath: internal.chatgpt,
        prompt,
        message: promptCopied ? 'Opened ChatGPT app and copied prompt' : 'Opened ChatGPT app',
      }
    }
    await spawnDetachedStrict('rundll32.exe', ['url.dll,FileProtocolHandler', CHATGPT_WEB_URL], {
      windowsHide: false,
    })
    return {
      launched: true,
      promptCopied,
      targetPath: CHATGPT_WEB_URL,
      prompt,
      message: promptCopied ? 'Opened ChatGPT and copied prompt' : 'Opened ChatGPT',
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
    openChatGPT,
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
  CHATGPT_WEB_URL,
  createLauncherService,
  detectLaunchers,
  validateLocalTarget,
  buildAccountPrompt,
  writeLauncherPromptFile,
  psSingleQuote,
}
