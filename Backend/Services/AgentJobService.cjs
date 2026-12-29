const path = require('node:path')
const { spawn } = require('node:child_process')
const { shortId, normalizeForCompare } = require('../Storage/paths.cjs')
const { scanDirectoryForVideos } = require('../Storage/OutputScanner.cjs')
const { detectLaunchers, writeLauncherPromptFile } = require('./LauncherService.cjs')

const DEFAULT_MAX_JOBS = 50
const DEFAULT_MAX_LOG_LINES = 60
const MAX_LINE_LENGTH = 180
const MAX_SUMMARY_LENGTH = 240
const ANSI_PATTERN = /\x1b\[[0-9;]*[A-Za-z]/g

const TOOL_LABELS = {
  read_file: 'Reading file',
  view_file: 'Reading file',
  write_file: 'Writing file',
  write_to_file: 'Writing file',
  edit_file: 'Editing file',
  replace_file_content: 'Editing file',
  multi_replace_file_content: 'Editing file',
  sed_file: 'Editing file',
  run_command: 'Running command',
  list_dir: 'Listing folder',
  find_by_name: 'Searching files',
  grep_search: 'Searching workspace',
  search_web: 'Searching web',
  read_url_content: 'Reading URL',
  browser_subagent: 'Inspecting page',
  open_browser_url: 'Opening URL',
  capture_browser_screenshot: 'Capturing frame',
  generate_image: 'Generating image',
  invoke_subagent: 'Running subtask',
  run_workflow: 'Running workflow',
}

function nowIso() {
  return new Date().toISOString()
}

function cleanText(raw, maxLen = MAX_LINE_LENGTH) {
  const cleaned = String(raw ?? '')
    .replace(ANSI_PATTERN, '')
    .replace(/\s+/g, ' ')
    .trim()
  if (!cleaned) return ''
  if (cleaned.length <= maxLen) return cleaned
  return `${cleaned.slice(0, maxLen - 3).trim()}...`
}

function isActiveStatus(status) {
  return status === 'queued' || status === 'running'
}

function jobKey(kind, accountId, targetId) {
  return `${kind}:${accountId}:${targetId || 'queue'}`
}

function formatToolStage(toolName) {
  const key = String(toolName || '').trim().toLowerCase()
  if (!key) return 'Running tool'
  if (TOOL_LABELS[key]) return TOOL_LABELS[key]
  const readable = key.replace(/[_-]+/g, ' ').trim()
  if (!readable) return 'Running tool'
  return `Running ${readable}`
}

function buildAgyArgs(promptFileRel) {
  const prompt = `Read ${promptFileRel} and execute every instruction inside it autonomously in this workspace. Do not open any GUI windows.`
  return ['--output-format', 'stream-json', '--mode', 'auto', '--print', prompt]
}

function toPublicJob(record) {
  return {
    id: record.id,
    kind: record.kind,
    accountId: record.accountId,
    status: record.status,
    title: record.title,
    stage: record.stage,
    progressLog: record.progressLog.slice(),
    targetId: record.targetId,
    startedAt: record.startedAt,
    updatedAt: record.updatedAt,
    finishedAt: record.finishedAt,
    exitCode: record.exitCode,
    error: record.error,
    summary: record.summary,
    outputNames: record.outputNames.slice(),
    resultCount: record.resultCount,
  }
}

function snapshotOutputVideos(outputDir) {
  const snapshot = new Set()
  if (!outputDir) return snapshot
  for (const entry of scanDirectoryForVideos(outputDir)) {
    snapshot.add(normalizeForCompare(entry.filePath))
  }
  return snapshot
}

function diffOutputVideos(outputDir, beforeSnapshot) {
  if (!outputDir) return []
  const created = []
  for (const entry of scanDirectoryForVideos(outputDir)) {
    const key = normalizeForCompare(entry.filePath)
    if (!beforeSnapshot.has(key)) {
      const rel = path.relative(outputDir, entry.filePath).replace(/\\/g, '/')
      created.push(rel || entry.name)
    }
  }
  return created.sort((a, b) => a.localeCompare(b))
}

function extractErrorText(value) {
  if (!value) return ''
  if (typeof value === 'string') return cleanText(value, MAX_SUMMARY_LENGTH)
  if (typeof value === 'object') {
    return cleanText(value.message || value.error || value.detail || '', MAX_SUMMARY_LENGTH)
  }
  return ''
}

function createAgentJobService(options = {}) {
  const paths = options.paths
  if (!paths || !paths.rootDir) {
    throw Error('AgentJobService requires resolved workspace paths.')
  }
  const detectLaunchersFn = options.detectLaunchersFn || detectLaunchers
  const spawnFn = options.spawnFn || spawn
  const onJobComplete = typeof options.onJobComplete === 'function' ? options.onJobComplete : null
  const maxJobs = Number.isInteger(options.maxJobs) && options.maxJobs > 0 ? options.maxJobs : DEFAULT_MAX_JOBS
  const maxLogLines =
    Number.isInteger(options.maxLogLines) && options.maxLogLines > 0
      ? options.maxLogLines
      : DEFAULT_MAX_LOG_LINES
  const killProcessTreeFn =
    typeof options.killProcessTreeFn === 'function' ? options.killProcessTreeFn : null

  const jobs = new Map()
  const activeKeys = new Map()
  let nextSeq = 1

  function appendLog(record, rawLine) {
    const line = cleanText(rawLine)
    if (!line) return false
    if (record.progressLog[record.progressLog.length - 1] === line) return false
    record.progressLog.push(line)
    while (record.progressLog.length > maxLogLines) {
      record.progressLog.shift()
    }
    record.updatedAt = nowIso()
    return true
  }

  function setStage(record, rawStage, logLine = '') {
    const stage = cleanText(rawStage, 80)
    if (stage) {
      record.stage = stage
      record.updatedAt = nowIso()
    }
    if (logLine) {
      appendLog(record, logLine)
    } else if (stage) {
      appendLog(record, stage)
    }
  }

  function pruneOldJobs() {
    if (jobs.size < maxJobs) return
    const finished = Array.from(jobs.values())
      .filter((item) => !isActiveStatus(item.status))
      .sort((a, b) => a.seq - b.seq)
    while (jobs.size >= maxJobs && finished.length) {
      const oldest = finished.shift()
      jobs.delete(oldest.id)
    }
  }

  function terminateChild(child) {
    if (!child) return
    const pid = child.pid
    if (process.platform === 'win32' && typeof pid === 'number' && pid > 0) {
      if (killProcessTreeFn) {
        try {
          killProcessTreeFn(pid, child)
          return
        } catch {}
      }
      try {
        const killer = spawn('taskkill', ['/PID', String(pid), '/T', '/F'], {
          stdio: 'ignore',
          windowsHide: true,
        })
        killer.once('error', () => {
          try {
            child.kill()
          } catch {}
        })
        killer.unref()
        return
      } catch {}
    }
    try {
      child.kill()
    } catch {}
  }

  function flushResponseBuffer(record) {
    const text = cleanText(record.responseBuffer, MAX_LINE_LENGTH)
    if (!text) return
    if (text.length > MAX_SUMMARY_LENGTH) {
      record.lastResponse = text.slice(0, MAX_SUMMARY_LENGTH)
    } else {
      record.lastResponse = text
    }
    record.responseBuffer = ''
    appendLog(record, text)
  }

  function handleJsonEvent(record, payload) {
    const event = String(payload.event || payload.type || '').toLowerCase()
    if (event === 'init') {
      setStage(record, 'Connected to Antigravity', 'Connected to Antigravity')
      return true
    }

    if (event === 'step_update' && payload.step_update && typeof payload.step_update === 'object') {
      const step = payload.step_update
      const stepType = String(step.step_type || '').toLowerCase()
      const state = String(step.state || '').toUpperCase()
      const toolName = step.tool_name || step.tool || step.name || ''

      if (stepType === 'user_input') {
        if (state === 'DONE') {
          setStage(record, 'Reading workspace instructions', 'Prompt loaded')
        }
        return true
      }

      if (stepType === 'agent_response') {
        if (typeof step.text_delta === 'string' && step.text_delta) {
          record.responseBuffer = `${record.responseBuffer}${step.text_delta}`
          if (record.responseBuffer.includes('\n')) {
            const parts = record.responseBuffer.split(/\r?\n/)
            record.responseBuffer = parts.pop() || ''
            for (const part of parts) {
              const line = cleanText(part)
              if (line) {
                record.lastResponse = line
                setStage(record, 'Working', line)
              }
            }
          } else if (record.responseBuffer.length > 2000) {
            record.responseBuffer = record.responseBuffer.slice(-2000)
          }
        }
        if (state === 'DONE') {
          flushResponseBuffer(record)
        } else if (record.stage === 'Connected to Antigravity' || record.stage === 'Reading workspace instructions') {
          record.stage = 'Drafting response'
          record.updatedAt = nowIso()
        }
        return true
      }

      if (toolName || stepType === 'tool_call' || stepType === 'tool' || stepType === 'tool_use') {
        const label = formatToolStage(toolName)
        const target = cleanText(step.target || step.path || step.command || '', 80)
        setStage(record, label, target ? `${label}: ${target}` : label)
        return true
      }

      const detail = cleanText(step.summary || step.title || step.message || '')
      if (detail) {
        setStage(record, detail, detail)
        return true
      }

      if (stepType && state === 'ACTIVE') {
        const label = stepType.replace(/[_-]+/g, ' ')
        setStage(record, label.charAt(0).toUpperCase() + label.slice(1))
      }
      return true
    }

    if (event === 'result' && payload.result && typeof payload.result === 'object') {
      flushResponseBuffer(record)
      const res = payload.result
      const status = String(res.status || '').toUpperCase()
      const responseText = cleanText(res.response || res.summary || '', MAX_SUMMARY_LENGTH)
      if (responseText) record.lastResponse = responseText
      if (status === 'SUCCESS' || status === 'OK') {
        record.resultStatus = 'success'
        setStage(record, 'Finalizing output', 'Run completed')
        return true
      }
      if (status && status !== 'SUCCESS') {
        record.resultStatus = 'error'
        record.resultError =
          extractErrorText(res.error) ||
          responseText ||
          `Antigravity exited with status ${status}.`
        setStage(record, 'Failed', record.resultError)
        return true
      }
      return true
    }

    if (payload.error) {
      const errText = extractErrorText(payload.error)
      if (errText) {
        record.resultError = errText
        setStage(record, 'Error', errText)
      }
      return true
    }

    if (event === 'tool_use' || payload.tool_name) {
      const label = formatToolStage(payload.tool_name || payload.name)
      setStage(record, label, label)
      return true
    }

    const msg = cleanText(payload.message || payload.stage || payload.summary || '')
    if (msg) {
      setStage(record, msg, msg)
      return true
    }

    return true
  }

  function processLine(record, rawLine, source) {
    const trimmed = String(rawLine || '').trim()
    if (!trimmed) return
    if (trimmed.startsWith('{') && trimmed.endsWith('}')) {
      try {
        const parsed = JSON.parse(trimmed)
        if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
          handleJsonEvent(record, parsed)
          return
        }
      } catch {}
    }
    const cleaned = cleanText(trimmed)
    if (!cleaned) return
    if (source === 'stderr') {
      record.lastStderr = cleaned
    }
    record.stage = cleaned.length <= 72 ? cleaned : `${cleaned.slice(0, 69).trim()}...`
    appendLog(record, cleaned)
  }

  function createStreamConsumer(record, source) {
    let buffer = ''
    return {
      push(chunk) {
        buffer += String(chunk ?? '')
        let idx = buffer.indexOf('\n')
        while (idx >= 0) {
          const line = buffer.slice(0, idx)
          buffer = buffer.slice(idx + 1)
          processLine(record, line, source)
          idx = buffer.indexOf('\n')
        }
        if (buffer.length > 65536) {
          processLine(record, buffer.slice(0, 200), source)
          buffer = ''
        }
      },
      flush() {
        if (buffer.trim()) {
          processLine(record, buffer, source)
        }
        buffer = ''
      },
    }
  }

  function finalizeJob(record, outcome) {
    if (record.finalized) return
    record.finalized = true
    activeKeys.delete(record.key)
    const finishedAt = nowIso()
    record.finishedAt = finishedAt
    record.updatedAt = finishedAt
    record.exitCode = typeof outcome.exitCode === 'number' ? outcome.exitCode : null

    if (outcome.status === 'completed') {
      record.status = 'completed'
      record.error = null
      if (record.kind === 'create_video') {
        const created = diffOutputVideos(record.outputDir, record.outputSnapshot)
        record.outputNames = created
        record.resultCount = created.length
        record.stage = created.length ? `Saved ${created.length} video${created.length === 1 ? '' : 's'}` : 'Completed'
        record.summary =
          record.lastResponse ||
          (created.length ? `Created ${created.join(', ')}` : 'Video run completed.')
      } else {
        record.outputNames = []
        record.resultCount = 1
        record.stage = 'Analysis ready'
        record.summary = record.lastResponse || `Analyzed ${record.title}.`
      }
      appendLog(record, record.stage)
      if (onJobComplete) {
        try {
          const maybePromise = onJobComplete(toPublicJob(record))
          if (maybePromise && typeof maybePromise.catch === 'function') {
            maybePromise.catch(() => {})
          }
        } catch {}
      }
      return
    }

    if (outcome.status === 'cancelled') {
      record.status = 'cancelled'
      record.stage = 'Cancelled'
      record.error = null
      appendLog(record, 'Cancelled by user')
      return
    }

    record.status = 'failed'
    record.stage = 'Failed'
    record.error =
      cleanText(outcome.error, MAX_SUMMARY_LENGTH) ||
      record.resultError ||
      record.lastStderr ||
      (record.exitCode !== null ? `Antigravity exited with code ${record.exitCode}.` : 'Antigravity job failed.')
    appendLog(record, record.error)
  }

  function startJob({ kind, accountId, targetId = null, title, prompt, outputDir = null }) {
    const cleanAccountId = String(accountId || '').trim()
    if (!cleanAccountId) throw Error('Account id is required.')
    const cleanTargetId = targetId ? String(targetId).trim() : null
    const cleanPrompt = String(prompt || '').trim()
    if (!cleanPrompt) throw Error('Job prompt is required.')

    const key = jobKey(kind, cleanAccountId, cleanTargetId)
    const existingId = activeKeys.get(key)
    if (existingId) {
      const existing = jobs.get(existingId)
      if (existing && isActiveStatus(existing.status)) {
        const label = kind === 'analyze' ? 'reference analysis' : 'video creation'
        throw Error(`A ${label} job is already active for this target.`)
      }
      activeKeys.delete(key)
    }

    const detected = detectLaunchersFn()
    const agyPath = detected?.internal?.agy
    if (!agyPath) {
      throw Error('Antigravity CLI (agy.exe) was not found. Install Google.AntigravityCLI to run background jobs.')
    }

    pruneOldJobs()
    const id = shortId('job')
    const now = nowIso()
    const promptFileName = `job-${id}.md`
    const promptFileAbs = writeLauncherPromptFile(paths, cleanPrompt, promptFileName)
    const promptFileRel = path.relative(paths.rootDir, promptFileAbs).replace(/\\/g, '/')
    const promptRef =
      !promptFileRel.startsWith('..') && !path.isAbsolute(promptFileRel)
        ? promptFileRel
        : promptFileAbs.replace(/\\/g, '/')
    const outputSnapshot = kind === 'create_video' ? snapshotOutputVideos(outputDir) : new Set()

    const record = {
      id,
      seq: nextSeq++,
      key,
      kind,
      accountId: cleanAccountId,
      status: 'queued',
      title: cleanText(title || (kind === 'analyze' ? 'Reference' : 'Video Queue'), 96),
      stage: 'Starting Antigravity',
      progressLog: ['Queued background job'],
      targetId: cleanTargetId,
      startedAt: now,
      updatedAt: now,
      finishedAt: null,
      exitCode: null,
      error: null,
      summary: null,
      outputNames: [],
      resultCount: 0,
      outputDir: outputDir || null,
      outputSnapshot,
      child: null,
      finalized: false,
      responseBuffer: '',
      lastResponse: '',
      lastStderr: '',
      resultStatus: null,
      resultError: '',
    }

    jobs.set(id, record)
    activeKeys.set(key, id)

    const args = buildAgyArgs(promptRef)
    let child
    try {
      child = spawnFn(agyPath, args, {
        cwd: paths.rootDir,
        stdio: ['ignore', 'pipe', 'pipe'],
        windowsHide: true,
        shell: false,
      })
    } catch (err) {
      finalizeJob(record, {
        status: 'failed',
        exitCode: null,
        error: err?.message || 'Failed to start Antigravity CLI.',
      })
      throw Error(record.error)
    }

    record.child = child
    record.status = 'running'
    record.updatedAt = nowIso()
    appendLog(record, `Started ${path.basename(agyPath)}`)

    const stdoutConsumer = createStreamConsumer(record, 'stdout')
    const stderrConsumer = createStreamConsumer(record, 'stderr')

    if (child.stdout && typeof child.stdout.on === 'function') {
      child.stdout.on('data', (chunk) => stdoutConsumer.push(chunk))
    }
    if (child.stderr && typeof child.stderr.on === 'function') {
      child.stderr.on('data', (chunk) => stderrConsumer.push(chunk))
    }

    if (typeof child.once === 'function') {
      child.once('error', (err) => {
        stdoutConsumer.flush()
        stderrConsumer.flush()
        flushResponseBuffer(record)
        finalizeJob(record, {
          status: 'failed',
          exitCode: null,
          error: err?.message || 'Antigravity process error.',
        })
      })

      child.once('close', (code) => {
        stdoutConsumer.flush()
        stderrConsumer.flush()
        flushResponseBuffer(record)
        if (record.finalized) return
        if (code === 0 && record.resultStatus !== 'error') {
          finalizeJob(record, { status: 'completed', exitCode: 0 })
        } else {
          finalizeJob(record, {
            status: 'failed',
            exitCode: typeof code === 'number' ? code : null,
            error: record.resultError || record.lastStderr || '',
          })
        }
      })
    }

    return toPublicJob(record)
  }

  function startAnalyzeJob({ accountId, refId, title, prompt }) {
    if (!refId || !String(refId).trim()) throw Error('Reference id is required.')
    return startJob({
      kind: 'analyze',
      accountId,
      targetId: refId,
      title: title || 'Reference',
      prompt,
    })
  }

  function startCreateVideoJob({ accountId, focusScriptId = null, title, prompt, outputDir = null }) {
    return startJob({
      kind: 'create_video',
      accountId,
      targetId: focusScriptId || null,
      title: title || 'Video Queue',
      prompt,
      outputDir,
    })
  }

  function getJob(jobId) {
    const id = String(jobId || '').trim()
    if (!id) return null
    const record = jobs.get(id)
    return record ? toPublicJob(record) : null
  }

  function listJobs(accountId) {
    const filter = typeof accountId === 'string' && accountId.trim() ? accountId.trim() : null
    return Array.from(jobs.values())
      .filter((record) => (!filter ? true : record.accountId === filter))
      .sort((a, b) => {
        const timeDiff = String(b.startedAt).localeCompare(String(a.startedAt))
        if (timeDiff !== 0) return timeDiff
        return b.seq - a.seq
      })
      .map(toPublicJob)
  }

  function cancelJob(jobId) {
    const id = String(jobId || '').trim()
    if (!id) throw Error('Job id is required.')
    const record = jobs.get(id)
    if (!record) throw Error('Job not found.')
    if (!isActiveStatus(record.status)) {
      return toPublicJob(record)
    }
    const child = record.child
    finalizeJob(record, { status: 'cancelled', exitCode: null })
    terminateChild(child)
    return toPublicJob(record)
  }

  function hasActiveJobs() {
    for (const record of jobs.values()) {
      if (isActiveStatus(record.status)) return true
    }
    return false
  }

  function shutdownAll() {
    for (const record of jobs.values()) {
      if (!isActiveStatus(record.status)) continue
      const child = record.child
      finalizeJob(record, { status: 'cancelled', exitCode: null })
      terminateChild(child)
    }
  }

  return {
    startAnalyzeJob,
    startCreateVideoJob,
    getJob,
    listJobs,
    cancelJob,
    hasActiveJobs,
    shutdownAll,
  }
}

module.exports = {
  createAgentJobService,
  buildAgyArgs,
}
