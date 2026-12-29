const http = require('node:http')
const fs = require('node:fs')
const path = require('node:path')
const os = require('node:os')
const crypto = require('node:crypto')
const { spawn } = require('node:child_process')
const { accountPaths, assertInside, resolvePaths } = require('../Storage/paths.cjs')
const { ensureDir, removePathSafe, writeJsonAtomic } = require('../Storage/fsAtomic.cjs')
const { createSettingsStore } = require('../Storage/SettingsStore.cjs')
const { createLibraryStore } = require('../Storage/LibraryStore.cjs')
const { createAccountStore } = require('../Storage/AccountStore.cjs')
const { createScriptStore } = require('../Storage/ScriptStore.cjs')
const { createReferenceStore } = require('../Storage/ReferenceStore.cjs')
const { createInstructionStore } = require('../Storage/InstructionStore.cjs')
const { MAX_ATTACHMENT_BYTES, createAttachmentStore } = require('../Storage/AttachmentStore.cjs')
const { createOutputScanner } = require('../Storage/OutputScanner.cjs')
const { createGuideGenerator } = require('../Storage/GuideGenerator.cjs')
const { createLauncherService } = require('../Services/LauncherService.cjs')
const { createAgentJobService } = require('../Services/AgentJobService.cjs')
const { getMimeType, serveMediaRequest } = require('./mediaHandler.cjs')

const DEFAULT_PORT = 47821
const MAX_JSON_BYTES = 5 * 1024 * 1024
const MAX_UPLOAD_BYTES = 500 * 1024 * 1024

function sendJson(res, status, payload) {
  const body = JSON.stringify(payload)
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(body, 'utf8'),
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
  })
  res.end(body)
}

function isLoopbackHost(hostHeader, port) {
  if (!hostHeader) return true
  const cleaned = String(hostHeader).toLowerCase().trim()
  const allowed = new Set([
    `127.0.0.1:${port}`,
    `localhost:${port}`,
    '127.0.0.1',
    'localhost',
  ])
  return allowed.has(cleaned)
}

function isAllowedOrigin(originHeader, port) {
  if (!originHeader) return true
  try {
    const parsed = new URL(originHeader)
    return (
      (parsed.hostname === '127.0.0.1' || parsed.hostname === 'localhost') &&
      (Number(parsed.port) === port || parsed.port === '')
    )
  } catch {
    return false
  }
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = []
    let total = 0
    req.on('data', (chunk) => {
      total += chunk.length
      if (total > MAX_JSON_BYTES) {
        reject(Error('Request payload is too large.'))
        req.destroy()
        return
      }
      chunks.push(chunk)
    })
    req.on('end', () => {
      const text = Buffer.concat(chunks).toString('utf8').trim()
      if (!text) return resolve({})
      try {
        resolve(JSON.parse(text))
      } catch {
        reject(Error('Invalid JSON payload.'))
      }
    })
    req.on('error', reject)
  })
}

function streamBodyToTempFile(req, extHint, maxBytes = MAX_UPLOAD_BYTES) {
  return new Promise((resolve, reject) => {
    const tempDir = path.join(os.tmpdir(), 'radium-uploads')
    ensureDir(tempDir)
    const safeExt = /^[a-z0-9.]{1,12}$/i.test(extHint) ? extHint : '.bin'
    const tempPath = path.join(tempDir, `${crypto.randomUUID()}${safeExt}`)
    const stream = fs.createWriteStream(tempPath)
    let total = 0
    let failed = false
    const cleanup = () => {
      try {
        stream.destroy()
      } catch {}
      removePathSafe(tempPath)
    }
    const limitLabel = maxBytes === MAX_ATTACHMENT_BYTES ? '20 MB' : '500 MB'
    req.on('data', (chunk) => {
      if (failed) return
      total += chunk.length
      if (total > maxBytes) {
        failed = true
        req.unpipe(stream)
        cleanup()
        req.resume()
        reject(Error(`Uploaded file exceeds ${limitLabel} limit.`))
      }
    })
    stream.on('error', (err) => {
      if (failed) return
      failed = true
      cleanup()
      reject(err)
    })
    stream.on('finish', () => {
      if (failed) return
      resolve({ tempPath, sizeBytes: total })
    })
    req.on('aborted', () => {
      if (failed) return
      failed = true
      cleanup()
      reject(Error('Upload aborted.'))
    })
    req.pipe(stream)
  })
}

