import { fetchRepoDaily, sliceTimeline } from 'gistats'

export const CACHE_PREFIX = 'gistats:repo:'
export const CACHE_TTL_MS = 24 * 60 * 60 * 1000

const SEGMENT_RE = /^[A-Za-z0-9_.-]+$/

export function parseRepo(value) {
  if (typeof value !== 'string') return null
  const trimmed = value.trim()
  const parts = trimmed.split('/')
  if (parts.length !== 2) return null
  const [owner, repo] = parts
  if (!owner || !repo || !SEGMENT_RE.test(owner) || !SEGMENT_RE.test(repo)) return null
  return { owner, repo, full: `${owner}/${repo}` }
}

function isValidData(data) {
  return Boolean(
    data &&
    typeof data === 'object' &&
    data.issues &&
    data.prs &&
    Array.isArray(data.issues.open) &&
    Array.isArray(data.prs.open),
  )
}

function summarize(repo, record) {
  const data = record.data
  const openIssues = data.issues.open.at(-1)?.v ?? 0
  const openPrs = data.prs.open.at(-1)?.v ?? 0
  const lastDay = data.issues.open.at(-1)?.d ?? ''
  return {
    repo,
    cachedAt: record.cachedAt,
    generatedAt: data.generatedAt,
    openIssues,
    openPrs,
    lastDay,
  }
}

export function createRepoCache(storage, options = {}) {
  const ttlMs = options.ttlMs ?? CACHE_TTL_MS
  const now = options.now ?? (() => Date.now())

  function keyFor(repo) {
    const parsed = parseRepo(repo)
    return parsed ? `${CACHE_PREFIX}${parsed.full}` : null
  }

  function read(repo) {
    const key = keyFor(repo)
    if (!key) return null
    let text
    try {
      text = storage.getItem(key)
    } catch {
      return null
    }
    if (!text) return null
    let record
    try {
      record = JSON.parse(text)
    } catch {
      return null
    }
    if (
      !record ||
      typeof record !== 'object' ||
      typeof record.cachedAt !== 'number' ||
      !isValidData(record.data)
    ) {
      return null
    }
    return {
      data: record.data,
      cachedAt: record.cachedAt,
      stale: now() - record.cachedAt > ttlMs,
    }
  }

  function list() {
    const entries = []
    let length = 0
    try {
      length = storage.length
    } catch {
      return entries
    }
    for (let index = 0; index < length; index += 1) {
      let key
      try {
        key = storage.key(index)
      } catch {
        continue
      }
      if (typeof key !== 'string' || !key.startsWith(CACHE_PREFIX)) continue
      const repo = key.slice(CACHE_PREFIX.length)
      const entry = read(repo)
      if (!entry) continue
      entries.push(summarize(repo, { cachedAt: entry.cachedAt, data: entry.data }))
    }
    entries.sort((a, b) => b.cachedAt - a.cachedAt || a.repo.localeCompare(b.repo))
    return entries
  }

  function write(repo, data) {
    const key = keyFor(repo)
    if (!key || !isValidData(data)) return false
    const text = JSON.stringify({ cachedAt: now(), data })
    for (let attempt = 0; attempt < 100; attempt += 1) {
      try {
        storage.setItem(key, text)
        return true
      } catch {
        const candidates = list().filter(entry => `${CACHE_PREFIX}${entry.repo}` !== key)
        const oldest = candidates.at(-1)
        if (!oldest) return false
        try {
          storage.removeItem(`${CACHE_PREFIX}${oldest.repo}`)
        } catch {
          return false
        }
      }
    }
    return false
  }

  function remove(repo) {
    const key = keyFor(repo)
    if (!key) return
    try {
      storage.removeItem(key)
    } catch {
      // Storage may be unavailable in private browsing contexts.
    }
  }

  return { list, read, write, remove }
}

export async function fetchGitHubTimeline(repo, options = {}) {
  const parsed = parseRepo(repo)
  if (!parsed) {
    throw new Error('Use the owner/repo form, for example vuejs/language-tools.')
  }
  const token = typeof options.token === 'string' ? options.token : ''
  if (!token) throw new Error('Sign in with GitHub to fetch a new repository.')
  const generatedAt = new Date(options.now?.() ?? Date.now()).toISOString()
  const daily = await fetchRepoDaily({
    owner: parsed.owner,
    repo: parsed.repo,
    token,
    fetch: options.fetchImpl,
    generatedAt,
  })
  return sliceTimeline(daily)
}

export async function loadRepoData(repo, options = {}) {
  const parsed = parseRepo(repo)
  if (!parsed) {
    throw new Error('Use the owner/repo form, for example vuejs/language-tools.')
  }
  const seeds = Array.isArray(options.seeds) ? options.seeds : []
  const cache = options.cache
  const token = typeof options.token === 'string' ? options.token : ''

  if (seeds.some(item => item.repo === parsed.full)) {
    if (typeof options.loadSeed !== 'function') {
      throw new Error(`Prestored repository ${parsed.full} is unavailable.`)
    }
    const data = await options.loadSeed(parsed.full)
    return { data, source: 'prestored' }
  }

  const cached = cache?.read(parsed.full) ?? null
  if (cached && !cached.stale) return { data: cached.data, source: 'cache' }

  if (!token) {
    if (cached) return { data: cached.data, source: 'cache-stale' }
    throw new Error('Sign in with GitHub to load a new repository.')
  }

  try {
    const data = await fetchGitHubTimeline(parsed.full, {
      token,
      fetchImpl: options.fetchImpl,
      now: options.now,
    })
    cache?.write(parsed.full, data)
    return { data, source: 'github' }
  } catch (error) {
    if (cached) return { data: cached.data, source: 'cache-stale', refreshError: error }
    throw error
  }
}
