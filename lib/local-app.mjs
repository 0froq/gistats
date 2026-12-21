import fs from 'node:fs'
import http from 'node:http'
import path from 'node:path'
import {
  buildIndexEntry,
  buildRepoDaily,
  sliceTimeline,
  repoMetadata,
  validateRangeInput,
} from './core.mjs'
import { fetchRepoDaily } from './github.mjs'
import { cacheKey } from './series.mjs'
import { parseRepo, readRepoEntry, writeRepoData } from './store.mjs'

const SEGMENT_RE = /^[A-Za-z0-9_.-]+$/

function sendJson(res, status, body, headers = {}) {
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Access-Control-Allow-Origin': '*',
    'Cache-Control': 'no-store',
    ...headers,
  })
  res.end(JSON.stringify(body))
}

function sendError(res, status, code, message, headers = {}) {
  sendJson(res, status, { error: { code, message } }, headers)
}

function decodeSegment(value) {
  try {
    return decodeURIComponent(value)
  } catch {
    return null
  }
}

function mime(file) {
  if (file.endsWith('.html')) return 'text/html; charset=utf-8'
  if (file.endsWith('.css')) return 'text/css; charset=utf-8'
  if (file.endsWith('.js')) return 'text/javascript; charset=utf-8'
  if (file.endsWith('.svg')) return 'image/svg+xml'
  if (file.endsWith('.png')) return 'image/png'
  return 'application/octet-stream'
}

function readJsonFile(file) {
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8'))
  } catch (error) {
    throw new Error(`Invalid JSON in ${file}: ${error.message}`, { cause: error })
  }
}