function findBrowserExe() {
  const pf = process.env.ProgramFiles || 'C:\\Program Files'
  const pf86 = process.env['ProgramFiles(x86)'] || 'C:\\Program Files (x86)'
  const local = process.env.LOCALAPPDATA || ''
  const candidates = [
    path.join(pf86, 'Microsoft', 'Edge', 'Application', 'msedge.exe'),
    path.join(pf, 'Microsoft', 'Edge', 'Application', 'msedge.exe'),
    local ? path.join(local, 'Microsoft', 'Edge', 'Application', 'msedge.exe') : '',
    path.join(pf, 'Google', 'Chrome', 'Application', 'chrome.exe'),
    path.join(pf86, 'Google', 'Chrome', 'Application', 'chrome.exe'),
    local ? path.join(local, 'Google', 'Chrome', 'Application', 'chrome.exe') : '',
  ]
  for (const candidate of candidates) {
    if (candidate && fs.existsSync(candidate)) return candidate
  }
  return null
}

function openBrowserApp(url) {
  const browser = findBrowserExe()
  if (browser) {
    const child = spawn(browser, [`--app=${url}`, '--new-window', '--window-size=1360,860'], {
      detached: true,
      stdio: 'ignore',
      windowsHide: false,
    })
    child.unref()
    return
  }
  const child = spawn('rundll32.exe', ['url.dll,FileProtocolHandler', url], {
    detached: true,
    stdio: 'ignore',
    windowsHide: false,
  })
  child.unref()
}

