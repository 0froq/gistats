import { repoMetadata, sliceTimeline, validateRangeInput } from '../lib/core.mjs'
import { cacheKey } from '../lib/series.mjs'

const SEGMENT_RE = /^[A-Za-z0-9_.-]+$/

function jsonResponse(status, body, headers = {}) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'access-control-allow-origin': '*',
      ...headers,
    },
  })
}

function okHeaders() {
  return { 'cache-control': 'public, max-age=60' }
}

function errorResponse(status, code, message, extraHeaders = {}) {
  return jsonResponse(
    status,
    { error: { code, message } },
    { 'cache-control': 'no-store', ...extraHeaders },
  )
}

function decodeSegment(value) {
  try {
    return decodeURIComponent(value)
  } catch {
    return null
  }
}

function isFresh(data, nowMs, env) {
  const ttlHours = Number(env.CACHE_TTL_HOURS ?? 24)
  const timestamp = Date.parse(data.generatedAt)
  if (Number.isNaN(timestamp)) return false
  return nowMs - timestamp <= ttlHours * 3600 * 1000
}

function errorStatus(code) {
  if (code === 'REPO_NOT_FOUND') return 404
  if (code === 'REPO_TOO_LARGE' || code === 'REPO_NOT_SUPPORTED') return 422
  return 422
}

function pruneExpired(map, nowMs, isExpired, maxSize = 1000) {
  for (const [key, value] of map) {
    if (isExpired(value, nowMs)) map.delete(key)
  }
  while (map.size > maxSize) {
    const oldest = map.keys().next().value
    if (oldest === undefined) break
    map.delete(oldest)
  }
}