export function createLocalHandler(options = {}) {
  const root = options.root ?? process.cwd()
  const publicDir = options.publicDir ?? path.join(root, 'public')
  const dataRoot = options.dataRoot ?? path.join(root, 'data', 'v1')
  const cacheDir = options.cacheDir ?? path.join(root, 'data', 'cache')
  const token = options.token ?? ''
  const endDate = options.endDate
  const now = options.now ?? (() => new Date())
  const fetchImpl = options.fetchRepoDaily ?? fetchRepoDaily
  const fetchAvatar = options.fetchAvatar ?? ((url, init) => globalThis.fetch(url, init))

  function legacyFile(owner, repo) {
    return path.join(cacheDir, `${cacheKey(owner, repo)}.json`)
  }

  function readLegacyData(owner, repo) {
    const file = legacyFile(owner, repo)
    if (!fs.existsSync(file)) return null
    const items = readJsonFile(file)
    if (!Array.isArray(items)) return null
    const generatedAt = fs.statSync(file).mtime.toISOString()
    return buildRepoDaily(items, {
      repo: `${owner}/${repo}`,
      generatedAt,
      endDate,
    })
  }

  function loadStored(owner, repo) {
    const entry = readRepoEntry(dataRoot, owner, repo)
    if (entry?.error) return { error: entry.error }
    if (entry) return { data: entry }
    const legacy = readLegacyData(owner, repo)
    if (legacy) return { data: legacy }
    return { missing: true }
  }

  async function loadOrFetch(owner, repo) {
    const stored = loadStored(owner, repo)
    if (!stored.missing) return stored
    try {
      const data = await fetchImpl({
        owner,
        repo,
        token,
        endDate,
        generatedAt: now().toISOString(),
      })
      writeRepoData(dataRoot, data)
      return { data }
    } catch (error) {
      return {
        error: { code: error?.code || 'FETCH_FAILED', message: error?.message || String(error) },
      }
    }
  }

  function errorStatus(code) {
    if (code === 'NOT_FOUND' || code === 'REPO_NOT_FOUND') return 404
    if (code === 'TOO_MANY_PAGES' || code === 'REPO_TOO_LARGE') return 422
    return 502
  }

  function errorCode(code) {
    if (code === 'NOT_FOUND') return 'REPO_NOT_FOUND'
    if (code === 'TOO_MANY_PAGES') return 'REPO_TOO_LARGE'
    return code || 'FETCH_FAILED'
  }

  function listIndex() {
    const byRepo = new Map()
    const reposDir = path.join(dataRoot, 'repos')
    if (fs.existsSync(reposDir)) {
      for (const name of fs.readdirSync(reposDir).sort()) {
        if (!name.endsWith('.json')) continue
        let entry
        try {
          entry = readJsonFile(path.join(reposDir, name))
        } catch {
          continue
        }
        if (!entry || entry.error || !parseRepo(entry.repo)) continue
        byRepo.set(entry.repo.toLowerCase(), buildIndexEntry(entry))
      }
    }
    if (fs.existsSync(cacheDir)) {
      for (const name of fs.readdirSync(cacheDir).sort()) {
        if (!name.endsWith('.json')) continue
        const base = name.replace(/\.json$/, '')
        const [owner, repo] = base.split('__')
        if (!owner || !repo) continue
        const full = `${owner}/${repo}`
        if (!parseRepo(full) || byRepo.has(full.toLowerCase())) continue
        const legacy = readLegacyData(owner, repo)
        if (legacy) byRepo.set(full.toLowerCase(), buildIndexEntry(legacy))
      }
    }
    const repos = [...byRepo.values()].sort((a, b) => a.repo.localeCompare(b.repo))
    return { generatedAt: now().toISOString(), repos }
  }

  function serveStatic(req, res, pathname) {
    let rel = pathname === '/' ? '/index.html' : pathname
    rel = decodeSegment(rel)
    if (!rel) {
      sendError(res, 400, 'INVALID_REQUEST', 'Invalid path')
      return
    }
    const file = path.normalize(path.join(publicDir, rel))
    if (!file.startsWith(publicDir)) {
      sendError(res, 403, 'FORBIDDEN', 'Forbidden')
      return
    }
    if (!fs.existsSync(file) || fs.statSync(file).isDirectory()) {
      sendError(res, 404, 'NOT_FOUND', 'Not found')
      return
    }
    res.writeHead(200, {
      'Content-Type': mime(file),
      'Cache-Control': 'no-store',
    })
    res.end(fs.readFileSync(file))
  }

  async function serveAvatar(res, owner) {
    let upstream
    try {
      upstream = await fetchAvatar(`https://github.com/${encodeURIComponent(owner)}.png?size=96`, {
        headers: { 'User-Agent': 'gistats' },
      })
    } catch {
      sendError(res, 502, 'AVATAR_UNAVAILABLE', 'Avatar fetch failed')
      return
    }
    if (!upstream.ok) {
      const notFound = upstream.status === 404
      sendError(
        res,
        notFound ? 404 : 502,
        notFound ? 'AVATAR_NOT_FOUND' : 'AVATAR_UNAVAILABLE',
        notFound ? 'Avatar not found' : `Avatar fetch failed (${upstream.status})`,
      )
      return
    }
    const type = upstream.headers.get('content-type') || 'image/png'
    if (!type.startsWith('image/')) {
      sendError(res, 502, 'AVATAR_UNAVAILABLE', 'Avatar response was not an image')
      return
    }
    const buffer = Buffer.from(await upstream.arrayBuffer())
    res.writeHead(200, {
      'Content-Type': type,
      'Access-Control-Allow-Origin': '*',
      'Cache-Control': 'public, max-age=86400',
      'Content-Length': String(buffer.length),
    })
    res.end(buffer)
  }

  async function handleApi(req, res, url) {
    if (req.method !== 'GET') {
      sendError(res, 405, 'METHOD_NOT_ALLOWED', 'Only GET is supported')
      return
    }
    const pathname = url.pathname.length > 1 ? url.pathname.replace(/\/+$/, '') : url.pathname
    if (pathname === '/v1/health') {
      sendJson(res, 200, { ok: true, generatedAt: now().toISOString() })
      return
    }
    if (pathname === '/v1/repos') {
      sendJson(res, 200, listIndex())
      return
    }
    const parts = pathname.split('/').filter(Boolean)
    if (parts.length === 3 && parts[0] === 'v1' && parts[1] === 'avatar') {
      const owner = decodeSegment(parts[2])
      if (!owner || !SEGMENT_RE.test(owner)) {
        sendError(res, 400, 'INVALID_OWNER', 'Owner must be a GitHub login')
        return
      }
      await serveAvatar(res, owner)
      return
    }
    if (!(
      parts.length >= 4 &&
      parts.length <= 5 &&
      parts[0] === 'v1' &&
      parts[1] === 'repos' &&
      (parts.length === 4 || parts[4] === 'timeline')
    )) {
      sendError(res, 404, 'NOT_FOUND', 'Not found')
      return
    }
    const owner = decodeSegment(parts[2])
    const repo = decodeSegment(parts[3])
    if (!owner || !repo || !SEGMENT_RE.test(owner) || !SEGMENT_RE.test(repo)) {
      sendError(res, 400, 'INVALID_REPO', 'Repo must be owner/repo')
      return
    }

    let range
    if (parts.length === 5) {
      const from = url.searchParams.get('from') ?? undefined
      const to = url.searchParams.get('to') ?? undefined
      try {
        validateRangeInput(from, to)
      } catch (error) {
        sendError(res, 400, 'INVALID_RANGE', error.message)
        return
      }
      range = { from, to }
    }

    const result = await loadOrFetch(owner, repo)
    if (result.error) {
      sendError(
        res,
        errorStatus(result.error.code),
        errorCode(result.error.code),
        result.error.message || 'Fetch failed',
      )
      return
    }
    if (parts.length === 4) {
      sendJson(res, 200, repoMetadata(result.data))
      return
    }
    sendJson(res, 200, sliceTimeline(result.data, range))
  }

  return async function handle(req, res) {
    try {
      let url
      try {
        url = new URL(req.url || '/', 'http://127.0.0.1')
      } catch {
        sendError(res, 400, 'INVALID_REQUEST', 'Invalid URL')
        return
      }
      if (url.pathname === '/v1' || url.pathname.startsWith('/v1/')) {
        await handleApi(req, res, url)
        return
      }
      if (req.method !== 'GET') {
        sendError(res, 405, 'METHOD_NOT_ALLOWED', 'Only GET is supported')
        return
      }
      serveStatic(req, res, url.pathname)
    } catch (error) {
      if (!res.headersSent) {
        sendError(res, 502, error?.code || 'INTERNAL_ERROR', error?.message || 'Internal error')
      } else {
        res.end()
      }
    }
  }
}

export function createLocalServer(options = {}) {
  return http.createServer(createLocalHandler(options))
}
