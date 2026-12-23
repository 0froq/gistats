import test from 'node:test'
import assert from 'node:assert/strict'
import {
  createRepoCache,
  fetchGitHubTimeline,
  loadRepoData,
  parseRepo,
} from '../src/lib/client-data.mjs'

function memoryStorage() {
  const map = new Map()
  return {
    get length() {
      return map.size
    },
    key(index) {
      return [...map.keys()][index] ?? null
    },
    getItem(key) {
      return map.has(key) ? map.get(key) : null
    },
    setItem(key, value) {
      map.set(key, String(value))
    },
    removeItem(key) {
      map.delete(key)
    },
  }
}

function issueResponse(items) {
  return new Response(JSON.stringify(items), {
    status: 200,
    headers: { 'content-type': 'application/json' },
  })
}

function timelineFixture() {
  return {
    repo: 'acme/app',
    generatedAt: '2026-01-03T00:00:00.000Z',
    from: '2026-01-01',
    to: '2026-01-03',
    issues: {
      open: [
        { d: '2026-01-01', v: 1 },
        { d: '2026-01-02', v: 0 },
        { d: '2026-01-03', v: 0 },
      ],
      created: [
        { d: '2026-01-01', v: 1 },
        { d: '2026-01-02', v: 0 },
        { d: '2026-01-03', v: 0 },
      ],
      closed: [
        { d: '2026-01-01', v: 0 },
        { d: '2026-01-02', v: 1 },
        { d: '2026-01-03', v: 0 },
      ],
    },
    prs: {
      open: [
        { d: '2026-01-01', v: 0 },
        { d: '2026-01-02', v: 0 },
        { d: '2026-01-03', v: 0 },
      ],
      created: [
        { d: '2026-01-01', v: 0 },
        { d: '2026-01-02', v: 0 },
        { d: '2026-01-03', v: 0 },
      ],
      closed: [
        { d: '2026-01-01', v: 0 },
        { d: '2026-01-02', v: 0 },
        { d: '2026-01-03', v: 0 },
      ],
    },
  }
}

test('parseRepo accepts owner/repo and rejects malformed input', () => {
  assert.deepEqual(parseRepo(' vuejs/rfcs '), {
    owner: 'vuejs',
    repo: 'rfcs',
    full: 'vuejs/rfcs',
  })
  assert.equal(parseRepo('vuejs'), null)
  assert.equal(parseRepo('a/b/c'), null)
  assert.equal(parseRepo(''), null)
})

test('fetchGitHubTimeline uses the user token and returns a timeline payload', async () => {
  const calls = []
  const data = await fetchGitHubTimeline('acme/app', {
    token: 'user-token',
    fetchImpl: async (url, init) => {
      calls.push({ url, headers: init.headers })
      return issueResponse([
        {
          number: 1,
          state: 'closed',
          created_at: '2026-01-01T10:00:00Z',
          closed_at: '2026-01-02T05:00:00Z',
        },
      ])
    },
    now: () => new Date('2026-01-03T00:00:00Z'),
  })
  assert.equal(calls.length, 1)
  assert.match(calls[0].url, /repos\/acme\/app\/issues/)
  assert.equal(calls[0].headers.Authorization, 'Bearer user-token')
  assert.equal(data.repo, 'acme/app')
  assert.equal(data.from, '2026-01-01')
  assert.equal(data.to, '2026-01-03')
  assert.equal(data.issues.created[0].v, 1)
  assert.equal(data.issues.open.at(-1).v, 0)
})

test('fetchGitHubTimeline requires a signed-in token', async () => {
  await assert.rejects(fetchGitHubTimeline('acme/app', { token: '' }), /Sign in with GitHub/)
})

test('repo cache stores, lists, expires and removes entries', () => {
  let now = 1000
  const storage = memoryStorage()
  const cache = createRepoCache(storage, { now: () => now, ttlMs: 100 })
  const data = timelineFixture()

  assert.equal(cache.write('acme/app', data), true)
  const fresh = cache.read('acme/app')
  assert.deepEqual(fresh.data, data)
  assert.equal(fresh.stale, false)

  const list = cache.list()
  assert.equal(list.length, 1)
  assert.equal(list[0].repo, 'acme/app')
  assert.equal(list[0].openIssues, 0)
  assert.equal(list[0].openPrs, 0)
  assert.equal(list[0].lastDay, '2026-01-03')
  assert.equal(list[0].cachedAt, 1000)

  now = 2000
  assert.equal(cache.read('acme/app').stale, true)

  cache.remove('acme/app')
  assert.equal(cache.read('acme/app'), null)
  assert.deepEqual(cache.list(), [])
})

