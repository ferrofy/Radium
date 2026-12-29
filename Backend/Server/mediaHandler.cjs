const fs = require('node:fs')
const path = require('node:path')
const { assertInsideAny, assertNoSymlinkChain, isInside } = require('../Storage/paths.cjs')

const MEDIA_MIME = {
  '.mp4': 'video/mp4',
  '.webm': 'video/webm',
  '.mov': 'video/quicktime',
  '.mkv': 'video/x-matroska',
  '.m4v': 'video/x-m4v',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.svg': 'image/svg+xml',
  '.avif': 'image/avif',
  '.bmp': 'image/bmp',
  '.ico': 'image/x-icon',
  '.mp3': 'audio/mpeg',
  '.wav': 'audio/wav',
  '.m4a': 'audio/mp4',
  '.ogg': 'audio/ogg',
  '.flac': 'audio/flac',
  '.aac': 'audio/aac',
  '.pdf': 'application/pdf',
  '.md': 'text/markdown; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
}

function getMimeType(filePath) {
  return MEDIA_MIME[path.extname(String(filePath || '')).toLowerCase()] || 'application/octet-stream'
}

function parseRangeHeader(rangeHeader, fileSize) {
  if (!rangeHeader || !/^bytes=/i.test(rangeHeader)) return null
  const spec = rangeHeader.replace(/^bytes=/i, '').split(',')[0].trim()
  const match = spec.match(/^(\d*)-(\d*)$/)
  if (!match) return 'invalid'
  const [, rawStart, rawEnd] = match
  if (!rawStart && !rawEnd) return 'invalid'
  let start = 0
  let end = fileSize - 1
  if (!rawStart) {
    const suffixLength = Number(rawEnd)
    if (!Number.isFinite(suffixLength) || suffixLength <= 0) return 'invalid'
    start = Math.max(0, fileSize - suffixLength)
  } else {
    start = Number(rawStart)
    if (rawEnd) end = Number(rawEnd)
  }
  if (!Number.isFinite(start) || !Number.isFinite(end) || start < 0 || start >= fileSize || end < start) {
    return 'invalid'
  }
  end = Math.min(end, fileSize - 1)
  return { start, end }
}

function resolveAllowedMediaFile(paths, targetPath) {
  const roots = paths.mediaRoots || paths.allowedRoots
  const resolved = assertInsideAny(roots, targetPath)
  for (const root of roots) {
    if (isInside(root, resolved)) {
      assertNoSymlinkChain(root, resolved)
      break
    }
  }
  const stat = fs.lstatSync(resolved, { throwIfNoEntry: false })
  if (!stat || stat.isSymbolicLink() || !stat.isFile()) {
    return null
  }
  return { filePath: resolved, stat }
}

function serveFileWithRange(req, res, filePath, stat, extraHeaders = {}) {
  const fileSize = stat.size
  const baseHeaders = {
    'Content-Type': getMimeType(filePath),
    'Accept-Ranges': 'bytes',
    'Cache-Control': 'no-cache',
    'X-Content-Type-Options': 'nosniff',
    ...extraHeaders,
  }
  if (req.method === 'HEAD') {
    res.writeHead(200, { ...baseHeaders, 'Content-Length': fileSize })
    res.end()
    return
  }
  const parsedRange = parseRangeHeader(req.headers.range, fileSize)
  if (parsedRange === 'invalid') {
    res.writeHead(416, { 'Content-Range': `bytes */${fileSize}` })
    res.end('Range Not Satisfiable')
    return
  }
  if (parsedRange && fileSize > 0) {
    const { start, end } = parsedRange
    res.writeHead(206, {
      ...baseHeaders,
      'Content-Range': `bytes ${start}-${end}/${fileSize}`,
      'Content-Length': end - start + 1,
    })
    fs.createReadStream(filePath, { start, end }).pipe(res)
    return
  }
  res.writeHead(200, { ...baseHeaders, 'Content-Length': fileSize })
  fs.createReadStream(filePath).pipe(res)
}

function serveMediaRequest(paths, req, res, absPath) {
  let resolved
  try {
    resolved = resolveAllowedMediaFile(paths, absPath)
  } catch {
    res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' })
    res.end('Forbidden')
    return
  }
  if (!resolved) {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' })
    res.end('Not Found')
    return
  }
  serveFileWithRange(req, res, resolved.filePath, resolved.stat)
}

module.exports = {
  getMimeType,
  parseRangeHeader,
  resolveAllowedMediaFile,
  serveFileWithRange,
  serveMediaRequest,
}