export function createWorkerHandler(options = {}) {
  const fetchImpl = options.fetchImpl ?? globalThis.fetch
  const now = options.now ?? (() => new Date())
  const dispatchThrottle = new Map()
  const ipWindows = new Map()

  function checkRateLimit(env, request) {
    const max = Number(env.IP_RATE_LIMIT_MAX ?? 60)
    const windowMs = Number(env.IP_RATE_LIMIT_WINDOW_MS ?? 60000)
    if (!Number.isFinite(max) || max <= 0 || !Number.isFinite(windowMs) || windowMs <= 0) {
      return { ok: true }
    }
    const header =
      request.headers.get('cf-connecting-ip') || request.headers.get('x-forwarded-for') || 'unknown'
    const ip = header.split(',')[0].trim() || 'unknown'
    const nowMs = now().getTime()
    if (ipWindows.size > 1000) {
      pruneExpired(ipWindows, nowMs, (entry, at) => at >= entry.resetAt, 5000)
    }
    let entry = ipWindows.get(ip)
    if (!entry || nowMs >= entry.resetAt) {
      entry = { count: 0, resetAt: nowMs + windowMs }
      ipWindows.set(ip, entry)
    }
    entry.count += 1
    if (entry.count > max) {
      return {
        ok: false,
        retryAfterSeconds: Math.max(1, Math.ceil((entry.resetAt - nowMs) / 1000)),
      }
    }
    return { ok: true }
  }

  async function readRaw(env, relativePath) {
    const base = String(env.DATA_BASE_URL || '').replace(/\/+$/, '')
    if (!base) {
      const error = new Error('DATA_BASE_URL is not configured')
      error.code = 'CONFIG_ERROR'
      throw error
    }
    const res = await (async () => {
      try {
        return await fetchImpl(`${base}/${relativePath}`, {
          headers: { 'user-agent': 'gistats-worker' },
        })
      } catch (cause) {
        const error = new Error(`Data fetch failed: ${cause?.message || cause}`)
        error.code = 'DATA_UNAVAILABLE'
        throw error
      }
    })()
    if (res.status === 404) return null
    if (!res.ok) {
      const error = new Error(`Data fetch failed (${res.status})`)
      error.code = 'DATA_UNAVAILABLE'
      throw error
    }
    try {
      return await res.json()
    } catch {
      const error = new Error('Data file is not valid JSON')
      error.code = 'DATA_UNAVAILABLE'
      throw error
    }
  }

  async function dispatchFetch(env, fullRepo) {
    const throttleMs = Number(env.TRIGGER_THROTTLE_MS ?? 60000)
    const nowMs = now().getTime()
    const last = dispatchThrottle.get(fullRepo)
    if (last != null && nowMs - last < throttleMs) {
      return { ok: true, throttled: true }
    }
    if (!env.GITHUB_REPO || !env.GITHUB_TOKEN) {
      return {
        ok: false,
        status: 503,
        code: 'DISPATCH_NOT_CONFIGURED',
        message: 'GitHub workflow dispatch is not configured',
      }
    }
    const workflow = env.FETCH_WORKFLOW || 'fetch-repo.yml'
    const url = `https://api.github.com/repos/${env.GITHUB_REPO}/actions/workflows/${encodeURIComponent(workflow)}/dispatches`
    let res
    try {
      res = await fetchImpl(url, {
        method: 'POST',
        headers: {
          Accept: 'application/vnd.github+json',
          'User-Agent': 'gistats-worker',
          Authorization: `Bearer ${env.GITHUB_TOKEN}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          ref: env.GITHUB_REF || 'main',
          inputs: { repo: fullRepo },
        }),
      })
    } catch (cause) {
      return {
        ok: false,
        status: 503,
        code: 'DISPATCH_FAILED',
        message: `GitHub workflow dispatch request failed: ${cause?.message || cause}`,
      }
    }
    if (!res.ok) {
      const text = typeof res.text === 'function' ? await res.text() : ''
      return {
        ok: false,
        status: res.status === 429 ? 429 : 503,
        code: 'DISPATCH_FAILED',
        message: `GitHub workflow dispatch failed (${res.status})${text ? `: ${text.slice(0, 200)}` : ''}`,
      }
    }
    if (dispatchThrottle.size >= 1000) {
      pruneExpired(dispatchThrottle, nowMs, (stamp, at) => at - stamp >= throttleMs, 1000)
    }
    dispatchThrottle.set(fullRepo, nowMs)
    return { ok: true, throttled: false }
  }

  function pendingResponse(env, fullRepo) {
    const retryAfter = Number(env.RETRY_AFTER_SECONDS ?? 10)
    return jsonResponse(
      202,
      { repo: fullRepo, status: 'pending', retryAfterSeconds: retryAfter },
      {
        'cache-control': 'no-store',
        'retry-after': String(retryAfter),
      },
    )
  }

  async function dispatchOrFail(env, fullRepo) {
    const result = await dispatchFetch(env, fullRepo)
    if (result.ok) return null
    return errorResponse(result.status, result.code, result.message, {
      'retry-after': '60',
    })
  }

  async function serveAvatar(owner) {
    let upstream
    try {
      upstream = await fetchImpl(`https://github.com/${encodeURIComponent(owner)}.png?size=96`, {
        headers: {
          Accept: 'image/*',
          'User-Agent': 'gistats-worker',
        },
      })
    } catch {
      return errorResponse(502, 'AVATAR_UNAVAILABLE', 'Avatar fetch failed')
    }
    if (!upstream.ok) {
      if (upstream.status === 404) return errorResponse(404, 'AVATAR_NOT_FOUND', 'Avatar not found')
      return errorResponse(502, 'AVATAR_UNAVAILABLE', `Avatar fetch failed (${upstream.status})`)
    }
    const type = upstream.headers.get('content-type') || 'image/png'
    if (!type.startsWith('image/')) {
      return errorResponse(502, 'AVATAR_UNAVAILABLE', 'Avatar response was not an image')
    }
    const bytes = await upstream.arrayBuffer()
    return new Response(bytes, {
      status: 200,
      headers: {
        'content-type': type,
        'access-control-allow-origin': '*',
        'cache-control': 'public, max-age=86400',
      },
    })
  }

  async function serveRepo(env, owner, repo, fullRepo, mode, range) {
    const entry = await readRaw(env, `repos/${cacheKey(owner, repo)}.json`)
    if (entry == null) {
      const failure = await dispatchOrFail(env, fullRepo)
      if (failure) return failure
      return pendingResponse(env, fullRepo)
    }
    if (entry.error) {
      const failedAt = Date.parse(entry.failedAt)
      const ttlHours = Number(env.ERROR_RETRY_TTL_HOURS ?? 24)
      const ttlMs = (Number.isFinite(ttlHours) ? ttlHours : 24) * 3600 * 1000
      const expired = Number.isNaN(failedAt) || now().getTime() - failedAt > ttlMs
      if (expired) {
        const failure = await dispatchOrFail(env, fullRepo)
        if (failure) return failure
        return pendingResponse(env, fullRepo)
      }
      const code = entry.error.code || 'FETCH_FAILED'
      return errorResponse(
        errorStatus(code),
        code,
        entry.error.message || 'Repository fetch failed',
      )
    }

    let body
    if (mode === 'timeline') {
      try {
        body = sliceTimeline(entry, range)
      } catch (error) {
        if (error instanceof RangeError) {
          return errorResponse(400, 'INVALID_RANGE', error.message)
        }
        throw error
      }
    } else {
      body = repoMetadata(entry)
    }

    if (!isFresh(entry, now().getTime(), env)) {
      const result = await dispatchFetch(env, fullRepo)
      if (result.ok) body = { ...body, refreshing: true }
    }
    return jsonResponse(200, body, okHeaders())
  }

  async function handle(request, env = {}) {
    let url
    try {
      url = new URL(request.url)
    } catch {
      return errorResponse(400, 'INVALID_REQUEST', 'Invalid request URL')
    }
    const path = url.pathname.length > 1 ? url.pathname.replace(/\/+$/, '') : url.pathname

    if (request.method === 'OPTIONS') {
      return new Response(null, {
        status: 204,
        headers: {
          'access-control-allow-origin': '*',
          'access-control-allow-methods': 'GET, OPTIONS',
          'access-control-allow-headers': 'content-type',
          'access-control-max-age': '86400',
        },
      })
    }
    if (request.method !== 'GET') {
      return errorResponse(405, 'METHOD_NOT_ALLOWED', 'Only GET is supported')
    }

    try {
      if (path.startsWith('/v1')) {
        const limited = checkRateLimit(env, request)
        if (!limited.ok) {
          return errorResponse(429, 'RATE_LIMITED', 'Too many requests', {
            'retry-after': String(limited.retryAfterSeconds),
          })
        }
      }
      if (path === '/v1/health') {
        return jsonResponse(
          200,
          { ok: true, generatedAt: now().toISOString() },
          { 'cache-control': 'no-store' },
        )
      }

      if (path === '/v1/repos') {
        const index = await readRaw(env, 'index.json')
        const body =
          index && Array.isArray(index.repos)
            ? index
            : { generatedAt: index?.generatedAt ?? null, repos: [] }
        return jsonResponse(200, body, okHeaders())
      }

      const parts = path.split('/').filter(Boolean)
      if (parts.length === 3 && parts[0] === 'v1' && parts[1] === 'avatar') {
        const owner = decodeSegment(parts[2])
        if (!owner || !SEGMENT_RE.test(owner)) {
          return errorResponse(400, 'INVALID_OWNER', 'Owner must be a GitHub login')
        }
        return await serveAvatar(owner)
      }
      if (
        parts.length >= 4 &&
        parts.length <= 5 &&
        parts[0] === 'v1' &&
        parts[1] === 'repos' &&
        (parts.length === 4 || parts[4] === 'timeline')
      ) {
        const owner = decodeSegment(parts[2])
        const repo = decodeSegment(parts[3])
        if (!owner || !repo || !SEGMENT_RE.test(owner) || !SEGMENT_RE.test(repo)) {
          return errorResponse(400, 'INVALID_REPO', 'Repo must be owner/repo')
        }
        const fullRepo = `${owner}/${repo}`
        if (parts.length === 4) {
          return await serveRepo(env, owner, repo, fullRepo, 'metadata')
        }
        const from = url.searchParams.get('from') ?? undefined
        const to = url.searchParams.get('to') ?? undefined
        try {
          validateRangeInput(from, to)
        } catch (error) {
          return errorResponse(400, 'INVALID_RANGE', error.message)
        }
        return await serveRepo(env, owner, repo, fullRepo, 'timeline', { from, to })
      }

      return errorResponse(404, 'NOT_FOUND', 'Not found')
    } catch (error) {
      return errorResponse(502, error?.code || 'INTERNAL_ERROR', error?.message || 'Internal error')
    }
  }

  return handle
}