test('repo cache ignores corrupt entries', () => {
  const storage = memoryStorage()
  storage.setItem('gistats:repo:acme/app', '{not json')
  const cache = createRepoCache(storage)
  assert.equal(cache.read('acme/app'), null)
  assert.deepEqual(cache.list(), [])
})

test('repo cache evicts the oldest entry on quota errors', () => {
  let now = 1000
  const map = new Map()
  const storage = {
    get length() {
      return map.size
    },
    key(index) {
      return [...map.keys()][index] ?? null
    },
    getItem(key) {
      return map.has(key) ? map.get(key) : null
    },
    setItem(key, value) {
      if (!map.has(key) && map.size >= 2) {
        const error = new Error('quota exceeded')
        error.name = 'QuotaExceededError'
        throw error
      }
      map.set(key, String(value))
    },
    removeItem(key) {
      map.delete(key)
    },
  }
  const cache = createRepoCache(storage, { now: () => now })
  const data = timelineFixture()

  assert.equal(cache.write('acme/one', data), true)
  now = 2000
  assert.equal(cache.write('acme/two', data), true)
  now = 3000
  assert.equal(cache.write('acme/three', data), true)
  assert.deepEqual(
    cache.list().map(item => item.repo),
    ['acme/three', 'acme/two'],
  )
})

test('loadRepoData prefers prestored repos, then fresh cache, then GitHub', async () => {
  let now = 1000
  const cache = createRepoCache(memoryStorage(), { now: () => now, ttlMs: 100 })
  const seedData = timelineFixture()
  const calls = []

  const prestored = await loadRepoData('acme/seed', {
    seeds: [{ repo: 'acme/seed' }],
    cache,
    token: 'user-token',
    loadSeed: async full => {
      calls.push(['seed', full])
      return seedData
    },
    fetchImpl: async () => {
      calls.push(['fetch'])
      return issueResponse([])
    },
  })
  assert.equal(prestored.source, 'prestored')
  assert.deepEqual(calls, [['seed', 'acme/seed']])

  cache.write('acme/app', seedData)
  const cached = await loadRepoData('acme/app', {
    seeds: [],
    cache,
    token: '',
    fetchImpl: async () => {
      calls.push(['fetch'])
      return issueResponse([])
    },
  })
  assert.equal(cached.source, 'cache')
  assert.equal(calls.length, 1)

  now = 5000
  const stale = await loadRepoData('acme/app', { seeds: [], cache, token: '' })
  assert.equal(stale.source, 'cache-stale')
  assert.deepEqual(stale.data, seedData)

  await assert.rejects(
    loadRepoData('acme/missing', { seeds: [], cache, token: '' }),
    /Sign in with GitHub/,
  )

  const fetched = await loadRepoData('acme/fresh', {
    seeds: [],
    cache,
    token: 'user-token',
    fetchImpl: async () => issueResponse([]),
    now: () => new Date('2026-01-03T00:00:00Z'),
  })
  assert.equal(fetched.source, 'github')
  assert.equal(fetched.data.repo, 'acme/fresh')
  assert.ok(cache.read('acme/fresh'))
})

test('loadRepoData falls back to a stale cache when GitHub fails', async () => {
  let now = 1000
  const cache = createRepoCache(memoryStorage(), { now: () => now, ttlMs: 100 })
  const data = timelineFixture()
  cache.write('acme/app', data)
  now = 5000
  const result = await loadRepoData('acme/app', {
    seeds: [],
    cache,
    token: 'user-token',
    fetchImpl: async () => new Response('rate limited', { status: 403 }),
  })
  assert.equal(result.source, 'cache-stale')
  assert.deepEqual(result.data, data)
  assert.match(result.refreshError.message, /rate limited/i)
})