function createRadiumServer(options = {}) {
  const paths = resolvePaths(options)
  const autoExit = Boolean(options.autoExit)
  const settingsStore = createSettingsStore(paths)
  const libraryStore = createLibraryStore(paths)
  const guideGenerator = createGuideGenerator(paths)
  let scriptStore
  let referenceStore
  let instructionStore
  let attachmentStore
  const accountStore = createAccountStore(paths, libraryStore, {
    getCounters: (manifest) => ({
      scriptCount: scriptStore ? scriptStore.countScripts(manifest) : 0,
      instructionCount: instructionStore ? instructionStore.countInstructions(manifest) : 0,
      referenceCount: referenceStore ? referenceStore.countReferences(manifest) : 0,
    }),
  })
  scriptStore = createScriptStore(paths, accountStore)
  referenceStore = createReferenceStore(paths, accountStore)
  instructionStore = createInstructionStore(paths, accountStore)
  attachmentStore = createAttachmentStore(paths, accountStore)
  const outputScanner = createOutputScanner(paths, accountStore)
  const launcherService = createLauncherService({ paths })

  function refreshGuides(accountId) {
    guideGenerator.writeWorkspaceGuide()
    const targets = accountId
      ? [accountStore.getRawAccount(accountId)].filter(Boolean)
      : accountStore.listRawAccounts()
    for (const acc of targets) {
      instructionStore.syncInstructionsMd(acc)
      guideGenerator.writeAccountGuide(acc, {
        scripts: scriptStore.listScripts(acc.id),
        skills: libraryStore.listSkills(acc.assignedSkillIds).filter((skill) => skill.assigned),
        references: referenceStore.listReferences(acc.id),
        instructions: instructionStore.listInstructions(acc.id),
      })
    }
  }

  accountStore.ensureSeeded()
  refreshGuides()

  let lastActivityAt = Date.now()
  let activeClients = 0
  let exitTimer = null
  let serverPort = 0

  const extraAgentJobOptions = options.agentJobOptions || {}
  const userOnJobComplete =
    typeof extraAgentJobOptions.onJobComplete === 'function'
      ? extraAgentJobOptions.onJobComplete
      : null

  const agentJobService = createAgentJobService({
    ...extraAgentJobOptions,
    paths,
    onJobComplete: (job) => {
      if (job.kind === 'analyze' && job.targetId) {
        try {
          referenceStore.syncReferenceStatus(job.accountId, job.targetId)
        } catch {}
      }
      try {
        refreshGuides(job.accountId)
      } catch {}
      if (userOnJobComplete) {
        try {
          userOnJobComplete(job)
        } catch {}
      }
      if (autoExit && activeClients <= 0 && !agentJobService.hasActiveJobs()) {
        scheduleAutoExit()
      }
    },
  })

  function touchActivity() {
    lastActivityAt = Date.now()
    if (exitTimer) {
      clearTimeout(exitTimer)
      exitTimer = null
    }
  }

  function scheduleAutoExit() {
    if (!autoExit) return
    if (exitTimer) clearTimeout(exitTimer)
    exitTimer = setTimeout(() => {
      if (activeClients <= 0 && !agentJobService.hasActiveJobs() && Date.now() - lastActivityAt >= 10000) {
        shutdown()
      }
    }, 12000)
    exitTimer.unref()
  }

  function mustString(value, label) {
    if (typeof value !== 'string' || !value.trim()) {
      throw Error(`${label} is required.`)
    }
    return value.trim()
  }

  function buildBootstrap() {
    return {
      settings: settingsStore.get(),
      accounts: accountStore.listAccounts(),
      launchers: launcherService.getLaunchers(),
      workspaceRoot: paths.rootDir,
      guidePath: paths.guideFile,
    }
  }

  function buildPromptForPayload(p, account) {
    const includeInstructions = p.includeInstructions !== false
    const instructions = includeInstructions ? instructionStore.listInstructions(account.id) : []
    const attachments = Array.isArray(p.attachmentIds)
      ? attachmentStore.getAttachmentsByIds(account.id, p.attachmentIds)
      : []
    return launcherService.buildAccountPrompt(
      account,
      scriptStore.listScripts(account.id),
      p.focusScriptId || '',
      {
        instructions,
        includeInstructions,
        attachments,
      },
    )
  }

  function decodeRouteParam(segment) {
    try {
      return decodeURIComponent(segment)
    } catch {
      return segment
    }
  }

  const rpcHandlers = {
    getBootstrap: () => buildBootstrap(),
    saveTheme: (p) => settingsStore.saveTheme(p.theme),
    saveDefaultLauncher: (p) => settingsStore.saveDefaultLauncher(mustString(p.launcher, 'Launcher')),

    listAccounts: () => accountStore.listAccounts(),
    createAccount: (p) => {
      const created = accountStore.createAccount(p)
      refreshGuides(created.id)
      return created
    },
    verifyAccountPassword: (p) =>
      accountStore.verifyAccountPassword(mustString(p.accountId, 'Account id'), p.password ?? ''),
    updateAccount: (p) => {
      const id = mustString(p.accountId, 'Account id')
      const updated = accountStore.updateAccount(id, p)
      refreshGuides(updated.id)
      return updated
    },
    setAccountPassword: (p) =>
      accountStore.setAccountPassword(
        mustString(p.accountId, 'Account id'),
        p.currentPassword,
        p.newPassword === null ? null : p.newPassword || null,
      ),
    duplicateAccount: (p) => {
      const created = accountStore.duplicateAccount(mustString(p.accountId, 'Account id'), p.newName)
      refreshGuides(created.id)
      return created
    },
    deleteAccount: (p) => {
      const id = mustString(p.accountId, 'Account id')
      if (!accountStore.deleteAccount(id)) throw Error('Account not found.')
      return { deletedId: id }
    },
    pickAccountAvatar: (p) => {
      const files = launcherService.pickFilesNative({
        title: 'Select Account Avatar',
        filter: 'Images (*.png;*.jpg;*.jpeg;*.webp;*.gif;*.avif)|*.png;*.jpg;*.jpeg;*.webp;*.gif;*.avif',
        multi: false,
      })
      if (!files.length) return { avatar: null }
      return accountStore.saveAvatarFile(files[0], p.accountId || '')
    },

    listScripts: (p) => scriptStore.listScripts(mustString(p.accountId, 'Account id')),
    readScript: (p) =>
      scriptStore.readScript(
        mustString(p.accountId, 'Account id'),
        mustString(p.scriptId, 'Script id'),
      ),
    createScript: (p) => {
      const id = mustString(p.accountId, 'Account id')
      const created = scriptStore.createScript(id, p)
      refreshGuides(id)
      return created
    },
    updateScript: (p) => {
      const id = mustString(p.accountId, 'Account id')
      const updated = scriptStore.updateScript(id, mustString(p.scriptId, 'Script id'), p)
      refreshGuides(id)
      return updated
    },
    reorderScripts: (p) => {
      const id = mustString(p.accountId, 'Account id')
      const list = scriptStore.reorderScripts(id, p.orderedIds)
      refreshGuides(id)
      return list
    },
    linkScripts: (p) => {
      const id = mustString(p.accountId, 'Account id')
      const list = scriptStore.linkScripts(id, p.scriptIds)
      refreshGuides(id)
      return list
    },
    unlinkScripts: (p) => {
      const id = mustString(p.accountId, 'Account id')
      const list = scriptStore.unlinkScripts(id, p.scriptIds)
      refreshGuides(id)
      return list
    },
    pickAndAddScripts: (p) => {
      const id = mustString(p.accountId, 'Account id')
      const files = launcherService.pickFilesNative({
        title: 'Select Script Files',
        filter:
          'Text & Script Files (*.md;*.txt;*.srt;*.vtt;*.json;*.csv;*.rtf)|*.md;*.txt;*.srt;*.vtt;*.json;*.csv;*.rtf|All Files (*.*)|*.*',
        multi: true,
      })
      const added = files.map((filePath) => scriptStore.addScriptFile(id, filePath))
      if (added.length) refreshGuides(id)
      return added
    },
    deleteScript: (p) => {
      const accountId = mustString(p.accountId, 'Account id')
      const scriptId = mustString(p.scriptId, 'Script id')
      if (!scriptStore.deleteScript(accountId, scriptId)) throw Error('Script not found.')
      refreshGuides(accountId)
      return { deletedId: scriptId }
    },

    listSkills: (p) => {
      const account = accountStore.getRawAccount(mustString(p.accountId, 'Account id'))
      if (!account) throw Error('Account not found.')
      return libraryStore.listSkills(account.assignedSkillIds)
    },
    readSkill: (p) => {
      const account = accountStore.getRawAccount(mustString(p.accountId, 'Account id'))
      if (!account) throw Error('Account not found.')
      return libraryStore.readSkill(mustString(p.skillId, 'Skill id'), account.assignedSkillIds)
    },
    createSkill: (p) => {
      const accountId = mustString(p.accountId, 'Account id')
      const created = libraryStore.createSkill(p)
      accountStore.assignSkill(accountId, created.id, true)
      refreshGuides(accountId)
      return created
    },
    assignSkill: (p) => {
      const accountId = mustString(p.accountId, 'Account id')
      const list = accountStore.assignSkill(
        accountId,
        mustString(p.skillId, 'Skill id'),
        Boolean(p.assigned),
      )
      refreshGuides(accountId)
      return list
    },
    pickAndImportSkills: (p) => {
      const accountId = mustString(p.accountId, 'Account id')
      const imported = []
      if (p.mode === 'folder') {
        const folder = launcherService.pickFolderNative({ title: 'Select Skill Folder (with SKILL.md)' })
        if (folder) {
          const skill = libraryStore.importSkillPath(folder)
          accountStore.assignSkill(accountId, skill.id, true)
          imported.push(skill)
        }
      } else {
        const files = launcherService.pickFilesNative({
          title: 'Select Skill Markdown Files',
          filter: 'Markdown Files (*.md;*.markdown;*.txt)|*.md;*.markdown;*.txt',
          multi: true,
        })
        for (const filePath of files) {
          const skill = libraryStore.importSkillPath(filePath)
          accountStore.assignSkill(accountId, skill.id, true)
          imported.push(skill)
        }
      }
      if (imported.length) refreshGuides(accountId)
      return imported
    },
    deleteSkill: (p) => {
      const accountId = mustString(p.accountId, 'Account id')
      const skillId = mustString(p.skillId, 'Skill id')
      if (!libraryStore.deleteSkill(skillId)) throw Error('Skill not found.')
      accountStore.removeSkillFromAllAccounts(skillId)
      refreshGuides()
      return { deletedId: skillId }
    },

    listReferences: (p) => referenceStore.listReferences(mustString(p.accountId, 'Account id')),
    readReferenceMd: (p) =>
      referenceStore.readReferenceMd(
        mustString(p.accountId, 'Account id'),
        mustString(p.refId, 'Reference id'),
      ),
    saveReferenceMd: (p) => {
      const accountId = mustString(p.accountId, 'Account id')
      const saved = referenceStore.saveReferenceMd(
        accountId,
        mustString(p.refId, 'Reference id'),
        p.content ?? '',
      )
      refreshGuides(accountId)
      return saved
    },
    addReferenceUrl: (p) => {
      const accountId = mustString(p.accountId, 'Account id')
      const created = referenceStore.addReferenceUrl(
        accountId,
        typeof p.name === 'string' ? p.name : '',
        mustString(p.url, 'Reference URL'),
      )
      refreshGuides(accountId)
      return created
    },
    pickAndAddReferenceVideos: (p) => {
      const accountId = mustString(p.accountId, 'Account id')
      const files = launcherService.pickFilesNative({
        title: 'Select Reference Videos or Images',
        filter:
          'Media Files (*.mp4;*.webm;*.mov;*.mkv;*.m4v;*.png;*.jpg;*.jpeg;*.webp)|*.mp4;*.webm;*.mov;*.mkv;*.m4v;*.png;*.jpg;*.jpeg;*.webp|All Files (*.*)|*.*',
        multi: true,
      })
      const added = files.map((filePath) => referenceStore.addReferenceFile(accountId, filePath))
      if (added.length) refreshGuides(accountId)
      return added
    },
    deleteReference: (p) => {
      const accountId = mustString(p.accountId, 'Account id')
      const refId = mustString(p.refId, 'Reference id')
      if (!referenceStore.deleteReference(accountId, refId)) throw Error('Reference not found.')
      refreshGuides(accountId)
      return { deletedId: refId }
    },
    buildReferenceAnalysisPrompt: (p) => ({
      prompt: referenceStore.buildReferenceAnalysisPrompt(
        mustString(p.accountId, 'Account id'),
        mustString(p.refId, 'Reference id'),
      ),
    }),

    openAntigravity: async (p) => {
      const account = p.accountId ? accountStore.getRawAccount(p.accountId) : null
      const prompt =
        typeof p.prompt === 'string' && p.prompt.trim()
          ? p.prompt
          : account
            ? buildPromptForPayload(p, account)
            : undefined
      return launcherService.openAntigravity(account, prompt)
    },
    startAnalyzeJob: (p) => {
      const accountId = mustString(p.accountId, 'Account id')
      const refId = mustString(p.refId, 'Reference id')
      const account = accountStore.getRawAccount(accountId)
      if (!account) throw Error('Account not found.')
      const { reference } = referenceStore.readReferenceMd(accountId, refId)
      const prompt = referenceStore.buildReferenceAnalysisPrompt(accountId, refId)
      return agentJobService.startAnalyzeJob({
        accountId,
        refId,
        title: reference.name,
        prompt,
      })
    },
    startCreateVideoJob: (p) => {
      const accountId = mustString(p.accountId, 'Account id')
      const account = accountStore.getRawAccount(accountId)
      if (!account) throw Error('Account not found.')
      const focusScriptId =
        typeof p.focusScriptId === 'string' && p.focusScriptId.trim() ? p.focusScriptId.trim() : null
      const scripts = scriptStore.listScripts(accountId)
      const focusScript = focusScriptId ? scripts.find((item) => item.id === focusScriptId) : null
      const title = focusScript ? focusScript.title : `${account.name} Queue`
      const prompt = buildPromptForPayload({ ...p, focusScriptId: focusScriptId || '' }, account)
      const dirs = accountPaths(paths, account.folderName)
      return agentJobService.startCreateVideoJob({
        accountId,
        focusScriptId,
        title,
        prompt,
        outputDir: dirs.outputDir,
      })
    },
    getAgentJob: (p) => {
      const jobId = mustString(p.jobId, 'Job id')
      const job = agentJobService.getJob(jobId)
      if (!job) throw Error('Job not found.')
      return job
    },
    listAgentJobs: (p) => {
      const accountId =
        typeof p.accountId === 'string' && p.accountId.trim() ? p.accountId.trim() : undefined
      return agentJobService.listJobs(accountId)
    },
    cancelAgentJob: (p) => agentJobService.cancelJob(mustString(p.jobId, 'Job id')),
    openChatGPT: async (p) => {
      const account = p.accountId ? accountStore.getRawAccount(p.accountId) : null
      const prompt =
        typeof p.prompt === 'string' && p.prompt.trim()
          ? p.prompt
          : account
            ? buildPromptForPayload(p, account)
            : undefined
      return launcherService.openChatGPT(account, prompt)
    },
    buildAccountPrompt: (p) => {
      const accountId = mustString(p.accountId, 'Account id')
      const account = accountStore.getRawAccount(accountId)
      if (!account) throw Error('Account not found.')
      return { prompt: buildPromptForPayload(p, account) }
    },

    scanOutputs: (p) => outputScanner.scanOutputs(mustString(p.accountId, 'Account id')),

    openFolder: async (p) => {
      await launcherService.openFolder(mustString(p.targetPath, 'Folder path'))
    },
    revealFile: async (p) => {
      await launcherService.revealFile(mustString(p.targetPath, 'File path'))
    },
    openExternal: async (p) => {
      await launcherService.openExternal(mustString(p.targetPathOrUrl, 'Target'))
    },
    copyText: (p) => {
      launcherService.copyText(p.text ?? '')
    },
    getLaunchers: () => launcherService.getLaunchers(),
  }

  async function handleUpload(req, res, parsedUrl) {
    const kind = String(req.headers['x-kind'] || parsedUrl.searchParams.get('kind') || '').trim()
    const rawName = String(
      req.headers['x-file-name'] || parsedUrl.searchParams.get('name') || 'file.bin',
    )
    let fileName = rawName
    try {
      fileName = decodeURIComponent(rawName)
    } catch {}
    fileName = path.basename(fileName)
    const accountId = String(
      req.headers['x-account-id'] || parsedUrl.searchParams.get('accountId') || '',
    ).trim()

    const maxBytes = kind === 'attachment' ? MAX_ATTACHMENT_BYTES : MAX_UPLOAD_BYTES
    const declaredLength = Number(req.headers['content-length'])
    if (Number.isFinite(declaredLength) && declaredLength > maxBytes) {
      req.resume()
      const limitLabel = maxBytes === MAX_ATTACHMENT_BYTES ? '20 MB' : '500 MB'
      sendJson(res, 400, { error: `Uploaded file exceeds ${limitLabel} limit.` })
      return
    }
    const { tempPath } = await streamBodyToTempFile(req, path.extname(fileName), maxBytes)
    try {
      if (kind === 'script') {
        const buffer = fs.readFileSync(tempPath)
        const created = scriptStore.addScriptBuffer(mustString(accountId, 'Account id'), fileName, buffer)
        refreshGuides(accountId)
        sendJson(res, 200, { data: created })
        return
      }
      if (kind === 'skill') {
        const buffer = fs.readFileSync(tempPath)
        const created = libraryStore.importSkillBuffer(fileName, buffer)
        if (accountId) {
          accountStore.assignSkill(accountId, created.id, true)
          refreshGuides(accountId)
        }
        sendJson(res, 200, { data: created })
        return
      }
      if (kind === 'reference') {
        const created = referenceStore.addReferenceFromTempFile(
          mustString(accountId, 'Account id'),
          fileName,
          tempPath,
        )
        refreshGuides(accountId)
        sendJson(res, 200, { data: created })
        return
      }
      if (kind === 'attachment') {
        const created = attachmentStore.addAttachmentFromTempFile(
          mustString(accountId, 'Account id'),
          fileName,
          tempPath,
          String(req.headers['content-type'] || ''),
        )
        sendJson(res, 200, { data: created })
        return
      }
      if (kind === 'avatar') {
        const buffer = fs.readFileSync(tempPath)
        const saved = accountStore.saveAvatarBuffer(fileName, buffer, accountId)
        sendJson(res, 200, { data: saved })
        return
      }
      sendJson(res, 400, { error: 'Unsupported upload kind.' })
    } finally {
      removePathSafe(tempPath)
    }
  }

  function serveAvatar(req, res, pathname) {
    const fileName = path.basename(pathname)
    if (!/^[a-z0-9._-]+$/i.test(fileName)) {
      res.writeHead(404)
      res.end('Not Found')
      return
    }
    for (const dir of [paths.distAvatarsDir, paths.avatarsDir]) {
      const candidate = path.join(dir, fileName)
      if (fs.existsSync(candidate) && fs.statSync(candidate).isFile()) {
        const data = fs.readFileSync(candidate)
        res.writeHead(200, {
          'Content-Type': getMimeType(candidate),
          'Content-Length': data.length,
          'Cache-Control': 'public, max-age=3600',
        })
        res.end(data)
        return
      }
    }
    res.writeHead(404)
    res.end('Not Found')
  }

  function serveStatic(req, res, pathname) {
    const rel = pathname === '/' ? 'index.html' : pathname.replace(/^\/+/, '')
    let candidate
    try {
      candidate = assertInside(paths.distDir, rel)
    } catch {
      res.writeHead(403)
      res.end('Forbidden')
      return
    }
    if (fs.existsSync(candidate) && fs.statSync(candidate).isFile()) {
      const data = fs.readFileSync(candidate)
      res.writeHead(200, {
        'Content-Type': getMimeType(candidate),
        'Content-Length': data.length,
        'Cache-Control': rel === 'index.html' ? 'no-cache' : 'public, max-age=3600',
      })
      res.end(data)
      return
    }
    const indexPath = path.join(paths.distDir, 'index.html')
    if (fs.existsSync(indexPath)) {
      const html = fs.readFileSync(indexPath)
      res.writeHead(200, {
        'Content-Type': 'text/html; charset=utf-8',
        'Content-Length': html.length,
        'Cache-Control': 'no-cache',
      })
      res.end(html)
      return
    }
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' })
    res.end('dist/index.html not built yet. Run npm run gui:build.')
  }

  const server = http.createServer(async (req, res) => {
    const parsedUrl = new URL(req.url || '/', `http://127.0.0.1:${serverPort || DEFAULT_PORT}`)
    const pathname = parsedUrl.pathname

    if (!isLoopbackHost(req.headers.host, serverPort)) {
      sendJson(res, 403, { error: 'Forbidden host.' })
      return
    }

    if (pathname.startsWith('/api/')) {
      if (!isAllowedOrigin(req.headers.origin, serverPort)) {
        sendJson(res, 403, { error: 'Cross-origin request blocked.' })
        return
      }
      if (pathname === '/api/ping' && req.method === 'GET') {
        sendJson(res, 200, { app: 'radium', version: '1.0.0', port: serverPort, pid: process.pid })
        return
      }
      if (pathname === '/api/heartbeat' && req.method === 'POST') {
        activeClients = Math.max(1, activeClients)
        touchActivity()
        sendJson(res, 200, { ok: true })
        return
      }
      if (pathname === '/api/bye' && req.method === 'POST') {
        activeClients = Math.max(0, activeClients - 1)
        lastActivityAt = Date.now()
        scheduleAutoExit()
        sendJson(res, 200, { ok: true })
        return
      }
      if (pathname === '/api/upload' && req.method === 'POST') {
        touchActivity()
        try {
          await handleUpload(req, res, parsedUrl)
        } catch (err) {
          sendJson(res, 400, { error: String(err?.message || err || 'Upload failed.') })
        }
        return
      }
      if (pathname === '/api/instructions') {
        touchActivity()
        try {
          if (req.method === 'GET') {
            const accountId = mustString(parsedUrl.searchParams.get('accountId'), 'Account id')
            sendJson(res, 200, { data: instructionStore.listInstructions(accountId) })
            return
          }
          if (req.method === 'POST') {
            const payload = await readJsonBody(req)
            const accountId = mustString(payload?.accountId, 'Account id')
            const created = instructionStore.createInstruction(accountId, payload)
            refreshGuides(accountId)
            sendJson(res, 200, { data: created })
            return
          }
          sendJson(res, 405, { error: 'Method not allowed.' })
        } catch (err) {
          sendJson(res, 400, { error: String(err?.message || err || 'Request failed.') })
        }
        return
      }
      if (pathname === '/api/instructions/reorder') {
        touchActivity()
        if (req.method !== 'PUT') {
          sendJson(res, 405, { error: 'Method not allowed.' })
          return
        }
        try {
          const payload = await readJsonBody(req)
          const accountId = mustString(payload?.accountId, 'Account id')
          const list = instructionStore.reorderInstructions(accountId, payload?.orderedIds)
          refreshGuides(accountId)
          sendJson(res, 200, { data: list })
        } catch (err) {
          sendJson(res, 400, { error: String(err?.message || err || 'Request failed.') })
        }
        return
      }
      if (pathname.startsWith('/api/instructions/')) {
        touchActivity()
        const instructionId = decodeRouteParam(pathname.slice('/api/instructions/'.length))
        try {
          if (!instructionId || instructionId.includes('/')) {
            sendJson(res, 404, { error: 'Instruction not found.' })
            return
          }
          if (req.method === 'PUT') {
            const payload = await readJsonBody(req)
            const accountId = mustString(payload?.accountId, 'Account id')
            const updated = instructionStore.updateInstruction(accountId, instructionId, payload)
            if (!updated) {
              sendJson(res, 404, { error: 'Instruction not found.' })
              return
            }
            refreshGuides(accountId)
            sendJson(res, 200, { data: updated })
            return
          }
          if (req.method === 'DELETE') {
            const accountId = mustString(parsedUrl.searchParams.get('accountId'), 'Account id')
            const deleted = instructionStore.deleteInstruction(accountId, instructionId)
            if (!deleted) {
              sendJson(res, 404, { error: 'Instruction not found.' })
              return
            }
            refreshGuides(accountId)
            sendJson(res, 200, { data: { deletedId: instructionId } })
            return
          }
          sendJson(res, 405, { error: 'Method not allowed.' })
        } catch (err) {
          sendJson(res, 400, { error: String(err?.message || err || 'Request failed.') })
        }
        return
      }
      if (pathname === '/api/launch-attachments') {
        touchActivity()
        if (req.method !== 'GET') {
          sendJson(res, 405, { error: 'Method not allowed.' })
          return
        }
        try {
          const accountId = mustString(parsedUrl.searchParams.get('accountId'), 'Account id')
          sendJson(res, 200, { data: attachmentStore.listAttachments(accountId) })
        } catch (err) {
          sendJson(res, 400, { error: String(err?.message || err || 'Request failed.') })
        }
        return
      }
      if (pathname.startsWith('/api/launch-attachments/')) {
        touchActivity()
        const attachmentId = decodeRouteParam(pathname.slice('/api/launch-attachments/'.length))
        if (req.method !== 'DELETE') {
          sendJson(res, 405, { error: 'Method not allowed.' })
          return
        }
        try {
          if (!attachmentId || attachmentId.includes('/')) {
            sendJson(res, 404, { error: 'Attachment not found.' })
            return
          }
          const accountId = mustString(parsedUrl.searchParams.get('accountId'), 'Account id')
          const deleted = attachmentStore.deleteAttachment(accountId, attachmentId)
          if (!deleted) {
            sendJson(res, 404, { error: 'Attachment not found.' })
            return
          }
          sendJson(res, 200, { data: { deletedId: attachmentId } })
        } catch (err) {
          sendJson(res, 400, { error: String(err?.message || err || 'Request failed.') })
        }
        return
      }
      if (req.method === 'POST') {
        touchActivity()
        const method = pathname.slice('/api/'.length)
        const handler = rpcHandlers[method]
        if (!handler) {
          sendJson(res, 404, { error: `Unknown API method: ${method}` })
          return
        }
        try {
          const payload = await readJsonBody(req)
          const data = await handler(payload || {})
          sendJson(res, 200, { data: data === undefined ? null : data })
        } catch (err) {
          sendJson(res, 400, { error: String(err?.message || err || 'Request failed.') })
        }
        return
      }
      sendJson(res, 405, { error: 'Method not allowed.' })
      return
    }

    if (pathname === '/media' && (req.method === 'GET' || req.method === 'HEAD')) {
      const targetPath = parsedUrl.searchParams.get('path') || ''
      if (!targetPath) {
        res.writeHead(400)
        res.end('Missing path')
        return
      }
      serveMediaRequest(paths, req, res, targetPath)
      return
    }

    if (pathname.startsWith('/avatars/') && (req.method === 'GET' || req.method === 'HEAD')) {
      serveAvatar(req, res, pathname)
      return
    }

    if (req.method === 'GET' || req.method === 'HEAD') {
      serveStatic(req, res, pathname)
      return
    }

    res.writeHead(405)
    res.end('Method Not Allowed')
  })

  function removeLockFile() {
    try {
      if (fs.existsSync(paths.serverLockFile)) {
        const raw = JSON.parse(fs.readFileSync(paths.serverLockFile, 'utf8'))
        if (raw?.pid === process.pid) {
          fs.unlinkSync(paths.serverLockFile)
        }
      }
    } catch {}
  }

  function shutdown() {
    if (exitTimer) clearTimeout(exitTimer)
    agentJobService.shutdownAll()
    removeLockFile()
    server.close(() => {
      if (options.exitOnClose) process.exit(0)
    })
  }

  function listen(preferredPort = DEFAULT_PORT) {
    return new Promise((resolve, reject) => {
      const tryListen = (portToTry) => {
        const onError = (err) => {
          server.removeListener('listening', onListening)
          if (err?.code === 'EADDRINUSE' && portToTry !== 0) {
            tryListen(0)
            return
          }
          reject(err)
        }
        const onListening = () => {
          server.removeListener('error', onError)
          serverPort = server.address().port
          ensureDir(paths.dataDir)
          writeJsonAtomic(paths.serverLockFile, {
            port: serverPort,
            pid: process.pid,
            startedAt: new Date().toISOString(),
          })
          resolve({ port: serverPort, url: `http://127.0.0.1:${serverPort}/` })
        }
        server.once('error', onError)
        server.once('listening', onListening)
        server.listen(portToTry, '127.0.0.1')
      }
      tryListen(preferredPort)
    })
  }

  return {
    server,
    paths,
    listen,
    shutdown,
    getPort: () => serverPort,
    agentJobService,
  }
}

if (require.main === module) {
  const args = new Set(process.argv.slice(2))
  const autoExit = args.has('--auto-exit')
  const shouldOpen = args.has('--open')
  const instance = createRadiumServer({ autoExit, exitOnClose: true })
  process.on('SIGINT', () => instance.shutdown())
  process.on('SIGTERM', () => instance.shutdown())
  process.on('exit', () => {
    try {
      if (fs.existsSync(instance.paths.serverLockFile)) {
        const raw = JSON.parse(fs.readFileSync(instance.paths.serverLockFile, 'utf8'))
        if (raw?.pid === process.pid) fs.unlinkSync(instance.paths.serverLockFile)
      }
    } catch {}
  })
  instance
    .listen(Number(process.env.RADIUM_PORT) || DEFAULT_PORT)
    .then(({ url }) => {
      console.log(`Radium server running at ${url}`)
      if (shouldOpen) openBrowserApp(url)
    })
    .catch((err) => {
      console.error(err)
      process.exit(1)
    })
}

module.exports = {
  DEFAULT_PORT,
  createRadiumServer,
  isLoopbackHost,
  isAllowedOrigin,
}
